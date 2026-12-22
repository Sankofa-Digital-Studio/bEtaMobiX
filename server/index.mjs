import express from "express";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { WebSocketServer } from "ws";
import {
  DEFAULT_APP_ID,
  getAppById,
  listAppSummaries,
  resolveAppAuditPayload,
  validateTargetUrl,
} from "./appsRegistry.mjs";
import { registerUsbRelay } from "./usbRelay.mjs";
import { createStudioApp } from "./createStudioApp.mjs";
import { runCloudVerificationProbe } from "./liveVerificationProbe.mjs";
import {
  captureDualPhysicalScreenshots,
  connectAdbIp,
  enableAdbTcpIp,
  getLanAddresses,
  launchUrlOnAdbDevice,
  reverseAdbPort,
  scanConnectedDevices,
} from "./deviceBridge.mjs";
import {
  buildEvidenceCaptureCypressSpec,
  collectTestModeEvidence,
  completeEvidence,
  getLogicBlocksForApp,
} from "./evidenceEngine.mjs";
import {
  renderRunReportCsv,
  renderRunReportHtml,
  renderRunReportJunitXml,
  renderRunReportMarkdown,
} from "./reportGenerator.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const DATA_DIR = path.join(__dirname, "data");
const EVIDENCE_DIR = path.join(DATA_DIR, "evidence");
const REPORTS_DIR = path.join(DATA_DIR, "reports");
const RUNS_FILE = path.join(DATA_DIR, "runs.json");
const CUSTOM_TESTS_FILE = path.join(DATA_DIR, "custom-tests.json");
const DIST_DIR = path.join(ROOT_DIR, "dist");
const DEFAULT_APP = getAppById(DEFAULT_APP_ID);
const CANDIDATE_DIST_DIR = DEFAULT_APP?.webPath ? path.join(DEFAULT_APP.webPath, "dist") : "";

const PORT = Number(process.env.PORT || 4170);
const PREVIEW_PORT = Number(process.env.PREVIEW_PORT || 4174);
const HOST = process.env.HOST || "0.0.0.0";

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
fs.mkdirSync(REPORTS_DIR, { recursive: true });

function loadJsonArray(filePath) {
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, "utf-8"));
    }
  } catch {
    /* corrupt json file fallback */
  }
  return [];
}

function saveRuns(runsList) {
  const perAppCount = new Map();
  const retained = [];
  for (const item of runsList) {
    const key = item.appId || DEFAULT_APP_ID;
    const count = perAppCount.get(key) || 0;
    if (count < 15 && retained.length < 60) {
      retained.push(item);
      perAppCount.set(key, count + 1);
    }
  }
  fs.writeFileSync(RUNS_FILE, JSON.stringify(retained, null, 2), "utf-8");
}

function saveCustomTests(testsList) {
  fs.writeFileSync(CUSTOM_TESTS_FILE, JSON.stringify(testsList, null, 2), "utf-8");
}

const runs = loadJsonArray(RUNS_FILE);
let reconciledOnBoot = false;
for (const r of runs) {
  if (r && (r.status === "RUNNING" || r.status === "QUEUED" || r.status === "PAUSED")) {
    r.status = "FAILED";
    r.paused = false;
    r.finishedAt = r.finishedAt || new Date().toISOString();
    r.logs = Array.isArray(r.logs) ? r.logs : [];
    r.logs.push("[bEtaMobiX] Run interrupted by studio server restart.");
    reconciledOnBoot = true;
  }
}
if (reconciledOnBoot) {
  saveRuns(runs);
}
const customTests = loadJsonArray(CUSTOM_TESTS_FILE);

const SUITE_SCRIPT_MAP = {
  unit: "test:unit",
  api: "test:api",
  routing: "test:routing",
  a11y: "test:a11y",
  security: "test:security",
  qa: "test:qa",
};

