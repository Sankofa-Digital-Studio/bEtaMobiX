import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

function resolveFirstExisting(candidates) {
  for (const candidate of candidates) {
    if (candidate && fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

export function findAdbBinary() {
  const localAppData = process.env.LOCALAPPDATA || "";
  const userProfile = process.env.USERPROFILE || os.homedir();
  const candidates = [
    path.join(localAppData, "Android", "Sdk", "platform-tools", "adb.exe"),
    path.join(userProfile, "AppData", "Local", "Android", "Sdk", "platform-tools", "adb.exe"),
    path.join(userProfile, "commandlinetools-win_latest", "platform-tools", "adb.exe"),
    "C:\\Android\\platform-tools\\adb.exe",
  ];
  return resolveFirstExisting(candidates) || "adb";
}

function findPymobiledevice3Invoker() {
  const appData = process.env.APPDATA || "";
  const localAppData = process.env.LOCALAPPDATA || "";
  const candidates = [
    path.join(appData, "Python", "Python314", "Scripts", "pymobiledevice3.exe"),
    path.join(appData, "Python", "Python313", "Scripts", "pymobiledevice3.exe"),
    path.join(appData, "Python", "Python312", "Scripts", "pymobiledevice3.exe"),
    path.join(localAppData, "Programs", "Python", "Python314", "Scripts", "pymobiledevice3.exe"),
  ];
  const exe = resolveFirstExisting(candidates);
  if (exe) return { cmd: exe, prefixArgs: [] };
  return { cmd: "python", prefixArgs: ["-m", "pymobiledevice3"] };
}

async function runPymobiledevice3(args, timeout = 15000) {
  const direct = await safeExec("pymobiledevice3", args, timeout);
  if (direct.ok) return direct;
  const invoker = findPymobiledevice3Invoker();
  return safeExec(invoker.cmd, [...invoker.prefixArgs, ...args], timeout);
}

async function safeExec(cmd, args, timeout = 6000) {
  try {
    const { stdout, stderr } = await execFileAsync(cmd, args, {
      timeout,
      windowsHide: true,
    });
    return { ok: true, stdout: stdout.trim(), stderr: stderr.trim() };
  } catch (err) {
    return {
      ok: false,
      stdout: err?.stdout ? String(err.stdout).trim() : "",
      stderr: err?.stderr ? String(err.stderr).trim() : String(err?.message || err),
    };
  }
}

export function getLanAddresses() {
  const nets = os.networkInterfaces();
  const addresses = [];
  for (const [iface, entries] of Object.entries(nets)) {
    for (const entry of entries || []) {
      if (entry.family === "IPv4" && !entry.internal) {
        addresses.push({ interface: iface, address: entry.address });
      }
    }
  }
  const rank = (ip) => {
    if (ip.startsWith("192.168.") || ip.startsWith("10.")) return 0;
    if (/^172\.(1[6-9]|2\d|3[01])\./.test(ip)) return 1;
    if (ip.startsWith("169.254.")) return 3;
    return 2;
  };
  return addresses.sort((a, b) => rank(a.address) - rank(b.address));
}

export async function scanConnectedDevices() {
  const adbBin = findAdbBinary();
  const adbAvailable = fs.existsSync(adbBin) || (await safeExec(adbBin, ["version"])).ok;
  const androidDevices = [];

  if (adbAvailable) {
    const res = await safeExec(adbBin, ["devices", "-l"]);
    if (res.ok && res.stdout) {
      const lines = res.stdout.split(/\r?\n/).slice(1);
      for (const raw of lines) {
        const line = raw.trim();
        if (!line) continue;
        const parts = line.split(/\s+/);
        const serial = parts[0];
        const state = parts[1] || "unknown";
        const modelMatch = line.match(/model:([^\s]+)/);
        const productMatch = line.match(/product:([^\s]+)/);
        const transport = serial.includes(":") ? "TCP/IP (Wireless ADB)" : "USB Cable";
        androidDevices.push({
          serial,
          state,
          model: modelMatch ? modelMatch[1].replace(/_/g, " ") : "Android Handset",
          product: productMatch ? productMatch[1] : "android",
          transport,
        });
      }
    }
  }

  // Apple / iOS variant check (libimobiledevice idevice_id or pymobiledevice3)
  let iosTool = null;
  const iosDevices = [];
  const ideviceCheck = await safeExec("idevice_id", ["-l"]);
  if (ideviceCheck.ok) {
    iosTool = "libimobiledevice (idevice_id)";
    for (const udid of ideviceCheck.stdout.split(/\r?\n/).map((s) => s.trim()).filter(Boolean)) {
      iosDevices.push({ udid, transport: "USB Cable (usbmuxd)", state: "connected" });
    }
  } else {
    const pyCheck = await runPymobiledevice3(["usbmux", "list"], 15000);
    if (pyCheck.ok) {
      iosTool = "pymobiledevice3";
      try {
        const parsed = JSON.parse(pyCheck.stdout || "[]");
        for (const dev of Array.isArray(parsed) ? parsed : []) {
          const name = dev.DeviceName || dev.ProductType || "iPhone / iPad";
          const ver = dev.ProductVersion ? ` · iOS ${dev.ProductVersion}` : "";
          const modelTag = dev.ProductType ? ` (${dev.ProductType}${ver})` : "";
          iosDevices.push({
            udid: dev.UniqueDeviceID || dev.Identifier || "ios-device",
            model: `${name}${modelTag}`,
            transport: dev.ConnectionType || "USB / Wi-Fi",
            state: "connected",
          });
        }
      } catch {
        /* non-json output */
      }
    }
  }

  return {
    adb: {
      available: adbAvailable,
      binary: adbBin,
      devices: androidDevices,
    },
    ios: {
      available: Boolean(iosTool),
      tool: iosTool,
      devices: iosDevices,
      safariInspectorGuide:
        "On iPhone/iPad: Settings → Safari → Advanced → Web Inspector, then connect USB cable or scan Studio LAN QR URL to test Safari PWA + run remote suite.",
    },
  };
}

export async function connectAdbIp(ip, port = 5555) {
  const cleanIp = String(ip || "").trim();
  if (!/^[a-zA-Z0-9.-]+$/.test(cleanIp)) {
    throw new Error("Invalid device IP address or hostname.");
  }
  const cleanPort = Number(port) || 5555;
  const adbBin = findAdbBinary();
  return safeExec(adbBin, ["connect", `${cleanIp}:${cleanPort}`], 8000);
}

export async function enableAdbTcpIp(serial, port = 5555) {
  const adbBin = findAdbBinary();
  const args = serial ? ["-s", serial, "tcpip", String(Number(port) || 5555)] : ["tcpip", String(Number(port) || 5555)];
  return safeExec(adbBin, args, 8000);
}

export async function reverseAdbPort(serial, remotePort = 4170, localPort = 4170) {
  const adbBin = findAdbBinary();
  const args = serial
    ? ["-s", serial, "reverse", `tcp:${remotePort}`, `tcp:${localPort}`]
    : ["reverse", `tcp:${remotePort}`, `tcp:${localPort}`];
  return safeExec(adbBin, args, 8000);
}

export async function launchUrlOnAdbDevice(serial, url) {
  const parsed = new URL(url);
  if (!["http:", "https:"].includes(parsed.protocol)) {
    throw new Error("Only http/https URLs can be launched on ADB devices.");
  }
  const adbBin = findAdbBinary();
  const args = serial
    ? ["-s", serial, "shell", "am", "start", "-a", "android.intent.action.VIEW", "-d", parsed.toString()]
    : ["shell", "am", "start", "-a", "android.intent.action.VIEW", "-d", parsed.toString()];
  return safeExec(adbBin, args, 8000);
}

/**
 * Capture a physical PNG screenshot from an attached Android device via ADB.
 */
export async function captureAndroidScreenshot(serial, outPath) {
  const adbBin = findAdbBinary();
  const args = serial ? ["-s", serial, "exec-out", "screencap", "-p"] : ["exec-out", "screencap", "-p"];
  try {
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    const { stdout } = await execFileAsync(adbBin, args, {
      timeout: 12000,
      windowsHide: true,
      encoding: "buffer",
      maxBuffer: 25 * 1024 * 1024,
    });
    if (!stdout || stdout.length < 64) {
      return { ok: false, error: "Empty screencap buffer from ADB." };
    }
    fs.writeFileSync(outPath, stdout);
    return { ok: true, path: outPath, bytes: stdout.length, device: "android" };
  } catch (err) {
    return { ok: false, error: String(err?.message || err), device: "android" };
  }
}

/**
 * Capture a physical PNG screenshot from an attached iOS device via pymobiledevice3 or idevicescreenshot.
 */
export async function captureIosScreenshot(udid, outPath) {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });

  // Prefer pymobiledevice3 (works on Windows with Python + Apple/iTunes driver)
  const pyArgs = udid
    ? ["developer", "dvt", "screenshot", "--udid", udid, outPath]
    : ["developer", "dvt", "screenshot", outPath];
  const pyRes = await runPymobiledevice3(pyArgs, 15000);
  if (pyRes.ok && fs.existsSync(outPath) && fs.statSync(outPath).size > 64) {
    return { ok: true, path: outPath, bytes: fs.statSync(outPath).size, device: "ios", tool: "pymobiledevice3" };
  }

  // Fallback to libimobiledevice idevicescreenshot
  const idevArgs = udid ? ["-u", udid, outPath] : [outPath];
  const idevRes = await safeExec("idevicescreenshot", idevArgs, 12000);
  if (idevRes.ok && fs.existsSync(outPath) && fs.statSync(outPath).size > 64) {
    return { ok: true, path: outPath, bytes: fs.statSync(outPath).size, device: "ios", tool: "idevicescreenshot" };
  }

  return {
    ok: false,
    device: "ios",
    error: pyRes.stderr || idevRes.stderr || "No iOS screenshot CLI (pymobiledevice3 / idevicescreenshot) available or Developer Mode/tunneld not active.",
  };
}

/**
 * Capture simultaneous physical screenshots from both Android and iOS if connected.
 */
export async function captureDualPhysicalScreenshots({ androidSerial, iosUdid, outDir, prefix = "snap" }) {
  const scan = await scanConnectedDevices();
  const resolvedAndroid =
    androidSerial || scan.adb.devices.find((d) => d.state === "device")?.serial || null;
  const resolvedIos = iosUdid || scan.ios.devices[0]?.udid || null;

  const tasks = [];
  if (resolvedAndroid) {
    tasks.push(captureAndroidScreenshot(resolvedAndroid, path.join(outDir, `${prefix}-android.png`)));
  } else {
    tasks.push(Promise.resolve({ ok: false, device: "android", error: "No authorized Android device connected." }));
  }

  if (resolvedIos) {
    tasks.push(captureIosScreenshot(resolvedIos, path.join(outDir, `${prefix}-ios.png`)));
  } else {
    tasks.push(Promise.resolve({ ok: false, device: "ios", error: "No physical iOS USB device connected." }));
  }

  const [android, ios] = await Promise.all(tasks);
  return { android, ios, scan };
}
