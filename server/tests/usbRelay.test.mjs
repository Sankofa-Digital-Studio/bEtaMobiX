import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { randomBytes } from "node:crypto";
import { registerUsbRelay } from "../usbRelay.mjs";

test("relay requires admission, pairs once, gates capture on consent and revokes outstanding access", async () => {
  const settings = {
    BETAMOBIX_USB_ORIGIN: "https://studio.example",
    BETAMOBIX_USB_ADMISSION: "test-admission",
    KV_REST_API_URL: "https://redis.example",
    KV_REST_API_TOKEN: "test-storage-key",
  };
  const store = new Map();
  let time = Date.now();
  const fakeStore = async (_url, request) => {
    const [op, key, ...args] = JSON.parse(request.body);
    let result;
    if (op === "GET") result = store.get(key) ?? null;
    if (op === "INCR") {
      result = (store.get(key) || 0) + 1;
      store.set(key, result);
    }
    if (op === "EXPIRE") result = 1;
    if (op === "SET") { store.set(key, args[0]); result = "OK"; }
    if (op === "EVAL") {
      const [, id, before, after] = args;
      result = Number(store.get(id) === before);
      if (result) after ? store.set(id, after) : store.delete(id);
    }
    return Response.json({ result });
  };
  async function startRelay() {
    const app = express();
    app.use(express.json());
    registerUsbRelay(app, { settings, fetch: fakeStore, now: () => time });
    const server = app.listen(0, "127.0.0.1");
    await new Promise((resolve, reject) => {
      server.once("listening", resolve);
      server.once("error", reject);
    });
    return server;
  }
  const ownerServer = await startRelay();
  const operatorServer = await startRelay();
  async function post(operation, data, origin = settings.BETAMOBIX_USB_ORIGIN, server = ownerServer) {
    const response = await fetch("http://127.0.0.1:" + server.address().port + "/api/usb-relay", {
      method: "POST",
      headers: { origin, "content-type": "application/json" },
      body: JSON.stringify({ operation, ...data }),
    });
    return [response.status, await response.json()];
  }
  const fromOperator = (operation, data) =>
    post(operation, data, settings.BETAMOBIX_USB_ORIGIN, operatorServer);
  try {
    assert.equal((await post("create", { admission: "wrong" }))[0], 403);
    assert.equal((await post("create", { admission: settings.BETAMOBIX_USB_ADMISSION }, "https://other.example"))[0], 403);
    const [created, { id, owner, invite }] = await post("create", { admission: settings.BETAMOBIX_USB_ADMISSION });
    assert.equal(created, 201);
    const handset = { id, secret: owner };
    const operatorSecret = randomBytes(32).toString("hex");
    const operator = { id, secret: operatorSecret };
    const outsider = { id, secret: randomBytes(32).toString("hex") };
    assert.equal((await post("poll", outsider))[0], 403);
    assert.equal((await fromOperator("pair", { id, secret: invite, operator: operatorSecret }))[0], 200);
    assert.equal((await post("pair", { id, secret: invite, operator: outsider.secret }))[0], 403);
    assert.equal((await fromOperator("request", { ...operator, action: "launch", appId: "bad-app" }))[0], 400);
    assert.equal((await fromOperator("request", { ...operator, action: "launch", appId: "umk-commercial" }))[0], 200);
    const launch = (await post("poll", handset))[1].command;
    assert.match(launch.url, /^https:/);
    const commandId = launch.id;
    assert.equal((await post("claim", { ...operator, commandId, approve: true }))[0], 403);
    assert.equal((await post("finish", { ...handset, commandId, ok: true }))[0], 409);
    assert.equal((await post("claim", { ...handset, commandId, approve: true }))[0], 200);
    assert.equal((await post("finish", { ...handset, commandId, ok: true }))[0], 200);
    assert.equal((await fromOperator("poll", operator))[1].command.ok, true);
    assert.equal((await fromOperator("request", { ...operator, action: "capture" }))[0], 200);
    const captureId = (await post("poll", handset))[1].command.id;
    assert.equal((await post("claim", { ...handset, commandId: captureId, approve: true }))[0], 200);
    assert.equal((await post("finish", { ...handset, commandId: captureId, ok: true, image: "invalid" }))[0], 400);
    const image = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aC1sAAAAASUVORK5CYII=";
    assert.equal((await post("finish", { ...handset, commandId: captureId, ok: true, image }))[0], 200);
    assert.equal((await fromOperator("poll", operator))[1].command.image, image);
    assert.equal((await post("poll", handset))[1].command.image, undefined);
    const [[requestA], [requestB]] = await Promise.all([
      fromOperator("request", { ...operator, action: "capture" }),
      fromOperator("request", { ...operator, action: "capture" }),
    ]);
    assert.deepEqual([requestA, requestB].sort(), [200, 409]);

    const declined = (await post("poll", handset))[1].command.id;
    assert.equal((await post("claim", { ...handset, commandId: declined, approve: false }))[0], 200);
    assert.equal((await post("finish", { ...handset, commandId: declined, ok: true, image }))[0], 409);
    assert.equal((await fromOperator("poll", operator))[1].command.state, "declined");

    assert.equal((await fromOperator("request", { ...operator, action: "capture" }))[0], 200);
    const stale = (await post("poll", handset))[1].command.id;
    assert.equal((await post("claim", { ...handset, commandId: stale, approve: true }))[0], 200);
    time += 26_000;
    assert.equal((await fromOperator("poll", operator))[1].command.state, "expired");
    assert.equal((await post("finish", { ...handset, commandId: stale, ok: true, image }))[0], 409);
    assert.equal((await fromOperator("request", { ...operator, action: "capture" }))[0], 200);
    const pending = (await post("poll", handset))[1].command.id;
    assert.notEqual(pending, stale);
    assert.equal((await post("revoke", handset))[0], 200);
    assert.equal((await post("claim", { ...handset, commandId: pending, approve: true }))[0], 410);
    assert.equal((await fromOperator("request", { ...operator, action: "capture" }))[0], 410);
    assert.equal((await fromOperator("poll", operator))[0], 410);
  } finally {
    await Promise.all([ownerServer, operatorServer].map(server =>
      new Promise(resolve => server.close(resolve))));
  }
});