function parseVitestCounts(output) {
  const clean = String(output || "").replace(/\x1B\[[0-9;]*m/g, "");
  const testsMatch = clean.match(/Tests\s+(?:(\d+)\s+failed\s*\|\s*)?(\d+)\s+passed/i);
  if (testsMatch) {
    return {
      failed: testsMatch[1] ? Number(testsMatch[1]) : 0,
      passed: Number(testsMatch[2]),
    };
  }
  return { passed: null, failed: null };
}

function parseCypressCounts(webPath) {
  try {
    const reportPath = path.join(webPath, "cypress", "results", "latest-report.json");
    if (fs.existsSync(reportPath)) {
      const data = JSON.parse(fs.readFileSync(reportPath, "utf-8"));
      return {
        passed: data.totalPassed ?? null,
        failed: data.totalFailed ?? null,
      };
    }
  } catch {
    /* ignore */
  }
  return { passed: null, failed: null };
}

function spawnAsync(cmd, args, cwd, onLine) {
  return new Promise((resolve) => {
    const started = Date.now();
    const child = spawn(cmd, args, {
      cwd,
      shell: process.platform === "win32" && !path.isAbsolute(cmd),
      windowsHide: true,
      env: { ...process.env, FORCE_COLOR: "0" },
    });
    let fullOutput = "";
    const push = (chunk) => {
      const text = chunk.toString();
      fullOutput += text;
      for (const line of text.split(/\r?\n/)) {
        if (line.trim()) onLine(line);
      }
    };
    child.stdout.on("data", push);
    child.stderr.on("data", push);
    child.on("error", (error) => push(Buffer.from(error.message)));
    child.on("close", (code) => {
      resolve({
        exitCode: code ?? 1,
        durationMs: Date.now() - started,
        output: fullOutput,
      });
    });
  });
}

function cypressCli(webPath) {
  return path.resolve(webPath, "node_modules", "cypress", "bin", "cypress");
}

async function getCypressSetupIssue(webPath) {
  const cli = cypressCli(webPath);
  if (!fs.existsSync(cli)) return "Cypress is not installed in this app’s workspace.";
  const check = await spawnAsync(process.execPath, [cli, "verify"], webPath, () => {});
  return check.exitCode === 0 ? null : "The Cypress desktop binary is missing or could not start. Ask the workspace maintainer to verify the installation.";
}

async function getAdbSetupIssues(run, webPath) {
  if (!webPath || !fs.existsSync(webPath)) return ["The app source workspace is unavailable on the host computer."];
  let scripts = {};
  try {
    scripts = JSON.parse(fs.readFileSync(path.join(webPath, "package.json"), "utf8")).scripts || {};
  } catch {
    return ["The app’s package.json could not be read on the host computer."];
  }
  const missing = run.suites.map((suite) => SUITE_SCRIPT_MAP[suite]).filter((script) => script && !scripts[script]);
  const issues = missing.length ? [`Missing app test scripts: ${missing.join(", ")}.`] : [];
  if (run.suites.includes("e2e") || run.testMode) {
    const cypressIssue = await getCypressSetupIssue(webPath);
    if (cypressIssue) issues.push(cypressIssue);
  }
  if (!issues.length) {
    const { adb } = await scanConnectedDevices();
    if (!adb.available) issues.push("ADB is unavailable on the host computer.");
    else if (!adb.devices.some((device) => device.state === "device")) {
      issues.push("Connect an Android phone and approve USB debugging on the handset.");
    }
  }
  return issues;
}

const clients = new Set();
const remoteDevices = new Map();
const pendingRemoteCommands = new Map();

// The legacy relay has no operator identity model. Keep it off until the
// authenticated pairing transport can enforce the owner's grant.
const legacyRemoteRelayEnabled = false;

function removeRelayDevice(id, ws) {
  if (remoteDevices.get(id)?.ws !== ws) return false;
  remoteDevices.delete(id);
  for (const [commandId, pending] of pendingRemoteCommands) {
    if (pending.deviceId !== id || pending.ws !== ws) continue;
    clearTimeout(pending.timer);
    pendingRemoteCommands.delete(commandId);
    pending.resolve({ ok: false, error: "The device session ended before the command completed." });
  }
  return true;
}

function listRemoteDevices() {
  if (!legacyRemoteRelayEnabled) return [];
  return Array.from(remoteDevices.values()).map((d) => ({
    id: d.id,
    serial: d.serial,
    model: d.model,
    product: d.product,
    ownerLabel: d.ownerLabel,
    origin: d.origin,
    connectedAt: d.connectedAt,
    transport: "Remote Browser WebUSB",
  }));
}

function broadcast(event) {
  const payload = JSON.stringify(event);
  for (const ws of clients) {
    if (ws.readyState === 1) {
      ws.send(payload);
    }
  }
}

async function dispatchRemoteDeviceCommand(remoteDeviceId, action, payload = {}) {
  if (!legacyRemoteRelayEnabled) {
    return { ok: false, error: "Remote USB pairing is unavailable." };
  }
  const entry = remoteDevices.get(remoteDeviceId);
  if (!entry || entry.ws.readyState !== 1) {
    return { ok: false, error: "Remote Browser-USB device is offline or disconnected." };
  }

  const commandId = `rcmd-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const rawResult = await new Promise((resolve) => {
    const timer = setTimeout(() => {
      pendingRemoteCommands.delete(commandId);
      resolve({ ok: false, error: "Remote WebUSB command timed out after 25s." });
    }, 25000);
    pendingRemoteCommands.set(commandId, { resolve, timer, ws: entry.ws, deviceId: remoteDeviceId });
    entry.ws.send(JSON.stringify({ type: "remote_adb_command", commandId, action, ...payload }));
  });

  if (action === "screencap" && rawResult.ok && rawResult.base64) {
    const snapId = payload.runId
      ? String(payload.runId).replace(/[^a-zA-Z0-9_-]/g, "_")
      : `remote-${Date.now()}`;
    const snapDir = path.join(EVIDENCE_DIR, snapId);
    fs.mkdirSync(snapDir, { recursive: true });
    const fileName = payload.fileName || "remote-android.png";
    const outPath = path.join(snapDir, fileName);
    const buf = Buffer.from(rawResult.base64, "base64");
    fs.writeFileSync(outPath, buf);
    return {
      ok: true,
      url: `/api/evidence/${snapId}/${fileName}`,
      bytes: buf.length,
      deviceId: remoteDeviceId,
    };
  }

  return rawResult;
}

// Serialized Run Queue / Mutex so concurrent runs never collide on port 4173, cypress/screenshots, or CPU
let activeRunPromise = Promise.resolve();
let activeRunId = null;
const runControllers = new Map();

function getOrCreateRunController(runId) {
  if (!runControllers.has(runId)) {
    runControllers.set(runId, {
      paused: false,
      aborted: false,
      waiters: [],
    });
  }
  return runControllers.get(runId);
}

async function waitIfPaused(run, pushLog, label) {
  const ctrl = runControllers.get(run.id);
  if (!ctrl) return false;
  if (ctrl.aborted) return true;
  if (!ctrl.paused) return false;

  run.paused = true;
  run.status = "PAUSED";
  saveRuns(runs);
  pushLog(`[bEtaMobiX][Interactive] Run paused (${label}). Add comments or click Resume to continue.`);
  broadcast({ type: "run_status", run });

  await new Promise((resolve) => {
    ctrl.waiters.push(resolve);
  });

  if (ctrl.aborted) return true;
  run.paused = false;
  run.status = "RUNNING";
  saveRuns(runs);
  pushLog(`[bEtaMobiX][Interactive] Run resumed (${label}).`);
  broadcast({ type: "run_status", run });
  return false;
}

function enqueueRun(run, fn) {
  const isBusy = Boolean(activeRunId);
  if (isBusy) {
    run.status = "QUEUED";
    run.logs.push(`[bEtaMobiX] Queued behind active run ${activeRunId} (mutex active — preventing port/CPU collision).`);
  }
  runs.unshift(run);
  saveRuns(runs);

  const task = async () => {
    activeRunId = run.id;
    run.status = "RUNNING";
    run.startedAt = new Date().toISOString();
    saveRuns(runs);
    broadcast({ type: "run_status", run });
    try {
      await fn();
    } finally {
      runControllers.delete(run.id);
      if (activeRunId === run.id) activeRunId = null;
    }
  };

  activeRunPromise = activeRunPromise.then(task, task);
  activeRunPromise.catch((err) => {
    run.status = "FAILED";
    run.logs.push(String(err));
    run.finishedAt = new Date().toISOString();
    saveRuns(runs);
    broadcast({ type: "run_complete", run });
  });
}

function persistRunReports(run) {
  try {
    const safeRunId = String(run.id).replace(/[^a-zA-Z0-9_-]/g, "_");
    const audit = resolveAppAuditPayload(run.appId || DEFAULT_APP_ID);
    if (!audit) return;
    const outDir = path.join(REPORTS_DIR, safeRunId);
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(path.join(outDir, `${safeRunId}-audit.html`), renderRunReportHtml(run, audit, { evidenceRootDir: EVIDENCE_DIR }), "utf-8");
    fs.writeFileSync(path.join(outDir, `${safeRunId}-audit.md`), renderRunReportMarkdown(run, audit), "utf-8");
    fs.writeFileSync(path.join(outDir, `${safeRunId}-audit.json`), JSON.stringify({ run, audit }, null, 2), "utf-8");
    fs.writeFileSync(path.join(outDir, `${safeRunId}-junit.xml`), renderRunReportJunitXml(run, audit), "utf-8");
    fs.writeFileSync(path.join(outDir, `${safeRunId}-summary.csv`), renderRunReportCsv(run, audit), "utf-8");
  } catch {
    /* non-fatal report persistence error */
  }
}

async function executeRun(run, appProfile) {
  const pushLog = (line) => {
    run.logs.push(line);
    if (run.logs.length > 600) run.logs.shift();
    broadcast({ type: "run_log", runId: run.id, appId: run.appId, line });
  };

  if (!appProfile?.webPath || !fs.existsSync(appProfile.webPath)) {
    pushLog(
      `[bEtaMobiX] ${appProfile?.name || run.appId} is staged without a configured local workspace checkout (webPath). Use Cloud Live Probe or register its local webPath in server/appsRegistry.mjs.`
    );
    run.results.push({
      suite: "local-workspace",
      status: "FAILED",
      passed: 0,
      failed: 1,
      durationMs: 0,
    });
    run.status = "FAILED";
    run.finishedAt = new Date().toISOString();
    saveRuns(runs);
    broadcast({ type: "run_complete", run });
    return;
  }

  const webPath = appProfile.webPath;
  const ctrl = getOrCreateRunController(run.id);
  if (run.interactivePause) {
    ctrl.paused = false;
  }
  pushLog(`[bEtaMobiX] Starting run ${run.id} for ${appProfile.name} (${run.deviceProfile} / ${run.targetMode})`);
  if (run.targetMode === "ios") {
    pushLog(`[bEtaMobiX][iOS] Apple / Safari Inspector mode active — checking connected iOS USB / pymobiledevice3 targets...`);
  }
  broadcast({ type: "run_status", run });

  let anyFailed = false;

  for (let idx = 0; idx < run.suites.length; idx += 1) {
    const suite = run.suites[idx];
    if (run.interactivePause && idx > 0) {
      ctrl.paused = true;
    }
    const aborted = await waitIfPaused(run, pushLog, `before ${suite}`);
    if (aborted) {
      anyFailed = true;
      pushLog(`[bEtaMobiX][Interactive] Run ${run.id} aborted by reviewer.`);
      break;
    }
    if (suite === "test-mode-evidence") {
      const blocks = getLogicBlocksForApp(appProfile.id);
      if (blocks.length === 0) {
        pushLog(`[bEtaMobiX] No Test Mode logic blocks registered yet for ${appProfile.id}; cannot verify screenshot gallery.`);
        anyFailed = true;
        run.results.push({ suite, status: "FAILED", passed: 0, failed: 1, durationMs: 0 });
        continue;
      }

      pushLog(`[bEtaMobiX] Test Mode ON: capturing Before/After screenshots across Android (360×800) & iPhone (390×844) for ${blocks.length} logic blocks...`);
      let previewProc = null;
      const useLocalPreview =
        run.targetUrl.includes("127.0.0.1:4173") || run.targetUrl.includes("localhost:4173");
      if (useLocalPreview) {
        previewProc = spawn("npm", ["run", "preview", "--", "--host", "127.0.0.1", "--port", "4173"], {
          cwd: webPath,
          shell: process.platform === "win32",
          windowsHide: true,
        });
        await new Promise((r) => setTimeout(r, 2500));
      }

      const safeRunId = String(run.id).replace(/[^a-zA-Z0-9_-]/g, "_");
      const tempSpecName = `__betamobix_evidence_${safeRunId}.cy.ts`;
      const tempSpecPath = path.join(webPath, "cypress", "e2e", tempSpecName);
      const specCode = buildEvidenceCaptureCypressSpec({ runId: run.id, appId: appProfile.id, blocks });

      let res = { exitCode: 1, durationMs: 0, output: "" };
      try {
        fs.writeFileSync(tempSpecPath, specCode, "utf-8");
        res = await spawnAsync(
          process.execPath,
          [cypressCli(webPath), "run", "--spec", `cypress/e2e/${tempSpecName}`, "--config", `baseUrl=${run.targetUrl}`],
          webPath,
          pushLog
        );
      } finally {
        try {
          if (fs.existsSync(tempSpecPath)) fs.unlinkSync(tempSpecPath);
        } catch {
          /* ignore cleanup */
        }
        if (previewProc) {
          try {
            spawn("taskkill", ["/pid", String(previewProc.pid), "/T", "/F"], { windowsHide: true });
          } catch {
            previewProc.kill();
          }
        }
      }

      // Also attempt simultaneous physical Android + iOS hardware screenshot capture if attached
      const runEvDir = path.join(EVIDENCE_DIR, safeRunId);
      let remoteAndroidSnap = null;
      if (run.targetMode === "remote-webusb" && run.deviceSerial && remoteDevices.has(run.deviceSerial)) {
        pushLog(`[bEtaMobiX][Remote WebUSB] Launching ${run.targetUrl} on remote user's USB phone (${run.deviceSerial})...`);
        await dispatchRemoteDeviceCommand(run.deviceSerial, "launch_url", { url: run.targetUrl });
        await new Promise((r) => setTimeout(r, 1500));
        remoteAndroidSnap = await dispatchRemoteDeviceCommand(run.deviceSerial, "screencap", {
          runId: safeRunId,
          fileName: "physical-android.png",
        });
      }

      const phys = await captureDualPhysicalScreenshots({
        androidSerial: run.targetMode === "remote-webusb" ? undefined : run.deviceSerial || undefined,
        outDir: runEvDir,
        prefix: "physical",
      });
      if (phys.scan?.ios?.devices?.length) {
        const iosNames = phys.scan.ios.devices.map((d) => d.model || d.udid).join(", ");
        pushLog(`[bEtaMobiX][iOS] Physical iOS device active: ${iosNames} (${phys.scan.ios.tool})`);
      }
      const androidResult = remoteAndroidSnap || (
        phys.android.ok
          ? { ok: true, url: `/api/evidence/${safeRunId}/physical-android.png`, bytes: phys.android.bytes }
          : { ok: false, error: phys.android.error }
      );
      run.physicalSnapshots = {
        capturedAt: new Date().toISOString(),
        android: androidResult,
        ios: phys.ios.ok
          ? { ok: true, url: `/api/evidence/${safeRunId}/physical-ios.png`, bytes: phys.ios.bytes, tool: phys.ios.tool }
          : { ok: false, error: phys.ios.error },
      };
      pushLog(
        `[bEtaMobiX] Physical Device Snapshots -> Android: ${androidResult.ok ? "CAPTURED" : androidResult.error} | iOS: ${phys.ios.ok ? "CAPTURED" : phys.ios.error}`
      );

      const gallery = collectTestModeEvidence({
        runId: run.id,
        appId: appProfile.id,
        webPath,
        evidenceStoreDir: EVIDENCE_DIR,
        cypressPassed: res.exitCode === 0,
      });
      run.evidenceGallery = gallery;

      const passCount = gallery.filter((g) => g.verdict === "PASS").length;
      const failCount = gallery.filter((g) => g.verdict !== "PASS").length;
      const passed = res.exitCode === 0 && completeEvidence(gallery, blocks);
      if (!passed) anyFailed = true;
      run.results.push({
        suite: "test-mode-evidence (simulated viewports)",
        status: passed ? "PASSED" : "FAILED",
        passed: passCount,
        failed: failCount,
        durationMs: res.durationMs,
      });
      continue;
    }

    if (suite === "e2e") {
      pushLog(`[bEtaMobiX] Starting preview server for Cypress E2E against ${run.targetUrl}...`);
      let previewProc = null;
      const useLocalPreview =
        run.targetUrl.includes("127.0.0.1:4173") || run.targetUrl.includes("localhost:4173");

      if (useLocalPreview) {
        previewProc = spawn("npm", ["run", "preview", "--", "--host", "127.0.0.1", "--port", "4173"], {
          cwd: webPath,
          shell: process.platform === "win32",
          windowsHide: true,
        });
        await new Promise((r) => setTimeout(r, 2500));
      }

      const cyArgs = [cypressCli(webPath), "run", "--config", `baseUrl=${run.targetUrl}`];
      const res = await spawnAsync(process.execPath, cyArgs, webPath, pushLog);
      if (previewProc) {
        try {
          spawn("taskkill", ["/pid", String(previewProc.pid), "/T", "/F"], { windowsHide: true });
        } catch {
          previewProc.kill();
        }
      }
      const counts = parseCypressCounts(webPath);
      const passed = res.exitCode === 0;
      if (!passed) anyFailed = true;
      run.results.push({
        suite: "e2e (cypress)",
        status: passed ? "PASSED" : "FAILED",
        passed: counts.passed,
        failed: counts.failed,
        durationMs: res.durationMs,
      });
      continue;
    }

    const npmScript = SUITE_SCRIPT_MAP[suite];
    if (!npmScript) continue;
    pushLog(`[bEtaMobiX] Executing npm run ${npmScript} ...`);
    const res = await spawnAsync("npm", ["run", npmScript], webPath, pushLog);
    const counts = parseVitestCounts(res.output);
    const passed = res.exitCode === 0;
    if (!passed) anyFailed = true;
    run.results.push({
      suite,
      status: passed ? "PASSED" : "FAILED",
      passed: counts.passed,
      failed: counts.failed,
      durationMs: res.durationMs,
    });
  }

  run.status = anyFailed ? "FAILED" : "PASSED";
  run.paused = false;
  run.finishedAt = new Date().toISOString();
  saveRuns(runs);
  persistRunReports(run);
  pushLog(`[bEtaMobiX] Completed run ${run.id} with status ${run.status} (reports saved to server/data/reports/${run.id})`);
  broadcast({ type: "run_complete", run });
}

