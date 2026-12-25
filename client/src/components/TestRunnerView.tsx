import { guarded, usePending, reveal } from "../interaction";
import React, { useEffect, useMemo, useState } from "react";
import {
  Play,
  Pause,
  Square,
  Terminal,
  CheckCircle2,
  XCircle,
  Loader2,
  Download,
  Camera,
  AlertTriangle,
  Eye,
  MessageSquarePlus,
  Apple,
  Smartphone,
} from "lucide-react";
import {
  AppSummary,
  AuditPayload,
  DeviceScanPayload,
  EvidenceItem,
  RemoteUsbDevice,
  StudioInfo,
  TargetContext,
  TestRun,
} from "../types";
import { exportRunReport, ReportFormat } from "../utils/reportExport";

interface Props {
  audit: AuditPayload;
  activeApp: AppSummary | null;
  studioInfo: StudioInfo | null;
  devices: DeviceScanPayload | null;
  remoteDevices?: RemoteUsbDevice[];
  isAnyRunActive: boolean;
  runs: TestRun[];
  liveLogs: string[];
  targetContext: TargetContext | null;
  onRunStarted: (run: TestRun) => void;
  onRunUpdated: (run: TestRun) => void;
}

const SUITE_CATALOG = [
  { id: "security", label: "Security headers" },
  { id: "a11y", label: "Page setup for accessibility" },
  { id: "api", label: "Server response" },
  { id: "routing", label: "Registered pages" },
  { id: "qa", label: "Installation setup" },
  { id: "unit", label: "Code tests (unit tests)" },
  { id: "e2e", label: "Browser journeys (Cypress)" },
];

