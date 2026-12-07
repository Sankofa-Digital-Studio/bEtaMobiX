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
    const pyCheck = await safeExec("pymobiledevice3", ["usbmux", "list"]);
    if (pyCheck.ok) {
      iosTool = "pymobiledevice3";
      try {
        const parsed = JSON.parse(pyCheck.stdout || "[]");
        for (const dev of Array.isArray(parsed) ? parsed : []) {
          iosDevices.push({
            udid: dev.UniqueDeviceID || dev.Identifier || "ios-device",
            model: dev.ProductType || "iPhone / iPad",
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
