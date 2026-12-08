import React, { useCallback, useEffect, useRef, useState } from "react";
import { Activity, Smartphone, Play, Usb, ClipboardCheck, Sparkles, AlertCircle, RotateCw } from "lucide-react";
import {
  AppSummary,
  AuditPayload,
  DeviceScanPayload,
  StudioInfo,
  TargetContext,
  TestRun,
} from "./types";
import { ExecutiveAuditView } from "./components/ExecutiveAuditView";
import { EmulatorWorkbenchView } from "./components/EmulatorWorkbenchView";
import { TestRunnerView } from "./components/TestRunnerView";
import { DeviceLabView } from "./components/DeviceLabView";
import { UatMatrixView } from "./components/UatMatrixView";
import { CustomTestStudioView } from "./components/CustomTestStudioView";

type TabId = "audit" | "emulator" | "custom" | "runner" | "devices" | "uat";
const VALID_TABS = new Set<TabId>(["audit", "emulator", "custom", "runner", "devices", "uat"]);
const DEFAULT_APP_ID = "umk-commercial";
const RUNS_STORAGE_KEY_V2 = "betamobix_runs_v2";
const LEGACY_RUNS_STORAGE_KEY_V1 = "betamobix_runs_v1";

function readInitialUrlParams(): { appId: string; view: TabId } {
  try {
    const params = new URLSearchParams(window.location.search);
    const rawApp = (params.get("app") || DEFAULT_APP_ID).trim().toLowerCase();
    const rawView = (params.get("view") || "audit").trim().toLowerCase() as TabId;
    return {
      appId: rawApp || DEFAULT_APP_ID,
      view: VALID_TABS.has(rawView) ? rawView : "audit",
    };
  } catch {
    return { appId: DEFAULT_APP_ID, view: "audit" };
  }
}

function loadRunsByApp(): Record<string, TestRun[]> {
  try {
    const v2Raw = localStorage.getItem(RUNS_STORAGE_KEY_V2);
    if (v2Raw) {
      const parsed = JSON.parse(v2Raw);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed;
      }
    }

    // One-time migration from legacy unscoped v1 key
    const v1Raw = localStorage.getItem(LEGACY_RUNS_STORAGE_KEY_V1);
    if (v1Raw) {
      const legacyList = JSON.parse(v1Raw);
      if (Array.isArray(legacyList)) {
        const grouped: Record<string, TestRun[]> = {};
        for (const item of legacyList) {
          if (!item || !item.id) continue;
          const key = (item.appId || DEFAULT_APP_ID).toLowerCase();
          grouped[key] = grouped[key] || [];
          if (grouped[key].length < 15) {
            grouped[key].push({ ...item, appId: key });
          }
        }
        localStorage.setItem(RUNS_STORAGE_KEY_V2, JSON.stringify(grouped));
        return grouped;
      }
    }
  } catch {
    /* ignore storage errors */
  }
  return {};
}

function mergeAppRuns(serverRuns: TestRun[], localRuns: TestRun[], appId: string): TestRun[] {
  const seen = new Set<string>();
  const merged: TestRun[] = [];
  for (const r of [...serverRuns, ...localRuns]) {
    if (!r || !r.id || seen.has(r.id)) continue;
    const resolvedApp = (r.appId || DEFAULT_APP_ID).toLowerCase();
    if (resolvedApp !== appId.toLowerCase()) continue;
    seen.add(r.id);
    merged.push({ ...r, appId: resolvedApp });
  }
  return merged.slice(0, 15);
}

