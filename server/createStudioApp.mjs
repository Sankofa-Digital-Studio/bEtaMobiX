import express from "express";
import {
  DEFAULT_APP_ID,
  getAppById,
  listAppSummaries,
  resolveAppAuditPayload,
  resolveDefaultTargetUrl,
  validateTargetUrl,
} from "./appsRegistry.mjs";
import { renderRunReportHtml, renderRunReportMarkdown } from "./reportGenerator.mjs";
import { compileCustomTest } from "./customTestEngine.mjs";

const UMK_FACE_BOOTSTRAP_MAP = {
  "1": "MUNICIPAL_PREPAID",
  "2": "MUSIC_PLAYER",
  "4": "ANDROID_LAUNCHER",
};

function buildIsolatedStorageShim() {
  return `<script>
(function(){
  function createMemStorage() {
    var store = Object.create(null);
    return {
      getItem: function(k) { return Object.prototype.hasOwnProperty.call(store, String(k)) ? store[String(k)] : null; },
      setItem: function(k, v) { store[String(k)] = String(v); },
      removeItem: function(k) { delete store[String(k)]; },
      clear: function() { store = Object.create(null); },
      key: function(i) { var keys = Object.keys(store); return i >= 0 && i < keys.length ? keys[i] : null; },
      get length() { return Object.keys(store).length; }
    };
  }
  function ensureSafeStorage(name) {
    try {
      var s = window[name];
      if (!s) throw new Error("missing");
      var probeKey = "__betamobix_probe__";
      s.setItem(probeKey, "1");
      s.removeItem(probeKey);
    } catch (_err) {
      try {
        var mem = createMemStorage();
        Object.defineProperty(window, name, { value: mem, configurable: true, enumerable: true });
      } catch (_defErr) {}
    }
  }
  ensureSafeStorage("localStorage");
  ensureSafeStorage("sessionStorage");
  if (window.origin === "null" && window.history) {
    ["pushState", "replaceState"].forEach(function(fn) {
      var orig = window.history[fn];
      if (typeof orig === "function") {
        window.history[fn] = function() {
          try { return orig.apply(window.history, arguments); } catch (_histErr) {}
        };
      }
    });
  }
})();
</script>`;
}

function buildUmkFaceBootstrapScript(resolvedFace) {
  return `<script>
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
}

export async function safeFetchAllowlisted(rawUrl, runtimeMode, options = {}, maxRedirects = 3) {
  let currentUrl = String(rawUrl || "");
  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    const check = validateTargetUrl(currentUrl, runtimeMode);
    if (!check.ok) {
      const err = new Error(check.error);
      err.statusCode = check.status;
      throw err;
    }

    const res = await fetch(check.url.toString(), {
      ...options,
      redirect: "manual",
      signal: options.signal || AbortSignal.timeout(12000),
    });

    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get("location");
      if (!loc) return { response: res, finalUrl: check.url, matchedApp: check.app };
      currentUrl = new URL(loc, check.url).toString();
      continue;
    }

    return { response: res, finalUrl: check.url, matchedApp: check.app };
  }

  const err = new Error("Too many redirects while fetching target URL.");
  err.statusCode = 502;
  throw err;
}

function sanitizeFilenamePart(value) {
  return String(value || "report").replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 64) || "report";
}

function sendRenderedReport(res, run, formatRaw) {
  const appId = run.appId || DEFAULT_APP_ID;
  const audit = resolveAppAuditPayload(appId);
  if (!audit) {
    return res.status(404).json({ error: `Unknown appId "${appId}" on report render.` });
  }

  const safeId = sanitizeFilenamePart(run.id);
  const format = String(formatRaw || "html").toLowerCase();
  if (format === "json") {
    res.setHeader("Content-Disposition", `attachment; filename="${safeId}-audit.json"`);
    return res.json({ run, audit });
  }
  if (format === "md" || format === "markdown") {
    res.setHeader("Content-Type", "text/markdown; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${safeId}-audit.md"`);
    return res.send(renderRunReportMarkdown(run, audit));
  }
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  return res.send(renderRunReportHtml(run, audit));
}

/**
 * Shared Express application factory for both Vercel Serverless (api/index.mjs)
 * and Local Workstation + ADB (server/index.mjs).
 */