async function executeCustomRun(run, customTest, appProfile) {
  const pushLog = (line) => {
    run.logs.push(line);
    if (run.logs.length > 600) run.logs.shift();
    broadcast({ type: "run_log", runId: run.id, appId: run.appId, line });
  };

  if (!appProfile?.webPath || !fs.existsSync(appProfile.webPath)) {
    pushLog(
      `[bEtaMobiX] Custom Cypress runner unavailable for ${appProfile?.name || run.appId}: no local webPath registered.`
    );
    run.results.push({
      suite: "local-workspace",
      status: "FAILED",
      passed: 0,
      failed: 1,
      durationMs: 0,
    });
    run.status = "FAILED";
    run.finishedAt = new Date().toISOString();
    saveRuns(runs);
    broadcast({ type: "run_complete", run });
    return;
  }

  const webPath = appProfile.webPath;
  const ctrl = getOrCreateRunController(run.id);
  pushLog(`[bEtaMobiX] Starting Custom Test "${customTest.title}" (${run.id})`);
  broadcast({ type: "run_status", run });

  let anyFailed = false;

  if (customTest.executionMode !== "vitest_only") {
    const abortedBeforeCy = await waitIfPaused(run, pushLog, "before custom cypress");
    if (abortedBeforeCy) {
      anyFailed = true;
      pushLog(`[bEtaMobiX][Interactive] Custom run ${run.id} aborted by reviewer.`);
    } else {
      const safeSlugId = String(customTest.id || Date.now()).replace(/[^a-zA-Z0-9_-]/g, "_");
      const tempSpecName = `__betamobix_custom_${safeSlugId}.cy.ts`;
      const tempSpecPath = path.join(webPath, "cypress", "e2e", tempSpecName);
      const targetUrl =
        customTest.targetEnvironment === "live"
          ? appProfile.liveUrl
          : `http://127.0.0.1:${PREVIEW_PORT}`;

      try {
        fs.writeFileSync(tempSpecPath, customTest.cypressCode, "utf-8");
        pushLog(`[bEtaMobiX] Compiled Cypress spec -> cypress/e2e/${tempSpecName}`);
        pushLog(`[bEtaMobiX] Running Cypress E2E against ${targetUrl} ...`);
        const res = await spawnAsync(
          process.execPath,
          [cypressCli(webPath), "run", "--spec", `cypress/e2e/${tempSpecName}`, "--config", `baseUrl=${targetUrl}`],
          webPath,
          pushLog
        );
        const counts = parseCypressCounts(webPath);
        const passed = res.exitCode === 0;
        if (!passed) anyFailed = true;
        run.results.push({
          suite: `custom: ${customTest.slug} (cypress)`,
          status: passed ? "PASSED" : "FAILED",
          passed: counts.passed,
          failed: counts.failed,
          durationMs: res.durationMs,
        });
      } finally {
        try {
          if (fs.existsSync(tempSpecPath)) fs.unlinkSync(tempSpecPath);
        } catch {
          /* ignore temp cleanup error */
        }
      }
    }
  }

  for (const suite of customTest.mappedVitestSuites || []) {
    if (ctrl.aborted) break;
    if (run.interactivePause) {
      ctrl.paused = true;
    }
    const aborted = await waitIfPaused(run, pushLog, `before ${suite}`);
    if (aborted) {
      anyFailed = true;
      pushLog(`[bEtaMobiX][Interactive] Custom run ${run.id} aborted by reviewer.`);
      break;
    }
    const npmScript = SUITE_SCRIPT_MAP[suite];
    if (!npmScript) continue;
    pushLog(`[bEtaMobiX] Executing mapped Vitest suite npm run ${npmScript} ...`);
    const res = await spawnAsync("npm", ["run", npmScript], webPath, pushLog);
    const counts = parseVitestCounts(res.output);
    const passed = res.exitCode === 0;
    if (!passed) anyFailed = true;
    run.results.push({
      suite,
      status: passed ? "PASSED" : "FAILED",
      passed: counts.passed,
      failed: counts.failed,
      durationMs: res.durationMs,
    });
  }

  run.status = anyFailed ? "FAILED" : "PASSED";
  run.paused = false;
  run.finishedAt = new Date().toISOString();
  saveRuns(runs);
  persistRunReports(run);
  pushLog(`[bEtaMobiX] Completed custom run ${run.id} with status ${run.status}`);
  broadcast({ type: "run_complete", run });
}

