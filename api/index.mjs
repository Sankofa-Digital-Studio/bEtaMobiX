import { studioVersion } from "../server/studioVersion.mjs";
import { registerBrowserRelay } from "../server/browserRelay.mjs";
import { registerUsbRelay } from "../server/usbRelay.mjs";
import { createStudioApp } from "../server/createStudioApp.mjs";
import { runCloudVerificationProbe } from "../server/liveVerificationProbe.mjs";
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

const app = createStudioApp({
  runtimeMode: "vercel-cloud",
  getStudioInfo(req) {
    const origin = getRequestOrigin(req);
    const defaultApp = listAppSummaries()[0];
    return {
      runtimeMode: "vercel-cloud",
      studioName: "_bEtaMobiX Studio (Cloud)",
      version: studioVersion,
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
    storeRun(run);
    return { run, statusCode: 200 };
  },
  async executeCustomTestRun(run, customTest, appProfile) {
    await runCloudVerificationProbe(run, appProfile, customTest);
    storeRun(run);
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
registerBrowserRelay(app);

export default app;
