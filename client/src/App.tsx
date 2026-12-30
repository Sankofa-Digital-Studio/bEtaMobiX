import { WirelessTest, taskFor, wirelessHref } from "./components/WirelessTest";
import { BackToTop } from "./components/BackToTop";
import { loadData, motion, usePending } from "./interaction";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Activity, Smartphone, Play, Usb, ClipboardCheck, Sparkles, AlertCircle, RotateCw, Menu, X } from "lucide-react";
import {
  AppSummary,
  AuditPayload,
  DeviceScanPayload,
  RemoteUsbDevice,
  StudioInfo,
  TargetContext,
  TestRun,
} from "./types";
import {
  capturePngBase64OnWebUsbAdb,
  connectBrowserWebUsbAdb,
  launchUrlOnWebUsbAdb,
  WebUsbConnectedDevice,
} from "./utils/webUsbAdb";
import { ExecutiveAuditView } from "./components/ExecutiveAuditView";
import { EmulatorWorkbenchView } from "./components/EmulatorWorkbenchView";
import { TestRunnerView } from "./components/TestRunnerView";
import { DeviceLabView } from "./components/DeviceLabView";
import { UatMatrixView } from "./components/UatMatrixView";
import { CustomTestStudioView } from "./components/CustomTestStudioView";

type TabId = "home" | "audit" | "emulator" | "custom" | "runner" | "devices" | "wireless" | "uat";
const VALID_TABS = new Set<TabId>(["home", "audit", "emulator", "custom", "runner", "devices", "wireless", "uat"]);

const TabPanelSlot: React.FC<{ active: boolean; children: React.ReactNode }> = ({ active, children }) => {
  const slotRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const el = slotRef.current as (HTMLDivElement & { inert: boolean }) | null;
    if (el) {
      el.inert = !active;
    }
  }, [active]);

  return (
    <div
      ref={slotRef}
      aria-hidden={!active}
      className={`studio-view-panel ${active ? "block" : "is-inactive"}`}
    >
      {children}
    </div>
  );
};
const DEFAULT_APP_ID = "umk-commercial";
const RUNS_STORAGE_KEY_V2 = "betamobix_runs_v2";
const LEGACY_RUNS_STORAGE_KEY_V1 = "betamobix_runs_v1";

