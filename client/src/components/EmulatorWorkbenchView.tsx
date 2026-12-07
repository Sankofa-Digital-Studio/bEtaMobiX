import React, { useEffect, useState } from "react";
import { Smartphone, Tablet, Monitor, RotateCw, ExternalLink, Play, Send } from "lucide-react";
import { AuditPayload, DeviceScanPayload, StudioInfo } from "../types";

interface Props {
  audit: AuditPayload;
  studioInfo: StudioInfo | null;
  devices: DeviceScanPayload | null;
  onRunInRunner: (opts: { deviceProfile: string; targetUrl: string; scenario: string }) => void;
}

const PRESETS = {
  android: { label: "Android (Budget 360px)", w: 360, h: 800, badge: "Android 14 PWA" },
  ios: { label: "iPhone Safari PWA", w: 390, h: 844, badge: "iOS 18 WebKit" },
  tablet: { label: "Tablet (768px)", w: 768, h: 1024, badge: "iPadOS / Android Tab" },
  desktop: { label: "Desktop Chrome", w: 1280, h: 800, badge: "Desktop PWA" },
} as const;

type PresetKey = keyof typeof PRESETS;

const ACTIVE_FACES = [
  { value: "1", label: "Face 1 · PowerCalc SA (Default) — ?face=1" },
  { value: "2", label: "Face 2 · Well of Christ · Kingsmen Player — ?face=2" },
  { value: "4", label: "Face 4 · App Launcher (SA Redesign Staged) — ?face=4" },
];

