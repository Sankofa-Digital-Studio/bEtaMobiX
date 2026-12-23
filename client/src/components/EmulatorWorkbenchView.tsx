import { guarded, usePending, motion } from "../interaction";
import React, { useEffect, useRef, useState } from "react";
import { Smartphone, Tablet, Monitor, RotateCw, ExternalLink, Play, Send, Shield } from "lucide-react";
import { AppSummary, AuditPayload, DeviceScanPayload, StudioInfo, TargetContext } from "../types";

interface Props {
  audit: AuditPayload;
  activeApp: AppSummary | null;
  studioInfo: StudioInfo | null;
  devices: DeviceScanPayload | null;
  isRunActive?: boolean;
  targetContext: TargetContext | null;
  onUpdateTargetContext: (ctx: TargetContext) => void;
  onRunInRunner: (ctx: TargetContext) => void;
}

const PRESETS = {
  android: { label: "Android (Budget 360px)", w: 360, h: 800, badge: "Android 14 PWA" },
  ios: { label: "iPhone Safari PWA", w: 390, h: 844, badge: "iOS 18 WebKit" },
  tablet: { label: "Tablet (768px)", w: 768, h: 1024, badge: "iPadOS / Android Tab" },
  desktop: { label: "Desktop Chrome", w: 1280, h: 800, badge: "Desktop PWA" },
} as const;

type PresetKey = keyof typeof PRESETS;

