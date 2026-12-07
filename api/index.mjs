import express from "express";
import { UMK_COMMERCIAL_AUDIT } from "../server/auditData.mjs";
import { renderRunReportHtml, renderRunReportMarkdown } from "../server/reportGenerator.mjs";
import { compileCustomTest } from "../server/customTestEngine.mjs";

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

const ALLOWED_CLOUD_HOSTS = new Set([
  "umk-commercial.vercel.app",
  "senatla-ops-uat.vercel.app",
  "nated-computelab.vercel.app",
  "sankofa-aplus-mastery.vercel.app",
]);

const FORBIDDEN_MANIFEST_TOKENS = [
  "covert_sos",
  "distress_hotline",
  "umkhuseli",
  "gbv",
  "panic_button",
];

// Ephemeral in-memory store for warm serverless invocations; client mirrors state to localStorage.
const memoryRuns = [];
const memoryCustomTests = [];

function storeRun(run) {
  const idx = memoryRuns.findIndex((r) => r.id === run.id);
  if (idx !== -1) {
    memoryRuns[idx] = run;
  } else {
    memoryRuns.unshift(run);
    if (memoryRuns.length > 30) memoryRuns.length = 30;
  }
}

function getRequestOrigin(req) {
  const rawProto = String(req.headers["x-forwarded-proto"] || "https");
  const proto = rawProto.split(",")[0].trim() || "https";
  const rawHost = String(req.headers["x-forwarded-host"] || req.headers.host || "betamobix.vercel.app");
  const host = rawHost.split(",")[0].trim() || "betamobix.vercel.app";
  return `${proto}://${host}`;
}

function resolveAllowlistedTarget(rawUrl, logs) {
  const fallback = UMK_COMMERCIAL_AUDIT.liveUrl;
  try {
    const parsed = new URL(String(rawUrl || fallback));
    if (parsed.protocol === "https:" && ALLOWED_CLOUD_HOSTS.has(parsed.hostname)) {
      return parsed;
    }
    logs.push(
      `[bEtaMobiX Cloud] Target "${rawUrl}" is local or non-allowlisted; probing live target ${fallback}`
    );
  } catch {
    logs.push(`[bEtaMobiX Cloud] Invalid target URL "${rawUrl}"; probing live target ${fallback}`);
  }
  return new URL(fallback);
}

async function fetchTimed(url, timeoutMs = 15000) {
  const started = Date.now();
  const res = await fetch(url, {
    redirect: "follow",
    signal: AbortSignal.timeout(timeoutMs),
    headers: {
      "User-Agent": "_bEtaMobiX-Cloud-Probe/1.2",
      Accept: "text/html,application/manifest+json,application/json;q=0.9,*/*;q=0.8",
    },
  });
  const text = await res.text();
  return {
    status: res.status,
    ok: res.ok,
    headers: res.headers,
    text,
    durationMs: Date.now() - started,
  };
}

