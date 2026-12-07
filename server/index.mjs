import express from "express";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { WebSocketServer } from "ws";
import { UMK_COMMERCIAL_AUDIT } from "./auditData.mjs";
import {
  connectAdbIp,
  enableAdbTcpIp,
  getLanAddresses,
  launchUrlOnAdbDevice,
  reverseAdbPort,
  scanConnectedDevices,
} from "./deviceBridge.mjs";
import { renderRunReportHtml, renderRunReportMarkdown } from "./reportGenerator.mjs";
import { compileCustomTest } from "./customTestEngine.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const DATA_DIR = path.join(__dirname, "data");
const RUNS_FILE = path.join(DATA_DIR, "runs.json");
const CUSTOM_TESTS_FILE = path.join(DATA_DIR, "custom-tests.json");
const DIST_DIR = path.join(ROOT_DIR, "dist");
const CANDIDATE_DIST_DIR = path.join(UMK_COMMERCIAL_AUDIT.webPath, "dist");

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
  fs.writeFileSync(RUNS_FILE, JSON.stringify(runsList.slice(0, 30), null, 2), "utf-8");
}

function saveCustomTests(testsList) {
  fs.writeFileSync(CUSTOM_TESTS_FILE, JSON.stringify(testsList, null, 2), "utf-8");
}

const runs = loadJsonArray(RUNS_FILE);
const customTests = loadJsonArray(CUSTOM_TESTS_FILE);

const app = express();
app.use(express.json({ limit: "1mb" }));

// Security headers for Studio console
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  if (!req.path.startsWith("/api/emulator/proxy")) {
    res.setHeader("X-Frame-Options", "SAMEORIGIN");
  }
  next();
});

const ALLOWED_PROXY_HOSTS = new Set([
  "127.0.0.1",
  "localhost",
  "umk-commercial.vercel.app",
  "senatla-ops-uat.vercel.app",
  "nated-computelab.vercel.app",
  "sankofa-aplus-mastery.vercel.app",
]);

