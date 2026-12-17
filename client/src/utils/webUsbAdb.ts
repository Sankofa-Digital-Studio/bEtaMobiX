import { Adb, AdbDaemonTransport } from "@yume-chan/adb";
import AdbWebCredentialStore from "@yume-chan/adb-credential-web";
import { AdbDaemonWebUsbDeviceManager } from "@yume-chan/adb-daemon-webusb";

export interface WebUsbConnectedDevice {
  adb: Adb;
  serial: string;
  model: string;
  product: string;
  close: () => Promise<void>;
}

const credentialStore = new AdbWebCredentialStore("_bEtaMobiX");

export function isWebUsbSupported(): boolean {
  return typeof navigator !== "undefined" && Boolean(AdbDaemonWebUsbDeviceManager.BROWSER);
}

/**
 * Prompts the user to pick an Android phone via Chrome/Edge WebUSB,
 * authenticates ADB directly in the browser (zero local ADB binary required),
 * and returns a live Adb session.
 */
export async function connectBrowserWebUsbAdb(
  onProgress: (message: string) => void = () => {}
): Promise<WebUsbConnectedDevice> {
  const manager = AdbDaemonWebUsbDeviceManager.BROWSER;
  if (!manager) {
    throw new Error(
      "WebUSB is not supported in this browser or context. Open _bEtaMobiX over HTTPS (or localhost) in Chrome / Edge."
    );
  }

  onProgress("Choose your Android device in the browser’s USB picker.");
  const device = await manager.requestDevice().catch(() => {
    throw new Error("USB selection failed. No handset connection was opened.");
  });
  if (!device) {
    throw new Error("USB selection cancelled. No handset connection was opened.");
  }

  onProgress("Android selected. Claiming its USB interface…");
  const alreadyOpen = device.raw.opened;
  const connection = await device.connect().catch(async (error: unknown) => {
    if (!alreadyOpen && device.raw.opened) {
      await device.raw.close().catch(() => {});
    }
    const message = typeof error === "object" && error !== null && "message" in error ? String(error.message) : "";
    const inUse = /already.*us(?:e|ed)|busy|in use/i.test(message);
    throw new Error(inUse
      ? "USB interface is in use. Close ADB, phone-management software, or another browser tab that has claimed the handset."
      : "USB interface could not be claimed. Android authorization and relay setup did not start.");
  });

  onProgress("USB claimed. Waiting for Android USB debugging approval…");
  const transport = await AdbDaemonTransport.authenticate({
    serial: device.serial,
    connection,
    credentialStore,
  }).catch(async () => {
    await Promise.allSettled([
      Promise.resolve().then(() => connection.readable.cancel()),
      Promise.resolve().then(() => connection.writable.abort()),
    ]);
    throw new Error("Android ADB authorization failed. Relay setup did not start.");
  });

  onProgress("Android authorized. Reading handset information…");
  const adb = new Adb(transport);
  const [modelRaw, productRaw] = await Promise.all([
    adb.getProp("ro.product.model").catch(() => ""),
    adb.getProp("ro.product.name").catch(() => ""),
  ]);

  let closing: Promise<void> | undefined;
  return {
    adb,
    serial: device.serial || adb.serial || "webusb-android",
    model: modelRaw.trim() || device.name || "Android Handset",
    product: productRaw.trim() || "android",
    close: () => {
      closing ??= Promise.resolve().then(() => adb.close()).catch(() => {});
      return closing;
    },
  };
}

/**
 * Launch a URL on the WebUSB-connected Android phone using Android's VIEW intent.
 */
export async function launchUrlOnWebUsbAdb(adb: Adb, rawUrl: string): Promise<string> {
  const parsed = new URL(rawUrl);
  if (!["http:", "https:"].includes(parsed.protocol)) {
    throw new Error("Only http/https URLs can be launched.");
  }
  const shell = adb.subprocess.shellProtocol;
  if (!shell) throw new Error("This Android device cannot report launch status over ADB.");
  const output = await shell.spawnWaitText([
    "am",
    "start",
    "-a",
    "android.intent.action.VIEW",
    "-d",
    parsed.toString(),
  ]);
  if (output.exitCode !== 0 || /\b(?:Error|Exception):/i.test(output.stdout + output.stderr)) {
    throw new Error("Android did not report a successful app launch.");
  }
  return output.stdout.trim() || "Launched";
}

/**
 * Capture a PNG screenshot directly from the WebUSB-connected Android phone (`exec:screencap -p`)
 * and return it as a base64 string.
 */
export async function capturePngBase64OnWebUsbAdb(adb: Adb): Promise<{ base64: string; bytes: number }> {
  const deadline = AbortSignal.timeout(15_000);
  let socket: Awaited<ReturnType<Adb["createSocket"]>> | undefined;
  const expire = () => { void Promise.resolve().then(() => socket?.close()).catch(() => {}); };
  deadline.addEventListener("abort", expire, { once: true });
  const open = adb.createSocket("exec:screencap -p").then(value => {
    socket = value;
    if (deadline.aborted) expire();
    return value;
  });
  const bounded = <T>(operation: Promise<T>) => new Promise<T>((resolve, reject) => {
    const abort = () => reject(new Error("The handset screenshot timed out. Request it again."));
    if (deadline.aborted) { void operation.catch(() => {}); abort(); return; }
    deadline.addEventListener("abort", abort, { once: true });
    void operation.then(resolve, reject).finally(() => deadline.removeEventListener("abort", abort));
  });
  const connection = await bounded(open);
  const reader = connection.readable.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    while (true) {
      const { value, done } = await bounded(reader.read());
      if (done) break;
      if (value && value.byteLength > 0) {
        chunks.push(value);
        total += value.byteLength;
        if (total > 675_000) throw new Error("Screenshot exceeded the private relay limit.");
      }
    }
  } finally {
    reader.releaseLock();
    try {
      deadline.removeEventListener("abort", expire); expire();
    } catch {
      /* ignore */
    }
  }

  if (total < 64) {
    throw new Error("Empty screenshot buffer from WebUSB screencap.");
  }

  const combined = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }

  let binary = "";
  const sliceSize = 0x8000;
  for (let i = 0; i < combined.length; i += sliceSize) {
    binary += String.fromCharCode(...combined.subarray(i, i + sliceSize));
  }

  return {
    base64: btoa(binary),
    bytes: combined.byteLength,
  };
}