export default function App() {
  const initialParams = readInitialUrlParams();
  const [activeAppId, setActiveAppId] = useState<string>(initialParams.appId);
  const [tab, setTab] = useState<TabId>(initialParams.view);
  const [studioInfo, setStudioInfo] = useState<StudioInfo | null>(null);
  const [apps, setApps] = useState<AppSummary[]>([]);
  const [audit, setAudit] = useState<AuditPayload | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const [runsByApp, setRunsByApp] = useState<Record<string, TestRun[]>>(() => loadRunsByApp());
  const [liveLogsByApp, setLiveLogsByApp] = useState<Record<string, string[]>>({});
  const [targetContextByApp, setTargetContextByApp] = useState<Record<string, TargetContext>>({});
  const [devices, setDevices] = useState<DeviceScanPayload | null>(null);

  const runIdToAppRef = useRef<Record<string, string>>({});
  const activeAppIdRef = useRef(activeAppId);
  activeAppIdRef.current = activeAppId;

  const persistRunsByApp = useCallback((nextMap: Record<string, TestRun[]>) => {
    try {
      localStorage.setItem(RUNS_STORAGE_KEY_V2, JSON.stringify(nextMap));
    } catch {
      /* ignore quota errors */
    }
  }, []);

  const syncUrlParams = useCallback((nextAppId: string, nextView: TabId, replace = false) => {
    try {
      const url = new URL(window.location.href);
      url.searchParams.set("app", nextAppId);
      url.searchParams.set("view", nextView);
      if (replace) {
        window.history.replaceState({ appId: nextAppId, view: nextView }, "", url.toString());
      } else {
        window.history.pushState({ appId: nextAppId, view: nextView }, "", url.toString());
      }
    } catch {
      /* ignore history restrictions */
    }
  }, []);

  const refreshDevices = useCallback(async () => {
    try {
      const res = await fetch("/api/devices/scan");
      if (res.ok) setDevices(await res.json());
    } catch {
      /* ignore scan failure */
    }
  }, []);

  // Listen to browser Back / Forward navigation
  useEffect(() => {
    const onPopState = () => {
      const { appId, view } = readInitialUrlParams();
      setActiveAppId(appId);
      setTab(view);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  // Boot studio metadata, registry list, and WebSocket stream (local mode only)
  useEffect(() => {
    const controller = new AbortController();
    let ws: WebSocket | null = null;

    Promise.all([
      fetch("/api/studio/info", { signal: controller.signal }).then((r) => {
        if (!r.ok) throw new Error(`Studio info HTTP ${r.status}`);
        return r.json();
      }),
      fetch("/api/apps", { signal: controller.signal }).then((r) => {
        if (!r.ok) throw new Error(`Apps registry HTTP ${r.status}`);
        return r.json();
      }),
    ])
      .then(([info, appsJson]: [StudioInfo, { apps: AppSummary[] }]) => {
        if (controller.signal.aborted) return;
        setStudioInfo(info);
        const list = appsJson.apps || [];
        setApps(list);

        if (list.length > 0 && !list.some((a) => a.id === activeAppIdRef.current)) {
          const fallbackId = list[0].id;
          setActiveAppId(fallbackId);
          syncUrlParams(fallbackId, tab, true);
        }

        if (info?.runtimeMode !== "vercel-cloud") {
          const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
          ws = new WebSocket(`${proto}//${window.location.host}/ws`);
          ws.onmessage = (event) => {
            try {
              const msg = JSON.parse(event.data);
              if (msg.type === "run_log") {
                const targetApp =
                  msg.appId || runIdToAppRef.current[msg.runId] || activeAppIdRef.current;
                setLiveLogsByApp((prev) => ({
                  ...prev,
                  [targetApp]: [...(prev[targetApp] || []).slice(-300), msg.line],
                }));
              } else if ((msg.type === "run_status" || msg.type === "run_complete") && msg.run) {
                const targetApp = (msg.run.appId || DEFAULT_APP_ID).toLowerCase();
                runIdToAppRef.current[msg.run.id] = targetApp;
                setRunsByApp((prev) => {
                  const currentList = prev[targetApp] || [];
                  const exists = currentList.some((r) => r.id === msg.run.id);
                  const nextList = exists
                    ? currentList.map((r) => (r.id === msg.run.id ? msg.run : r))
                    : [msg.run, ...currentList].slice(0, 15);
                  const nextMap = { ...prev, [targetApp]: nextList };
                  persistRunsByApp(nextMap);
                  return nextMap;
                });
              }
            } catch {
              /* ignore malformed ws frame */
            }
          };
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setLoadError(`Unable to initialize _bEtaMobiX Studio: ${String(err?.message || err)}`);
        }
      });

    refreshDevices();

    return () => {
      controller.abort();
      if (ws) ws.close();
    };
  }, [persistRunsByApp, refreshDevices, syncUrlParams]);

  // Fetch selected app audit & per-app runs cleanly with AbortController
  useEffect(() => {
    const controller = new AbortController();
    setLoadError(null);

    Promise.all([
      fetch(`/api/apps/${encodeURIComponent(activeAppId)}`, { signal: controller.signal }).then(
        async (r) => {
          if (!r.ok) {
            const errBody = await r.json().catch(() => ({}));
            throw new Error(errBody.error || `App load failed (HTTP ${r.status})`);
          }
          return r.json();
        }
      ),
      fetch(`/api/runs?appId=${encodeURIComponent(activeAppId)}`, {
        signal: controller.signal,
      }).then((r) => (r.ok ? r.json() : { runs: [] })),
    ])
      .then(([appPayload, runsJson]: [{ app: AppSummary; audit: AuditPayload }, { runs: TestRun[] }]) => {
        if (controller.signal.aborted) return;
        setAudit(appPayload.audit);
        for (const r of runsJson.runs || []) {
          if (r?.id) runIdToAppRef.current[r.id] = activeAppId;
        }
        setRunsByApp((prev) => {
          const merged = mergeAppRuns(runsJson.runs || [], prev[activeAppId] || [], activeAppId);
          const nextMap = { ...prev, [activeAppId]: merged };
          persistRunsByApp(nextMap);
          return nextMap;
        });
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setLoadError(String(err?.message || err));
        }
      });

    return () => controller.abort();
  }, [activeAppId, reloadNonce, persistRunsByApp]);

  const handleSelectApp = (nextAppId: string) => {
    setActiveAppId(nextAppId);
    syncUrlParams(nextAppId, tab);
  };

  const handleSelectTab = (nextTab: TabId) => {
    setTab(nextTab);
    syncUrlParams(activeAppId, nextTab);
  };

  const recordStartedRun = (run: TestRun) => {
    const appKey = (run.appId || activeAppId).toLowerCase();
    runIdToAppRef.current[run.id] = appKey;
    setLiveLogsByApp((prev) => ({
      ...prev,
      [appKey]: run.logs?.length ? run.logs : [],
    }));
    setRunsByApp((prev) => {
      const merged = mergeAppRuns([run], prev[appKey] || [], appKey);
      const nextMap = { ...prev, [appKey]: merged };
      persistRunsByApp(nextMap);
      return nextMap;
    });
  };

  if (loadError && !audit) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-200 flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border border-rose-800/60 bg-slate-900 p-6 space-y-4">
          <div className="flex items-center gap-2 text-rose-300 font-bold text-sm">
            <AlertCircle className="w-5 h-5" />
            <span>Studio Load Error</span>
          </div>
          <p className="text-xs font-mono text-slate-300">{loadError}</p>
          <button
            type="button"
            onClick={() => setReloadNonce((n) => n + 1)}
            className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      </div>
    );
  }

  if (!audit) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-200 flex items-center justify-center text-sm font-mono">
        Loading _bEtaMobiX Studio...
      </div>
    );
  }

  const activeApp = apps.find((a) => a.id === activeAppId) || null;
  const activeRuns = runsByApp[activeAppId] || [];
  const activeLogs = liveLogsByApp[activeAppId] || [];
  const activeTargetContext = targetContextByApp[activeAppId] || null;

  const tabs: { id: TabId; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: "audit", label: "Executive Audit & Critic Loop", icon: Activity },
    {
      id: "emulator",
      label: audit.capabilities?.multiFaceDisguise ? "Device Emulator & Faces" : "Device Emulator",
      icon: Smartphone,
    },
    { id: "custom", label: "Custom Test Studio", icon: Sparkles },
    { id: "runner", label: "Automated Test Runner", icon: Play },
    { id: "devices", label: "USB / IP ADB & iOS Lab", icon: Usb },
    { id: "uat", label: "UAT Criteria Matrix", icon: ClipboardCheck },
  ];

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      <header className="border-b border-slate-800 bg-slate-900/80 backdrop-blur sticky top-0 z-30">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-wrap">
            <div className="w-9 h-9 rounded-xl bg-cyan-500 text-slate-950 font-black flex items-center justify-center text-sm shrink-0">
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
              <div className="flex items-center gap-2 flex-wrap mt-0.5">
                <label htmlFor="active-pwa-select" className="sr-only">
                  Active PWA
                </label>
                <select
                  id="active-pwa-select"
                  aria-label="Active PWA"
                  value={activeAppId}
                  onChange={(e) => handleSelectApp(e.target.value)}
                  className="bg-slate-950 border border-slate-700 rounded-lg px-2 py-0.5 text-[11px] font-mono text-cyan-300 focus:outline-none focus:border-cyan-400"
                >
                  {(apps.length > 0 ? apps : audit.stagedApps || []).map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.auditState || a.status})
                    </option>
                  ))}
                </select>
                <span className="text-[11px] font-mono text-slate-400">
                  Studio URL: {studioInfo?.primaryShareUrl || window.location.origin}
                </span>
              </div>
            </div>
          </div>

          <nav aria-label="Studio Workspaces" className="flex flex-wrap gap-1.5">
            {tabs.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                aria-current={tab === id ? "page" : undefined}
                onClick={() => handleSelectTab(id)}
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

        {loadError && (
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 pb-2">
            <div className="rounded-lg border border-rose-800/60 bg-rose-950/30 px-3 py-1.5 text-xs text-rose-200 flex items-center justify-between gap-2">
              <span>{loadError}</span>
              <button
                type="button"
                onClick={() => setReloadNonce((n) => n + 1)}
                className="underline font-semibold cursor-pointer"
              >
                Retry
              </button>
            </div>
          </div>
        )}
      </header>

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6">
        {tab === "audit" && (
          <ExecutiveAuditView
            key={`audit-${audit.appId}`}
            audit={audit}
            studioInfo={studioInfo}
            latestRun={activeRuns[0] || null}
            onLaunchProbe={() => handleSelectTab("runner")}
          />
        )}
        {tab === "emulator" && (
          <EmulatorWorkbenchView
            key={`emulator-${audit.appId}`}
            audit={audit}
            activeApp={activeApp}
            studioInfo={studioInfo}
            devices={devices}
            targetContext={activeTargetContext}
            onUpdateTargetContext={(ctx) =>
              setTargetContextByApp((prev) => ({ ...prev, [audit.appId]: ctx }))
            }
            onRunInRunner={(ctx) => {
              setTargetContextByApp((prev) => ({ ...prev, [audit.appId]: ctx }));
              handleSelectTab("runner");
            }}
          />
        )}
        {tab === "custom" && (
          <CustomTestStudioView
            key={`custom-${audit.appId}`}
            audit={audit}
            studioInfo={studioInfo}
            onOpenRunner={() => handleSelectTab("runner")}
            onCustomRunStarted={(run) => {
              recordStartedRun(run);
              handleSelectTab("runner");
            }}
          />
        )}
        {tab === "runner" && (
          <TestRunnerView
            key={`runner-${audit.appId}`}
            audit={audit}
            activeApp={activeApp}
            studioInfo={studioInfo}
            runs={activeRuns}
            liveLogs={activeLogs}
            targetContext={activeTargetContext}
            onRunStarted={recordStartedRun}
          />
        )}
        {tab === "devices" && (
          <DeviceLabView
            key={`devices-${audit.appId}`}
            studioInfo={studioInfo}
            devices={devices}
            onRefreshDevices={refreshDevices}
          />
        )}
        {tab === "uat" && <UatMatrixView key={`uat-${audit.appId}`} audit={audit} />}
      </main>
    </div>
  );
}
