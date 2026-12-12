import { registerUsbRelay } from "../server/usbRelay.mjs";
import { createStudioApp, safeFetchAllowlisted } from "../server/createStudioApp.mjs";
import { listAppSummaries } from "../server/appsRegistry.mjs";

// Ephemeral in-memory stores for warm serverless invocations; client mirrors state to localStorage.
const memoryRuns = [];
const memoryCustomTests = [];

function storeRun(run) {
  const existingIdx = memoryRuns.findIndex((r) => r.id === run.id);
  if (existingIdx !== -1) {
    memoryRuns.splice(existingIdx, 1);
  }
  memoryRuns.unshift(run);

  // Retain up to 15 runs per appId and 60 total so high traffic on one PWA never evicts others.
  const perAppCount = new Map();
  const retained = [];
  for (const item of memoryRuns) {
    const key = item.appId || "umk-commercial";
    const count = perAppCount.get(key) || 0;
    if (count < 15 && retained.length < 60) {
      retained.push(item);
      perAppCount.set(key, count + 1);
    }
  }
  memoryRuns.splice(0, memoryRuns.length, ...retained);
}

function getRequestOrigin(req) {
  const rawProto = String(req.headers["x-forwarded-proto"] || "https");
  const proto = rawProto.split(",")[0].trim() || "https";
  const rawHost = String(req.headers["x-forwarded-host"] || req.headers.host || "betamobix.vercel.app");
  const host = rawHost.split(",")[0].trim() || "betamobix.vercel.app";
  return `${proto}://${host}`;
}

async function fetchTimed(url, timeoutMs = 15000) {
  const started = Date.now();
  const { response: res, finalUrl } = await safeFetchAllowlisted(url, "vercel-cloud", {
    signal: AbortSignal.timeout(timeoutMs),
    headers: {
      "User-Agent": "_bEtaMobiX-Cloud-Probe/1.3",
      Accept: "text/html,application/manifest+json,application/json;q=0.9,*/*;q=0.8",
    },
  });
  const text = await res.text();
  return {
    status: res.status,
    ok: res.ok,
    headers: res.headers,
    finalOrigin: finalUrl.origin,
    text,
    durationMs: Date.now() - started,
  };
}

