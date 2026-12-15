import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";

const source = readFileSync(new URL("../../client/src/utils/webUsbAdb.ts", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
});

function loadConnector(requestDevice, authenticate) {
  const exports = {};
  const modules = {
    "@yume-chan/adb": { AdbDaemonTransport: { authenticate } },
    "@yume-chan/adb-credential-web": class {},
    "@yume-chan/adb-daemon-webusb": {
      AdbDaemonWebUsbDeviceManager: { BROWSER: { requestDevice } },
    },
  };
  runInNewContext(outputText, { exports, require: (name) => modules[name] });
  return exports.connectBrowserWebUsbAdb;
}

test("picker cancellation does not start Android authentication", async () => {
  let authenticationStarted = false;
  const connect = loadConnector(async () => null, async () => {
    authenticationStarted = true;
  });
  await assert.rejects(connect(), /USB selection cancelled/);
  assert.equal(authenticationStarted, false);
});

test("busy interface is distinct from Android authorization", async () => {
  let authenticationStarted = false;
  const raw = { opened: false, close: async () => { raw.opened = false; } };
  const connect = loadConnector(async () => ({
    raw,
    connect: async () => {
      raw.opened = true;
      throw new Error("The device is already in used by another program");
    },
  }), async () => {
    authenticationStarted = true;
  });
  const progress = [];
  await assert.rejects(connect((message) => progress.push(message)), /USB interface is in use/);
  assert.match(progress.at(-1), /Claiming its USB interface/);
  assert.equal(raw.opened, false);
  assert.equal(authenticationStarted, false);
});

test("authorization failure attempts both stream cleanup operations", async () => {
  const cleanup = [];
  const connect = loadConnector(async () => ({
    raw: { opened: false },
    connect: async () => ({
      readable: { cancel: () => { cleanup.push("read"); throw new Error("closed"); } },
      writable: { abort: () => { cleanup.push("write"); } },
    }),
  }), async () => { throw new Error("private error details"); });
  await assert.rejects(connect(), /^Error: Android ADB authorization failed/);
  assert.deepEqual(cleanup, ["read", "write"]);
});
