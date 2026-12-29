import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { registerBrowserRelay } from "../browserRelay.mjs";

const origin = "https://studio.example";
const admission = "test-only";
async function start(t, overrides = {}) {
  const app = express();
  app.use(express.json());
  let now = Date.now();
  registerBrowserRelay(app, {
    now: () => now,
    settings: { BETAMOBIX_BROWSER_ORIGIN: origin, BETAMOBIX_BROWSER_MEMORY: "1",
      BETAMOBIX_BROWSER_ADMISSION: admission, ...overrides },
  });
  const server = app.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await new Promise(resolve => server.once("listening", resolve));
  const url = "http://127.0.0.1:" + server.address().port + "/api/browser-relay";
  async function send(operation, data, status = 200, site = origin) {
    const res = await fetch(url, { method: "POST", headers: { origin: site, "content-type": "application/json" },
      body: JSON.stringify({ operation, ...data }) });
    assert.equal(res.status, status, operation);
    assert.equal(res.headers.get("cache-control"), "no-store");
    return res.json();
  }
  return { send, advance: ms => now += ms };
}

test("wireless test needs admission, a single-use invitation and approval on each launch", async t => {
  const { send, advance } = await start(t);
  await send("create", { admission }, 403, "https://wrong.example");
  await send("create", {}, 403);
  const { id, invite, operator } = await send("create", { admission }, 201);
  const desk = { id, secret: operator };
  const request = { ...desk, appId: "sankofa-computelab", action: "launch" };
  await send("request", request, 403);
  const invitation = { id, secret: invite, appId: request.appId };
  await send("pair", { ...invitation, appId: "bridge5" }, 409);
  const { owner } = await send("pair", invitation);
  const phone = { id, secret: owner };
  await send("pair", invitation, 403);
  await send("poll", invitation, 403);
  await send("request", { ...request, ...phone }, 403);
  await send("request", { ...request, appId: "bridge5" }, 400);
  await send("request", { ...request, action: "capture" }, 400);
  await send("request", { ...request, url: "https://wrong.example" }, 400);
  await send("request", { ...request, appId: "unknown" }, 400);
  await send("request", request);
  await send("request", request, 409);
  const { command } = await send("poll", phone);
  assert.equal(command.url, "https://nated-compu-lab.vercel.app/");
  await send("claim", { ...desk, commandId: command.id, approve: true }, 403);
  await send("finish", { ...phone, commandId: command.id, ok: true }, 409);
  await send("claim", { ...phone, commandId: command.id, approve: false });
  assert.equal((await send("poll", desk)).command.state, "declined");
  await send("request", request);
  advance(181000);
  assert.equal((await send("poll", phone)).command.state, "expired");
  for (const ok of [true, false]) {
    await send("request", request);
    const commandId = (await send("poll", phone)).command.id;
    await send("claim", { ...phone, commandId, approve: true });
    await send("claim", { ...phone, commandId, approve: true }, 409);
    await send("finish", { ...phone, commandId, ok: true }, 409);
    await send("opened", { ...desk, commandId }, 403);
    await send("opened", { ...phone, commandId });
    assert.equal((await send("poll", desk)).command.linkTapped, true);
    await send("finish", { ...desk, commandId, ok }, 403);
    await send("finish", { ...phone, commandId, ok });
    assert.equal((await send("poll", desk)).command.ok, ok);
  }
  await send("revoke", phone);
  await send("poll", desk, 410);
  await send("poll", phone, 410);
});

test("sessions expire after thirty minutes and Vercel cannot use process-local memory", async t => {
  const { send, advance } = await start(t);
  const { id, operator } = await send("create", { admission }, 201);
  advance(600000);
  await send("poll", { id, secret: operator });
  advance(1200000);
  await send("poll", { id, secret: operator }, 410);
  const hosted = await start(t, { VERCEL: "1" });
  await hosted.send("create", { admission }, 503);
});

test("RC6 pins its web preview and requires consent before reporting",async t=>{
  const {send}=await start(t);
  const appId="repo-pulse";
  const {id,operator,invite}=await send("create",{admission,appId},201);
  const owner={id,secret:(await send("pair",{id,secret:invite,appId})).owner};
  const desk={id,secret:operator,appId,action:"launch"};
  await send("request",{...desk,url:"https://example.invalid"},400);
  await send("request",desk);
  const {command}=await send("poll",owner);
  assert.equal(command.url,"https://sankofa-repo-pulse-pf0vp1qp1-ohhttooexcivs-projects.vercel.app/");
  const reply={...owner,commandId:command.id};
  await send("opened",reply,409);
  await send("claim",{...reply,approve:true});
  await send("finish",{...reply,ok:true},409);
  await send("opened",reply);
  await send("finish",{...reply,ok:true});
  assert.equal((await send("poll",desk)).command.ok,true);
  await send("revoke",owner);
  await send("poll",desk,410);
});
