import express from "express";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { WebSocketServer } from "ws";
import { DEFAULT_APP_ID, getAppById, listAppSummaries, validateTargetUrl } from "./appsRegistry.mjs";
import { createStudioApp } from "./createStudioApp.mjs";
import {
  connectAdbIp,
  enableAdbTcpIp,
  getLanAddresses,
  launchUrlOnAdbDevice,
  reverseAdbPort,
  scanConnectedDevices,
} from "./deviceBridge.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const DATA_DIR = path.join(__dirname, "data");
const RUNS_FILE = path.join(DATA_DIR, "runs.json");
const CUSTOM_TESTS_FILE = path.join(DATA_DIR, "custom-tests.json");
const DIST_DIR = path.join(ROOT_DIR, "dist");
const DEFAULT_APP = getAppById(DEFAULT_APP_ID);
const CANDIDATE_DIST_DIR = DEFAULT_APP?.webPath ? path.join(DEFAULT_APP.webPath, "dist") : "";

const PORT = Number(process.env.PORT || 4170);
const PREVIEW_PORT = Number(process.env.PREVIEW_PORT || 4174);
const HOST = process.env.HOST || "0.0.0.0";

fs.mkdirSync(DATA_DIR, { recursive: true });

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
      shell: process.platform === "win32",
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
    child.on("close", (code) => {
      resolve({
        exitCode: code ?? 1,
        durationMs: Date.now() - started,
        output: fullOutput,
      });
    });
  });
}

const clients = new Set();
function broadcast(event) {
  const payload = JSON.stringify(event);
  for (const ws of clients) {
    if (ws.readyState === 1) {
      ws.send(payload);
    }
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
  pushLog(`[bEtaMobiX] Starting run ${run.id} for ${appProfile.name} (${run.deviceProfile} / ${run.targetMode})`);
  broadcast({ type: "run_status", run });

  let anyFailed = false;

  for (const suite of run.suites) {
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

      const cyArgs = ["cypress", "run", "--config", `baseUrl=${run.targetUrl}`];
      const res = await spawnAsync("npx", cyArgs, webPath, pushLog);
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
  run.finishedAt = new Date().toISOString();
  saveRuns(runs);
  pushLog(`[bEtaMobiX] Completed run ${run.id} with status ${run.status}`);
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
  pushLog(`[bEtaMobiX] Starting Custom Test "${customTest.title}" (${run.id})`);
  broadcast({ type: "run_status", run });

  let anyFailed = false;

  if (customTest.executionMode !== "vitest_only") {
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
        "npx",
        ["cypress", "run", "--spec", `cypress/e2e/${tempSpecName}`, "--config", `baseUrl=${targetUrl}`],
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

  for (const suite of customTest.mappedVitestSuites || []) {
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
  run.finishedAt = new Date().toISOString();
  saveRuns(runs);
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
    runs.unshift(run);
    saveRuns(runs);
    executeRun(run, appProfile).catch((err) => {
      run.status = "FAILED";
      run.logs.push(String(err));
      run.finishedAt = new Date().toISOString();
      saveRuns(runs);
      broadcast({ type: "run_complete", run });
    });
    return { run, statusCode: 202 };
  },
  async executeCustomTestRun(run, customTest, appProfile) {
    if (customTest.targetEnvironment !== "live" && appProfile.localPreviewUrl) {
      run.targetUrl = `http://127.0.0.1:${PREVIEW_PORT}`;
    }
    runs.unshift(run);
    saveRuns(runs);
    executeCustomRun(run, customTest, appProfile).catch((err) => {
      run.status = "FAILED";
      run.logs.push(String(err));
      run.finishedAt = new Date().toISOString();
      saveRuns(runs);
      broadcast({ type: "run_complete", run });
    });
    return { run, statusCode: 202 };
  },
  scanDevices: () => scanConnectedDevices(),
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
    ws.on("close", () => clients.delete(ws));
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
