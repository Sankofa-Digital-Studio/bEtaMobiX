import test from "node:test";
import assert from "node:assert/strict";
import {
  APPS_REGISTRY,
  findAppByHostname,
  getAllowedCloudHosts,
  getAllowedProxyHosts,
  getAppById,
  listAppSummaries,
  resolveAppAuditPayload,
  resolveDefaultTargetUrl,
  validateTargetUrl,
} from "../appsRegistry.mjs";
import { compileCustomTest } from "../customTestEngine.mjs";
import { buildEvidenceCaptureCypressSpec, getLogicBlocksForApp } from "../evidenceEngine.mjs";
import {
  renderRunReportCsv,
  renderRunReportHtml,
  renderRunReportJunitXml,
  renderRunReportMarkdown,
} from "../reportGenerator.mjs";

const AUDITED_IDS = ["umk-commercial", "senatla-ops-qa", "sankofa-computelab"];
const STAGED_IDS = ["bridge5", "sankofa-aplus-mastery", "sankofa-water-pwa", "well-of-christ", "career-bud", "repo-pulse"];

test("all audited apps maintain consistent metadata, KPI bounds, personas, and unique UAT IDs", () => {
  const audited = APPS_REGISTRY.filter((app) => app.auditState === "AUDITED");
  assert.deepEqual(audited.map((a) => a.id), AUDITED_IDS);

  for (const app of audited) {
    const payload = resolveAppAuditPayload(app.id);
    assert.ok(payload, `${app.id} payload should resolve`);
    assert.equal(payload.appId, app.id);
    assert.equal(payload.auditState, "AUDITED");
    assert.equal(payload.liveUrl, app.liveUrl);
    assert.equal(payload.repoPath, app.repoPath, `${app.id} repoPath must match registry`);
    assert.equal(payload.webPath, app.webPath, `${app.id} webPath must match registry`);
    assert.equal(payload.branch, app.branch, `${app.id} branch must match registry`);

    assert.equal(payload.summaryKpis.length, 6, `${app.id} should have 6 KPIs`);
    for (const kpi of payload.summaryKpis) {
      assert.ok(kpi.id && kpi.label && kpi.evidence, `${app.id} KPI fields must be populated`);
      assert.ok(kpi.before >= 0 && kpi.before <= 100, `${app.id} KPI before score out of range`);
      assert.ok(kpi.after >= 0 && kpi.after <= 100, `${app.id} KPI after score out of range`);
      assert.ok(kpi.after >= kpi.before, `${app.id} KPI ${kpi.id} after score should not regress below before`);
    }

    assert.equal(payload.personas.length, 4, `${app.id} should have 4 personas`);
    for (const persona of payload.personas) {
      assert.ok(persona.beforeScore >= 0 && persona.beforeScore <= 100);
      assert.ok(persona.afterScore >= 0 && persona.afterScore <= 100);
      assert.ok(Array.isArray(persona.resolution) && persona.resolution.length > 0);
    }

    assert.equal(payload.growthMatrix.length, 5, `${app.id} should have 5 growth pillars`);
    assert.ok(payload.uatMatrix.length > 0, `${app.id} should have UAT checks`);

    const uatIds = payload.uatMatrix.map((item) => item.id);
    assert.equal(new Set(uatIds).size, uatIds.length, `${app.id} UAT IDs must be unique`);
  }
});

test("senatla-ops-qa qa-coverage KPI matches its 23 UAT checks (BR01-BR15 + 8 SOPS)", () => {
  const payload = resolveAppAuditPayload("senatla-ops-qa");
  assert.equal(payload.uatMatrix.length, 23);
  const qaKpi = payload.summaryKpis.find((kpi) => kpi.id === "qa-coverage");
  assert.ok(qaKpi);
  assert.match(qaKpi.evidence, /23 cross-device UAT acceptance criteria/);
  const sopsIds = payload.uatMatrix.filter((item) => item.id.startsWith("SOPS-"));
  assert.equal(sopsIds.length, 8);
});

