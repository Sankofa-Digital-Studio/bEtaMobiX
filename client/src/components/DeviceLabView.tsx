import React, { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Usb, Wifi, Globe, RefreshCw, Smartphone, Apple, Terminal } from "lucide-react";
import { DeviceScanPayload, StudioInfo } from "../types";

import { RemoteUsbRelay } from "./RemoteUsbRelay";

interface Props {
  appId: string;
  studioInfo: StudioInfo | null;
  devices: DeviceScanPayload | null;
  onRefreshDevices: () => void;
}

export const DeviceLabView: React.FC<Props> = ({ appId, studioInfo, devices, onRefreshDevices }) => {
  const [adbIp, setAdbIp] = useState("");
  const [adbPort, setAdbPort] = useState("5555");
  const [bridgeMsg, setBridgeMsg] = useState<string | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>("");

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

  const handleConnectIp = async (e: React.FormEvent) => {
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
  };

  const handleReverseBridge = async (serial: string) => {
    const res = await fetch("/api/devices/adb/reverse", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ serial }),
    });
    const json = await res.json();
    setBridgeMsg(json.ok ? `ADB reverse bridge active on tcp:${studioInfo?.port || 4170}` : json.stderr);
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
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
              onClick={onRefreshDevices}
              className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Scan</span>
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
                    onClick={() => handleReverseBridge(d.serial)}
                    className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-slate-950 font-bold text-[11px] cursor-pointer"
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

          <form onSubmit={handleConnectIp} className="pt-2 border-t border-slate-800 space-y-2">
            <label className="text-xs font-bold text-slate-300 block">Wireless ADB / Remote IP Connect</label>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                placeholder="192.168.1.42"
                value={adbIp}
                onChange={(e) => setAdbIp(e.target.value)}
                className="flex-1 min-w-[140px] bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-mono"
              />
              <input
                type="text"
                value={adbPort}
                onChange={(e) => setAdbPort(e.target.value)}
                className="w-20 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-mono"
              />
              <button
                type="submit"
                className="px-4 py-2 min-h-[38px] rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs cursor-pointer"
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

          <div className="rounded-xl bg-slate-950 border border-slate-800 p-4 space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold text-cyan-300">
              <Wifi className="w-4 h-4" />
              <span>Detected iOS USB / usbmuxd Targets ({devices?.ios.devices.length || 0})</span>
            </div>
            {devices?.ios.devices.length ? (
              devices.ios.devices.map((d) => (
                <div key={d.udid} className="text-xs font-mono text-slate-200">
                  {d.model || "iOS Device"} · {d.udid} ({d.transport})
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
      <RemoteUsbRelay appId={appId} />
    </div>
  );
};
