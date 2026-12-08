import React, { useEffect, useMemo, useState } from "react";
import { Play, Terminal, CheckCircle2, XCircle, Loader2, Download } from "lucide-react";
import { AppSummary, AuditPayload, StudioInfo, TargetContext, TestRun } from "../types";
import { exportRunReport } from "../utils/reportExport";

interface Props {
  audit: AuditPayload;
  activeApp: AppSummary | null;
  studioInfo: StudioInfo | null;
  runs: TestRun[];
  liveLogs: string[];
  targetContext: TargetContext | null;
  onRunStarted: (run: TestRun) => void;
}

const SUITE_CATALOG = [
  { id: "security", label: "Security & Edge Headers" },
  { id: "a11y", label: "Accessibility (WCAG 2.2 AA / Meta)" },
  { id: "api", label: "API & Edge Contracts" },
  { id: "routing", label: "Routing & Declared Views" },
  { id: "qa", label: "PWA Manifest & Offline QA" },
  { id: "unit", label: "Full Unit Suite" },
  { id: "e2e", label: "Cypress Multi-Device E2E" },
];

export const TestRunnerView: React.FC<Props> = ({
  audit,
  activeApp,
  studioInfo,
  runs,
  liveLogs,
  targetContext,
  onRunStarted,
}) => {
  const isCloud = studioInfo?.runtimeMode === "vercel-cloud";
  const hasLocalPreview = !isCloud && Boolean(activeApp?.localPreviewUrl);
  const allowedSuites = useMemo(
    () => SUITE_CATALOG.filter((s) => (audit.suites || []).includes(s.id)),
    [audit.suites]
  );

  const defaultSuiteIds = useMemo(
    () => allowedSuites.filter((s) => !["unit", "e2e"].includes(s.id)).map((s) => s.id),
    [allowedSuites]
  );

  const [selectedSuites, setSelectedSuites] = useState<string[]>(
    defaultSuiteIds.length ? defaultSuiteIds : allowedSuites.map((s) => s.id)
  );
  const [deviceProfile, setDeviceProfile] = useState(targetContext?.deviceProfile || "all");
  const [targetMode, setTargetMode] = useState<"emulated" | "adb" | "ios">("emulated");
  const [scenario, setScenario] = useState(
    targetContext?.scenario || `${audit.appName} Multi-Perspective Probe`
  );
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setSelectedSuites(defaultSuiteIds.length ? defaultSuiteIds : allowedSuites.map((s) => s.id));
    setErrorMsg(null);
  }, [audit.appId, allowedSuites, defaultSuiteIds]);

  useEffect(() => {
    if (targetContext?.deviceProfile) setDeviceProfile(targetContext.deviceProfile);
    if (targetContext?.scenario) setScenario(targetContext.scenario);
  }, [targetContext?.deviceProfile, targetContext?.scenario]);

  const effectiveTargetUrl =
    targetContext?.targetUrl ||
    (isCloud || !hasLocalPreview
      ? audit.liveUrl
      : activeApp?.localPreviewUrl || audit.localPreviewUrl || audit.liveUrl);

  const toggleSuite = (id: string) => {
    setSelectedSuites((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleExecute = async () => {
    if (selectedSuites.length === 0) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/runs/execute", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          appId: audit.appId,
          suites: selectedSuites,
          deviceProfile,
          targetMode,
          targetUrl: effectiveTargetUrl,
          scenario,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(json.error || `Run failed with HTTP ${res.status}`);
        return;
      }
      if (json.run) onRunStarted(json.run);
    } catch (err) {
      setErrorMsg(String(err instanceof Error ? err.message : err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleReportDownload = async (run: TestRun, format: "html" | "md" | "json") => {
    setErrorMsg(null);
    try {
      await exportRunReport(run, format, isCloud);
    } catch (err) {
      setErrorMsg(String(err instanceof Error ? err.message : err));
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[420px_1fr] gap-6">
      {/* Runner Configuration */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-5 space-y-5 self-start">
        <div>
          <h2 className="text-base font-bold text-white">Remote Automated Test Runner</h2>
          <p className="text-xs text-slate-400 mt-1">
            {isCloud || !hasLocalPreview
              ? `Cloud Live Probe verifies HTTP/edge security headers, PWA manifest, and declared routes for ${audit.appName}.`
              : `Trigger Vitest & Cypress suites for ${audit.appName} and stream live execution telemetry.`}
          </p>
        </div>

        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-[11px] text-emerald-200 font-mono space-y-0.5">
          <div>
            Target ({isCloud || !hasLocalPreview ? "Cloud Live Probe" : "Local"}):{" "}
            <span className="text-white break-all">{effectiveTargetUrl}</span>
          </div>
          {targetContext && (
            <div className="text-cyan-300">
              Synced from Emulator ({targetContext.deviceProfile.toUpperCase()} · {targetContext.routePath})
            </div>
          )}
        </div>

        <div className="space-y-2">
          <span className="text-xs font-bold text-slate-300 block">
            Select Test Scopes ({allowedSuites.length} available)
          </span>
          <div className="space-y-1.5">
            {allowedSuites.map((s) => (
              <label
                key={s.id}
                className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 cursor-pointer hover:border-slate-700 text-xs"
              >
                <input
                  type="checkbox"
                  checked={selectedSuites.includes(s.id)}
                  onChange={() => toggleSuite(s.id)}
                  className="rounded border-slate-600 bg-slate-900 text-cyan-500"
                />
                <span className="font-medium text-slate-200">{s.label}</span>
              </label>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="runner-device-profile" className="text-xs font-bold text-slate-300 block mb-1">
              Device Profile
            </label>
            <select
              id="runner-device-profile"
              value={deviceProfile}
              onChange={(e) => setDeviceProfile(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
            >
              <option value="all">All (Android/iOS/Tab/Desk)</option>
              <option value="android">Android (360×800)</option>
              <option value="ios">iOS Safari (390×844)</option>
              <option value="tablet">Tablet (768×1024)</option>
              <option value="desktop">Desktop (1440×900)</option>
            </select>
          </div>
          <div>
            <label htmlFor="runner-exec-mode" className="text-xs font-bold text-slate-300 block mb-1">
              Execution Mode
            </label>
            <select
              id="runner-exec-mode"
              value={targetMode}
              onChange={(e) => setTargetMode(e.target.value as "emulated" | "adb" | "ios")}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
            >
              <option value="emulated">Headless / Emulated</option>
              <option value="adb">USB / IP Android (ADB)</option>
              <option value="ios">Apple / Safari Inspector</option>
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="runner-scenario-tag" className="text-xs font-bold text-slate-300 block mb-1">
            Scenario Tag
          </label>
          <input
            id="runner-scenario-tag"
            type="text"
            value={scenario}
            onChange={(e) => setScenario(e.target.value)}
            className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
          />
        </div>

        {errorMsg && (
          <div className="rounded-xl border border-rose-800/60 bg-rose-950/30 px-3 py-2 text-xs text-rose-200 font-mono">
            {errorMsg}
          </div>
        )}

        <button
          type="button"
          disabled={submitting || selectedSuites.length === 0}
          onClick={handleExecute}
          className="w-full py-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 font-black text-xs flex items-center justify-center gap-2 cursor-pointer"
        >
          {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
          <span>Execute Selected Suites &amp; Generate Report</span>
        </button>
      </div>

      {/* Live WebSocket Terminal + Per-App Run History */}
      <div className="space-y-6">
        <div className="rounded-2xl border border-slate-800 bg-slate-950 overflow-hidden">
          <div className="bg-slate-900 border-b border-slate-800 px-4 py-3 flex items-center justify-between text-xs">
            <div className="flex items-center gap-2 font-bold text-cyan-300">
              <Terminal className="w-4 h-4" />
              <span>Execution Log Stream ({audit.appName})</span>
            </div>
            <span className="text-slate-400 font-mono">{liveLogs.length} lines</span>
          </div>
          <pre className="p-4 text-[11px] font-mono text-slate-300 h-72 overflow-y-auto whitespace-pre-wrap">
            {liveLogs.length > 0
              ? liveLogs.join("\n")
              : `Ready for ${audit.appName}. Select suites and click Execute to capture telemetry.`}
          </pre>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/80 overflow-hidden">
          <div className="border-b border-slate-800 px-4 py-3 text-sm font-bold text-white">
            Execution History &amp; Downloadable Reports ({runs.length})
          </div>
          <div className="divide-y divide-slate-800">
            {runs.length === 0 && (
              <p className="p-4 text-xs text-slate-400">
                No runs recorded yet for {audit.appName}.
              </p>
            )}
            {runs.map((run) => (
              <div
                key={run.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    {run.status === "PASSED" && <CheckCircle2 className="w-4 h-4 text-emerald-400" />}
                    {run.status === "FAILED" && <XCircle className="w-4 h-4 text-rose-400" />}
                    {run.status === "RUNNING" && <Loader2 className="w-4 h-4 text-cyan-400 animate-spin" />}
                    <span className="font-mono font-bold text-white">{run.id}</span>
                    <span className="px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 text-[10px] font-bold">
                      {run.deviceProfile} · {run.targetMode}
                    </span>
                  </div>
                  <p className="text-slate-400">
                    {run.scenario} · Suites:{" "}
                    <span className="font-mono text-slate-300">{run.suites.join(", ")}</span>
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleReportDownload(run, "html")}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-slate-950 font-bold cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>HTML</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleReportDownload(run, "md")}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold cursor-pointer"
                  >
                    MD
                  </button>
                  <button
                    type="button"
                    onClick={() => handleReportDownload(run, "json")}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold cursor-pointer"
                  >
                    JSON
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