test("all 6 unaudited/staged apps return safe STAGED payloads and full stagedApps list", () => {
  const staged = APPS_REGISTRY.filter((app) => app.auditState === "STAGED");
  assert.deepEqual(staged.map((a) => a.id), STAGED_IDS);

  const expectedTotal = listAppSummaries().length;
  assert.equal(expectedTotal, 9);

  for (const id of STAGED_IDS) {
    const payload = resolveAppAuditPayload(id);
    assert.ok(payload, `${id} should resolve`);
    assert.equal(payload.appId, id);
    assert.equal(payload.auditState, "STAGED");
    assert.deepEqual(payload.summaryKpis, []);
    assert.deepEqual(payload.personas, []);
    assert.deepEqual(payload.growthMatrix, []);
    assert.deepEqual(payload.uatMatrix, []);
    assert.equal(payload.stagedApps.length, expectedTotal);
    assert.equal(payload.capabilities.multiFaceDisguise, false);
    assert.equal(payload.capabilities.stealthManifestCheck, false);
    assert.ok(payload.routes.length > 0, `${id} should declare at least one route`);
  }
});

test("unknown app lookups return null and host allowlists match registry URLs", () => {
  assert.equal(getAppById("does-not-exist"), null);
  assert.equal(getAppById(""), null);
  assert.equal(resolveAppAuditPayload("does-not-exist"), null);
  assert.equal(resolveDefaultTargetUrl(null), null);

  assert.equal(findAppByHostname("SANKOFA-APLUS-MASTERY.VERCEL.APP")?.id, "sankofa-aplus-mastery");
  assert.equal(findAppByHostname("sankofa-water-pwa-omega.vercel.app")?.id, "sankofa-water-pwa");
  assert.equal(findAppByHostname("well-of-christ.vercel.app")?.id, "well-of-christ");
  assert.equal(findAppByHostname("career-bud.vercel.app")?.id, "career-bud");
  assert.equal(findAppByHostname("unknown.example.com"), null);

  const cloudHosts = getAllowedCloudHosts();
  assert.ok(cloudHosts.has("sankofa-aplus-mastery.vercel.app"));
  assert.ok(cloudHosts.has("sankofa-water-pwa-omega.vercel.app"));
  assert.ok(cloudHosts.has("well-of-christ.vercel.app"));
  assert.ok(cloudHosts.has("career-bud.vercel.app"));
  assert.equal(cloudHosts.has("127.0.0.1"), false);

  const localHosts = getAllowedProxyHosts("local-host");
  assert.ok(localHosts.has("127.0.0.1"));
  assert.ok(localHosts.has("localhost"));

  const umk = getAppById("umk-commercial");
  assert.equal(resolveDefaultTargetUrl(umk, "local-host"), "http://127.0.0.1:4173/");
  assert.equal(resolveDefaultTargetUrl(umk, "vercel-cloud"), "https://umk-commercial.vercel.app/");

  const water = getAppById("sankofa-water-pwa");
  assert.equal(resolveDefaultTargetUrl(water, "local-host"), "https://sankofa-water-pwa-omega.vercel.app/");
});

test("validateTargetUrl rejects empty, malformed, credentialed, insecure, custom-port, and unlisted URLs", () => {
  assert.equal(validateTargetUrl("", "vercel-cloud").status, 400);
  assert.equal(validateTargetUrl("not a url", "vercel-cloud").status, 400);
  assert.equal(validateTargetUrl("https://user:pass@sankofa-water-pwa-omega.vercel.app/", "vercel-cloud").status, 403);
  assert.equal(validateTargetUrl("http://well-of-christ.vercel.app/", "vercel-cloud").status, 403);
  assert.equal(validateTargetUrl("https://sankofa-aplus-mastery.vercel.app:8443/", "vercel-cloud").status, 403);
  assert.equal(validateTargetUrl("file:///etc/passwd", "local-host").status, 403);
  assert.equal(validateTargetUrl("javascript:alert(1)", "local-host").status, 403);
  assert.equal(validateTargetUrl("https://evil.example.org/", "local-host").status, 403);
  assert.equal(validateTargetUrl("http://localhost:4170/", "local-host").ok, true);
});

