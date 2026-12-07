import React, { useState } from "react";
import { Play, Terminal, CheckCircle2, XCircle, Loader2, Download } from "lucide-react";
import { AuditPayload, StudioInfo, TestRun } from "../types";

interface Props {
  audit: AuditPayload;
  studioInfo: StudioInfo | null;
  runs: TestRun[];
  liveLogs: string[];
  initialDeviceProfile: string;
  initialScenario: string;
  onRunStarted: (run: TestRun) => void;
}

const ALL_SUITES = [
  { id: "security", label: "Security & Forensic Stealth" },
  { id: "a11y", label: "Accessibility (WCAG 2.2 AA / axe-core)" },
  { id: "api", label: "API & Edge Contracts" },
  { id: "routing", label: "Routing & Chameleon Faces" },
  { id: "qa", label: "PWA Manifest & Offline QA" },
  { id: "unit", label: "Full Unit Suite (40 files)" },
  { id: "e2e", label: "Cypress Multi-Device E2E" },
];

export const TestRunnerView: React.FC<Props> = ({
  audit,
  studioInfo,
  runs,
  liveLogs,
  initialDeviceProfile,
  initialScenario,
  onRunStarted,
}) => {
  const isCloud = studioInfo?.runtimeMode === "vercel-cloud";
  const [selectedSuites, setSelectedSuites] = useState<string[]>(["security", "a11y", "api", "routing", "qa"]);
  const [deviceProfile, setDeviceProfile] = useState(initialDeviceProfile || "all");
  const [targetMode, setTargetMode] = useState<"emulated" | "adb" | "ios">("emulated");
  const [scenario, setScenario] = useState(initialScenario || "Pre-Release Multi-Perspective Gate");
  const [submitting, setSubmitting] = useState(false);

  const toggleSuite = (id: string) => {
    setSelectedSuites((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleExecute = async () => {
    if (selectedSuites.length === 0) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/runs/execute", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          appId: audit.appId,
          suites: selectedSuites,
          deviceProfile,
          targetMode,
          targetUrl: isCloud ? audit.liveUrl : audit.localPreviewUrl,
          scenario,
        }),
      });
      const json = await res.json();
      if (json.run) onRunStarted(json.run);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCloudReport = async (run: TestRun, format: "html" | "md" | "json") => {
    const res = await fetch("/api/reports/render", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ run, format }),
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const blobUrl = URL.createObjectURL(blob);
    if (format === "html") {
      window.open(blobUrl, "_blank", "noopener,noreferrer");
    } else {
      const link = document.createElement("a");
      link.href = blobUrl;
      link.download = `${run.id}-audit.${format === "md" ? "md" : "json"}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
    }
    setTimeout(() => URL.revokeObjectURL(blobUrl), 15000);
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[420px_1fr] gap-6">
      {/* Runner Configuration */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-5 space-y-5 self-start">
        <div>
          <h2 className="text-base font-bold text-white">Remote Automated Test Runner</h2>
          <p className="text-xs text-slate-400 mt-1">
            {isCloud
              ? "Cloud Live Probe executes real HTTP/security header, manifest stealth, and 3-face route checks against the live Vercel target. For full local Cypress + USB ADB, run `npm start`."
              : "Trigger Vitest & Cypress suites from any browser worldwide and stream live execution telemetry."}
          </p>
        </div>

        {isCloud && (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-[11px] text-emerald-200 font-mono">
            Mode: Cloud Live Probe ({audit.liveUrl})
          </div>
        )}

        <div className="space-y-2">
          <label className="text-xs font-bold text-slate-300 block">Select Test Scopes</label>
          <div className="space-y-1.5">
            {ALL_SUITES.map((s) => (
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
            <label className="text-xs font-bold text-slate-300 block mb-1">Device Profile</label>
            <select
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
            <label className="text-xs font-bold text-slate-300 block mb-1">Execution Mode</label>
            <select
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
          <label className="text-xs font-bold text-slate-300 block mb-1">Scenario Tag</label>
          <input
            type="text"
            value={scenario}
            onChange={(e) => setScenario(e.target.value)}
            className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
          />
        </div>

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

      {/* Live WebSocket Terminal + Run History */}
      <div className="space-y-6">
        <div className="rounded-2xl border border-slate-800 bg-slate-950 overflow-hidden">
          <div className="bg-slate-900 border-b border-slate-800 px-4 py-3 flex items-center justify-between text-xs">
            <div className="flex items-center gap-2 font-bold text-cyan-300">
              <Terminal className="w-4 h-4" />
              <span>Live WebSocket Runner Stream</span>
            </div>
            <span className="text-slate-400 font-mono">{liveLogs.length} lines</span>
          </div>
          <pre className="p-4 text-[11px] font-mono text-slate-300 h-72 overflow-y-auto whitespace-pre-wrap">
            {liveLogs.length > 0
              ? liveLogs.join("\n")
              : "Ready. Select suites and click Execute to stream live Vitest / Cypress output."}
          </pre>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/80 overflow-hidden">
          <div className="border-b border-slate-800 px-4 py-3 text-sm font-bold text-white">
            Execution History &amp; Downloadable Reports
          </div>
          <div className="divide-y divide-slate-800">
            {runs.length === 0 && (
              <p className="p-4 text-xs text-slate-400">No runs recorded yet.</p>
            )}
            {runs.map((run) => (
              <div key={run.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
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
                    {run.scenario} · Suites: <span className="font-mono text-slate-300">{run.suites.join(", ")}</span>
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {isCloud ? (
                    <>
                      <button
                        type="button"
                        onClick={() => handleCloudReport(run, "html")}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-slate-950 font-bold cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>HTML</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCloudReport(run, "md")}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold cursor-pointer"
                      >
                        MD
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCloudReport(run, "json")}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold cursor-pointer"
                      >
                        JSON
                      </button>
                    </>
                  ) : (
                    <>
                      <a
                        href={`/api/runs/${run.id}/report?format=html`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-slate-950 font-bold"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>HTML</span>
                      </a>
                      <a
                        href={`/api/runs/${run.id}/report?format=md`}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold"
                      >
                        MD
                      </a>
                      <a
                        href={`/api/runs/${run.id}/report?format=json`}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold"
                      >
                        JSON
                      </a>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
