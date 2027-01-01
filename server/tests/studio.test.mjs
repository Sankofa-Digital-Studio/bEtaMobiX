import { resolve } from "node:path";
import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import {
  getAppById,
  listAppSummaries,
  resolveAppAuditPayload,
  validateTargetUrl,
} from "../appsRegistry.mjs";
import { getLogicBlocksForApp } from "../evidenceEngine.mjs";
import {
  renderRunReportCsv,
  renderRunReportHtml,
  renderRunReportJunitXml,
  renderRunReportMarkdown,
} from "../reportGenerator.mjs";
import { createStudioApp } from "../createStudioApp.mjs";

function makeSampleRun() {
  return {
    id: "run-test-123",
    appId: "umk-commercial",
    suites: ["security", "a11y"],
    deviceProfile: "android+ios",
    targetMode: "emulated",
    targetUrl: "http://127.0.0.1:4173/",
    scenario: "Verification Run",
    triggeredFrom: "Test Suite",
    status: "PASSED",
    startedAt: "2026-12-09T18:00:00.000Z",
    finishedAt: "2026-12-09T18:00:10.000Z",
    results: [
      { suite: "security", status: "PASSED", passed: 5, failed: 0, durationMs: 1200 },
      { suite: "a11y", status: "FAILED", passed: 4, failed: 1, durationMs: 3400 },
    ],
    evidenceGallery: [
      {
        id: "ios-face1-r30",
        blockId: "face1-r30",
        device: "ios",
        deviceLabel: "iPhone Safari (390×844)",
        name: "R30 Test",
        component: "PowerCalc",
        beforeDescription: "Before",
        afterDescription: "After",
        beforeUrl: null,
        afterUrl: null,
        verdict: "PASS",
        recommendation: "Looks good",
      },
    ],
    comments: [
      {
        id: "cmt-1",
        author: "QA Reviewer",
        actionType: "pause-note",
        step: "a11y",
        text: "Checked <button> focus & contrast",
        createdAt: "2026-12-09T18:00:05.000Z",
      },
    ],
    logs: ["Line 1", "Line 2"],
  };
}

test("appsRegistry stages all 9 Sankofa PWAs and enforces URL allowlist", () => {
  const summaries = listAppSummaries();
  const ids = summaries.map((a) => a.id);
  const stagedIds = new Set([
    "bridge5",
    "sankofa-aplus-mastery",
    "sankofa-water-pwa",
    "well-of-christ",
    "career-bud",
    "repo-pulse",
  ]);
  assert.deepEqual(ids, [
    "umk-commercial",
    "senatla-ops-qa",
    "sankofa-computelab",
    "bridge5",
    "sankofa-aplus-mastery",
    "sankofa-water-pwa",
    "well-of-christ",
    "career-bud",
    "repo-pulse",
  ]);
  for (const id of ids) {
    const app = getAppById(id);
    if (stagedIds.has(id)) {
      assert.equal(app.webPath, null);
      assert.equal(app.auditState, "STAGED");
      assert.equal(app.audit, null);
    } else if (id === "sankofa-computelab") {
      assert.equal(app.webPath, process.env.COMPUTELAB_ROOT?.trim() ? resolve(process.env.COMPUTELAB_ROOT.trim()) : null);
      assert.equal(resolveAppAuditPayload(id).webPath, null);
      assert.equal(resolveAppAuditPayload(id).repoPath, null);
    } else {
      assert.ok(app.webPath, `${id} should have a local webPath staged`);
      assert.equal(app.auditState, "AUDITED");
      assert.ok(getLogicBlocksForApp(id).length > 0, `${id} should have Test Mode logic blocks`);
    }
  }

  for (const id of ["sankofa-aplus-mastery", "sankofa-water-pwa", "well-of-christ", "career-bud"]) {
    assert.ok(getLogicBlocksForApp(id).length > 0, `${id} should have smoke Test Mode logic blocks`);
  }

  assert.equal(validateTargetUrl("https://umk-commercial.vercel.app/", "vercel-cloud").ok, true);
  assert.equal(validateTargetUrl("https://nqf-system-pilot.vercel.app/", "vercel-cloud").app?.id, "bridge5");
  assert.equal(validateTargetUrl("https://sankofa-aplus-mastery.vercel.app/", "vercel-cloud").app?.id, "sankofa-aplus-mastery");
  assert.equal(validateTargetUrl("https://sankofa-water-pwa-omega.vercel.app/", "vercel-cloud").app?.id, "sankofa-water-pwa");
  assert.equal(validateTargetUrl("https://well-of-christ.vercel.app/", "vercel-cloud").app?.id, "well-of-christ");
  assert.equal(validateTargetUrl("https://career-bud.vercel.app/", "vercel-cloud").app?.id, "career-bud");
  assert.equal(validateTargetUrl("https://evil.example.com/", "vercel-cloud").ok, false);
  assert.equal(validateTargetUrl("http://127.0.0.1:4173/", "local-host").ok, true);

  const computeLabAudit = resolveAppAuditPayload("sankofa-computelab");
  assert.equal(computeLabAudit?.auditState, "AUDITED");
  assert.equal(computeLabAudit?.summaryKpis?.length, 6);
  assert.equal(computeLabAudit?.personas?.length, 4);
  assert.equal(computeLabAudit?.growthMatrix?.length, 5);
  assert.equal(computeLabAudit?.uatMatrix?.length, 8);
});