function isOriginAllowed(origin) {
  if (!origin) return true;
  try {
    const u = new URL(origin);
    const customOrigin = process.env.BETAMOBIX_PUBLIC_ORIGIN?.trim();
    if (customOrigin && origin === customOrigin) return true;
    if (u.hostname === "localhost" || u.hostname === "127.0.0.1") return true;
    if (/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(u.hostname)) return true;
    if (u.hostname.endsWith(".ts.net") || u.hostname.endsWith(".trycloudflare.com") || u.hostname.endsWith(".ngrok-free.app")) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

const server = http.createServer(app);
const wss = new WebSocketServer({ noServer: true });
const clients = new Set();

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

function broadcast(event) {
  const payload = JSON.stringify(event);
  for (const ws of clients) {
    if (ws.readyState === 1) {
      ws.send(payload);
    }
  }
}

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

const SUITE_SCRIPT_MAP = {
  unit: "test:unit",
  api: "test:api",
  routing: "test:routing",
  a11y: "test:a11y",
  security: "test:security",
  qa: "test:qa",
};

async function executeRun(run) {
  const webPath = UMK_COMMERCIAL_AUDIT.webPath;
  const pushLog = (line) => {
    run.logs.push(line);
    if (run.logs.length > 600) run.logs.shift();
    broadcast({ type: "run_log", runId: run.id, line });
  };

  pushLog(`[bEtaMobiX] Starting run ${run.id} (${run.deviceProfile} / ${run.targetMode})`);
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

app.get("/api/studio/info", (req, res) => {
  const lan = getLanAddresses();
  const primaryLan = lan[0]?.address || "127.0.0.1";
  const reqHost = (req.headers.host || `127.0.0.1:${PORT}`).split(":")[0];
  res.json({
    runtimeMode: "local-host",
    studioName: "_bEtaMobiX Studio",
    version: "1.2.0",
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
    stagedApps: UMK_COMMERCIAL_AUDIT.stagedApps,
  });
});

app.get("/api/custom-tests", (_req, res) => {
  res.json({ tests: customTests });
});

app.post("/api/custom-tests", (req, res) => {
  const { title = "", userText = "", answers = {} } = req.body || {};
  if (!String(userText || "").trim() && !String(title || "").trim()) {
    return res.status(400).json({ error: "Provide a test description or title." });
  }
  const id = `ct-${Date.now()}`;
  const compiled = compileCustomTest({ id, title, userText, answers });
  const record = {
    id,
    ...compiled,
    createdAt: new Date().toISOString(),
  };
  customTests.unshift(record);
  saveCustomTests(customTests);
  return res.status(201).json({ test: record });
});

app.delete("/api/custom-tests/:id", (req, res) => {
  const idx = customTests.findIndex((t) => t.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: "Custom test not found." });
  customTests.splice(idx, 1);
  saveCustomTests(customTests);
  return res.json({ deleted: true });
});

async function executeCustomRun(run, customTest) {
  const webPath = UMK_COMMERCIAL_AUDIT.webPath;
  const pushLog = (line) => {
    run.logs.push(line);
    if (run.logs.length > 600) run.logs.shift();
    broadcast({ type: "run_log", runId: run.id, line });
  };

  pushLog(`[bEtaMobiX] Starting Custom Test "${customTest.title}" (${run.id})`);
  broadcast({ type: "run_status", run });

  let anyFailed = false;

  if (customTest.executionMode !== "vitest_only") {
    const tempSpecName = `__betamobix_custom_${customTest.id}.cy.ts`;
    const tempSpecPath = path.join(webPath, "cypress", "e2e", tempSpecName);
    const targetUrl =
      customTest.targetEnvironment === "live"
        ? UMK_COMMERCIAL_AUDIT.liveUrl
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

app.post("/api/custom-tests/:id/run", (req, res) => {
  const customTest = customTests.find((t) => t.id === req.params.id);
  if (!customTest) return res.status(404).json({ error: "Custom test not found." });

  const run = {
    id: `run-${Date.now()}`,
    appId: "umk-commercial",
    suites: [
      ...(customTest.executionMode !== "vitest_only" ? ["custom-cypress"] : []),
      ...(customTest.mappedVitestSuites || []),
    ],
    deviceProfile: (customTest.deviceProfiles || ["android"]).join(", "),
    targetMode: "custom-prompt",
    targetUrl:
      customTest.targetEnvironment === "live"
        ? UMK_COMMERCIAL_AUDIT.liveUrl
        : `http://127.0.0.1:${PREVIEW_PORT}`,
    scenario: `Custom: ${customTest.title}`,
    triggeredFrom: req.headers.origin || req.ip,
    status: "RUNNING",
    startedAt: new Date().toISOString(),
    finishedAt: null,
    results: [],
    logs: [],
  };

  runs.unshift(run);
  saveRuns(runs);

  executeCustomRun(run, customTest).catch((err) => {
    run.status = "FAILED";
    run.logs.push(String(err));
    run.finishedAt = new Date().toISOString();
    saveRuns(runs);
    broadcast({ type: "run_complete", run });
  });

  return res.status(202).json({ run });
});

app.get("/api/audit/umk-commercial", (_req, res) => {
  res.json(UMK_COMMERCIAL_AUDIT);
});

app.get("/api/runs", (_req, res) => {
  res.json({ runs });
});

app.post("/api/runs/execute", (req, res) => {
  const {
    appId = "umk-commercial",
    suites = ["security", "a11y", "api", "routing", "qa"],
    deviceProfile = "android",
    targetMode = "emulated",
    targetUrl = UMK_COMMERCIAL_AUDIT.localPreviewUrl,
    deviceSerial = "",
    scenario = "Baseline Multi-Perspective Audit",
  } = req.body || {};

  const validSuites = (Array.isArray(suites) ? suites : []).filter(
    (s) => s === "e2e" || Boolean(SUITE_SCRIPT_MAP[s])
  );
  if (validSuites.length === 0) {
    return res.status(400).json({ error: "Select at least one valid test suite." });
  }

  const run = {
    id: `run-${Date.now()}`,
    appId,
    suites: validSuites,
    deviceProfile,
    targetMode,
    targetUrl,
    deviceSerial,
    scenario,
    triggeredFrom: req.headers.origin || req.ip,
    status: "RUNNING",
    startedAt: new Date().toISOString(),
    finishedAt: null,
    results: [],
    logs: [],
  };

  runs.unshift(run);
  saveRuns(runs);

  // Run asynchronously; stream progress via WebSocket
  executeRun(run).catch((err) => {
    run.status = "FAILED";
    run.logs.push(String(err));
    run.finishedAt = new Date().toISOString();
    saveRuns(runs);
    broadcast({ type: "run_complete", run });
  });

  return res.status(202).json({ run });
});

function sendRenderedReport(res, run, formatRaw) {
  const format = String(formatRaw || "html").toLowerCase();
  if (format === "json") {
    res.setHeader("Content-Disposition", `attachment; filename="${run.id}-audit.json"`);
    return res.json({ run, audit: UMK_COMMERCIAL_AUDIT });
  }
  if (format === "md" || format === "markdown") {
    res.setHeader("Content-Type", "text/markdown; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${run.id}-audit.md"`);
    return res.send(renderRunReportMarkdown(run, UMK_COMMERCIAL_AUDIT));
  }
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  return res.send(renderRunReportHtml(run, UMK_COMMERCIAL_AUDIT));
}

app.get("/api/runs/:id/report", (req, res) => {
  const run = runs.find((r) => r.id === req.params.id);
  if (!run) return res.status(404).json({ error: "Run not found" });
  return sendRenderedReport(res, run, req.query.format);
});

app.post("/api/reports/render", (req, res) => {
  const { run, format = "html" } = req.body || {};
  if (!run || typeof run !== "object" || !run.id) {
    return res.status(400).json({ error: "Provide a valid run object to render." });
  }
  return sendRenderedReport(res, run, format);
});

app.get("/api/devices/scan", async (_req, res) => {
  const status = await scanConnectedDevices();
  res.json(status);
});

app.post("/api/devices/adb/connect", async (req, res) => {
  try {
    const result = await connectAdbIp(req.body?.ip, req.body?.port);
    res.json(result);
  } catch (err) {
    res.status(400).json({ ok: false, stderr: String(err?.message || err) });
  }
});

app.post("/api/devices/adb/tcpip", async (req, res) => {
  const result = await enableAdbTcpIp(req.body?.serial, req.body?.port);
  res.json(result);
});

app.post("/api/devices/adb/reverse", async (req, res) => {
  const result = await reverseAdbPort(req.body?.serial, req.body?.remotePort || PORT, PORT);
  res.json(result);
});

app.post("/api/devices/adb/launch", async (req, res) => {
  try {
    const result = await launchUrlOnAdbDevice(req.body?.serial, req.body?.url || UMK_COMMERCIAL_AUDIT.liveUrl);
    res.json(result);
  } catch (err) {
    res.status(400).json({ ok: false, stderr: String(err?.message || err) });
  }
});

// Controlled QA Preview Proxy for allowlisted Sankofa PWAs so X-Frame-Options: DENY stays strict in production
app.get("/api/emulator/proxy", async (req, res) => {
  try {
    const target = new URL(String(req.query.url || ""));
    if (!["http:", "https:"].includes(target.protocol) || !ALLOWED_PROXY_HOSTS.has(target.hostname)) {
      return res.status(403).send("Target host is not in the _bEtaMobiX QA allowlist.");
    }
    const upstream = await fetch(target.toString());
    const contentType = upstream.headers.get("content-type") || "text/html; charset=utf-8";
    res.setHeader("Content-Type", contentType);
    if (contentType.includes("text/html")) {
      let html = await upstream.text();
      const faceParam = target.searchParams.get("face");
      const faceMap = {
        "1": "MUNICIPAL_PREPAID",
        "2": "MUSIC_PLAYER",
        "4": "ANDROID_LAUNCHER",
      };
      const resolvedFace = faceParam ? faceMap[faceParam.trim()] || "MUNICIPAL_PREPAID" : null;
      const bootstrapScript = `<script>
(function(){
  try {
    var face = ${JSON.stringify(resolvedFace)};
    if (face) {
      localStorage.setItem("pcalc_display_profile", face);
      localStorage.setItem("umkhuseli_active_disguise", face);
      if (face !== "MUNICIPAL_PREPAID") {
        localStorage.setItem("pcalc_briefing_seen", "true");
        localStorage.setItem("umkhuseli_safety_briefing_seen", "true");
        localStorage.setItem("pcalc_ios_install_dismissed", "true");
        localStorage.setItem("umkhuseli_ios_install_dismissed", "true");
      }
    }
  } catch (e) {}
})();
</script>`;
      html = html.replace("<head>", `<head><base href="${target.origin}/" />${bootstrapScript}`);
      return res.send(html);
    }
    const buf = Buffer.from(await upstream.arrayBuffer());
    return res.send(buf);
  } catch (err) {
    return res.status(502).send(`QA preview proxy unable to reach target: ${String(err?.message || err)}`);
  }
});

if (fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
  app.get("*", (req, res) => {
    if (path.extname(req.path)) return res.status(404).end();
    res.sendFile(path.join(DIST_DIR, "index.html"));
  });
}

server.listen(PORT, HOST, () => {
  console.log(`_bEtaMobiX Studio running at http://127.0.0.1:${PORT}`);
});

// Dedicated local QA Preview server for hardened candidate build (no X-Frame-Options block on QA preview port)
const previewApp = express();
previewApp.use((_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
});
if (fs.existsSync(CANDIDATE_DIST_DIR)) {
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
