import { wirelessHref } from "./WirelessTest";
import { guarded, usePending, reveal } from "../interaction";
import { RemoteUsbRelay } from "./RemoteUsbRelay";
import React, { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Usb, Wifi, Globe, RefreshCw, Smartphone, Apple, Terminal, Camera, PlugZap, Send } from "lucide-react";
import { DeviceScanPayload, PhysicalSnapshotResult, RemoteUsbDevice, StudioInfo } from "../types";
import { isWebUsbSupported } from "../utils/webUsbAdb";

interface Props {
  appId: string;
  studioInfo: StudioInfo | null;
  devices: DeviceScanPayload | null;
  remoteDevices?: RemoteUsbDevice[];
  localWebUsbInfo?: { remoteDeviceId: string | null; serial: string; model: string } | null;
  isRunActive?: boolean;
  onRefreshDevices: () => void;
  onConnectWebUsb?: (ownerLabel: string) => Promise<unknown>;
  onDisconnectWebUsb?: () => Promise<void>;
}

export const DeviceLabView: React.FC<Props> = ({
  appId,
  studioInfo,
  devices,
  remoteDevices = [],
  localWebUsbInfo = null,
  isRunActive = false,
  onRefreshDevices,
  onConnectWebUsb,
  onDisconnectWebUsb,
}) => {
  const [adbIp, setAdbIp] = useState("");
  const [adbPort, setAdbPort] = useState("5555");
  const [ownerLabel, setOwnerLabel] = useState("Remote Tester PC");
  const [webUsbBusy, setWebUsbBusy] = useState(false);
  const [webUsbMsg, setWebUsbMsg] = useState<string | null>(null);
  const [remoteSnapUrl, setRemoteSnapUrl] = useState<string | null>(null);
  const pending = usePending("devices");
  const [bridgeMsg, setBridgeMsg] = useState<string | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [snapBusy, setSnapBusy] = useState(false);
  const [dualSnap, setDualSnap] = useState<{
    android?: PhysicalSnapshotResult;
    ios?: PhysicalSnapshotResult;
  } | null>(null);

  const isCloud = studioInfo?.runtimeMode === "vercel-cloud";

  useEffect(() => {
    const shareUrl = studioInfo?.primaryShareUrl || studioInfo?.localUrl;
    if (!shareUrl) return;
    QRCode.toDataURL(shareUrl, {
      width: 180,
      margin: 1,
      color: { dark: "#0f172a", light: "#ffffff" },
    })
      .then(setQrDataUrl)
      .catch(() => {});
  }, [studioInfo?.primaryShareUrl, studioInfo?.localUrl]);

  const handleConnectIp = guarded("devices", async (e: React.FormEvent) => {
    e.preventDefault();
    setBridgeMsg("Connecting via ADB TCP/IP...");
    const res = await fetch("/api/devices/adb/connect", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ip: adbIp, port: Number(adbPort) || 5555 }),
    });
    const json = await res.json();
    setBridgeMsg(json.stdout || json.stderr || "Done");
    onRefreshDevices();
  });

  const handleReverseBridge = guarded("devices", async (serial: string) => {
    const res = await fetch("/api/devices/adb/reverse", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ serial }),
    });
    const json = await res.json();
    setBridgeMsg(json.ok ? `ADB reverse bridge active on tcp:${studioInfo?.port || 4170}` : json.stderr);
  });

  const handleDualPhysicalSnapshot = guarded("devices", async () => {
    setSnapBusy(true);
    try {
      const res = await fetch("/api/devices/screenshot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const json = await res.json();
      reveal("snapshot-result");
      setDualSnap({ android: json.android, ios: json.ios });
    } catch (err) {
      setBridgeMsg(String(err));
    } finally {
      setSnapBusy(false);
    }
  });

  const handleBrowserWebUsbConnect = async () => {
    if (!onConnectWebUsb) return;
    setWebUsbBusy(true);
    setWebUsbMsg(null);
    try {
      await onConnectWebUsb(ownerLabel);
      setWebUsbMsg("Connected via Browser WebUSB! Keep this tab open so the operator can fire tests remotely.");
    } catch (err) {
      setWebUsbMsg(String(err instanceof Error ? err.message : err));
    } finally {
      setWebUsbBusy(false);
    }
  };

  const handleRemoteDeviceCommand = guarded("devices", async (remoteId: string, action: "launch_url" | "screencap") => {
    if (isRunActive) return;
    setWebUsbMsg(`Sending ${action} to ${remoteId}...`);
    try {
      const res = await fetch(`/api/remote-devices/${encodeURIComponent(remoteId)}/command`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setWebUsbMsg(json.error || `Remote command failed (HTTP ${res.status})`);
        return;
      }
      if (action === "screencap" && json.url) {
        setRemoteSnapUrl(json.url);
        setWebUsbMsg(`Captured remote screenshot (${json.bytes} bytes).`);
      } else {
        setWebUsbMsg(`Launched target app on remote device ${remoteId}.`);
      }
    } catch (err) {
      setWebUsbMsg(String(err instanceof Error ? err.message : err));
    }
  });

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-2xl border border-cyan-700 bg-slate-900 p-5 space-y-3 lg:col-span-2">
          <h2 className="font-bold text-white">Wireless testing · Android and iPhone</h2>
          <p className="text-sm text-slate-300">Invite someone to try the selected app from a phone or computer. They can decline, or approve the request and report what happened.</p>
          <a href={wirelessHref(appId)} className="inline-flex rounded-xl bg-cyan-300 text-slate-950 px-4 py-3 font-bold">Start wireless testing</a>
        </section>
        {/* Android ADB USB & IP Bridge */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2 min-w-0">
              <Usb className="w-5 h-5 text-emerald-400 shrink-0" />
              <div className="min-w-0">
                <h2 className="text-base font-bold text-white">Android ADB Bridge (USB + IP)</h2>
                <p className="text-[11px] font-mono text-slate-400 break-all">
                  {devices?.adb.available ? `Binary: ${devices.adb.binary}` : "ADB not found"}
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={pending || isRunActive}
              onClick={onRefreshDevices}
              className="px-3 py-1.5 min-h-[36px] rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-xs font-bold text-slate-200 flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{isRunActive ? "Locked (Run Active)" : "Scan"}</span>
            </button>
          </div>

          <div className="space-y-2">
            {devices?.adb.devices.length ? (
              devices.adb.devices.map((d) => (
                <div
                  key={d.serial}
                  className="rounded-xl bg-slate-950 border border-slate-800 p-3 flex items-center justify-between gap-2 flex-wrap text-xs"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Smartphone className="w-4 h-4 text-emerald-400 shrink-0" />
                    <div className="min-w-0">
                      <div className="font-bold text-white break-words">{d.model}</div>
                      <div className="text-[11px] font-mono text-slate-400 break-all">
                        {d.serial} · {d.transport} · {d.state}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={pending || isRunActive}
                    onClick={() => handleReverseBridge(d.serial).catch(err => setBridgeMsg(String(err)))}
                    className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-slate-950 font-bold text-[11px] cursor-pointer"
                  >
                    adb reverse
                  </button>
                </div>
              ))
            ) : (
              <div className="rounded-xl bg-slate-950 border border-slate-800 p-4 text-xs text-slate-400">
                {isCloud
                  ? "Vercel Cloud runtime active — browser sandboxes cannot access workstation USB ports. Run `npm start` on your local workstation to attach Android phones via USB Debugging or Wireless ADB."
                  : "No USB/TCP Android devices currently attached. Enable Developer Options → USB Debugging, plug in USB, or connect over Wi-Fi IP below."}
              </div>
            )}
          </div>

          <form onSubmit={event => { event.preventDefault(); if (!pending) void handleConnectIp(event).catch(err => setBridgeMsg(String(err))); }} className="pt-2 border-t border-slate-800 space-y-2">
            <label htmlFor="adb-ip-input" className="text-xs font-bold text-slate-300 block">Wireless ADB / Remote IP Connect</label>
            <div className="flex flex-wrap gap-2">
              <input
                id="adb-ip-input"
                type="text"
                placeholder="192.168.1.42"
                value={adbIp}
                onChange={(e) => setAdbIp(e.target.value)}
                className="flex-1 min-w-[140px] bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-mono"
              />
              <input
                id="adb-port-input"
                aria-label="ADB Port"
                type="text"
                value={adbPort}
                onChange={(e) => setAdbPort(e.target.value)}
                className="w-20 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-mono"
              />
              <button
                type="submit"
                disabled={pending || isRunActive}
                className="px-4 py-2 min-h-[38px] rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 font-bold text-xs cursor-pointer"
              >
                Connect
              </button>
            </div>
            {bridgeMsg && <p className="text-[11px] font-mono text-cyan-300 break-all">{bridgeMsg}</p>}
          </form>
        </div>

        {/* Apple iOS Variant Bridge */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Apple className="w-5 h-5 text-sky-400" />
            <div>
              <h2 className="text-base font-bold text-white">Apple iOS / iPadOS Bridge</h2>
              <p className="text-[11px] font-mono text-slate-400">
                {devices?.ios.available ? `Tool: ${devices.ios.tool}` : "Safari Web Inspector + Wi-Fi Studio URL"}
              </p>
            </div>
          </div>

          <div className="rounded-xl bg-slate-950 border border-slate-800 p-4 text-xs text-slate-300 space-y-2 leading-relaxed">
            <p>{devices?.ios.safariInspectorGuide}</p>
            <p className="text-slate-400 font-mono text-[11px]">
              Optional USB CLI bridge on Windows: install <code>pymobiledevice3</code> or <code>libimobiledevice</code> + <code>ios-webkit-debug-proxy</code>.
            </p>
          </div>

          <div className="rounded-xl bg-slate-950 border border-slate-800 p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-sky-300">
                <Wifi className="w-4 h-4" />
                <span>Detected iOS USB / usbmuxd Targets ({devices?.ios.devices.length || 0})</span>
              </div>
              {devices?.ios.devices.length ? (
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-sky-500/20 border border-sky-400/50 text-sky-200 text-[10px] font-mono font-bold">
                  <span className="w-1.5 h-1.5 rounded-full bg-sky-400 animate-pulse" />
                  CONNECTED
                </span>
              ) : null}
            </div>
            {devices?.ios.devices.length ? (
              devices.ios.devices.map((d) => (
                <div
                  key={d.udid}
                  className="rounded-xl bg-slate-900 border border-sky-500/40 p-3 flex items-center justify-between gap-2 flex-wrap text-xs"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Apple className="w-4 h-4 text-sky-400 shrink-0" />
                    <div className="min-w-0">
                      <div className="font-bold text-white break-words">{d.model || "iOS Device"}</div>
                      <div className="text-[11px] font-mono text-sky-300/80 break-all">
                        {d.udid} · {d.transport} · {d.state}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={pending || snapBusy || isCloud || isRunActive}
                      onClick={handleDualPhysicalSnapshot}
                      className="px-2.5 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 font-bold text-[11px] cursor-pointer"
                    >
                      {snapBusy ? "Snapping..." : "Snap iOS Screen"}
                    </button>
                  </div>
                </div>
              ))
            ) : (
              <p className="text-xs text-slate-400">
                No iPhone/iPad USB bridge attached — open the Studio LAN or Tunnel URL directly in mobile Safari to test &amp; run suites remotely.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Dual-Device Physical Screenshot Capture */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 space-y-4">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <Camera className="w-5 h-5 text-cyan-400" />
            <div>
              <h2 className="text-base font-bold text-white">Dual-Device Physical Evidence Capture (Android + iPhone)</h2>
              <p className="text-xs text-slate-400">
                Snap simultaneous hardware screenshots from both USB-connected phones (`adb screencap` + `pymobiledevice3`).
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={pending || snapBusy || isCloud || isRunActive}
            onClick={handleDualPhysicalSnapshot}
            className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 font-black text-xs flex items-center gap-2 cursor-pointer"
          >
            <Camera className="w-3.5 h-3.5" />
            <span>{snapBusy ? "Capturing..." : "Snap Both Devices"}</span>
          </button>
        </div>

        {dualSnap && (
          <div id="snapshot-result" className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="rounded-xl bg-slate-950 border border-slate-800 p-3 space-y-2">
              <div className="font-bold text-emerald-400">Physical Android (ADB)</div>
              {dualSnap.android?.ok && dualSnap.android.url ? (
                <img src={dualSnap.android.url} alt="Physical Android" className="w-full max-h-80 object-contain rounded border border-slate-800 bg-black" />
              ) : (
                <p className="text-slate-400 font-mono text-[11px]">{dualSnap.android?.error || "Not captured"}</p>
              )}
            </div>
            <div className="rounded-xl bg-slate-950 border border-slate-800 p-3 space-y-2">
              <div className="font-bold text-sky-400">Physical iPhone (USB)</div>
              {dualSnap.ios?.ok && dualSnap.ios.url ? (
                <img src={dualSnap.ios.url} alt="Physical iPhone" className="w-full max-h-80 object-contain rounded border border-slate-800 bg-black" />
              ) : (
                <p className="text-slate-400 font-mono text-[11px]">{dualSnap.ios?.error || "Not captured"}</p>
              )}
            </div>
          </div>
        )}
      </div>

      <RemoteUsbRelay appId={appId} />

      {/* Global Remote URL Exposure */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Globe className="w-5 h-5 text-cyan-400" />
          <div>
            <h2 className="text-base font-bold text-white">Global Remote Studio Access (Run Suites From Anywhere)</h2>
            <p className="text-xs text-slate-400">
              {isCloud ? (
                <>
                  This studio is live worldwide on Vercel at <code className="text-cyan-300">{studioInfo?.primaryShareUrl}</code>. Scan the QR code on iOS/Android to inspect, or run <code className="text-emerald-300">npm start</code> locally with a tunnel for hardware ADB &amp; full Cypress runs.
                </>
              ) : (
                <>
                  Studio binds <code className="text-cyan-300">0.0.0.0:{studioInfo?.port || 4170}</code>. Any device on LAN, Tailscale, or Cloudflare Tunnel can open the Studio URL, trigger automated runs, and download reports.
                </>
              )}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-[1fr_1fr_auto] gap-4 text-xs items-start">
          <div className="rounded-xl bg-slate-950 border border-slate-800 p-4 space-y-2 min-w-0">
            <div className="font-bold text-slate-300">Active LAN / Local URLs</div>
            <ul className="space-y-1 font-mono text-cyan-300 break-all">
              <li>{studioInfo?.localUrl}</li>
              {(studioInfo?.lanUrls || []).map((u) => (
                <li key={u}>{u}</li>
              ))}
            </ul>
          </div>

          <div className="rounded-xl bg-slate-950 border border-slate-800 p-4 space-y-2 min-w-0">
            <div className="flex items-center gap-1.5 font-bold text-slate-300">
              <Terminal className="w-3.5 h-3.5 text-emerald-400" />
              <span>Expose Worldwide (1-Command Secure Tunnel)</span>
            </div>
            <pre className="text-[11px] font-mono text-emerald-300 whitespace-pre-wrap break-all">
              {[
                studioInfo?.remoteExposureCommands.tailscaleFunnel,
                studioInfo?.remoteExposureCommands.cloudflareTunnel,
                studioInfo?.remoteExposureCommands.ngrok,
              ]
                .filter(Boolean)
                .join("\n")}
            </pre>
          </div>

          <div className="rounded-xl bg-slate-950 border border-slate-800 p-4 flex flex-col items-center gap-2 min-w-[180px]">
            <span className="font-bold text-slate-300 text-[11px] uppercase tracking-wider">Scan on iOS / Android</span>
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt="QR code for Studio URL"
                className="w-36 h-36 rounded-lg bg-white p-1"
              />
            ) : (
              <div className="w-36 h-36 rounded-lg bg-slate-900 flex items-center justify-center text-slate-500">
                Generating QR...
              </div>
            )}
            <span className="text-[10px] font-mono text-cyan-300 text-center break-all max-w-[160px]">
              {studioInfo?.primaryShareUrl}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