const app = createStudioApp({
  runtimeMode: "local-host",
  getStudioInfo(req) {
    const lan = getLanAddresses();
    const primaryLan = lan[0]?.address || "127.0.0.1";
    const reqHost = (req.headers.host || `127.0.0.1:${PORT}`).split(":")[0];
    return {
      runtimeMode: "local-host",
      studioName: "_bEtaMobiX Studio",
      version: "1.3.0",
      port: PORT,
      previewPort: PREVIEW_PORT,
      localUrl: `http://127.0.0.1:${PORT}`,
      localDistPreviewUrl: `http://${reqHost}:${PREVIEW_PORT}`,
      lanUrls: lan.map((n) => `http://${n.address}:${PORT}`),
      primaryShareUrl: `http://${primaryLan}:${PORT}`,
      remoteExposureCommands: {
        cloudflareTunnel: `cloudflared tunnel --url http://127.0.0.1:${PORT}`,
        tailscaleFunnel: `tailscale funnel ${PORT}`,
        ngrok: `ngrok http ${PORT}`,
      },
    };
  },
  getRuns: () => runs,
  getRunById: (id) => runs.find((r) => r.id === id) || null,
  getCustomTests: () => customTests,
  addCustomTest(record) {
    customTests.unshift(record);
    saveCustomTests(customTests);
  },
  deleteCustomTest(id) {
    const idx = customTests.findIndex((t) => t.id === id);
    if (idx === -1) return false;
    customTests.splice(idx, 1);
    saveCustomTests(customTests);
    return true;
  },
  getCustomTestById: (id) => customTests.find((t) => t.id === id) || null,
  async executeStandardRun(run, appProfile) {
    if (run.targetMode === "cloud-probe") {
      await runCloudVerificationProbe(run, appProfile);
      runs.unshift(run);
      saveRuns(runs);
      persistRunReports(run);
      broadcast({ type: "run_complete", run });
      return { run, statusCode: 200 };
    }
    if (run.targetMode === "adb") {
      const issues = await getAdbSetupIssues(run, appProfile.webPath);
      if (issues.length) return { error: issues.join(" "), statusCode: 422 };
    }
    enqueueRun(run, () => executeRun(run, appProfile));
    return { run, statusCode: 202 };
  },
  async executeCustomTestRun(run, customTest, appProfile) {
    if (customTest.targetEnvironment !== "live" && appProfile.localPreviewUrl) {
      run.targetUrl = `http://127.0.0.1:${PREVIEW_PORT}`;
    }
    enqueueRun(run, () => executeCustomRun(run, customTest, appProfile));
    return { run, statusCode: 202 };
  },
  async controlRun(runId, action) {
    const run = runs.find((r) => r.id === runId);
    if (!run) return { ok: false, error: `Run "${runId}" not found.` };
    const ctrl = getOrCreateRunController(runId);
    if (action === "pause") {
      ctrl.paused = true;
      run.paused = true;
      saveRuns(runs);
      broadcast({ type: "run_status", run });
      return { ok: true, run };
    }
    if (action === "resume") {
      ctrl.paused = false;
      run.paused = false;
      while (ctrl.waiters.length > 0) {
        const wake = ctrl.waiters.shift();
        if (wake) wake();
      }
      saveRuns(runs);
      broadcast({ type: "run_status", run });
      return { ok: true, run };
    }
    if (action === "abort") {
      ctrl.aborted = true;
      ctrl.paused = false;
      run.paused = false;
      while (ctrl.waiters.length > 0) {
        const wake = ctrl.waiters.shift();
        if (wake) wake();
      }
      return { ok: true, run };
    }
    return { ok: false, error: `Unknown run action: ${action}` };
  },
  onRunUpdated(run, comment) {
    saveRuns(runs);
    persistRunReports(run);
    if (comment) {
      broadcast({ type: "run_comment", runId: run.id, appId: run.appId, comment, run });
    }
  },
  async launchInteractiveCypress(appProfile, targetUrl) {
    if (!appProfile?.webPath || !fs.existsSync(appProfile.webPath)) {
      return {
        ok: false,
        error: `Interactive Cypress requires a local webPath for ${appProfile?.name || "this app"}.`,
      };
    }
    const cypressIssue = await getCypressSetupIssue(appProfile.webPath);
    if (cypressIssue) return { ok: false, error: cypressIssue };
    let effectiveUrl = targetUrl;
    if (
      appProfile.id === DEFAULT_APP_ID &&
      CANDIDATE_DIST_DIR &&
      fs.existsSync(CANDIDATE_DIST_DIR) &&
      (targetUrl.includes("127.0.0.1:4173") || targetUrl.includes("localhost:4173"))
    ) {
      effectiveUrl = `http://127.0.0.1:${PREVIEW_PORT}/`;
    }
    try {
      const child = spawn(
        process.execPath,
        [cypressCli(appProfile.webPath), "open", "--e2e", "--config", `baseUrl=${effectiveUrl}`],
        {
          cwd: appProfile.webPath,
          detached: true,
          stdio: "ignore",
        }
      );
      await new Promise((resolve, reject) => {
        child.once("spawn", resolve);
        child.once("error", reject);
      });
      child.unref();
      return {
        ok: true,
        pid: child.pid,
        baseUrl: effectiveUrl,
        message: "Cypress launch requested. On the host computer, choose a browser and a test in the Cypress window. Read the result there.",
      };
    } catch (err) {
      return { ok: false, error: String(err?.message || err) };
    }
  },
  listSavedReports() {
    try {
      if (!fs.existsSync(REPORTS_DIR)) return [];
      return fs
        .readdirSync(REPORTS_DIR, { withFileTypes: true })
        .filter((d) => d.isDirectory())
        .map((d) => ({
          runId: d.name,
          files: fs.readdirSync(path.join(REPORTS_DIR, d.name)),
        }))
        .reverse()
        .slice(0, 30);
    } catch {
      return [];
    }
  },
  scanDevices: () => scanConnectedDevices(),
  listRemoteDevices,
  dispatchRemoteDeviceCommand: legacyRemoteRelayEnabled ? dispatchRemoteDeviceCommand : undefined,
  evidenceDir: EVIDENCE_DIR,
  resolveEvidenceFile(runId, fileName) {
    const safeRun = String(runId || "").replace(/[^a-zA-Z0-9_-]/g, "");
    const safeFile = path.basename(String(fileName || ""));
    if (!safeRun || !safeFile.endsWith(".png")) return null;
    const full = path.resolve(EVIDENCE_DIR, safeRun, safeFile);
    const expectedRoot = path.resolve(EVIDENCE_DIR, safeRun);
    if (!full.startsWith(expectedRoot + path.sep)) return null;
    return fs.existsSync(full) ? full : null;
  },
  async captureDualScreenshots({ androidSerial, iosUdid } = {}) {
    const snapId = `snap-${Date.now()}`;
    const snapDir = path.join(EVIDENCE_DIR, snapId);
    const phys = await captureDualPhysicalScreenshots({
      androidSerial,
      iosUdid,
      outDir: snapDir,
      prefix: "physical",
    });
    return {
      ok: Boolean(phys.android.ok || phys.ios.ok),
      snapId,
      android: phys.android.ok
        ? { ok: true, url: `/api/evidence/${snapId}/physical-android.png`, bytes: phys.android.bytes }
        : phys.android,
      ios: phys.ios.ok
        ? { ok: true, url: `/api/evidence/${snapId}/physical-ios.png`, bytes: phys.ios.bytes, tool: phys.ios.tool }
        : phys.ios,
    };
  },
  async handleAdbAction(action, req, res) {
    try {
      if (action === "connect") {
        const result = await connectAdbIp(req.body?.ip, req.body?.port);
        return res.json(result);
      }
      if (action === "tcpip") {
        const result = await enableAdbTcpIp(req.body?.serial, req.body?.port);
        return res.json(result);
      }
      if (action === "reverse") {
        const result = await reverseAdbPort(req.body?.serial, req.body?.remotePort || PORT, PORT);
        return res.json(result);
      }
      if (action === "launch") {
        const defaultUrl = listAppSummaries()[0]?.liveUrl || "https://umk-commercial.vercel.app/";
        const rawUrl = req.body?.url || defaultUrl;
        const check = validateTargetUrl(rawUrl, "local-host");
        if (!check.ok) {
          return res.status(check.status).json({ ok: false, stderr: check.error });
        }
        const result = await launchUrlOnAdbDevice(req.body?.serial, check.url.toString());
        return res.json(result);
      }
      return res.status(404).json({ ok: false, stderr: `Unknown ADB action: ${action}` });
    } catch (err) {
      return res.status(400).json({ ok: false, stderr: String(err?.message || err) });
    }
  },
});