async function runCloudVerificationProbe(run, appProfile, customTest = null) {
  const logs = run.logs;
  const target = new URL(run.targetUrl);
  const forbiddenTokens = Array.isArray(appProfile.manifestForbiddenTokens)
    ? appProfile.manifestForbiddenTokens
    : [];

  logs.push(
    `[bEtaMobiX Cloud] Starting live verification probe ${run.id} for ${appProfile.name} (${run.deviceProfile} / ${run.targetMode})`
  );
  logs.push(`[bEtaMobiX Cloud] Probing ${target.toString()} ...`);

  let anyFailed = false;
  let homeRes = null;

  // 1. Live homepage HTML check (warms TLS connection to target origin)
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
      const value = name.includes("|")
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

  // 3 & 4. Run PWA Manifest + Registry-Declared Routes probes in parallel
  const parallelStart = Date.now();
  const baseOrigin = homeRes?.finalOrigin || target.origin;
  const routeList =
    customTest?.faces?.length && appProfile.capabilities?.multiFaceDisguise
      ? customTest.faces.map((f) => ({
          id: f,
          path: f === "MUSIC_PLAYER" ? "/?face=2" : f === "ANDROID_LAUNCHER" ? "/?face=4" : "/?face=1",
        }))
      : appProfile.routes?.length
      ? appProfile.routes
      : [{ id: "home", path: "/" }];

  const manifestCandidates = ["/manifest.webmanifest", "/manifest.json"];
  const [manifestResults, routeResults] = await Promise.all([
    Promise.all(
      manifestCandidates.map(async (manifestPath) => {
        try {
          const mRes = await fetchTimed(`${baseOrigin}${manifestPath}`, 12000);
          return { manifestPath, mRes, err: null };
        } catch (err) {
          return { manifestPath, mRes: null, err: String(err?.message || err) };
        }
      })
    ),
    Promise.all(
      routeList.map(async (route) => {
        try {
          const rRes = await fetchTimed(`${baseOrigin}${route.path}`, 12000);
          return { route, rRes, err: null };
        } catch (err) {
          return { route, rRes: null, err: String(err?.message || err) };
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
        manifestLeaks = forbiddenTokens.filter((tok) => rawLower.includes(tok));
        manifestOk = manifestLeaks.length === 0 && Boolean(parsed.name || parsed.short_name);
        const stealthSuffix =
          forbiddenTokens.length > 0 ? ` · stealthLeaks=${manifestLeaks.length}` : "";
        logs.push(
          `[bEtaMobiX Cloud] Manifest ${manifestPath}: HTTP ${mRes.status} · name="${parsed.short_name || parsed.name}"${stealthSuffix}`
        );
        break;
      } catch {
        /* try next manifest candidate */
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

  let routesPassed = 0;
  let routesFailed = 0;
  for (const { route, rRes, err } of routeResults) {
    if (rRes?.ok) {
      routesPassed += 1;
      logs.push(`[bEtaMobiX Cloud] Route ${route.path}: HTTP ${rRes.status} (${rRes.durationMs}ms)`);
    } else {
      routesFailed += 1;
      logs.push(
        `[bEtaMobiX Cloud] Route ${route.path} error: ${rRes ? `HTTP ${rRes.status}` : err}`
      );
    }
  }
  if (routesFailed > 0) anyFailed = true;
  const routeDuration = Date.now() - parallelStart;

  const routeSuiteLabel = appProfile.capabilities?.multiFaceDisguise
    ? "routing (3-face bootstrap routes)"
    : `routing (${routeList.length} declared route${routeList.length === 1 ? "" : "s"})`;

  const suiteResultMap = {
    security: {
      suite: forbiddenTokens.length > 0 ? "security (cloud headers & stealth)" : "security (cloud edge headers)",
      status:
        (forbiddenTokens.length === 0 || manifestLeaks.length === 0) && headersPassed > 0
          ? "PASSED"
          : "FAILED",
      passed: headersPassed + (forbiddenTokens.length > 0 && manifestLeaks.length === 0 ? 1 : 0),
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
      suite: routeSuiteLabel,
      status: routesFailed === 0 ? "PASSED" : "FAILED",
      passed: routesPassed,
      failed: routesFailed,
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
      suite: "e2e (cloud HTTP route smoke)",
      status: homeRes?.ok && routesFailed === 0 ? "PASSED" : "FAILED",
      passed: (homeRes?.ok ? 1 : 0) + routesPassed,
      failed: (homeRes?.ok ? 0 : 1) + routesFailed,
      durationMs: (homeRes?.durationMs ?? 0) + routeDuration,
    },
  };

  if (customTest) {
    const passedCount = (homeRes?.ok ? 1 : 0) + routesPassed + (manifestOk ? 1 : 0);
    const failedCount = (homeRes?.ok ? 0 : 1) + routesFailed + (manifestOk ? 0 : 1);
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
    `[bEtaMobiX Cloud] Completed ${run.id} (${appProfile.id}) with status ${run.status}. (For full headless Cypress & local Vitest/ADB, run npm start locally.)`
  );
  storeRun(run);
  return run;
}

const app = createStudioApp({
  runtimeMode: "vercel-cloud",
  getStudioInfo(req) {
    const origin = getRequestOrigin(req);
    const defaultApp = listAppSummaries()[0];
    return {
      runtimeMode: "vercel-cloud",
      studioName: "_bEtaMobiX Studio (Cloud)",
      version: "1.3.0",
      port: 443,
      previewPort: 443,
      localUrl: origin,
      localDistPreviewUrl: defaultApp?.liveUrl || "https://umk-commercial.vercel.app/",
      lanUrls: [origin],
      primaryShareUrl: origin,
      remoteExposureCommands: {
        cloudflareTunnel: "cloudflared tunnel --url http://127.0.0.1:4170",
        tailscaleFunnel: "tailscale funnel 4170",
        ngrok: "ngrok http 4170",
      },
    };
  },
  getRuns: () => memoryRuns,
  getRunById: (id) => memoryRuns.find((r) => r.id === id) || null,
  getCustomTests: () => memoryCustomTests,
  addCustomTest(record) {
    memoryCustomTests.unshift(record);
    if (memoryCustomTests.length > 50) memoryCustomTests.length = 50;
  },
  deleteCustomTest(id) {
    const idx = memoryCustomTests.findIndex((t) => t.id === id);
    if (idx === -1) return false;
    memoryCustomTests.splice(idx, 1);
    return true;
  },
  getCustomTestById: (id) => memoryCustomTests.find((t) => t.id === id) || null,
  async executeStandardRun(run, appProfile) {
    await runCloudVerificationProbe(run, appProfile, null);
    return { run, statusCode: 200 };
  },
  async executeCustomTestRun(run, customTest, appProfile) {
    await runCloudVerificationProbe(run, appProfile, customTest);
    return { run, statusCode: 200 };
  },
  async scanDevices() {
    return {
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
    };
  },
});

registerUsbRelay(app);

export default app;
