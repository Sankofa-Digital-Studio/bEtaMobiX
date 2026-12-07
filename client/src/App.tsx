import React, { useEffect, useState } from "react";
import { Activity, Smartphone, Play, Usb, ClipboardCheck, Sparkles } from "lucide-react";
import { AuditPayload, DeviceScanPayload, StudioInfo, TestRun } from "./types";
import { ExecutiveAuditView } from "./components/ExecutiveAuditView";
import { EmulatorWorkbenchView } from "./components/EmulatorWorkbenchView";
import { TestRunnerView } from "./components/TestRunnerView";
import { DeviceLabView } from "./components/DeviceLabView";
import { UatMatrixView } from "./components/UatMatrixView";
import { CustomTestStudioView } from "./components/CustomTestStudioView";

type TabId = "audit" | "emulator" | "custom" | "runner" | "devices" | "uat";
const RUNS_STORAGE_KEY = "betamobix_runs_v1";

function mergeRuns(serverRuns: TestRun[], localRuns: TestRun[]): TestRun[] {
  const seen = new Set<string>();
  const merged: TestRun[] = [];
  for (const r of [...serverRuns, ...localRuns]) {
    if (r && r.id && !seen.has(r.id)) {
      seen.add(r.id);
      merged.push(r);
    }
  }
  return merged.slice(0, 30);
}

export default function App() {
  const [tab, setTab] = useState<TabId>("audit");
  const [studioInfo, setStudioInfo] = useState<StudioInfo | null>(null);
  const [audit, setAudit] = useState<AuditPayload | null>(null);
  const [runs, setRuns] = useState<TestRun[]>(() => {
    try {
      const raw = localStorage.getItem(RUNS_STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [devices, setDevices] = useState<DeviceScanPayload | null>(null);
  const [liveLogs, setLiveLogs] = useState<string[]>([]);
  const [runnerDeviceProfile, setRunnerDeviceProfile] = useState("all");
  const [runnerScenario, setRunnerScenario] = useState("Pre-Release Multi-Perspective Gate");

  const persistRuns = (nextRuns: TestRun[]) => {
    try {
      localStorage.setItem(RUNS_STORAGE_KEY, JSON.stringify(nextRuns.slice(0, 30)));
    } catch {
      /* ignore quota errors */
    }
  };

  const refreshDevices = async () => {
    const res = await fetch("/api/devices/scan");
    if (res.ok) setDevices(await res.json());
  };

  useEffect(() => {
    let ws: WebSocket | null = null;
    let cancelled = false;

    Promise.all([
      fetch("/api/studio/info").then((r) => r.json()),
      fetch("/api/audit/umk-commercial").then((r) => r.json()),
      fetch("/api/runs").then((r) => r.json()),
    ]).then(([info, auditJson, runsJson]) => {
      if (cancelled) return;
      setStudioInfo(info);
      setAudit(auditJson);
      setRuns((prev) => {
        const merged = mergeRuns(runsJson.runs || [], prev);
        persistRuns(merged);
        return merged;
      });

      if (info?.runtimeMode !== "vercel-cloud") {
        const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
        ws = new WebSocket(`${proto}//${window.location.host}/ws`);
        ws.onmessage = (event) => {
          try {
            const msg = JSON.parse(event.data);
            if (msg.type === "run_log") {
              setLiveLogs((prev) => [...prev.slice(-300), msg.line]);
            } else if (msg.type === "run_status" || msg.type === "run_complete") {
              setRuns((prev) => {
                const exists = prev.some((r) => r.id === msg.run.id);
                const next = exists
                  ? prev.map((r) => (r.id === msg.run.id ? msg.run : r))
                  : [msg.run, ...prev];
                persistRuns(next);
                return next;
              });
            }
          } catch {
            /* ignore malformed ws frame */
          }
        };
      }
    });
    refreshDevices();

    return () => {
      cancelled = true;
      if (ws) ws.close();
    };
  }, []);

  if (!audit) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-200 flex items-center justify-center text-sm font-mono">
        Loading _bEtaMobiX Studio...
      </div>
    );
  }

  const tabs: { id: TabId; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: "audit", label: "Executive Audit & Critic Loop", icon: Activity },
    { id: "emulator", label: "Device Emulator & Faces", icon: Smartphone },
    { id: "custom", label: "Custom Test Studio", icon: Sparkles },
    { id: "runner", label: "Automated Test Runner", icon: Play },
    { id: "devices", label: "USB / IP ADB & iOS Lab", icon: Usb },
    { id: "uat", label: "UAT Criteria Matrix", icon: ClipboardCheck },
  ];

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      <header className="border-b border-slate-800 bg-slate-900/80 backdrop-blur sticky top-0 z-30">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-cyan-500 text-slate-950 font-black flex items-center justify-center text-sm">
              βX
            </div>
            <div>
              <h1 className="text-sm sm:text-base font-black text-white tracking-tight flex items-center gap-2 flex-wrap">
                <span>
                  _bEtaMobiX <span className="text-cyan-400 font-normal">· Sankofa Digital PWA QA Studio</span>
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                    studioInfo?.runtimeMode === "vercel-cloud"
                      ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/40"
                      : "bg-cyan-500/15 text-cyan-300 border border-cyan-500/40"
                  }`}
                >
                  {studioInfo?.runtimeMode === "vercel-cloud" ? "Cloud Live Probe" : "Local Host + ADB"}
                </span>
              </h1>
              <p className="text-[11px] font-mono text-slate-400">
                Candidate: {audit.appName} · Studio URL: {studioInfo?.primaryShareUrl || window.location.origin}
              </p>
            </div>
          </div>

          <nav className="flex flex-wrap gap-1.5">
            {tabs.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                  tab === id
                    ? "bg-cyan-500 text-slate-950"
                    : "bg-slate-800/80 text-slate-300 hover:bg-slate-700"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </nav>
        </div>
      </header>

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6">
        {tab === "audit" && <ExecutiveAuditView audit={audit} latestRun={runs[0] || null} />}
        {tab === "emulator" && (
          <EmulatorWorkbenchView
            audit={audit}
            studioInfo={studioInfo}
            devices={devices}
            onRunInRunner={({ deviceProfile, scenario }) => {
              setRunnerDeviceProfile(deviceProfile);
              setRunnerScenario(scenario);
              setTab("runner");
            }}
          />
        )}
        {tab === "custom" && (
          <CustomTestStudioView
            studioInfo={studioInfo}
            onCustomRunStarted={(run) => {
              setLiveLogs(run.logs?.length ? run.logs : []);
              setRuns((prev) => {
                const next = mergeRuns([run], prev);
                persistRuns(next);
                return next;
              });
              setTab("runner");
            }}
          />
        )}
        {tab === "runner" && (
          <TestRunnerView
            audit={audit}
            studioInfo={studioInfo}
            runs={runs}
            liveLogs={liveLogs}
            initialDeviceProfile={runnerDeviceProfile}
            initialScenario={runnerScenario}
            onRunStarted={(run) => {
              setLiveLogs(run.logs?.length ? run.logs : []);
              setRuns((prev) => {
                const next = mergeRuns([run], prev);
                persistRuns(next);
                return next;
              });
            }}
          />
        )}
        {tab === "devices" && (
          <DeviceLabView studioInfo={studioInfo} devices={devices} onRefreshDevices={refreshDevices} />
        )}
        {tab === "uat" && <UatMatrixView audit={audit} />}
      </main>
    </div>
  );
}