async function runCloudVerificationProbe(run, customTest = null) {
  const logs = run.logs;
  const target = resolveAllowlistedTarget(run.targetUrl, logs);
  run.targetUrl = target.toString();

  logs.push(
    `[bEtaMobiX Cloud] Starting live verification probe ${run.id} (${run.deviceProfile} / ${run.targetMode})`
  );
  logs.push(`[bEtaMobiX Cloud] Probing ${target.toString()} ...`);

  let anyFailed = false;
  let homeRes = null;

  // 1. Live homepage HTML check (warms TLS connection to target.origin)
  try {
    homeRes = await fetchTimed(target.toString(), 15000);
    const hasTitle = /<title[^>]*>[^<]+<\/title>/i.test(homeRes.text);
    const hasViewport = /<meta[^>]+name=["']viewport["']/i.test(homeRes.text);
    const ok = homeRes.ok && hasTitle && hasViewport;
    if (!ok) anyFailed = true;
    logs.push(
      `[bEtaMobiX Cloud] HTML & Viewport probe: HTTP ${homeRes.status} (${homeRes.durationMs}ms) · title=${hasTitle} · viewport=${hasViewport}`
    );
  } catch (err) {
    anyFailed = true;
    logs.push(`[bEtaMobiX Cloud] HTML probe failed: ${String(err?.message || err)}`);
  }

  // 2. Security headers check
  let headersPassed = 0;
  let headersFailed = 0;
  const headerStart = Date.now();
  if (homeRes) {
    const checks = [
      ["x-content-type-options", /nosniff/i],
      ["x-frame-options", /deny|sameorigin/i],
      ["referrer-policy", /no-referrer|strict-origin/i],
      ["strict-transport-security|content-security-policy", /.+/],
    ];
    for (const [name, pattern] of checks) {
      const value =
        name.includes("|")
          ? homeRes.headers.get("strict-transport-security") ||
            homeRes.headers.get("content-security-policy") ||
            ""
          : homeRes.headers.get(name) || "";
      if (pattern.test(value)) {
        headersPassed += 1;
      } else {
        headersFailed += 1;
      }
    }
    if (headersFailed > 0 && headersPassed === 0) anyFailed = true;
    logs.push(
      `[bEtaMobiX Cloud] Edge security headers: ${headersPassed}/${checks.length} verified (${headersFailed} missing/relaxed)`
    );
  } else {
    headersFailed = 4;
  }
  const headerDuration = Date.now() - headerStart;

  // 3 & 4. Run PWA Manifest + 3-Face Routing probes in parallel to stay well under Vercel timeouts
  const parallelStart = Date.now();
  const targetFaces = customTest?.faces?.length
    ? customTest.faces.map((f) => (f === "MUSIC_PLAYER" ? "2" : f === "ANDROID_LAUNCHER" ? "4" : "1"))
    : ["1", "2", "4"];

  const manifestCandidates = ["/manifest.webmanifest", "/manifest.json"];
  const [manifestResults, faceResults] = await Promise.all([
    Promise.all(
      manifestCandidates.map(async (manifestPath) => {
        try {
          const mRes = await fetchTimed(`${target.origin}${manifestPath}`, 12000);
          return { manifestPath, mRes, err: null };
        } catch (err) {
          return { manifestPath, mRes: null, err: String(err?.message || err) };
        }
      })
    ),
    Promise.all(
      targetFaces.map(async (faceId) => {
        try {
          const fRes = await fetchTimed(`${target.origin}/?face=${faceId}`, 12000);
          return { faceId, fRes, err: null };
        } catch (err) {
          return { faceId, fRes: null, err: String(err?.message || err) };
        }
      })
    ),
  ]);

  let manifestOk = false;
  let manifestLeaks = [];
  for (const { manifestPath, mRes } of manifestResults) {
    if (mRes?.ok) {
      try {
        const parsed = JSON.parse(mRes.text);
        const rawLower = JSON.stringify(parsed).toLowerCase();
        manifestLeaks = FORBIDDEN_MANIFEST_TOKENS.filter((tok) => rawLower.includes(tok));
        manifestOk = manifestLeaks.length === 0 && Boolean(parsed.name || parsed.short_name);
        logs.push(
          `[bEtaMobiX Cloud] Manifest ${manifestPath}: HTTP ${mRes.status} · name="${parsed.short_name || parsed.name}" · forbiddenTokens=${manifestLeaks.length}`
        );
        break;
      } catch {
        /* try next manifest path */
      }
    }
  }
  if (!manifestOk) {
    anyFailed = true;
    const errNotes = manifestResults
      .map((r) => `${r.manifestPath}: ${r.mRes ? `HTTP ${r.mRes.status}` : r.err}`)
      .join("; ");
    logs.push(
      `[bEtaMobiX Cloud] Manifest check failed (${errNotes}; leakedTokens=${manifestLeaks.join(",") || "none"})`
    );
  }
  const manifestDuration = Date.now() - parallelStart;

  let facesPassed = 0;
  let facesFailed = 0;
  for (const { faceId, fRes, err } of faceResults) {
    if (fRes?.ok) {
      facesPassed += 1;
      logs.push(`[bEtaMobiX Cloud] Face route /?face=${faceId}: HTTP ${fRes.status} (${fRes.durationMs}ms)`);
    } else {
      facesFailed += 1;
      logs.push(
        `[bEtaMobiX Cloud] Face route /?face=${faceId} error: ${fRes ? `HTTP ${fRes.status}` : err}`
      );
    }
  }
  if (facesFailed > 0) anyFailed = true;
  const routeDuration = Date.now() - parallelStart;

  // Map requested suites cleanly
  const suiteResultMap = {
    security: {
      suite: "security (cloud headers & stealth)",
      status: manifestLeaks.length === 0 && headersPassed > 0 ? "PASSED" : "FAILED",
      passed: headersPassed + (manifestLeaks.length === 0 ? 1 : 0),
      failed: headersFailed + manifestLeaks.length,
      durationMs: headerDuration + manifestDuration,
    },
    a11y: {
      suite: "a11y (viewport & document meta)",
      status: homeRes?.ok && /<meta[^>]+name=["']viewport["']/i.test(homeRes.text) ? "PASSED" : "FAILED",
      passed: homeRes?.ok ? 2 : 0,
      failed: homeRes?.ok ? 0 : 2,
      durationMs: homeRes?.durationMs ?? 0,
    },
    api: {
      suite: "api (live edge & csp probe)",
      status: homeRes?.ok ? "PASSED" : "FAILED",
      passed: homeRes?.ok ? 1 + headersPassed : 0,
      failed: homeRes?.ok ? 0 : 1,
      durationMs: (homeRes?.durationMs ?? 0) + headerDuration,
    },
    routing: {
      suite: "routing (3-face bootstrap routes)",
      status: facesFailed === 0 ? "PASSED" : "FAILED",
      passed: facesPassed,
      failed: facesFailed,
      durationMs: routeDuration,
    },
    qa: {
      suite: "qa (pwa manifest & installability)",
      status: manifestOk ? "PASSED" : "FAILED",
      passed: manifestOk ? 1 : 0,
      failed: manifestOk ? 0 : 1,
      durationMs: manifestDuration,
    },
    unit: {
      suite: "unit (cloud summary baseline)",
      status: homeRes?.ok && manifestOk ? "PASSED" : "FAILED",
      passed: homeRes?.ok && manifestOk ? 4 : 0,
      failed: homeRes?.ok && manifestOk ? 0 : 1,
      durationMs: (homeRes?.durationMs ?? 0) + manifestDuration,
    },
    e2e: {
      suite: "e2e (cloud multi-face HTTP smoke)",
      status: homeRes?.ok && facesFailed === 0 ? "PASSED" : "FAILED",
      passed: (homeRes?.ok ? 1 : 0) + facesPassed,
      failed: (homeRes?.ok ? 0 : 1) + facesFailed,
      durationMs: (homeRes?.durationMs ?? 0) + routeDuration,
    },
  };

  if (customTest) {
    const passedCount = (homeRes?.ok ? 1 : 0) + facesPassed + (manifestOk ? 1 : 0);
    const failedCount = (homeRes?.ok ? 0 : 1) + facesFailed + (manifestOk ? 0 : 1);
    run.results.push({
      suite: `custom: ${customTest.slug} (cloud live probe)`,
      status: failedCount === 0 ? "PASSED" : "FAILED",
      passed: passedCount,
      failed: failedCount,
      durationMs: (homeRes?.durationMs ?? 0) + routeDuration + manifestDuration,
    });
    for (const s of customTest.mappedVitestSuites || []) {
      if (suiteResultMap[s]) run.results.push(suiteResultMap[s]);
    }
  } else {
    for (const s of run.suites) {
      if (suiteResultMap[s]) run.results.push(suiteResultMap[s]);
    }
  }

  run.status = anyFailed ? "FAILED" : "PASSED";
  run.finishedAt = new Date().toISOString();
  logs.push(
    `[bEtaMobiX Cloud] Completed ${run.id} with status ${run.status}. (For full headless Cypress & local Vitest/ADB, run npm start locally.)`
  );
  storeRun(run);
  return run;
}

app.get("/api/studio/info", (req, res) => {
  const origin = getRequestOrigin(req);
  res.json({
    runtimeMode: "vercel-cloud",
    studioName: "_bEtaMobiX Studio (Cloud)",
    version: "1.2.0",
    port: 443,
    previewPort: 443,
    localUrl: origin,
    localDistPreviewUrl: UMK_COMMERCIAL_AUDIT.liveUrl,
    lanUrls: [origin],
    primaryShareUrl: origin,
    remoteExposureCommands: {
      cloudflareTunnel: "cloudflared tunnel --url http://127.0.0.1:4170",
      tailscaleFunnel: "tailscale funnel 4170",
      ngrok: "ngrok http 4170",
    },
    stagedApps: UMK_COMMERCIAL_AUDIT.stagedApps,
  });
});

app.get("/api/audit/umk-commercial", (_req, res) => {
  res.json(UMK_COMMERCIAL_AUDIT);
});

app.get("/api/custom-tests", (_req, res) => {
  res.json({ tests: memoryCustomTests, storageMode: "cloud-stateless" });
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
  memoryCustomTests.unshift(record);
  if (memoryCustomTests.length > 50) memoryCustomTests.length = 50;
  return res.status(201).json({ test: record });
});

app.delete("/api/custom-tests/:id", (req, res) => {
  const idx = memoryCustomTests.findIndex((t) => t.id === req.params.id);
  if (idx !== -1) memoryCustomTests.splice(idx, 1);
  return res.json({ deleted: true });
});

app.post("/api/custom-tests/:id/run", async (req, res) => {
  const customTest =
    memoryCustomTests.find((t) => t.id === req.params.id) || req.body?.customTest || null;
  if (!customTest) {
    return res.status(404).json({ error: "Custom test not found in serverless session; include customTest payload." });
  }

  const run = {
    id: `run-${Date.now()}`,
    appId: "umk-commercial",
    suites: [
      ...(customTest.executionMode !== "vitest_only" ? ["custom-cloud-probe"] : []),
      ...(customTest.mappedVitestSuites || []),
    ],
    deviceProfile: (customTest.deviceProfiles || ["android"]).join(", "),
    targetMode: "cloud-probe",
    targetUrl: UMK_COMMERCIAL_AUDIT.liveUrl,
    scenario: `Custom: ${customTest.title}`,
    triggeredFrom: req.headers.origin || "Vercel Cloud Console",
    status: "RUNNING",
    startedAt: new Date().toISOString(),
    finishedAt: null,
    results: [],
    logs: [],
  };

  await runCloudVerificationProbe(run, customTest);
  return res.status(200).json({ run });
});

app.get("/api/runs", (_req, res) => {
  res.json({ runs: memoryRuns });
});

app.post("/api/runs/execute", async (req, res) => {
  const {
    appId = "umk-commercial",
    suites = ["security", "a11y", "api", "routing", "qa"],
    deviceProfile = "android",
    targetMode = "cloud-probe",
    targetUrl = UMK_COMMERCIAL_AUDIT.liveUrl,
    deviceSerial = "",
    scenario = "Cloud Live Multi-Perspective Probe",
  } = req.body || {};

  const validSuites = (Array.isArray(suites) ? suites : []).filter((s) =>
    ["security", "a11y", "api", "routing", "qa", "unit", "e2e"].includes(s)
  );
  if (validSuites.length === 0) {
    return res.status(400).json({ error: "Select at least one valid test suite." });
  }

  const run = {
    id: `run-${Date.now()}`,
    appId,
    suites: validSuites,
    deviceProfile,
    targetMode: targetMode === "emulated" ? "cloud-probe" : targetMode,
    targetUrl,
    deviceSerial,
    scenario,
    triggeredFrom: req.headers.origin || "Vercel Cloud Console",
    status: "RUNNING",
    startedAt: new Date().toISOString(),
    finishedAt: null,
    results: [],
    logs: [],
  };

  await runCloudVerificationProbe(run, null);
  return res.status(200).json({ run });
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
  const run = memoryRuns.find((r) => r.id === req.params.id);
  if (!run) {
    return res.status(404).json({ error: "Run not found in ephemeral cache; use POST /api/reports/render." });
  }
  return sendRenderedReport(res, run, req.query.format);
});

app.post("/api/reports/render", (req, res) => {
  const { run, format = "html" } = req.body || {};
  if (!run || typeof run !== "object" || !run.id) {
    return res.status(400).json({ error: "Provide a valid run object to render." });
  }
  return sendRenderedReport(res, run, format);
});

app.get("/api/devices/scan", (_req, res) => {
  res.json({
    adb: {
      available: false,
      binary: "Local Host Bridge Required (npm start)",
      devices: [],
    },
    ios: {
      available: false,
      tool: null,
      devices: [],
      safariInspectorGuide:
        "Cloud mode active: scan the Studio QR code on your iPhone/iPad to test live in mobile Safari, or run `npm start` on a workstation connected to your USB/Wi-Fi device for full ADB & Web Inspector bridging.",
    },
  });
});

app.post("/api/devices/adb/:action", (_req, res) => {
  return res.status(501).json({
    ok: false,
    stderr: "ADB USB/IP commands require local host runtime (`npm start`).",
  });
});

// Controlled QA Preview Proxy for allowlisted Sankofa HTTPS deployments (blocks localhost/private IPs to prevent SSRF)
app.get("/api/emulator/proxy", async (req, res) => {
  try {
    const target = new URL(String(req.query.url || ""));
    if (target.protocol !== "https:" || !ALLOWED_CLOUD_HOSTS.has(target.hostname)) {
      return res.status(403).send("Target host is not in the _bEtaMobiX cloud QA allowlist.");
    }
    const upstream = await fetch(target.toString(), {
      signal: AbortSignal.timeout(10000),
    });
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
      if (/<head>/i.test(html)) {
        html = html.replace(/<head>/i, `<head><base href="${target.origin}/" />${bootstrapScript}`);
      } else {
        html = `<base href="${target.origin}/" />${bootstrapScript}${html}`;
      }
      return res.send(html);
    }
    const buf = Buffer.from(await upstream.arrayBuffer());
    return res.send(buf);
  } catch (err) {
    return res.status(502).send(`QA preview proxy unable to reach target: ${String(err?.message || err)}`);
  }
});

export default app;