export const TestRunnerView: React.FC<Props> = ({
  audit,
  activeApp,
  studioInfo,
  devices,
  remoteDevices = [],
  isAnyRunActive,
  runs,
  liveLogs,
  targetContext,
  onRunStarted,
  onRunUpdated,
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
  const [targetMode, setTargetMode] = useState<"emulated" | "adb" | "ios" | "remote-webusb">("emulated");
  const [selectedRemoteDeviceId, setSelectedRemoteDeviceId] = useState<string>("");
  const [scenario, setScenario] = useState(
    targetContext?.scenario || `${audit.appName} website checks`
  );
  const [testMode, setTestMode] = useState<boolean>(audit.appId === "umk-commercial" && hasLocalPreview);
  const [interactivePause, setInteractivePause] = useState<boolean>(false);
  const [expandedGalleryRunId, setExpandedGalleryRunId] = useState<string | null>(null);
  const [expandedCommentsRunId, setExpandedCommentsRunId] = useState<string | null>(null);
  const [commentTextByRun, setCommentTextByRun] = useState<Record<string, string>>({});
  const [commentStepByRun, setCommentStepByRun] = useState<Record<string, string>>({});
  const [commentTypeByRun, setCommentTypeByRun] = useState<Record<string, string>>({});
  const [galleryDeviceFilter, setGalleryDeviceFilter] = useState<"all" | "android" | "ios">("all");
  const [startedRunId, setStartedRunId] = useState<string | null>(null);
  const launching = usePending("checks", "cypress");
  const controlling = usePending("control");
  const commenting = usePending("comment");
  const exporting = usePending("report");
  const [submitting, setSubmitting] = useState(false);
  const [cypressError, setCypressError] = useState<string | null>(null);
  const [interactiveLaunchMsg, setInteractiveLaunchMsg] = useState<string | null>(null);
  const [startError, setStartError] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  useEffect(() => { if (errorMsg) reveal("runner-error"); }, [errorMsg]);

  useEffect(() => {
    setSelectedSuites(defaultSuiteIds.length ? defaultSuiteIds : allowedSuites.map((s) => s.id));
    setTargetMode("emulated");
    setTestMode(audit.appId === "umk-commercial" && hasLocalPreview);
    setErrorMsg(null);
  }, [audit.appId, allowedSuites, defaultSuiteIds, hasLocalPreview]);

  useEffect(() => {
    if (targetContext?.deviceProfile) setDeviceProfile(targetContext.deviceProfile);
    if (targetContext?.scenario) setScenario(targetContext.scenario);
  }, [targetContext?.deviceProfile, targetContext?.scenario]);

  const evidencePreview = !isCloud ? activeApp?.evidencePreviewUrl : undefined;
  const evidenceOnly = Boolean(testMode && evidencePreview);
  const effectiveTargetUrl =
    (evidenceOnly && evidencePreview) ||
    targetContext?.targetUrl ||
    (isCloud || !hasLocalPreview
      ? audit.liveUrl
      : activeApp?.localPreviewUrl || audit.localPreviewUrl || audit.liveUrl);

  const useWebsiteChecks = isCloud || (!testMode && !interactivePause && targetMode === "emulated" &&
    (!hasLocalPreview || targetContext?.targetSource === "live"));

  const toggleSuite = (id: string) => {
    setSelectedSuites((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleExecute = guarded("checks", async () => {
    if (isAnyRunActive || (selectedSuites.length === 0 && !testMode)) return;
    setSubmitting(true);
    reveal("check-result");
    setStartError(null);
    try {
      const res = await fetch("/api/runs/execute", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          appId: audit.appId,
          suites: evidenceOnly ? [] : selectedSuites,
          testMode,
          interactivePause,
          deviceProfile,
          targetMode: useWebsiteChecks ? "cloud-probe" : targetMode,
          deviceSerial: targetMode === "remote-webusb" ? (selectedRemoteDeviceId || remoteDevices[0]?.id || "") : "",
          targetUrl: effectiveTargetUrl,
          scenario,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStartError(json.error || `Run failed with HTTP ${res.status}`);
        return;
      }
      if (!json.run) {
        setStartError("The host did not return a run. Try again.");
        return;
      }
      if (testMode) setExpandedGalleryRunId(json.run.id);
      setStartedRunId(json.run.id);
      onRunStarted(json.run);
    } catch (err) {
      setStartError(String(err instanceof Error ? err.message : err));
    } finally {
      setSubmitting(false);
    }
  });

  const handleOpenInteractiveCypress = guarded("cypress", async () => {
    setCypressError(null);
    reveal("cypress-action");
    setInteractiveLaunchMsg("Checking Cypress on the host computer…");
    try {
      const res = await fetch("/api/cypress/interactive", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ appId: audit.appId, targetUrl: effectiveTargetUrl }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.ok) {
        setCypressError(json.error || `Interactive Cypress launch failed (HTTP ${res.status})`);
        setInteractiveLaunchMsg(null);
        return;
      }
      setInteractiveLaunchMsg(json.message || "Interactive Cypress opened.");
    } catch (err) {
      setCypressError(String(err instanceof Error ? err.message : err));
      setInteractiveLaunchMsg(null);
    }
  });

  const handleRunControl = guarded("control", async (runId: string, action: "pause" | "resume" | "abort") => {
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/runs/${encodeURIComponent(runId)}/${action}`, {
        method: "POST",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(json.error || `Failed to ${action} run`);
        return;
      }
      if (json.run) onRunUpdated(json.run);
    } catch (err) {
      setErrorMsg(String(err instanceof Error ? err.message : err));
    }
  });

  const handleAddComment = guarded("comment", async (runId: string) => {
    const text = (commentTextByRun[runId] || "").trim();
    if (!text) return;
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/runs/${encodeURIComponent(runId)}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text,
          step: commentStepByRun[runId] || "Interactive Review",
          actionType: commentTypeByRun[runId] || "comment",
          author: "QA Reviewer",
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(json.error || `Failed to save comment`);
        return;
      }
      setCommentTextByRun((prev) => ({ ...prev, [runId]: "" }));
      if (json.run) onRunUpdated(json.run);
    } catch (err) {
      setErrorMsg(String(err instanceof Error ? err.message : err));
    }
  });

  const handleReportDownload = guarded("report", async (run: TestRun, format: ReportFormat) => {
    setErrorMsg(null);
    try {
      await exportRunReport(run, format, isCloud);
    } catch (err) {
      setErrorMsg(String(err instanceof Error ? err.message : err));
    }
  });

  const connectedAndroid = devices?.adb.devices.filter((d) => d.state === "device") || [];
  const connectedIos = devices?.ios.devices || [];

  const resultRun = startedRunId ? runs.find((run) => run.id === startedRunId) : runs[0];
  const resultMessages: Record<TestRun["status"], string> = {
    QUEUED: "Your checks are waiting to start.",
    RUNNING: "Checks are running. The result will appear here.",
    PAUSED: "Checks are paused. Resume from the run controls when you are ready.",
    PASSED: "The checks in this run passed. The list below shows what was checked.",
    FAILED: "This run did not pass. Review any checks marked Needs attention, then open the run log for details.",
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[420px_1fr] gap-6">
      <section id="check-result" aria-labelledby="check-result-title" className="rounded-2xl border border-slate-700 bg-slate-900 p-4 xl:col-span-2">
        <h2 id="check-result-title" className="font-bold text-white">Check result</h2>
        <p role="status" className="mt-1 text-sm text-slate-200">
          {startError ? "Checks couldn’t start." : submitting
            ? "Starting your checks…"
            : resultRun
              ? (startedRunId ? "" : "Most recent run. ") + resultMessages[resultRun.status]
              : "Your result will appear here. Keep the suggested checks or change the selection, then choose Run selected checks."}
        </p>
        {startError && <p role="alert" className="mt-2 text-sm text-rose-200">{startError}</p>}
        {!startError && !submitting && resultRun && resultRun.results.length > 0 && (
          <ul className="mt-2 space-y-1 text-sm">
            {resultRun.results.map((result, index) => (
              <li key={index} className="break-words">
                <strong className={result.status === "PASSED" ? "text-emerald-300" : "text-rose-300"}>
                  {result.status === "PASSED" ? "Passed" : "Needs attention"}
                </strong>
                {" · "}
                {result.suite === "local-workspace"
                  ? "The app source needed for these checks is missing from this computer."
                  : resultRun.targetMode === "cloud-probe" && result.suite.startsWith("e2e ")
                    ? "Website page responses"
                    : resultRun.targetMode === "cloud-probe" && result.suite.startsWith("unit ")
                      ? "Page and installation information"
                      : SUITE_CATALOG.find(({ id }) => id === result.suite.split(" ")[0])?.label || result.suite}
              </li>
            ))}
          </ul>
        )}
      </section>
      {/* Runner Configuration */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-5 space-y-5 self-start">
        <div>
          <h2 className="text-base font-bold text-white">Run checks</h2>
          <p className="text-xs text-slate-400 mt-1">
            {evidenceOnly ? "Run the sample-work preview in two simulated viewports." : useWebsiteChecks
              ? `Check how the published site for ${audit.appName} responds. These checks use web requests.`
              : `Run selected checks for ${audit.appName} using the app workspace on this computer.`}
          </p>
        </div>

        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-[11px] text-emerald-200 font-mono space-y-0.5">
          <div>
            Page to check ({evidenceOnly ? "practice preview" : useWebsiteChecks ? "published website" : "app workspace"}):{" "}
            <span className="text-white break-all">{effectiveTargetUrl}</span>
          </div>
          {targetContext && !evidenceOnly && (
            <div className="text-cyan-300">
              From your preview ({targetContext.deviceProfile.toUpperCase()} · {targetContext.routePath})
            </div>
          )}
        </div>

        <div className="space-y-2">
          <span className="text-xs font-bold text-slate-300 block">
            Choose what to check
          </span>
          <div className="space-y-1.5">
            {allowedSuites.map((s) => (
              <label
                key={s.id}
                className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 cursor-pointer hover:border-slate-700 text-xs"
              >
                <input
                  type="checkbox"
                  disabled={evidenceOnly}
                  checked={!evidenceOnly && selectedSuites.includes(s.id)}
                  onChange={() => toggleSuite(s.id)}
                  className="rounded border-slate-600 bg-slate-900 text-cyan-500"
                />
                <span className="font-medium text-slate-200">
                  {useWebsiteChecks && s.id === "e2e" ? "Website page responses" :
                    useWebsiteChecks && s.id === "unit" ? "Page and installation information" : s.label}
                </span>
              </label>
            ))}
          </div>
        </div>

        <details className="space-y-3 rounded-xl border border-slate-700 p-3">
          <summary className="cursor-pointer text-sm font-semibold text-slate-200">Advanced check settings</summary>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="runner-device-profile" className="text-xs font-bold text-slate-300 block mb-1">
                Screen size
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
                How to run checks
              </label>
              <select
                id="runner-exec-mode"
                disabled={testMode}
                value={targetMode}
                onChange={(e) =>
                  setTargetMode(e.target.value as "emulated" | "adb" | "ios" | "remote-webusb")
                }
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
              >
                <option value="emulated">Automatic checks (suggested)</option>
                <option value="adb">Android via host ADB</option>
                <option value="ios">Apple / Safari Inspector</option>
                <option disabled value="remote-webusb">Remote Android USB is available in Device Lab</option>
              </select>
            </div>
          </div>

          {targetMode === "remote-webusb" && (
            <div>
              <label htmlFor="runner-remote-device" className="text-xs font-bold text-slate-300 block mb-1">
                Target Remote Browser-USB Phone
              </label>
              <select
                id="runner-remote-device"
                value={selectedRemoteDeviceId || remoteDevices[0]?.id || ""}
                onChange={(e) => setSelectedRemoteDeviceId(e.target.value)}
                className="w-full bg-slate-950 border border-emerald-700/60 rounded-xl px-3 py-2 text-xs text-white"
              >
                {remoteDevices.length === 0 ? (
                  <option value="">No remote WebUSB phone connected</option>
                ) : (
                  remoteDevices.map((rd) => (
                    <option key={rd.id} value={rd.id}>
                      {rd.model} ({rd.ownerLabel} · {rd.serial})
                    </option>
                  ))
                )}
              </select>
            </div>
          )}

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

          {/* Dual-Device Test Mode Toggle */}
          <label className="flex items-start gap-2.5 p-3 rounded-xl border border-cyan-500/30 bg-cyan-500/10 cursor-pointer">
            <input
              type="checkbox"
              checked={testMode}
              disabled={(!hasLocalPreview && !evidencePreview) || targetMode !== "emulated"}
              onChange={(e) => setTestMode(e.target.checked)}
              className="mt-0.5 rounded border-slate-600 bg-slate-900 text-cyan-500"
            />
            <div className="space-y-0.5 text-xs">
              <div className="flex items-center gap-1.5 font-bold text-cyan-200">
                <Camera className="w-3.5 h-3.5" />
                <span>Test Mode · two simulated viewports</span>
              </div>
              <p className="text-[11px] text-slate-300 leading-relaxed">
                {evidencePreview
                  ? "Run only the disclosure and quiz scenarios on the ComputeLab practice preview. These use a clean browser with no attached devices. Turn off to return to the selected page and checks."
                  : hasLocalPreview
                    ? "Capture 360×800 and 390×844 browser views. Physical captures require a separate request in Device Lab."
                    : "Start Studio locally with a registered preview to collect screenshots."}
              </p>
            </div>
          </label>

          {/* Interactive Pause & Comment Mode */}
          <label className="flex items-start gap-2.5 p-3 rounded-xl border border-amber-500/30 bg-amber-500/10 cursor-pointer">
            <input
              type="checkbox"
              checked={interactivePause}
              disabled={isCloud}
              onChange={(e) => setInteractivePause(e.target.checked)}
              className="mt-0.5 rounded border-slate-600 bg-slate-900 text-amber-500"
            />
            <div className="space-y-0.5 text-xs">
              <div className="flex items-center gap-1.5 font-bold text-amber-200">
                <Pause className="w-3.5 h-3.5" />
                <span>Interactive Step-Pause &amp; Comment Mode</span>
              </div>
              <p className="text-[11px] text-slate-300 leading-relaxed">
                Pauses between suites so you can inspect live logs, add reviewer comments/bug flags, and resume or abort.
              </p>
            </div>
          </label>

        </details>

        {errorMsg && <p id="runner-error" role="alert" className="text-sm text-rose-200">{errorMsg}</p>}
        <div className="space-y-2">
          <button
            type="button"
            disabled={launching || submitting || isAnyRunActive || (selectedSuites.length === 0 && !testMode)}
            onClick={handleExecute}
            className="w-full py-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 font-black text-xs flex items-center justify-center gap-2 cursor-pointer"
          >
            {submitting || isAnyRunActive ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
            <span>
              {isAnyRunActive
                ? "Checks are running"
                : submitting ? "Starting checks…" : "Run selected checks"}
            </span>
          </button>

          {(startedRunId || startError) && (
            <a href="#check-result" onClick={event => { event.preventDefault(); reveal("check-result"); }} className="inline-flex min-h-11 items-center text-sm text-cyan-300 underline underline-offset-4">
              Read the check result
            </a>
          )}
          {!isCloud && (
            <details className="rounded-xl border border-slate-700 p-3 text-sm">
              <summary className="cursor-pointer font-semibold">Cypress on the host computer</summary>
              <p className="my-2 text-slate-300">Cypress opens a separate desktop window on the computer running Studio. Choose a test there and read its results in that window.</p>
              <button type="button" id="cypress-action" onClick={handleOpenInteractiveCypress} disabled={launching || isAnyRunActive} className="min-h-11 rounded-lg border border-slate-600 px-3 font-semibold disabled:opacity-50">
                Open Cypress on host
              </button>
              {cypressError && <p role="alert" className="mt-2 text-rose-200">Cypress couldn’t start. {cypressError}</p>}
              {interactiveLaunchMsg && <p role="status" className="mt-2 text-cyan-200">{interactiveLaunchMsg}</p>}
            </details>
          )}
        </div>
      </div>

      {/* Live WebSocket Terminal + Per-App Run History */}
      <div className="space-y-6">
        {(connectedAndroid.length > 0 || connectedIos.length > 0) && (
          <div
            aria-live="polite"
            className="rounded-2xl border border-slate-800 bg-slate-900/80 p-3.5 flex flex-wrap items-center gap-3 text-xs"
          >
            {connectedAndroid.map((d) => (
              <div
                key={d.serial}
                className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-emerald-950/60 border border-emerald-500/40 text-emerald-200"
              >
                <Smartphone className="w-4 h-4 text-emerald-400 shrink-0" />
                <span className="font-bold">Android: {d.model}</span>
                <span className="font-mono text-[10px] text-emerald-300/80">
                  {isAnyRunActive ? "· Active" : `· ${d.transport}`}
                </span>
              </div>
            ))}
            {connectedIos.map((d) => (
              <div
                key={d.udid}
                className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-sky-950/70 border border-sky-400/50 text-sky-100"
              >
                <Apple className="w-4 h-4 text-sky-400 shrink-0" />
                <span className="w-2 h-2 rounded-full bg-sky-400 animate-pulse shrink-0" />
                <span className="font-bold">iOS: {d.model || "Apple Device"}</span>
                <span className="font-mono text-[10px] text-sky-300">
                  {isAnyRunActive
                    ? "· Testing iOS (390×844) + USB Snapshot Active"
                    : `· Connected (${devices?.ios.tool || "usbmuxd"})`}
                </span>
              </div>
            ))}
          </div>
        )}
        <div className="rounded-2xl border border-slate-800 bg-slate-950 overflow-hidden">
          <div className="bg-slate-900 border-b border-slate-800 px-4 py-3 flex items-center justify-between text-xs">
            <div className="flex items-center gap-2 font-bold text-cyan-300">
              <Terminal className="w-4 h-4" />
              <span>Run log ({audit.appName})</span>
            </div>
            <span className="text-slate-400 font-mono">{liveLogs.length} lines</span>
          </div>
          <pre className="p-4 text-[11px] font-mono text-slate-300 h-72 overflow-y-auto whitespace-pre-wrap">
            {liveLogs.length > 0
              ? liveLogs.join("\n")
              : `Ready for ${audit.appName}. Run a check to see its technical details here.`}
          </pre>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/80 overflow-hidden">
          <div className="border-b border-slate-800 px-4 py-3 text-sm font-bold text-white">
            Past runs and reports ({runs.length})
          </div>
          <div className="divide-y divide-slate-800">
            {runs.length === 0 && (
              <p className="p-4 text-xs text-slate-400">
                No runs recorded yet for {audit.appName}.
              </p>
            )}
            {runs.map((run) => {
              const gallery = Array.isArray(run.evidenceGallery) ? run.evidenceGallery : [];
              const isExpanded = expandedGalleryRunId === run.id;
              const filteredGallery = gallery.filter(
                (g: EvidenceItem) => galleryDeviceFilter === "all" || g.device === galleryDeviceFilter
              );
              return (
                <div key={run.id} className="p-4 space-y-3 text-xs">
                  <div className="flex flex-col gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        {run.status === "PASSED" && <CheckCircle2 className="w-4 h-4 text-emerald-400" />}
                        {run.status === "FAILED" && <XCircle className="w-4 h-4 text-rose-400" />}
                        {(run.status === "RUNNING" || run.status === "QUEUED") && (
                          <Loader2 className="w-4 h-4 text-cyan-400 animate-spin" />
                        )}
                        {run.status === "PAUSED" && <Pause className="w-4 h-4 text-amber-400" />}
                        <span className="font-mono font-bold text-white">{run.id}</span>
                        <span className="px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 text-[10px] font-bold">
                          {run.status}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 text-[10px] font-bold">
                          {run.deviceProfile} · {run.targetMode}
                        </span>
                        {gallery.length > 0 && (
                          <span className="px-2 py-0.5 rounded-full bg-cyan-950 border border-cyan-700/50 text-cyan-300 text-[10px] font-bold">
                            {gallery.length} before/after captures
                          </span>
                        )}
                      </div>
                      <p className="text-slate-400">
                        {run.scenario} · Suites:{" "}
                        <span className="font-mono text-slate-300">{run.suites.join(", ")}</span>
                      </p>
                    </div>

                    <div className="flex items-center justify-center gap-2 flex-wrap">
                      {!isCloud && run.status === "RUNNING" && (
                        <button
                          type="button"
                          disabled={controlling} onClick={() => handleRunControl(run.id, "pause")}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold cursor-pointer"
                        >
                          <Pause className="w-3.5 h-3.5" />
                          <span>Pause</span>
                        </button>
                      )}
                      {!isCloud && run.status === "PAUSED" && (
                        <>
                          <button
                            type="button"
                            disabled={controlling} onClick={() => handleRunControl(run.id, "resume")}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold cursor-pointer"
                          >
                            <Play className="w-3.5 h-3.5" />
                            <span>Resume</span>
                          </button>
                          <button
                            type="button"
                            disabled={controlling} onClick={() => handleRunControl(run.id, "abort")}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold cursor-pointer"
                          >
                            <Square className="w-3.5 h-3.5" />
                            <span>Abort</span>
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        aria-expanded={expandedCommentsRunId === run.id}
                        onClick={() =>
                          { setExpandedCommentsRunId(expandedCommentsRunId === run.id ? null : run.id); reveal("comments-" + run.id); }
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-200 font-semibold cursor-pointer"
                      >
                        <MessageSquarePlus className="w-3.5 h-3.5" />
                        <span>Comments ({(run.comments || []).length})</span>
                      </button>
                      {gallery.length > 0 && (
                        <button
                          type="button"
                          aria-expanded={isExpanded}
                          onClick={() => { setExpandedGalleryRunId(isExpanded ? null : run.id); reveal("gallery-" + run.id); }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-bold cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>{isExpanded ? "Hide Gallery" : "Gallery"}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={exporting} onClick={() => handleReportDownload(run, "html")}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-slate-950 font-bold cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>HTML</span>
                      </button>
                      <button
                        type="button"
                        disabled={exporting} onClick={() => handleReportDownload(run, "md")}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold cursor-pointer"
                      >
                        MD
                      </button>
                      <button
                        type="button"
                        disabled={exporting} onClick={() => handleReportDownload(run, "json")}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold cursor-pointer"
                      >
                        JSON
                      </button>
                      <button
                        type="button"
                        disabled={exporting} onClick={() => handleReportDownload(run, "junit")}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-300 font-semibold cursor-pointer"
                      >
                        JUnit XML
                      </button>
                      <button
                        type="button"
                        disabled={exporting} onClick={() => handleReportDownload(run, "csv")}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300 font-semibold cursor-pointer"
                      >
                        CSV
                      </button>
                    </div>
                  </div>

                  {(expandedCommentsRunId === run.id || run.status === "PAUSED") && (
                    <div id={"comments-" + run.id} className="rounded-xl border border-amber-500/30 bg-slate-950 p-3.5 space-y-3">
                      <div className="font-bold text-amber-300 flex items-center justify-between gap-2">
                        <span>Interactive Reviewer Comments &amp; Step Annotations</span>
                        <span className="text-[10px] font-mono text-slate-400">
                          Included in HTML, MD, JSON, JUnit XML &amp; CSV reports
                        </span>
                      </div>
                      {(run.comments || []).length > 0 && (
                        <div className="space-y-1.5">
                          {(run.comments || []).map((c) => (
                            <div
                              key={c.id}
                              className="rounded-lg bg-slate-900 border border-slate-800 px-3 py-2 text-[11px] flex items-start justify-between gap-2"
                            >
                              <div className="space-y-0.5">
                                <div className="flex items-center gap-2">
                                  <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-mono text-[10px]">
                                    {c.actionType}
                                  </span>
                                  <span className="font-bold text-cyan-300">{c.step}</span>
                                  <span className="text-slate-500 font-mono">{c.createdAt}</span>
                                </div>
                                <p className="text-slate-200">{c.text}</p>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                      <div className="grid grid-cols-1 sm:grid-cols-[120px_140px_1fr_auto] gap-2">
                        <select
                          aria-label="Comment type"
                          value={commentTypeByRun[run.id] || "comment"}
                          onChange={(e) =>
                            setCommentTypeByRun((prev) => ({ ...prev, [run.id]: e.target.value }))
                          }
                          className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white"
                        >
                          <option value="comment">Comment</option>
                          <option value="pause-note">Pause Note</option>
                          <option value="a11y-flag">A11y Flag</option>
                          <option value="bug">Bug</option>
                        </select>
                        <input
                          type="text"
                          aria-label="Step or component name"
                          placeholder="Step (e.g. e2e)"
                          value={commentStepByRun[run.id] || ""}
                          onChange={(e) =>
                            setCommentStepByRun((prev) => ({ ...prev, [run.id]: e.target.value }))
                          }
                          className="bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                        />
                        <input
                          type="text"
                          aria-label="Reviewer comment text"
                          placeholder="Add observation, pause note, or a11y issue..."
                          value={commentTextByRun[run.id] || ""}
                          onChange={(e) =>
                            setCommentTextByRun((prev) => ({ ...prev, [run.id]: e.target.value }))
                          }
                          className="bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                        />
                        <button
                          type="button"
                          disabled={commenting || !(commentTextByRun[run.id] || "").trim()}
                          onClick={() => handleAddComment(run.id)}
                          className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 font-bold text-xs cursor-pointer"
                        >
                          Add
                        </button>
                      </div>
                    </div>
                  )}

                  {isExpanded && gallery.length > 0 && (
                    <div id={"gallery-" + run.id} className="rounded-xl border border-slate-800 bg-slate-950 p-4 space-y-4">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="font-bold text-cyan-300">
                          Simulated viewport evidence ({filteredGallery.length})
                        </div>
                        <div className="flex items-center gap-1.5">
                          {(["all", "android", "ios"] as const).map((f) => (
                            <button
                              key={f}
                              type="button"
                              aria-pressed={galleryDeviceFilter === f}
                              onClick={() => { setGalleryDeviceFilter(f); reveal("gallery-" + run.id); }}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold uppercase cursor-pointer ${
                                galleryDeviceFilter === f
                                  ? "bg-cyan-500 text-slate-950"
                                  : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                              }`}
                            >
                              {f}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-4">
                        {filteredGallery.map((item) => (
                          <div
                            key={item.id}
                            className="rounded-xl border border-slate-800 bg-slate-900/80 p-3.5 space-y-3"
                          >
                            <div className="flex items-start justify-between gap-2 flex-wrap">
                              <div>
                                <div className="font-bold text-white text-sm">{item.name}</div>
                                <div className="text-[11px] text-slate-400 font-mono">
                                  {item.deviceLabel} · Component: {item.component}
                                </div>
                              </div>
                              <span
                                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black ${
                                  item.verdict === "PASS"
                                    ? "bg-emerald-950 text-emerald-300 border border-emerald-700/60"
                                    : item.verdict === "FALSE_POSITIVE"
                                    ? "bg-amber-950 text-amber-300 border border-amber-700/60"
                                    : "bg-rose-950 text-rose-300 border border-rose-700/60"
                                }`}
                              >
                                {item.verdict === "FALSE_POSITIVE" && <AlertTriangle className="w-3 h-3" />}
                                {item.verdict}
                              </span>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                              <div className="rounded-lg bg-slate-950 border border-slate-800 p-2.5 space-y-2">
                                <div className="text-[10px] font-black tracking-wider text-cyan-400">
                                  BEFORE
                                </div>
                                {item.beforeUrl ? (
                                  <img
                                    src={item.beforeUrl}
                                    alt={`Before ${item.name}`}
                                    className="w-full max-h-72 object-contain rounded border border-slate-800 bg-black"
                                  />
                                ) : (
                                  <div className="py-8 text-center text-slate-500 border border-dashed border-slate-800 rounded">
                                    No before image
                                  </div>
                                )}
                                <p className="text-[11px] text-slate-300 leading-relaxed">
                                  {item.beforeDescription}
                                </p>
                              </div>

                              <div className="rounded-lg bg-slate-950 border border-slate-800 p-2.5 space-y-2">
                                <div className="text-[10px] font-black tracking-wider text-emerald-400">
                                  AFTER
                                </div>
                                {item.afterUrl ? (
                                  <img
                                    src={item.afterUrl}
                                    alt={`After ${item.name}`}
                                    className="w-full max-h-72 object-contain rounded border border-slate-800 bg-black"
                                  />
                                ) : (
                                  <div className="py-8 text-center text-slate-500 border border-dashed border-slate-800 rounded">
                                    No after image
                                  </div>
                                )}
                                <p className="text-[11px] text-slate-300 leading-relaxed">
                                  {item.afterDescription}
                                </p>
                              </div>
                            </div>

                            <div className="rounded-lg bg-slate-950 border-l-2 border-cyan-500 px-3 py-2 text-[11px] text-slate-200">
                              <strong className="text-cyan-300">Recommendation:</strong>{" "}
                              {item.recommendation}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