function readInitialUrlParams(): { appId: string; view: TabId } {
  try {
    const params = new URLSearchParams(window.location.search);
    const rawApp = (params.get("app") || DEFAULT_APP_ID).trim().toLowerCase();
    const rawView = (params.get("view") || "home").trim().toLowerCase() as TabId;
    return {
      appId: rawApp || DEFAULT_APP_ID,
      view: VALID_TABS.has(rawView) ? rawView : "home",
    };
  } catch {
    return { appId: DEFAULT_APP_ID, view: "home" };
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
  const serverIds = new Set(serverRuns.map((r) => r?.id).filter(Boolean));
  const merged: TestRun[] = [];
  for (const r of [...serverRuns, ...localRuns]) {
    if (!r || !r.id || seen.has(r.id)) continue;
    const resolvedApp = (r.appId || DEFAULT_APP_ID).toLowerCase();
    if (resolvedApp !== appId.toLowerCase()) continue;
    seen.add(r.id);
    const isOrphanedActive =
      !serverIds.has(r.id) &&
      (r.status === "RUNNING" || r.status === "QUEUED" || r.status === "PAUSED");
    merged.push({
      ...r,
      appId: resolvedApp,
      ...(isOrphanedActive ? { status: "FAILED" as const, paused: false } : {}),
    });
  }
  return merged.slice(0, 15);
}

export default function App() {
  const initialParams = readInitialUrlParams();
  const [activeAppId, setActiveAppId] = useState<string>(initialParams.appId);
  const [locked, setLocked] = useState(false);
  const [tab, setTab] = useState<TabId>(initialParams.view);
  const [studioInfo, setStudioInfo] = useState<StudioInfo | null>(null);
  const [apps, setApps] = useState<AppSummary[]>([]);
  const loadingApp = usePending("app");
  const [audit, setAudit] = useState<AuditPayload | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const [runsByApp, setRunsByApp] = useState<Record<string, TestRun[]>>(() => loadRunsByApp());
  const [liveLogsByApp, setLiveLogsByApp] = useState<Record<string, string[]>>({});
  const [targetContextByApp, setTargetContextByApp] = useState<Record<string, TargetContext>>({});
  const [devices, setDevices] = useState<DeviceScanPayload | null>(null);
  const [remoteDevices, setRemoteDevices] = useState<RemoteUsbDevice[]>([]);
  const [localWebUsbInfo, setLocalWebUsbInfo] = useState<{
    remoteDeviceId: string | null;
    serial: string;
    model: string;
  } | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const localWebUsbRef = useRef<WebUsbConnectedDevice | null>(null);

  const runIdToAppRef = useRef<Record<string, string>>({});
  const activeAppIdRef = useRef(activeAppId);
  activeAppIdRef.current = activeAppId;
  const isAnyRunActive = Object.values(runsByApp)
    .flat()
    .some((r) => r.status === "RUNNING" || r.status === "QUEUED" || r.status === "PAUSED");
  const isAnyRunActiveRef = useRef(isAnyRunActive);
  isAnyRunActiveRef.current = isAnyRunActive;

  const persistRunsByApp = useCallback((nextMap: Record<string, TestRun[]>) => {
    try {
      localStorage.setItem(RUNS_STORAGE_KEY_V2, JSON.stringify(nextMap));
    } catch {
      /* ignore quota errors */
    }
  }, []);

  const readScore = () => new URLSearchParams(window.location.search).get("score");
  const [score, setScore] = useState(readScore);
  const openScore = (value: string | null) => {
    const url = new URL(window.location.href);
    if (value) url.searchParams.set("score", value);
    else url.searchParams.delete("score");
    if (score) window.history.replaceState(window.history.state, "", url);
    else window.history.pushState(window.history.state, "", url);
    setScore(value);
    window.scrollTo({top: 0, behavior: motion()});
  };

  const syncUrlParams = useCallback((nextAppId: string, nextView: TabId, replace = false) => {
    try {
      const url = new URL(window.location.href);
      url.searchParams.set("app", nextAppId);
      url.searchParams.set("view", nextView);
      if (!replace || nextView !== "audit") {
        url.searchParams.delete("score");
        setScore(null);
      }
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
    if (isAnyRunActiveRef.current) return;
    try {
      const res = await loadData("devices", "/api/devices/scan");
      if (res.ok) setDevices(await res.json());
    } catch {
      /* ignore scan failure */
    }
  }, []);

  // Listen to browser Back / Forward navigation
  useEffect(() => {
    const onPopState = () => {
      setScore(readScore());
      const { appId, view } = readInitialUrlParams();
      setActiveAppId(appId);
      setTab(view);
      setVisitedTabs((prev) => (prev.has(view) ? prev : new Set([...prev, view])));
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  // Boot studio metadata, registry list, and WebSocket stream (local mode only)
  useEffect(() => {
    const controller = new AbortController();
    let ws: WebSocket | null = null;

    Promise.all([
      loadData("app", "/api/studio/info", { signal: controller.signal }).then((r) => {
        if (!r.ok) throw new Error(`Studio info HTTP ${r.status}`);
        return r.json();
      }),
      loadData("app", "/api/apps", { signal: controller.signal }).then((r) => {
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
          wsRef.current = ws;
          ws.onmessage = async (event) => {
            try {
              const msg = JSON.parse(event.data);
              if (msg.type === "remote_devices_updated" && Array.isArray(msg.devices)) {
                setRemoteDevices(msg.devices);
              } else if (msg.type === "remote_device_registered" && msg.remoteDeviceId) {
                setLocalWebUsbInfo((prev) =>
                  prev ? { ...prev, remoteDeviceId: msg.remoteDeviceId } : prev
                );
              } else if (msg.type === "remote_adb_command" && msg.commandId) {
                const dev = localWebUsbRef.current;
                if (!dev) {
                  ws?.send(
                    JSON.stringify({
                      type: "remote_adb_result",
                      commandId: msg.commandId,
                      ok: false,
                      error: "WebUSB device is no longer connected in this browser tab.",
                    })
                  );
                  return;
                }
                try {
                  if (msg.action === "launch_url" && msg.url) {
                    const stdout = await launchUrlOnWebUsbAdb(dev.adb, msg.url);
                    ws?.send(
                      JSON.stringify({
                        type: "remote_adb_result",
                        commandId: msg.commandId,
                        ok: true,
                        stdout,
                      })
                    );
                  } else if (msg.action === "screencap") {
                    const snap = await capturePngBase64OnWebUsbAdb(dev.adb);
                    ws?.send(
                      JSON.stringify({
                        type: "remote_adb_result",
                        commandId: msg.commandId,
                        ok: true,
                        base64: snap.base64,
                        bytes: snap.bytes,
                      })
                    );
                  } else {
                    ws?.send(
                      JSON.stringify({
                        type: "remote_adb_result",
                        commandId: msg.commandId,
                        ok: false,
                        error: `Unsupported remote command: ${String(msg.action)}`,
                      })
                    );
                  }
                } catch (cmdErr) {
                  ws?.send(
                    JSON.stringify({
                      type: "remote_adb_result",
                      commandId: msg.commandId,
                      ok: false,
                      error: String(cmdErr instanceof Error ? cmdErr.message : cmdErr),
                    })
                  );
                }
              } else if (msg.type === "run_log") {
                const targetApp =
                  msg.appId || runIdToAppRef.current[msg.runId] || activeAppIdRef.current;
                setLiveLogsByApp((prev) => ({
                  ...prev,
                  [targetApp]: [...(prev[targetApp] || []).slice(-300), msg.line],
                }));
              } else if ((msg.type === "run_status" || msg.type === "run_complete" || msg.type === "run_comment") && msg.run) {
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
      if (wsRef.current === ws) wsRef.current = null;
      if (ws) ws.close();
    };
  }, [persistRunsByApp, refreshDevices, syncUrlParams]);

  const handleConnectWebUsb = useCallback(async (ownerLabel: string) => {
    const connected = await connectBrowserWebUsbAdb();
    if (localWebUsbRef.current) {
      await localWebUsbRef.current.close();
    }
    localWebUsbRef.current = connected;
    setLocalWebUsbInfo({
      remoteDeviceId: null,
      serial: connected.serial,
      model: connected.model,
    });
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: "remote_device_register",
          serial: connected.serial,
          model: connected.model,
          product: connected.product,
          ownerLabel: ownerLabel.trim() || "Remote PC",
        })
      );
    }
    return connected;
  }, []);

  const handleDisconnectWebUsb = useCallback(async () => {
    const currentId = localWebUsbInfo?.remoteDeviceId;
    if (currentId && wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: "remote_device_unregister",
          remoteDeviceId: currentId,
        })
      );
    }
    if (localWebUsbRef.current) {
      await localWebUsbRef.current.close();
      localWebUsbRef.current = null;
    }
    setLocalWebUsbInfo(null);
  }, [localWebUsbInfo?.remoteDeviceId]);

  // Fetch selected app audit & per-app runs cleanly with AbortController
  useEffect(() => {
    const controller = new AbortController();
    setLoadError(null);

    Promise.all([
      loadData("app", `/api/apps/${encodeURIComponent(activeAppId)}`, { signal: controller.signal }).then(
        async (r) => {
          if (!r.ok) {
            const errBody = await r.json().catch(() => ({}));
            throw new Error(errBody.error || `App load failed (HTTP ${r.status})`);
          }
          return r.json();
        }
      ),
      loadData("app", `/api/runs?appId=${encodeURIComponent(activeAppId)}`, {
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

  const [visitedTabs, setVisitedTabs] = useState<Set<TabId>>(() => new Set([readInitialUrlParams().view]));
  const drawerRef = useRef<HTMLDialogElement | null>(null);
  const drawerBackdropDownRef = useRef(false);

  const openNavDrawer = useCallback(() => {
    const el = drawerRef.current;
    if (el && !el.open) {
      try {
        el.showModal();
      } catch {
        el.setAttribute("open", "true");
      }
    }
  }, []);

  const closeNavDrawer = useCallback(() => {
    const el = drawerRef.current;
    if (el && el.open) {
      el.close();
    }
  }, []);

  useEffect(() => {
    setVisitedTabs((prev) => (prev.has(tab) ? prev : new Set([...prev, tab])));
  }, [tab]);

  // Close mobile drawer automatically if viewport widens to desktop lg breakpoint while open
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(min-width: 1024px)");
    const onChange = (e: MediaQueryListEvent) => {
      if (e.matches) closeNavDrawer();
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [closeNavDrawer]);

  const handleSelectApp = (nextAppId: string) => {
    setActiveAppId(nextAppId);
    setVisitedTabs(new Set([tab]));
    syncUrlParams(nextAppId, tab);
  };

  const handleSelectTab = (nextTab: TabId) => {
    if (nextTab === "wireless" && wirelessHref(activeAppId).startsWith("https:")) {
      window.location.assign(wirelessHref(activeAppId));
      return;
    }
    const applyTab = () => {
      setVisitedTabs((prev) => (prev.has(nextTab) ? prev : new Set([...prev, nextTab])));
      setTab(nextTab);
      syncUrlParams(activeAppId, nextTab);
      // Position the new page before the browser captures the transition.
      window.scrollTo({ top: 0, behavior: typeof doc.startViewTransition === "function" ? "instant" : motion() });
      closeNavDrawer();
    };
    const doc = document as Document & {
      startViewTransition?: (cb: () => void) => unknown;
    };
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    if (typeof doc.startViewTransition === "function" && !prefersReduced) {
      doc.startViewTransition(() => flushSync(applyTab));
    } else {
      applyTab();
    }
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
            disabled={loadingApp} onClick={() => setReloadNonce((n) => n + 1)}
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
  const hasRunningTest = activeRuns.some(
    (r) => r.status === "RUNNING" || r.status === "QUEUED" || r.status === "PAUSED"
  );
  const latestRun = activeRuns[0] || null;
  const connectedAndroid = devices?.adb.devices.filter((d) => d.state === "device") || [];
  const connectedIos = devices?.ios.devices || [];

  const tabs: {
    id: TabId;
    label: string;
    group: "Inspect" | "Operate";
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: "audit", label: "App review", group: "Inspect", icon: Activity },
    {
      id: "emulator",
      label: "Preview app",
      group: "Inspect",
      icon: Smartphone,
    },
    { id: "uat", label: "Acceptance checklist", group: "Inspect", icon: ClipboardCheck },
    { id: "custom", label: "Create a custom check", group: "Operate", icon: Sparkles },
    { id: "runner", label: "Run checks", group: "Operate", icon: Play },
    { id: "wireless", label: "Wireless testing", group: "Operate", icon: Smartphone },
    { id: "devices", label: "Device tools", group: "Operate", icon: Usb },
  ];

  const renderWorkspaceNav = (compact = false) => (
    <div className="space-y-4">
      {(["Inspect", "Operate"] as const).map((groupName) => (
        <div key={groupName} className="space-y-1">
          <div className="px-2.5 text-[10px] font-mono uppercase tracking-wider text-slate-400 font-bold">
            {groupName}
          </div>
          <div className="space-y-1">
            {tabs
              .filter((item) => item.group === groupName)
              .map(({ id, label, icon: Icon }) => {
                const isActive = tab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-current={isActive ? "page" : undefined}
                    onClick={() => handleSelectTab(id)}
                    className={`w-full px-3 ${
                      compact ? "py-2.5 min-h-[40px]" : "py-2"
                    } rounded-xl text-left text-xs font-bold flex items-center gap-2.5 cursor-pointer transition-colors border-l-2 ${
                      isActive
                        ? "bg-cyan-500/15 text-cyan-300 border-cyan-400"
                        : "border-transparent text-slate-300 hover:bg-slate-800/80 hover:text-white"
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${isActive ? "text-cyan-400" : "text-slate-400"}`} />
                    <span className="min-w-0">{label}</span>
                  </button>
                );
              })}
          </div>
        </div>
      ))}
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col overflow-x-clip pb-[env(safe-area-inset-bottom)]">
      <header className="border-b border-slate-800 bg-slate-900/85 backdrop-blur sticky top-0 z-30">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 sm:px-6">
          <button type="button" onClick={() => handleSelectTab("home")}
            className="flex min-h-11 items-center gap-2 text-sm font-bold text-white hover:text-cyan-300">
            <span aria-hidden="true" className="grid size-8 place-items-center rounded-xl bg-cyan-400 text-xs font-black text-slate-950">βX</span>
            <span>bEtaMobiX <span className="hidden sm:inline font-normal text-slate-400">QA Studio</span></span>
          </button>
          {location.hostname === "b-eta-mobi-x-git-preview-sanfoka-digital.vercel.app" && <span className="text-xs font-bold text-amber-300">UAT</span>}
          {tab !== "home" && <>
            <button type="button" onClick={openNavDrawer} aria-label="Open Workspace Navigation"
              className="order-2 grid shrink-0 size-11 place-items-center rounded-xl border border-slate-700 text-cyan-100 lg:hidden">
              <Menu size={22} />
            </button>
            <div className="order-3 flex w-full min-w-0 items-center gap-2 lg:order-none lg:w-auto">
              <label htmlFor="active-pwa-select" className="sr-only">
                App to test
              </label>
              <select disabled={loadingApp || locked}
                id="active-pwa-select"
                value={activeAppId}
                onChange={(e) => handleSelectApp(e.target.value)}
                className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1 text-xs font-mono text-cyan-300 focus:outline-none focus:border-cyan-400 min-h-10 min-w-0 flex-1 lg:flex-none lg:max-w-[280px]"
              >
                {(apps.length > 0 ? apps : audit.stagedApps || []).map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border ${
                  (activeApp?.auditState || audit.auditState) === "AUDITED"
                    ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/40"
                    : "bg-amber-500/15 text-amber-300 border-amber-500/40"
                }`}
              >
                {activeApp?.auditState || audit.auditState}
              </span>
            </div>
          </>}

          {tab !== "home" && <div className="order-1 ml-auto flex flex-wrap items-center justify-end gap-2 max-lg:max-w-[32%]" aria-live="polite">
            {connectedAndroid.length > 0 && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-[10px] font-mono font-bold">
                <span className={`w-1.5 h-1.5 rounded-full bg-emerald-400 ${isAnyRunActive ? "animate-ping" : ""}`} />
                <span>ADB: {connectedAndroid[0].model}</span>
              </span>
            )}
            {connectedIos.length > 0 && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-sky-500/20 border border-sky-400/50 text-sky-200 text-[10px] font-mono font-bold">
                <span className="w-1.5 h-1.5 rounded-full bg-sky-400 animate-pulse" />
                <span>
                  iOS: {connectedIos[0].model || "Apple Device"}
                  {isAnyRunActive ? " · Active" : " · Connected"}
                </span>
              </span>
            )}
            {hasRunningTest ? (
              <span className="px-2.5 py-0.5 rounded-full bg-cyan-500/20 border border-cyan-400/50 text-cyan-300 text-[10px] font-mono font-bold animate-pulse">
                {latestRun?.status === "PAUSED" ? "Run Paused (Interactive)" : "Test Run Active"}
              </span>
            ) : latestRun ? (
              <span className="hidden lg:inline-flex px-2.5 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-slate-300 text-[10px] font-mono">
                Last Run: {latestRun.status} ({activeRuns.length})
              </span>
            ) : null}
            <span
              className={`hidden lg:inline-flex px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                studioInfo?.runtimeMode === "vercel-cloud"
                  ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/40"
                  : "bg-cyan-500/15 text-cyan-300 border border-cyan-500/40"
              }`}
            >
              {studioInfo?.runtimeMode === "vercel-cloud" ? "Cloud Live Probe" : "Local Host + ADB"}
            </span>
          </div>}
        </div>

        {loadError && (
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 pb-2">
            <div className="rounded-lg border border-rose-800/60 bg-rose-950/30 px-3 py-1.5 text-xs text-rose-200 flex items-center justify-between gap-2">
              <span>{loadError}</span>
              <button
                type="button"
                disabled={loadingApp} onClick={() => setReloadNonce((n) => n + 1)}
                className="underline font-semibold cursor-pointer"
              >
                Retry
              </button>
            </div>
          </div>
        )}
      </header>

      <dialog
        ref={drawerRef}
        id="studio-nav-drawer"
        aria-label="Studio Workspaces Drawer"
        onCancel={(e) => {
          e.preventDefault();
          closeNavDrawer();
        }}
        onPointerDown={(e) => {
          drawerBackdropDownRef.current = e.target === e.currentTarget;
        }}
        onPointerUp={(e) => {
          if (drawerBackdropDownRef.current && e.target === e.currentTarget) {
            closeNavDrawer();
          }
          drawerBackdropDownRef.current = false;
        }}
        className="studio-drawer lg:hidden"
      >
        <div className="studio-drawer-sheet ml-auto bg-slate-900 border-l border-slate-800 p-4 flex flex-col gap-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-cyan-500 text-slate-950 font-black flex items-center justify-center text-xs">
                βX
              </div>
              <span className="text-xs font-black text-white">Workspaces</span>
            </div>
            <button
              type="button"
              onClick={closeNavDrawer}
              aria-label="Close Workspace Navigation"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <nav aria-label="Mobile Studio Workspaces">{renderWorkspaceNav(true)}</nav>
          <div className="mt-auto pt-3 border-t border-slate-800 text-[10px] font-mono text-slate-400 break-all">
            Studio: {studioInfo?.primaryShareUrl || window.location.origin}
          </div>
        </div>
      </dialog>

      <div className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6 flex flex-col lg:flex-row gap-6">
        {tab !== "home" && <aside className="hidden lg:block w-60 shrink-0">
          <nav aria-label="Studio Workspaces" className="sticky top-20 space-y-5">
            {renderWorkspaceNav(false)}
            <div className="px-2.5 pt-3 border-t border-slate-800/80 text-[11px] font-mono text-slate-400 space-y-1">
              <div className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">Studio Origin</div>
              <div className="truncate">{studioInfo?.primaryShareUrl || window.location.origin}</div>
            </div>
          </nav>
        </aside>}

        <main className="flex-1 min-w-0">
          {tab === "home" && (
            <section aria-labelledby="studio-home-title" className="mx-auto max-w-2xl pt-8 sm:pt-16">
              <h1 id="studio-home-title" className="text-3xl font-semibold tracking-tight sm:text-4xl">
                Test an app
              </h1>
              <p className="mt-3 text-slate-300">Choose an app to get started. Open its preview, then continue to checks when you are ready.</p>

              <div className="mt-8">
                <label htmlFor="home-app-select" className="block text-sm font-medium">Choose an app</label>
                <select disabled={loadingApp || locked}
                  id="home-app-select"
                  value={activeAppId}
                  onChange={(event) => handleSelectApp(event.target.value)}
                  className="mt-2 min-h-12 w-full rounded-xl border border-slate-600 bg-slate-900 px-3 text-base text-slate-100 focus-visible:outline-2 focus-visible:outline-cyan-400"
                >
                  {(apps.length > 0 ? apps : audit.stagedApps || []).map((app) => (
                    <option key={app.id} value={app.id}>{app.name}</option>
                  ))}
                </select>
              </div>

              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                <button type="button" onClick={() => handleSelectTab("emulator")} className="min-h-12 rounded-xl bg-cyan-400 px-4 font-semibold text-slate-950 hover:bg-cyan-300">
                  Open preview
                </button>
                <button type="button" onClick={() => handleSelectTab("runner")} className="min-h-12 rounded-xl border border-slate-600 px-4 font-semibold hover:bg-slate-800">
                  Go straight to checks
                </button>
              </div>

              <section className="mt-6 rounded-2xl border border-slate-700 bg-slate-900 p-5 space-y-3">
                <h2 className="text-lg font-semibold">Test with someone on another device</h2>
                <p className="text-sm text-slate-300">{taskFor(activeAppId).title}</p>
                <p className="text-sm text-slate-300">Send one invitation from a phone or computer. The tester follows the steps and reports what happened. No cable or shared Wi-Fi needed.</p>
                {activeAppId === "repo-pulse" && <a className="block rounded-xl bg-cyan-300 px-3 py-3 text-center font-semibold text-slate-950" href="/nova10/index.html">Test on this phone</a>}
                <button disabled={loadingApp} onClick={() => handleSelectTab("wireless")} className="w-full rounded-xl border border-cyan-500 px-3 font-semibold text-cyan-200">Start wireless testing</button>
                <p className="text-xs text-slate-400">Opens in the protected UAT workspace. If someone invited you, open their invitation instead.</p>
              </section>
              <details className="mt-8 border-t border-slate-800">
                <summary className="cursor-pointer py-4 text-sm font-medium text-slate-300">More tools</summary>
                <div className="grid gap-2 pb-4 sm:grid-cols-2">
                  {tabs.filter(({ id }) => id !== "runner" && id !== "emulator" && id !== "wireless").map(({ id, label }) => (
                    <button key={id} type="button" onClick={() => handleSelectTab(id)} className="min-h-11 rounded-lg px-3 text-left text-sm text-slate-200 hover:bg-slate-800">
                      {label}
                    </button>
                  ))}
                </div>
              </details>
            </section>
          )}

          {(tab === "emulator" || tab === "runner") && (
            <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-300">
              <button type="button" onClick={() => handleSelectTab("home")} className="min-h-11 text-cyan-300 underline underline-offset-4">
                Choose another app
              </button>
              <p>{tab === "emulator" ? "Preview the selected app" : "Automated checks for the selected app"}</p>
            </div>
          )}
          <div
            key={audit.appId}
            ref={el => { if (el) el.inert = loadingApp || activeAppId !== audit.appId; }}
            aria-busy={loadingApp}
          >
            {visitedTabs.has("wireless") && (
              <TabPanelSlot active={tab === "wireless"}>
                <WirelessTest audit={audit} lock={setLocked} home={() => handleSelectTab("home")} />
              </TabPanelSlot>
            )}
            {visitedTabs.has("audit") && (
              <TabPanelSlot active={tab === "audit"}>
                <ExecutiveAuditView
                  score={score} onScore={openScore}
                  key={`audit-${audit.appId}`}
                  audit={audit}
                  studioInfo={studioInfo}
                  latestRun={activeRuns[0] || null}
                  onLaunchProbe={() => handleSelectTab("runner")}
                />
              </TabPanelSlot>
            )}
            {visitedTabs.has("emulator") && (
              <TabPanelSlot active={tab === "emulator"}>
                <EmulatorWorkbenchView
                  key={`emulator-${audit.appId}`}
                  audit={audit}
                  activeApp={activeApp}
                  studioInfo={studioInfo}
                  devices={devices}
                  isRunActive={isAnyRunActive}
                  targetContext={activeTargetContext}
                  onUpdateTargetContext={(ctx) =>
                    setTargetContextByApp((prev) => ({ ...prev, [audit.appId]: ctx }))
                  }
                  onRunInRunner={(ctx) => {
                    setTargetContextByApp((prev) => ({ ...prev, [audit.appId]: ctx }));
                    handleSelectTab("runner");
                  }}
                />
              </TabPanelSlot>
            )}
            {visitedTabs.has("custom") && (
              <TabPanelSlot active={tab === "custom"}>
                <a href="/intake/index.html" target="_blank" rel="noopener noreferrer" className="inline-flex px-4 py-3 text-cyan-300 underline">Import test cases</a>
                <CustomTestStudioView
                  key={`custom-${audit.appId}`}
                  audit={audit}
                  studioInfo={studioInfo}
                  isRunActive={isAnyRunActive}
                  onOpenRunner={() => handleSelectTab("runner")}
                  onCustomRunStarted={(run) => {
                    recordStartedRun(run);
                    handleSelectTab("runner");
                  }}
                />
              </TabPanelSlot>
            )}
            {visitedTabs.has("runner") && (
              <TabPanelSlot active={tab === "runner"}>
                <TestRunnerView
                  key={`runner-${audit.appId}`}
                  audit={audit}
                  activeApp={activeApp}
                  studioInfo={studioInfo}
                  devices={devices}
                  remoteDevices={remoteDevices}
                  isAnyRunActive={isAnyRunActive}
                  runs={activeRuns}
                  liveLogs={activeLogs}
                  targetContext={activeTargetContext}
                  onRunStarted={recordStartedRun}
                  onRunUpdated={(updatedRun) => {
                    const appKey = (updatedRun.appId || activeAppId).toLowerCase();
                    setRunsByApp((prev) => {
                      const nextList = (prev[appKey] || []).map((r) =>
                        r.id === updatedRun.id ? updatedRun : r
                      );
                      const nextMap = { ...prev, [appKey]: nextList };
                      persistRunsByApp(nextMap);
                      return nextMap;
                    });
                  }}
                />
              </TabPanelSlot>
            )}
            {visitedTabs.has("devices") && (
              <TabPanelSlot active={tab === "devices"}>
                <DeviceLabView
                  appId={activeAppId}
                  key={`devices-${audit.appId}`}
                  studioInfo={studioInfo}
                  devices={devices}
                  remoteDevices={remoteDevices}
                  localWebUsbInfo={localWebUsbInfo}
                  isRunActive={isAnyRunActive}
                  onRefreshDevices={refreshDevices}
                  onConnectWebUsb={handleConnectWebUsb}
                  onDisconnectWebUsb={handleDisconnectWebUsb}
                />
              </TabPanelSlot>
            )}
            {visitedTabs.has("uat") && (
              <TabPanelSlot active={tab === "uat"}>
                <UatMatrixView key={`uat-${audit.appId}`} audit={audit} />
              </TabPanelSlot>
            )}
          </div>
          <BackToTop />
        </main>
      </div>
    </div>
  );
}
