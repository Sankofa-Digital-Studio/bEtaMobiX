import assert from "node:assert/strict";
import { test } from "node:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { PNG } from "pngjs";
import { collectTestModeEvidence, getLogicBlocksForApp, DEVICE_PROFILES_DUAL, completeEvidence, buildEvidenceCaptureCypressSpec } from "../evidenceEngine.mjs";

const appId = "sankofa-computelab";
const blocks = getLogicBlocksForApp(appId);
const device = DEVICE_PROFILES_DUAL[0];
const file = stage => device.id + "__" + blocks[0].id + "__" + stage + ".png";
function image(colour, width = device.width, compression = 1) {
  const png = new PNG({ width, height: device.height });
  png.data.fill(colour);
  return PNG.sync.write(png, { deflateLevel: compression });
}
const before = image(64), after = image(255);
function fixture(t) {
  const webPath = fs.mkdtempSync(path.join(os.tmpdir(), "studio-proof-"));
  t.after(() => fs.rmSync(webPath, { recursive: true, force: true }));
  function pair(runId = "current", final = after, spec = "spec") {
    const dir = path.join(webPath, "cypress", "screenshots", spec, runId);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, file("before")), before);
    if (final) fs.writeFileSync(path.join(dir, file("after")), final);
  }
  function collect(cypressPassed) {
    return collectTestModeEvidence({ webPath, evidenceStoreDir: path.join(webPath, "store"),
      runId: "current", appId, cypressPassed, cypressOutput: "runner disconnected" });
  }
  return { pair, collect };
}
test("a valid pair only proves its own viewport and block", t => {
  const { pair, collect } = fixture(t);
  pair();
  const gallery = collect(true);
  assert.equal(gallery.length, blocks.length * DEVICE_PROFILES_DUAL.length);
  assert.equal(gallery[0].verdict, "PASS");
  assert.ok(gallery.slice(1).every(item => item.verdict === "FAIL"));
  assert.match(gallery[0].deviceLabel, /viewport/i);
});
test("missing capture cannot borrow another run's image", t => {
  const { pair, collect } = fixture(t);
  pair("previous");
  pair("current", null);
  const [result] = collect(true);
  assert.equal(result.verdict, "FAIL");
  assert.equal(result.afterUrl, null);
});
test("ambiguous captures are rejected", t => {
  const { pair, collect } = fixture(t);
  pair();
  pair("current", after, "duplicate");
  assert.equal(collect(true)[0].verdict, "FAIL");
});
test("failed or missing runner outcome cannot pass even with both images", t => {
  const { pair, collect } = fixture(t);
  pair();
  for (const outcome of [false, undefined]) assert.equal(collect(outcome)[0].verdict, "FAIL");
});
test("missing, corrupt and wrong-size screenshots fail", t => {
  const { pair, collect } = fixture(t);
  for (const invalid of [null, Buffer.alloc(0), after.subarray(0, 80), image(255, 100)]) {
    pair("current", invalid);
    assert.equal(collect(true)[0].verdict, "FAIL", "invalid bytes: " + (invalid?.length ?? "missing"));
  }
});
test("truncation, a missing end, damaged end CRC and trailing data invalidate a capture", t => {
  const { pair, collect } = fixture(t);
  const damaged = Buffer.from(after);
  damaged[damaged.length - 1] ^= 1;
  for (const [reason, candidate] of [
    ["partial image", after.subarray(0, Math.floor(after.length / 2))],
    ["missing IEND", after.subarray(0, -12)],
    ["partial IEND", after.subarray(0, -1)],
    ["bad end checksum", damaged],
    ["trailing byte", Buffer.concat([after, Buffer.alloc(1)])],
    ["truncated with end marker", Buffer.concat([after.subarray(0, 80), after.subarray(-12)])],
  ]) {
    pair("current", candidate);
    const [result] = collect(true);
    assert.equal(result.verdict, "FAIL", reason);
    assert.equal(result.afterUrl, null, reason);
  }
});
test("compression changes cannot prove a visual transition", t => {
  const { pair, collect } = fixture(t);
  for (const same of [before, image(64, device.width, 9)]) {
    pair("current", same);
    assert.equal(collect(true)[0].verdict, "FALSE_POSITIVE");
  }
});
test("both simulated sizes exercise the disclosure, quiz reload and memo boundary", () => {
  const spec = buildEvidenceCaptureCypressSpec({ runId: "sample", appId, blocks });
  assert.doesNotThrow(() => new Function(spec));
  for (const device of DEVICE_PROFILES_DUAL) assert.ok(spec.includes("cy.viewport(" + device.width + ", " + device.height + ")"));
  for (const marker of ["scrollWidth", "Course coverage", "Start timed quiz", "cy.reload()", ".memo"]) {
    assert.ok(spec.split(marker).length - 1 >= DEVICE_PROFILES_DUAL.length, marker);
  }
});
test("empty, missing and duplicated checks hold the run", () => {
  const all = DEVICE_PROFILES_DUAL.flatMap(device => blocks.map(block =>
    ({ id: device.id + "-" + block.id, verdict: "PASS" })));
  assert.equal(completeEvidence(all, blocks), true);
  assert.equal(completeEvidence([], []), false);
  assert.equal(completeEvidence(all.slice(1), blocks), false);
  assert.equal(completeEvidence([all[1], ...all.slice(1)], blocks), false);
});

test("Studio runs in an empty per-run project even with identical clocks and IDs", async t => {
  const { runStudioEvidence } = await import("../studioEvidence.mjs");
  const store = fs.mkdtempSync(path.join(os.tmpdir(),"studio-output-"));
  t.after(()=>fs.rmSync(store,{recursive:true,force:true}));
  const workspaces = new Set();
  const run = () => runStudioEvidence({runId:"frozen", appId, blocks,
    targetUrl:"https://sample.invalid/#practice", evidenceStoreDir:store,
    execute:async (_node, args, cwd) => {
      assert.match(args[0],/cypress[/\\]bin[/\\]cypress$/);
      assert.ok(!workspaces.has(cwd));
      workspaces.add(cwd);
      assert.ok(fs.existsSync(path.join(cwd,"cypress/e2e/evidence.cy.js")));
      assert.equal(fs.existsSync(path.join(cwd,"cypress/screenshots")),false);
      return {exitCode:0};
    },
  });
  for(const outcome of await Promise.all([run(),run()])) {
    assert.ok(outcome.gallery.every(item=>item.verdict==="FAIL"));
  }
  assert.equal(workspaces.size,2);
  for(const cwd of workspaces) assert.equal(fs.existsSync(cwd),false);
});

test("cloud HTTP probes cannot pass an unexecuted gallery", async () => {
  const { runCloudVerificationProbe } = await import("../liveVerificationProbe.mjs");
  const run = {logs:[],suites:["test-mode-evidence"],results:[]};
  await runCloudVerificationProbe(run,{});
  assert.equal(run.status,"FAILED");
  assert.equal(run.results[0].failed,1);
});
