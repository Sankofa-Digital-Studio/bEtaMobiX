import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import app from "../../api/index.mjs";
import { studioVersion } from "../studioVersion.mjs";

test("cloud Studio reports the package version over loopback", async t => {
  const server = app.listen(0, "127.0.0.1");
  t.after(() => new Promise(resolve => server.close(resolve)));
  await once(server, "listening");
  const url = "http://127.0.0.1:" + server.address().port + "/api/studio/info";
  const res = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(5000) });
  assert.equal(res.status, 200);
  const info = await res.json();
  assert.equal(info.runtimeMode, "vercel-cloud");
  assert.equal(info.version, studioVersion);
  assert.ok(Array.isArray(info.apps));
  assert.deepEqual(info.stagedApps, info.apps);
});