test("compileCustomTest deterministically maps suites and escapes special characters", () => {
  const compiled = compileCustomTest({
    id: "ct-1",
    title: "Stealth check with `backticks` & $var",
    userText: "Verify R30 and panic scrub on mobile",
    answers: {
      targetFace: "ALL_ACTIVE",
      deviceProfiles: ["android", "ios"],
      coldStartStealth: true,
      onboardingIsolation: true,
      a11yGate: true,
      offlineLoadshedding: true,
      forensicStorageGate: true,
      executionMode: "e2e_and_vitest",
    },
  });

  assert.deepEqual(
    [...compiled.mappedVitestSuites].sort(),
    ["a11y", "qa", "routing", "security"]
  );
  assert.match(compiled.scopePrompt, /PowerCalc SA \(\?face=1\)/);
  assert.match(compiled.scopePrompt, /Well of Christ · Kingsmen Player \(\?face=2\)/);
  assert.match(compiled.scopePrompt, /App Launcher \(\?face=4\)/);
  assert.match(compiled.cypressCode, /cy\.viewport\(360, 800\);/);
  assert.match(compiled.cypressCode, /cy\.viewport\(390, 844\);/);
  assert.match(compiled.cypressCode, /\\`backticks\\`/);
  assert.match(compiled.cypressCode, /\\\$var/);

  const e2eOnly = compileCustomTest({
    id: "ct-2",
    title: "E2E only",
    userText: "Quick smoke",
    answers: {
      targetFace: "MUNICIPAL_PREPAID",
      deviceProfiles: ["desktop"],
      executionMode: "e2e_only",
    },
  });
  assert.deepEqual(e2eOnly.mappedVitestSuites, []);
});

test("reportGenerator handles unaudited/staged apps with empty KPIs and quotes CSV fields", () => {
  const stagedAudit = resolveAppAuditPayload("sankofa-water-pwa");
  const run = {
    id: "run-staged-1",
    appId: "sankofa-water-pwa",
    suites: ["security", "routing"],
    deviceProfile: "android",
    targetMode: "cloud-probe",
    targetUrl: "https://sankofa-water-pwa-omega.vercel.app/",
    scenario: "Baseline Probe",
    triggeredFrom: "Unit Test",
    status: "PASSED",
    startedAt: "2026-12-25T02:00:00.000Z",
    finishedAt: "2026-12-25T02:00:04.000Z",
    results: [
      { suite: "security", status: "PASSED", passed: 3, failed: 0, durationMs: 500 },
    ],
    evidenceGallery: [],
    comments: [
      {
        id: "c1",
        author: "Lead, QA",
        actionType: "note",
        step: "home",
        text: 'Observed "OK" <tag> & status',
        createdAt: "2026-12-25T02:00:02.000Z",
      },
    ],
    logs: ["Probe completed"],
  };

  const md = renderRunReportMarkdown(run, stagedAudit);
  assert.match(md, /Sankofa Water PWA/);
  assert.match(md, /staged/);

  const html = renderRunReportHtml(run, stagedAudit);
  assert.match(html, /&lt;tag&gt; &amp; status/);

  const xml = renderRunReportJunitXml(run, stagedAudit);
  assert.match(xml, /classname="sankofa-water-pwa"/);
  assert.match(xml, /&lt;tag&gt; &amp; status/);

  const csv = renderRunReportCsv(run, stagedAudit);
  assert.match(csv, /"Lead, QA"/);
  assert.match(csv, /"Observed ""OK"" <tag> & status"/);
});

test("evidenceEngine generates valid Cypress specs for audited and newly staged unaudited apps", () => {
  for (const appId of [...AUDITED_IDS, "sankofa-aplus-mastery", "sankofa-water-pwa", "well-of-christ"]) {
    const blocks = getLogicBlocksForApp(appId);
    assert.ok(blocks.length > 0, `${appId} must have logic blocks`);
    const spec = buildEvidenceCaptureCypressSpec({ runId: `run-${appId}`, appId, blocks });
    assert.match(spec, /describe\(/);
    assert.match(spec, /cy\.visit\(/);
    assert.match(spec, /360/);
    assert.match(spec, /390/);
  }
});