export function createStudioApp(adapter) {
  const app = express();
  app.use(express.json({ limit: "1mb" }));

  app.use((req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    if (!req.path.startsWith("/api/emulator/proxy")) {
      res.setHeader("X-Frame-Options", "SAMEORIGIN");
    }
    next();
  });

  app.get("/api/studio/info", (req, res) => {
    const info = adapter.getStudioInfo(req);
    const apps = listAppSummaries();
    res.json({
      ...info,
      apps,
      stagedApps: apps,
    });
  });

  app.get("/api/apps", (_req, res) => {
    res.json({ apps: listAppSummaries() });
  });

  app.get("/api/apps/:appId", (req, res) => {
    const appId = req.params.appId;
    const summary = listAppSummaries().find((a) => a.id === String(appId || "").trim().toLowerCase());
    const audit = resolveAppAuditPayload(appId);
    if (!summary || !audit) {
      return res.status(404).json({ error: `App "${appId}" not found in _bEtaMobiX registry.` });
    }
    return res.json({ app: summary, audit });
  });

  app.get("/api/audit/:appId", (req, res) => {
    const audit = resolveAppAuditPayload(req.params.appId);
    if (!audit) {
      return res.status(404).json({ error: `Audit profile "${req.params.appId}" not found.` });
    }
    return res.json(audit);
  });

  app.get("/api/custom-tests", (req, res) => {
    const filterAppId = String(req.query.appId || "").trim().toLowerCase();
    const all = adapter.getCustomTests();
    const filtered = filterAppId
      ? all.filter((t) => (t.appId || DEFAULT_APP_ID).toLowerCase() === filterAppId)
      : all;
    const payload = { tests: filtered };
    if (adapter.runtimeMode === "vercel-cloud") {
      payload.storageMode = "cloud-stateless";
    }
    res.json(payload);
  });

  app.post("/api/custom-tests", (req, res) => {
    const { appId = DEFAULT_APP_ID, title = "", userText = "", answers = {} } = req.body || {};
    const appProfile = getAppById(appId);
    if (!appProfile) {
      return res.status(404).json({ error: `Unknown appId "${appId}".` });
    }
    if (!String(userText || "").trim() && !String(title || "").trim()) {
      return res.status(400).json({ error: "Provide a test description or title." });
    }
    const id = `ct-${Date.now()}`;
    const compiled = compileCustomTest({ id, title, userText, answers });
    const record = {
      id,
      appId: appProfile.id,
      ...compiled,
      createdAt: new Date().toISOString(),
    };
    adapter.addCustomTest(record);
    return res.status(201).json({ test: record });
  });

  app.delete("/api/custom-tests/:id", (req, res) => {
    const deleted = adapter.deleteCustomTest(req.params.id);
    if (!deleted && adapter.runtimeMode !== "vercel-cloud") {
      return res.status(404).json({ error: "Custom test not found." });
    }
    return res.json({ deleted: true });
  });

  app.post("/api/custom-tests/:id/run", async (req, res) => {
    const customTest = adapter.getCustomTestById(req.params.id) || req.body?.customTest || null;
    if (!customTest) {
      return res.status(404).json({ error: "Custom test not found." });
    }

    const resolvedAppId = customTest.appId || req.body?.appId || DEFAULT_APP_ID;
    const appProfile = getAppById(resolvedAppId);
    if (!appProfile) {
      return res.status(404).json({ error: `Unknown appId "${resolvedAppId}".` });
    }

    const rawTargetUrl =
      req.body?.targetUrl ||
      (customTest.targetEnvironment === "live"
        ? appProfile.liveUrl
        : resolveDefaultTargetUrl(appProfile, adapter.runtimeMode));
    const urlCheck = validateTargetUrl(rawTargetUrl, adapter.runtimeMode);
    if (!urlCheck.ok) {
      return res.status(urlCheck.status).json({ error: urlCheck.error });
    }
    if (urlCheck.app && urlCheck.app.id !== appProfile.id) {
      return res.status(400).json({
        error: `Target URL host belongs to "${urlCheck.app.id}", not requested appId "${appProfile.id}".`,
      });
    }

    const run = {
      id: `run-${Date.now()}`,
      appId: appProfile.id,
      suites: [
        ...(customTest.executionMode !== "vitest_only"
          ? [adapter.runtimeMode === "vercel-cloud" ? "custom-cloud-probe" : "custom-cypress"]
          : []),
        ...(customTest.mappedVitestSuites || []),
      ],
      deviceProfile: (customTest.deviceProfiles || ["android"]).join(", "),
      targetMode: adapter.runtimeMode === "vercel-cloud" ? "cloud-probe" : "custom-prompt",
      targetUrl: urlCheck.url.toString(),
      scenario: `Custom: ${customTest.title}`,
      triggeredFrom:
        req.headers.origin ||
        (adapter.runtimeMode === "vercel-cloud" ? "Vercel Cloud Console" : req.ip),
      status: "RUNNING",
      startedAt: new Date().toISOString(),
      finishedAt: null,
      results: [],
      logs: [],
    };

    const result = await adapter.executeCustomTestRun(run, customTest, appProfile);
    return res.status(result.statusCode).json({ run: result.run });
  });

  app.get("/api/runs", (req, res) => {
    const filterAppId = String(req.query.appId || "").trim().toLowerCase();
    const all = adapter.getRuns();
    const filtered = filterAppId
      ? all.filter((r) => (r.appId || DEFAULT_APP_ID).toLowerCase() === filterAppId)
      : all;
    res.json({ runs: filtered });
  });

  app.post("/api/runs/execute", async (req, res) => {
    const {
      appId = DEFAULT_APP_ID,
      suites = ["security", "a11y", "api", "routing", "qa"],
      deviceProfile = "android",
      targetMode = "emulated",
      targetUrl,
      deviceSerial = "",
      scenario = "Multi-Perspective Baseline Audit",
    } = req.body || {};

    const appProfile = getAppById(appId);
    if (!appProfile) {
      return res.status(404).json({ error: `Unknown appId "${appId}".` });
    }

    const allowedSuites = new Set(appProfile.suites);
    const validSuites = (Array.isArray(suites) ? suites : []).filter((s) => allowedSuites.has(s));
    if (validSuites.length === 0) {
      return res.status(400).json({
        error: `Select at least one valid test suite for ${appProfile.name} (${appProfile.suites.join(", ")}).`,
      });
    }

    const resolvedTarget = targetUrl || resolveDefaultTargetUrl(appProfile, adapter.runtimeMode);
    const urlCheck = validateTargetUrl(resolvedTarget, adapter.runtimeMode);
    if (!urlCheck.ok) {
      return res.status(urlCheck.status).json({ error: urlCheck.error });
    }
    if (urlCheck.app && urlCheck.app.id !== appProfile.id) {
      return res.status(400).json({
        error: `Target URL host belongs to "${urlCheck.app.id}", not requested appId "${appProfile.id}".`,
      });
    }

    const run = {
      id: `run-${Date.now()}`,
      appId: appProfile.id,
      suites: validSuites,
      deviceProfile,
      targetMode:
        adapter.runtimeMode === "vercel-cloud" && targetMode === "emulated"
          ? "cloud-probe"
          : targetMode,
      targetUrl: urlCheck.url.toString(),
      deviceSerial,
      scenario,
      triggeredFrom:
        req.headers.origin ||
        (adapter.runtimeMode === "vercel-cloud" ? "Vercel Cloud Console" : req.ip),
      status: "RUNNING",
      startedAt: new Date().toISOString(),
      finishedAt: null,
      results: [],
      logs: [],
    };

    const result = await adapter.executeStandardRun(run, appProfile);
    return res.status(result.statusCode).json({ run: result.run });
  });

  app.get("/api/runs/:id/report", (req, res) => {
    const run = adapter.getRunById(req.params.id);
    if (!run) {
      return res.status(404).json({
        error: "Run not found in cache; use POST /api/reports/render.",
      });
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

  app.get("/api/devices/scan", async (_req, res) => {
    const status = await adapter.scanDevices();
    res.json(status);
  });

  app.post("/api/devices/adb/:action", async (req, res) => {
    if (!adapter.handleAdbAction) {
      return res.status(501).json({
        ok: false,
        stderr: "ADB USB/IP commands require local host runtime (`npm start`).",
      });
    }
    return adapter.handleAdbAction(req.params.action, req, res);
  });

  app.get("/api/emulator/proxy", async (req, res) => {
    try {
      const { response: upstream, finalUrl, matchedApp } = await safeFetchAllowlisted(
        req.query.url,
        adapter.runtimeMode
      );
      const contentType = upstream.headers.get("content-type") || "text/html; charset=utf-8";
      res.setHeader("Content-Type", contentType);

      if (contentType.includes("text/html")) {
        let html = await upstream.text();
        let injection = `<base href="${finalUrl.origin}/" />${buildIsolatedStorageShim()}`;

        if (matchedApp?.proxyBootstrap === "umk-faces") {
          const faceParam = finalUrl.searchParams.get("face");
          const resolvedFace = faceParam
            ? UMK_FACE_BOOTSTRAP_MAP[faceParam.trim()] || "MUNICIPAL_PREPAID"
            : null;
          injection += buildUmkFaceBootstrapScript(resolvedFace);
        }

        if (/<head\b[^>]*>/i.test(html)) {
          html = html.replace(/<head\b[^>]*>/i, (match) => `${match}${injection}`);
        } else {
          html = `${injection}${html}`;
        }
        return res.send(html);
      }

      const buf = Buffer.from(await upstream.arrayBuffer());
      return res.send(buf);
    } catch (err) {
      const status = err?.statusCode || 502;
      return res
        .status(status)
        .send(`QA preview proxy unable to reach target: ${String(err?.message || err)}`);
    }
  });

  return app;
}