export const EmulatorWorkbenchView: React.FC<Props> = ({
  audit,
  activeApp,
  studioInfo,
  devices,
  isRunActive = false,
  targetContext,
  onUpdateTargetContext,
  onRunInRunner,
}) => {
  const isCloud = studioInfo?.runtimeMode === "vercel-cloud";
  const hasLocalPreview = !isCloud && Boolean(activeApp?.localPreviewUrl);
  const declaredRoutes = audit.routes?.length
    ? audit.routes
    : [{ id: "home", label: `${audit.appName} Home — /`, path: "/" }];
  const defaultRoutePath = declaredRoutes[0].path;

  const [preset, setPreset] = useState<PresetKey>(
    (targetContext?.deviceProfile as PresetKey) in PRESETS
      ? (targetContext?.deviceProfile as PresetKey)
      : "android"
  );
  const [landscape, setLandscape] = useState(false);
  const [selectedRoutePath, setSelectedRoutePath] = useState(
    targetContext?.routePath || defaultRoutePath
  );
  const [routeOverride, setRouteOverride] = useState("");
  const [targetSource, setTargetSource] = useState<"local" | "live">(
    hasLocalPreview && targetContext?.targetSource !== "live" ? "local" : "live"
  );
  const [scenarioName, setScenarioName] = useState(
    targetContext?.scenario ||
      (audit.capabilities?.multiFaceDisguise
        ? "3-Face Stealth & Onboarding Isolation"
        : `${audit.appName} Multi-Device Verification`)
  );
  const [adbLaunchMsg, setAdbLaunchMsg] = useState<string | null>(null);
  const pending = usePending("devices");
  const stageRef = useRef<HTMLDivElement | null>(null);
  const revealPreview = () => {
    requestAnimationFrame(() => {
      const stage = stageRef.current;
      if (!stage?.getClientRects().length) return;
      const header = document.querySelector("header.sticky");
      const offset = (header?.getBoundingClientRect().bottom ?? 0) + 12;
      stage.scrollTop = 0;
      stage.scrollLeft = 0;
      window.scrollTo({
        top: window.scrollY + stage.getBoundingClientRect().top - offset,
        behavior: motion(),
      });
    });
  };
  const [stageWidth, setStageWidth] = useState(960);
  const [scaleMode, setScaleMode] = useState<"fit" | "actual">("fit");

  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      const measured = entries[0]?.contentRect?.width ?? 0;
      if (measured > 0) {
        setStageWidth(measured);
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!hasLocalPreview && targetSource === "local") {
      setTargetSource("live");
    }
  }, [hasLocalPreview, targetSource]);

  const localBase = activeApp?.localPreviewUrl || studioInfo?.localDistPreviewUrl || "";
  const baseUrl = targetSource === "local" && hasLocalPreview ? localBase : audit.liveUrl;
  const effectivePath = (routeOverride || selectedRoutePath || "/").replace(/^\//, "");
  const fullTargetUrl = `${baseUrl.replace(/\/$/, "")}/${effectivePath}`;

  const useProxy = targetSource === "live" || isCloud;
  const fragmentIndex = fullTargetUrl.indexOf("#");
  const proxyTarget = fragmentIndex < 0 ? fullTargetUrl : fullTargetUrl.slice(0, fragmentIndex);
  const routeFragment = fragmentIndex < 0 ? "" : fullTargetUrl.slice(fragmentIndex);
  const iframeSrc = useProxy
    ? `/api/emulator/proxy?url=${encodeURIComponent(proxyTarget)}${routeFragment}`
    : fullTargetUrl;

  const dims = PRESETS[preset];
  const frameW = landscape ? dims.h : dims.w;
  const frameH = landscape ? dims.w : dims.h;
  const fitScale = Math.min(1, Math.max(0.25, (stageWidth - 16) / frameW));
  const activeScale = scaleMode === "fit" ? fitScale : 1;

  const buildPageContext = (overrides: Partial<TargetContext> = {}): TargetContext => ({
    appId: audit.appId,
    targetSource: targetSource === "local" && hasLocalPreview ? "local" : "live",
    routePath: selectedRoutePath,
    targetUrl: new URL(selectedRoutePath, baseUrl).href,
    deviceProfile: preset,
    scenario: scenarioName,
    ...overrides,
  });

  const viewingResource = Boolean(routeOverride && !declaredRoutes.some(({ path }) => path === routeOverride));

  const handleLaunchOnAdb = guarded("devices", async () => {
    setAdbLaunchMsg("Sending VIEW intent to connected Android device...");
    try {
      const serial = devices?.adb.devices.find((d) => d.state === "device")?.serial || "";
      const res = await fetch("/api/devices/adb/launch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ serial, url: fullTargetUrl }),
      });
      const json = await res.json();
      setAdbLaunchMsg(
        json.ok
          ? `Launched on ADB device: ${fullTargetUrl}`
          : `ADB note: ${json.stderr || "No active device attached"}`
      );
    } catch (err) {
      setAdbLaunchMsg(String(err));
    }
  });

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[360px_1fr] gap-6">
      <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-5 space-y-5 self-start">
        <div>
          <h2 className="text-base font-bold text-white">Preview app</h2>
          <p className="text-xs text-slate-400 mt-1">
            See how <span className="text-cyan-300 font-semibold">{audit.appName}</span> looks at different screen sizes. Continue to checks to carry over this page and screen size.
          </p>
        </div>

        <div className="space-y-2">
          <span className="text-xs font-bold text-slate-300 block">Screen size</span>
          <div className="grid grid-cols-2 gap-2">
            {(Object.keys(PRESETS) as PresetKey[]).map((key) => {
              const Icon = key === "desktop" ? Monitor : key === "tablet" ? Tablet : Smartphone;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setPreset(key);
                    revealPreview();
                    onUpdateTargetContext(buildPageContext({ deviceProfile: key }));
                  }}
                  className={`px-3 py-2.5 rounded-xl border text-xs font-bold flex items-center gap-2 cursor-pointer transition-colors ${
                    preset === key
                      ? "bg-cyan-500 text-slate-950 border-cyan-400"
                      : "bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-700"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="min-w-0">{key.toUpperCase()}</span>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => { setLandscape((v) => !v); revealPreview(); }}
            className="w-full py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
          >
            <RotateCw className="w-3.5 h-3.5" />
            <span>
              Orientation: {landscape ? "Landscape" : "Portrait"} ({frameW}×{frameH})
            </span>
          </button>
        </div>

        <div className="space-y-2">
          <span className="text-xs font-bold text-slate-300 block">Which version to preview</span>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={!hasLocalPreview}
              onClick={() => { setTargetSource("local"); revealPreview(); }}
              title={
                !hasLocalPreview
                  ? isCloud
                    ? "Local dist preview requires running npm start locally."
                    : `No local dist preview registered for ${audit.appName}.`
                  : undefined
              }
              className={`py-2 rounded-xl text-xs font-bold border ${
                !hasLocalPreview
                  ? "bg-slate-950/60 text-slate-600 border-slate-800/60 cursor-not-allowed"
                  : targetSource === "local"
                  ? "bg-emerald-500 text-slate-950 border-emerald-400 cursor-pointer"
                  : "bg-slate-950 text-slate-300 border-slate-800 cursor-pointer"
              }`}
            >
              {!hasLocalPreview ? "Local copy unavailable" : "Local copy"}
            </button>
            <button
              type="button"
              onClick={() => { setTargetSource("live"); revealPreview(); }}
              className={`py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                targetSource === "live"
                  ? "bg-amber-500 text-slate-950 border-amber-400"
                  : "bg-slate-950 text-slate-300 border-slate-800"
              }`}
            >
              Published site
            </button>
          </div>
        </div>

        <div className="space-y-2">
          <label htmlFor="emulator-route-select" className="text-xs font-bold text-slate-300 block">
            {audit.capabilities?.multiFaceDisguise
              ? `Active Disguise Face (${declaredRoutes.length} Faces)`
              : "Page to preview"}
          </label>
          <select
            id="emulator-route-select"
            value={selectedRoutePath}
            onChange={(e) => {
              const nextPath = e.target.value;
              setSelectedRoutePath(nextPath);
              revealPreview();
              setRouteOverride("");
              onUpdateTargetContext(buildPageContext({ routePath: nextPath, targetUrl: new URL(nextPath, baseUrl).href }));
            }}
            className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
          >
            {declaredRoutes.map((r) => (
              <option key={r.id} value={r.path}>
                {r.label}
              </option>
            ))}
          </select>

          {audit.quickRoutes?.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => { setRouteOverride(""); revealPreview(); }}
                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-semibold cursor-pointer"
              >
                Selected Route
              </button>
              {audit.quickRoutes.map((chip) => (
                <button
                  key={chip.label}
                  type="button"
                  onClick={() => { setRouteOverride(chip.path); revealPreview(); }}
                  className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-semibold cursor-pointer"
                >
                  {chip.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-1.5">
          <label htmlFor="emulator-scenario-label" className="text-xs font-bold text-slate-300 block">
            Run name
          </label>
          <input
            id="emulator-scenario-label"
            type="text"
            value={scenarioName}
            onChange={(e) => setScenarioName(e.target.value)}
            className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
          />
        </div>

        <div className="space-y-2 pt-2 border-t border-slate-800">
          {viewingResource && (
            <p className="text-sm text-slate-300">You’re viewing an app file or API response. Checks will use the page selected above.</p>
          )}
          <button
            type="button"
            onClick={() => onRunInRunner(buildPageContext())}
            className="w-full py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black text-xs flex items-center justify-center gap-2 cursor-pointer"
          >
            <Play className="w-4 h-4" />
            <span>{viewingResource ? "Run checks on the selected page" : "Continue to checks"}</span>
          </button>

          <button
            type="button"
            disabled={pending || isRunActive}
            onClick={handleLaunchOnAdb}
            className="w-full py-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-emerald-300 border border-emerald-800/60 font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            <span>
              {isRunActive
                ? "ADB Launch Locked (Run Active)"
                : isCloud
                ? "Launch Scenario on ADB (Local Host Required)"
                : "Launch Scenario on USB/IP Android (ADB)"}
            </span>
          </button>

          <a
            href={fullTargetUrl}
            target="_blank"
            rel="noreferrer"
            className="w-full py-2 rounded-xl bg-slate-950 hover:bg-slate-800 text-slate-300 border border-slate-800 font-semibold text-xs flex items-center justify-center gap-2"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Open website in a new tab</span>
          </a>

          {adbLaunchMsg && <p className="text-[11px] text-cyan-300 font-mono">{adbLaunchMsg}</p>}
        </div>
      </div>

      {/* Interactive Sandboxed Device Frame */}
      <div
        ref={stageRef}
        className="rounded-2xl border border-slate-800 bg-slate-900/50 p-5 flex flex-col overflow-auto"
      >
        <div className="w-full flex items-center justify-between gap-2 text-xs text-slate-400 mb-4 flex-wrap">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-mono">
              {dims.badge} · {frameW}×{frameH}px · {Math.round(activeScale * 100)}%
            </span>
            <div className="inline-flex rounded-lg border border-slate-700 bg-slate-950 p-0.5 text-[10px] font-mono">
              <button
                type="button"
                aria-pressed={scaleMode === "fit"}
                onClick={() => { setScaleMode("fit"); revealPreview(); }}
                className={`px-2 py-0.5 rounded-md cursor-pointer transition-colors ${
                  scaleMode === "fit" ? "bg-cyan-500 text-slate-950 font-bold" : "text-slate-300 hover:text-white"
                }`}
              >
                Fit
              </button>
              <button
                type="button"
                aria-pressed={scaleMode === "actual"}
                onClick={() => { setScaleMode("actual"); revealPreview(); }}
                className={`px-2 py-0.5 rounded-md cursor-pointer transition-colors ${
                  scaleMode === "actual"
                    ? "bg-cyan-500 text-slate-950 font-bold"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                100%
              </button>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap min-w-0">
            {useProxy && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[10px] font-mono">
                <Shield className="w-3 h-3" />
                <span>Sandboxed Guest Storage</span>
              </span>
            )}
            <span className="font-mono text-cyan-400 max-w-full sm:max-w-md">{fullTargetUrl}</span>
          </div>
        </div>

        <div
          className="relative shrink-0 mx-auto"
          style={{
            width: Math.round(frameW * activeScale),
            height: Math.round(frameH * activeScale),
          }}
        >
          <div
            className="rounded-[28px] border-[6px] border-slate-700 bg-slate-950 shadow-2xl overflow-hidden flex flex-col origin-top-left"
            style={{
              width: frameW,
              height: frameH,
              transform: `scale(${activeScale})`,
              transformOrigin: "top left",
            }}
          >
            {preset === "ios" && !landscape && (
              <div className="h-6 bg-slate-950 flex items-center justify-center border-b border-slate-900">
                <div className="w-24 h-3.5 rounded-full bg-slate-800" />
              </div>
            )}
            <iframe
              key={iframeSrc}
              title={`Preview of ${audit.appName}`}
              src={iframeSrc}
              sandbox={
                useProxy
                  ? "allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox"
                  : undefined
              }
              className="w-full h-full bg-white border-0"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