registerUsbRelay(app);

if (fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
  app.get("*", (req, res) => {
    if (path.extname(req.path)) return res.status(404).end();
    res.sendFile(path.join(DIST_DIR, "index.html"));
  });
}

function isOriginAllowed(origin) {
  if (!origin) return true;
  try {
    const u = new URL(origin);
    const customOrigin = process.env.BETAMOBIX_PUBLIC_ORIGIN?.trim();
    if (customOrigin && origin === customOrigin) return true;
    if (u.hostname === "localhost" || u.hostname === "127.0.0.1") return true;
    if (/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(u.hostname)) return true;
    if (
      u.hostname.endsWith(".ts.net") ||
      u.hostname.endsWith(".trycloudflare.com") ||
      u.hostname.endsWith(".ngrok-free.app")
    ) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

const server = http.createServer(app);
const wss = new WebSocketServer({ noServer: true });

server.on("upgrade", (req, socket, head) => {
  socket.on("error", () => {});
  const origin = req.headers.origin;
  if (!origin || !isOriginAllowed(origin)) {
    socket.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\nContent-Length: 0\r\n\r\n");
    return;
  }
  wss.handleUpgrade(req, socket, head, (ws) => {
    clients.add(ws);
    ws.send(JSON.stringify({ type: "remote_devices_updated", devices: listRemoteDevices() }));
    ws.on("message", (raw) => {
      try {
        const msg = JSON.parse(String(raw));
        if (!legacyRemoteRelayEnabled) return;
        if (msg.type === "remote_device_register") {
          const id = `webusb-${String(msg.serial || Date.now()).replace(/[^a-zA-Z0-9_-]/g, "")}`;
          remoteDevices.set(id, {
            id,
            ws,
            serial: String(msg.serial || id),
            model: String(msg.model || "Android Handset"),
            product: String(msg.product || "android"),
            ownerLabel: String(msg.ownerLabel || "Remote PC").slice(0, 48),
            origin: String(req.headers.origin || req.socket.remoteAddress || "remote"),
            connectedAt: new Date().toISOString(),
          });
          ws.send(JSON.stringify({ type: "remote_device_registered", remoteDeviceId: id }));
          broadcast({ type: "remote_devices_updated", devices: listRemoteDevices() });
        } else if (msg.type === "remote_device_unregister" && msg.remoteDeviceId) {
          if (removeRelayDevice(msg.remoteDeviceId, ws)) {
            broadcast({ type: "remote_devices_updated", devices: listRemoteDevices() });
          }
        } else if (msg.type === "remote_adb_result" && msg.commandId) {
          const pending = pendingRemoteCommands.get(msg.commandId);
          if (pending?.ws === ws && remoteDevices.get(pending.deviceId)?.ws === ws) {
            clearTimeout(pending.timer);
            pendingRemoteCommands.delete(msg.commandId);
            pending.resolve(msg);
          }
        }
      } catch {
        /* ignore malformed ws message */
      }
    });
    ws.on("close", () => {
      clients.delete(ws);
      let changed = false;
      for (const [id, dev] of remoteDevices.entries()) {
        if (dev.ws === ws && removeRelayDevice(id, ws)) changed = true;
      }
      if (changed) {
        broadcast({ type: "remote_devices_updated", devices: listRemoteDevices() });
      }
    });
  });
});

server.listen(PORT, HOST, () => {
  console.log(`_bEtaMobiX Studio running at http://127.0.0.1:${PORT}`);
});

// Dedicated local QA Preview server for primary local candidate build
const previewApp = express();
previewApp.use((_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
});
if (CANDIDATE_DIST_DIR && fs.existsSync(CANDIDATE_DIST_DIR)) {
  previewApp.use(express.static(CANDIDATE_DIST_DIR));
  previewApp.get("*", (req, res) => {
    if (req.path.startsWith("/_vercel/") || req.path.startsWith("/assets/") || path.extname(req.path)) {
      return res.status(404).end();
    }
    res.sendFile(path.join(CANDIDATE_DIST_DIR, "index.html"));
  });
} else {
  previewApp.get("*", (_req, res) => {
    res.status(404).send("Candidate dist build not found. Run npm --prefix web run build in Umk_Commercial.");
  });
}
previewApp.listen(PREVIEW_PORT, HOST, () => {
  console.log(`_bEtaMobiX QA Candidate Preview running at http://127.0.0.1:${PREVIEW_PORT}`);
});