test("reportGenerator renders Markdown, HTML, JUnit XML, and CSV with escaped comments", () => {
  const run = makeSampleRun();
  const audit = {
    appId: "umk-commercial",
    appName: "Umk-Commercial (PowerCalc SA)",
    version: "2.6.2",
    client: "Sankofa Digital",
    summaryKpis: [],
  };

  const md = renderRunReportMarkdown(run, audit);
  assert.match(md, /Interactive Reviewer Comments/);
  assert.match(md, /Checked <button> focus & contrast/);

  const html = renderRunReportHtml(run, audit);
  assert.match(html, /Checked &lt;button&gt; focus &amp; contrast/);

  const xml = renderRunReportJunitXml(run, audit);
  assert.match(xml, /<testsuites[^>]+tests="3" failures="1"/);
  assert.match(xml, /<testcase classname="umk-commercial" name="a11y"/);
  assert.match(xml, /Checked &lt;button&gt; focus &amp; contrast/);

  const csv = renderRunReportCsv(run, audit);
  assert.match(csv, /^recordType,runId,appId,/);
  assert.match(csv, /comment,run-test-123,umk-commercial,pause-note,a11y,QA Reviewer/);
});

test("createStudioApp exposes comment, pause/resume/abort, interactive cypress, and junit/csv endpoints", async () => {
  const run = makeSampleRun();
  const controlCalls = [];
  let launchedCypress = null;

  const app = createStudioApp({
    runtimeMode: "local-host",
    getStudioInfo: () => ({ runtimeMode: "local-host", port: 4170 }),
    getRuns: () => [run],
    getRunById: (id) => (id === run.id ? run : null),
    getCustomTests: () => [],
    addCustomTest: () => {},
    deleteCustomTest: () => false,
    getCustomTestById: () => null,
    executeStandardRun: async (requestedRun) => requestedRun.targetMode === "adb"
      ? { error: "Cypress is missing.", statusCode: 422 }
      : { run, statusCode: 202 },
    executeCustomTestRun: async () => ({ run, statusCode: 202 }),
    scanDevices: async () => ({ adb: { available: false, devices: [] }, ios: { available: false, devices: [] } }),
    controlRun: async (id, action) => {
      controlCalls.push({ id, action });
      return { ok: true, run };
    },
    launchInteractiveCypress: async (appProfile, targetUrl) => {
      launchedCypress = { appId: appProfile.id, targetUrl };
      return { ok: true, pid: 9999, message: "Launched" };
    },
  });

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    // Empty comment -> 400
    const badCmt = await fetch(`${base}/api/runs/${run.id}/comments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "   " }),
    });
    assert.equal(badCmt.status, 400);

    // Valid comment -> 201
    const okCmt = await fetch(`${base}/api/runs/${run.id}/comments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "Verified pause comment", step: "face1", actionType: "bug" }),
    });
    assert.equal(okCmt.status, 201);
    const cmtJson = await okCmt.json();
    assert.equal(cmtJson.comment.text, "Verified pause comment");

    // Pause / Resume / Abort
    for (const action of ["pause", "resume", "abort"]) {
      const r = await fetch(`${base}/api/runs/${run.id}/${action}`, { method: "POST" });
      assert.equal(r.status, 200);
    }
    assert.deepEqual(
      controlCalls.map((c) => c.action),
      ["pause", "resume", "abort"]
    );

    const postJson = (route, payload) => fetch(base + route, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const target = { appId: "senatla-ops-qa", suites: ["routing"], targetMode: "cloud-probe" };
    const manifest = "https://senatla-ops-uat.vercel.app/manifest.webmanifest?download=1";
    const cloudImages = await postJson("/api/runs/execute", {...target, testMode:true});
    assert.equal(cloudImages.status,422);
    assert.match((await cloudImages.json()).error,/local Studio/);
    const wrongPreview = await postJson("/api/runs/execute", {
      appId:"sankofa-computelab", targetUrl:"https://nated-compu-lab.vercel.app/", testMode:true, suites:[],
    });
    assert.equal(wrongPreview.status,422);
    const manifestRun = await postJson("/api/runs/execute", { ...target, targetUrl: manifest });
    assert.equal(manifestRun.status, 422);
    assert.match((await manifestRun.json()).error, /Choose a web page/);
    const manifestCypress = await postJson("/api/cypress/interactive", { ...target, targetUrl: manifest });
    assert.equal(manifestCypress.status, 422);
    assert.equal(launchedCypress, null);
    const blockedAdb = await postJson("/api/runs/execute", { ...target, targetMode: "adb" });
    assert.equal(blockedAdb.status, 422);
    assert.deepEqual(await blockedAdb.json(), { error: "Cypress is missing." });

    // Interactive Cypress launch
    const cyRes = await fetch(`${base}/api/cypress/interactive`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ appId: "umk-commercial", targetUrl: "http://127.0.0.1:4173/" }),
    });
    assert.equal(cyRes.status, 200);
    assert.deepEqual(launchedCypress, {
      appId: "umk-commercial",
      targetUrl: "http://127.0.0.1:4173/",
    });

    // JUnit XML & CSV reports
    const junitRes = await fetch(`${base}/api/runs/${run.id}/report?format=junit`);
    assert.equal(junitRes.status, 200);
    assert.match(junitRes.headers.get("content-type"), /xml/);
    const junitBody = await junitRes.text();
    assert.match(junitBody, /Verified pause comment/);

    const csvRes = await fetch(`${base}/api/runs/${run.id}/report?format=csv`);
    assert.equal(csvRes.status, 200);
    assert.match(csvRes.headers.get("content-type"), /csv/);
    const csvBody = await csvRes.text();
    assert.match(csvBody, /Verified pause comment/);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