export const EmulatorWorkbenchView: React.FC<Props> = ({ audit, studioInfo, devices, onRunInRunner }) => {
  const [preset, setPreset] = useState<PresetKey>("android");
  const [landscape, setLandscape] = useState(false);
  const [face, setFace] = useState("1");
  const [routeSuffix, setRouteSuffix] = useState("");
  const isCloud = studioInfo?.runtimeMode === "vercel-cloud";
  const [targetSource, setTargetSource] = useState<"local" | "live">(isCloud ? "live" : "local");
  const [scenarioName, setScenarioName] = useState("3-Face Stealth & Onboarding Isolation");
  const [adbLaunchMsg, setAdbLaunchMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isCloud) {
      setTargetSource("live");
    }
  }, [isCloud]);

  const localBase = studioInfo?.localDistPreviewUrl || "http://127.0.0.1:4174";
  const baseUrl = targetSource === "local" ? localBase : audit.liveUrl;
  const fullTargetUrl = `${baseUrl.replace(/\/$/, "")}/${routeSuffix ? routeSuffix.replace(/^\//, "") : `?face=${face}`}`;

  // Local hardened preview (:4174) loads directly in iframe so ?face=1/2/4 & history work natively!
  const iframeSrc =
    targetSource === "local"
      ? fullTargetUrl
      : `/api/emulator/proxy?url=${encodeURIComponent(fullTargetUrl)}`;

  const dims = PRESETS[preset];
  const frameW = landscape ? dims.h : dims.w;
  const frameH = landscape ? dims.w : dims.h;

  const handleLaunchOnAdb = async () => {
    setAdbLaunchMsg("Sending VIEW intent to connected Android device...");
    try {
      const serial = devices?.adb.devices.find((d) => d.state === "device")?.serial || "";
      const res = await fetch("/api/devices/adb/launch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ serial, url: fullTargetUrl }),
      });
      const json = await res.json();
      setAdbLaunchMsg(json.ok ? `Launched on ADB device: ${fullTargetUrl}` : `ADB note: ${json.stderr || "No active device attached"}`);
    } catch (err) {
      setAdbLaunchMsg(String(err));
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[360px_1fr] gap-6">
      <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-5 space-y-5 self-start">
        <div>
          <h2 className="text-base font-bold text-white">Device &amp; Scenario Workbench</h2>
          <p className="text-xs text-slate-400 mt-1">
            Switch between the 3 active faces (PowerCalc SA, Well of Christ Kingsmen Player, App Launcher) across Android, iOS, Tablet &amp; Desktop.
          </p>
        </div>

        <div className="space-y-2">
          <label className="text-xs font-bold text-slate-300 block">Device Profile</label>
          <div className="grid grid-cols-2 gap-2">
            {(Object.keys(PRESETS) as PresetKey[]).map((key) => {
              const Icon = key === "desktop" ? Monitor : key === "tablet" ? Tablet : Smartphone;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setPreset(key)}
                  className={`px-3 py-2.5 rounded-xl border text-xs font-bold flex items-center gap-2 cursor-pointer transition-colors ${
                    preset === key
                      ? "bg-cyan-500 text-slate-950 border-cyan-400"
                      : "bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-700"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{key.toUpperCase()}</span>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => setLandscape((v) => !v)}
            className="w-full py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
          >
            <RotateCw className="w-3.5 h-3.5" />
            <span>Orientation: {landscape ? "Landscape" : "Portrait"} ({frameW}×{frameH})</span>
          </button>
        </div>

        <div className="space-y-2">
          <label className="text-xs font-bold text-slate-300 block">Environment Target</label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={isCloud}
              onClick={() => setTargetSource("local")}
              title={isCloud ? "Local dist preview (:4174) requires running npm start locally." : undefined}
              className={`py-2 rounded-xl text-xs font-bold border ${
                isCloud
                  ? "bg-slate-950/60 text-slate-600 border-slate-800/60 cursor-not-allowed"
                  : targetSource === "local"
                  ? "bg-emerald-500 text-slate-950 border-emerald-400 cursor-pointer"
                  : "bg-slate-950 text-slate-300 border-slate-800 cursor-pointer"
              }`}
            >
              {isCloud ? "Local Only (:4174)" : "Hardened Build (:4174)"}
            </button>
            <button
              type="button"
              onClick={() => setTargetSource("live")}
              className={`py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                targetSource === "live" ? "bg-amber-500 text-slate-950 border-amber-400" : "bg-slate-950 text-slate-300 border-slate-800"
              }`}
            >
              Live Vercel
            </button>
          </div>
        </div>

        <div className="space-y-2">
          <label className="text-xs font-bold text-slate-300 block">Active Disguise Face (3 Faces)</label>
          <select
            aria-label="Active Disguise Face"
            value={face}
            onChange={(e) => {
              setFace(e.target.value);
              setRouteSuffix("");
            }}
            className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
          >
            {ACTIVE_FACES.map((f) => (
              <option key={f.value} value={f.value}>
                {f.label}
              </option>
            ))}
          </select>
          <div className="flex flex-wrap gap-1.5">
            {[
              { label: "Selected Face", route: "" },
              { label: "Support Shortcut", route: "?diag=support-desk" },
              { label: "Invalid Beacon", route: "?track=invalid-token" },
            ].map((chip) => (
              <button
                key={chip.label}
                type="button"
                onClick={() => setRouteSuffix(chip.route)}
                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-semibold cursor-pointer"
              >
                {chip.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-bold text-slate-300 block">Scenario Label (Logged in Report)</label>
          <input
            type="text"
            value={scenarioName}
            onChange={(e) => setScenarioName(e.target.value)}
            className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
          />
        </div>

        <div className="space-y-2 pt-2 border-t border-slate-800">
          <button
            type="button"
            onClick={() =>
              onRunInRunner({
                deviceProfile: preset,
                targetUrl: fullTargetUrl,
                scenario: scenarioName,
              })
            }
            className="w-full py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black text-xs flex items-center justify-center gap-2 cursor-pointer"
          >
            <Play className="w-4 h-4" />
            <span>Run Automated Suite for {preset.toUpperCase()}</span>
          </button>

          <button
            type="button"
            onClick={handleLaunchOnAdb}
            className="w-full py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-emerald-800/60 font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            <span>
              {isCloud ? "Launch Scenario on ADB (Local Host Required)" : "Launch Scenario on USB/IP Android (ADB)"}
            </span>
          </button>

          <a
            href={fullTargetUrl}
            target="_blank"
            rel="noreferrer"
            className="w-full py-2 rounded-xl bg-slate-950 hover:bg-slate-800 text-slate-300 border border-slate-800 font-semibold text-xs flex items-center justify-center gap-2"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Open Direct Origin Window</span>
          </a>

          {adbLaunchMsg && <p className="text-[11px] text-cyan-300 font-mono">{adbLaunchMsg}</p>}
        </div>
      </div>

      {/* Interactive Device Frame */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-5 flex flex-col items-center overflow-auto">
        <div className="w-full flex items-center justify-between text-xs text-slate-400 mb-4">
          <span className="font-mono">{dims.badge} · {frameW}×{frameH}px</span>
          <span className="font-mono text-cyan-400 truncate max-w-md">{fullTargetUrl}</span>
        </div>

        <div
          className="rounded-[28px] border-[6px] border-slate-700 bg-slate-950 shadow-2xl overflow-hidden flex flex-col shrink-0"
          style={{ width: Math.min(frameW, 1100), height: Math.min(frameH, 760) }}
        >
          {preset === "ios" && !landscape && (
            <div className="h-6 bg-slate-950 flex items-center justify-center border-b border-slate-900">
              <div className="w-24 h-3.5 rounded-full bg-slate-800" />
            </div>
          )}
          <iframe
            key={iframeSrc}
            title="_bEtaMobiX Device Emulator Preview"
            src={iframeSrc}
            className="w-full h-full bg-white border-0"
          />
        </div>
      </div>
    </div>
  );
};
