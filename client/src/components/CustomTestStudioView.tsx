import { guarded, usePending, loadData, reveal } from "../interaction";
import React, { useEffect, useState } from "react";
import { Sparkles, Play, Trash2, Copy, Check, RotateCw, Code2 } from "lucide-react";
import {
  TestScopeCarouselModal,
  WizardDraft,
  draftStorageKeyForApp,
} from "./TestScopeCarouselModal";
import { WizardAnswers } from "../data/questionBank";
import { AuditPayload, CustomTestRecord, StudioInfo, TestRun } from "../types";

export type { CustomTestRecord };

interface Props {
  audit: AuditPayload;
  studioInfo?: StudioInfo | null;
  isRunActive?: boolean;
  onOpenRunner: () => void;
  onCustomRunStarted: (run: TestRun) => void;
}

const DEFAULT_APP_ID = "umk-commercial";
const CUSTOM_TESTS_STORAGE_KEY_V2 = "betamobix_custom_tests_v2";
const LEGACY_CUSTOM_TESTS_STORAGE_KEY_V1 = "betamobix_custom_tests_v1";

const STARTER_PRESETS = [
  "Test Well of Christ Kingsmen Player opens without PowerCalc onboarding and unlocks on 8426",
  "Verify R30 prepaid purchase never triggers duress on Android and iOS",
  "Verify PIN 9999 duress shows coherent R200 math and wipes storage on Escape",
  "Check App Launcher switches cleanly to PowerCalc SA and Kingsmen Player",
];

function loadCustomTestsByApp(): Record<string, CustomTestRecord[]> {
  try {
    const v2Raw = localStorage.getItem(CUSTOM_TESTS_STORAGE_KEY_V2);
    if (v2Raw) {
      const parsed = JSON.parse(v2Raw);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed;
      }
    }

    const v1Raw = localStorage.getItem(LEGACY_CUSTOM_TESTS_STORAGE_KEY_V1);
    if (v1Raw) {
      const legacy = JSON.parse(v1Raw);
      if (Array.isArray(legacy)) {
        const grouped: Record<string, CustomTestRecord[]> = {};
        for (const t of legacy) {
          if (!t || !t.id) continue;
          const key = (t.appId || DEFAULT_APP_ID).toLowerCase();
          grouped[key] = grouped[key] || [];
          grouped[key].push({ ...t, appId: key });
        }
        localStorage.setItem(CUSTOM_TESTS_STORAGE_KEY_V2, JSON.stringify(grouped));
        return grouped;
      }
    }
  } catch {
    /* ignore storage restrictions */
  }
  return {};
}

function mergeCustomTests(
  serverTests: CustomTestRecord[],
  localTests: CustomTestRecord[],
  appId: string
): CustomTestRecord[] {
  const seen = new Set<string>();
  const merged: CustomTestRecord[] = [];
  for (const t of [...serverTests, ...localTests]) {
    if (!t || !t.id || seen.has(t.id)) continue;
    const key = (t.appId || DEFAULT_APP_ID).toLowerCase();
    if (key !== appId.toLowerCase()) continue;
    seen.add(t.id);
    merged.push({ ...t, appId: key });
  }
  return merged;
}

export const CustomTestStudioView: React.FC<Props> = ({
  audit,
  studioInfo,
  isRunActive = false,
  onOpenRunner,
  onCustomRunStarted,
}) => {
  const canCompileCypress = Boolean(audit.capabilities?.customCypressCompiler);
  const [title, setTitle] = useState("");
  const [userText, setUserText] = useState("");
  const [testsByApp, setTestsByApp] = useState<Record<string, CustomTestRecord[]>>(() =>
    loadCustomTestsByApp()
  );
  const [isWizardOpen, setIsWizardOpen] = useState(false);
  const [draft, setDraft] = useState<WizardDraft | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [expandedSpecId, setExpandedSpecId] = useState<string | null>(null);
  const pending = usePending("custom", "checks");
  const [busyMsg, setBusyMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  useEffect(() => { if (errorMsg) reveal("custom-error"); }, [errorMsg]);

  const appTests = testsByApp[audit.appId] || [];

  const persistTestsMap = (nextMap: Record<string, CustomTestRecord[]>) => {
    try {
      localStorage.setItem(CUSTOM_TESTS_STORAGE_KEY_V2, JSON.stringify(nextMap));
    } catch {
      /* ignore quota errors */
    }
  };

  useEffect(() => {
    if (!canCompileCypress) return;
    const controller = new AbortController();

    loadData("custom", `/api/custom-tests?appId=${encodeURIComponent(audit.appId)}`, {
      signal: controller.signal,
    })
      .then((r) => (r.ok ? r.json() : { tests: [] }))
      .then((j) => {
        if (controller.signal.aborted) return;
        setTestsByApp((prev) => {
          const merged = mergeCustomTests(j.tests || [], prev[audit.appId] || [], audit.appId);
          const nextMap = { ...prev, [audit.appId]: merged };
          persistTestsMap(nextMap);
          return nextMap;
        });
      })
      .catch(() => {});

    try {
      const raw = localStorage.getItem(draftStorageKeyForApp(audit.appId));
      setDraft(raw ? JSON.parse(raw) : null);
    } catch {
      setDraft(null);
    }

    return () => controller.abort();
  }, [audit.appId, canCompileCypress]);

  if (!canCompileCypress) {
    return (
      <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-6 space-y-4">
        <div className="flex items-center gap-2 text-cyan-300">
          <Sparkles className="w-5 h-5" />
          <h2 className="text-lg font-black text-white">Custom Test Studio &amp; Prompt Generator</h2>
        </div>
        <p className="text-xs text-slate-300 max-w-2xl leading-relaxed">
          The custom Cypress scenario compiler is enabled only for PWAs with registered multi-face E2E specs.{" "}
          <strong>{audit.appName}</strong> is currently <code>{audit.auditState}</code> without a custom Cypress grammar pack yet—run its baseline HTTP, edge security header, manifest, and route checks directly in the Automated Test Runner.
        </p>
        <button
          type="button"
          onClick={onOpenRunner}
          className="px-4 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black text-xs inline-flex items-center gap-2 cursor-pointer"
        >
          <Play className="w-4 h-4" />
          <span>Open Runner for {audit.appName}</span>
        </button>
      </div>
    );
  }

  const handleOpenCarousel = (resume = false) => {
    if (!resume && !userText.trim()) return;
    if (resume && draft) {
      setTitle(draft.title);
      setUserText(draft.userText);
    }
    setIsWizardOpen(true);
  };

  const handleWizardComplete = guarded("custom", async (payload: {
    title: string;
    userText: string;
    answers: WizardAnswers;
  }) => {
    setIsWizardOpen(false);
    setDraft(null);
    setErrorMsg(null);
    setBusyMsg("Generating Test Scope Prompt & executable Cypress spec...");
    try {
      const res = await fetch("/api/custom-tests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, appId: audit.appId }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErrorMsg(json.error || `Failed to save test (HTTP ${res.status})`);
        return;
      }
      if (json.test) {
        setTestsByApp((prev) => {
          const merged = mergeCustomTests([json.test], prev[audit.appId] || [], audit.appId);
          const nextMap = { ...prev, [audit.appId]: merged };
          persistTestsMap(nextMap);
          return nextMap;
        });
        reveal("saved-checks");
        setTitle("");
        setUserText("");
      }
    } catch (error) {
      setErrorMsg(String(error));
    } finally {
      setBusyMsg(null);
    }
  });

  const handleRunCustomTest = guarded("custom", async (id: string) => {
    const customTest = appTests.find((t) => t.id === id);
    setErrorMsg(null);
    setBusyMsg(
      studioInfo?.runtimeMode === "vercel-cloud"
        ? "Running Cloud Live Probe against target deployment..."
        : "Launching actionable test run..."
    );
    try {
      const res = await fetch(`/api/custom-tests/${id}/run`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ customTest, appId: audit.appId }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(json.error || `Run failed with HTTP ${res.status}`);
        return;
      }
      if (json.run) onCustomRunStarted(json.run);
    } catch (error) {
      setErrorMsg(String(error));
    } finally {
      setBusyMsg(null);
    }
  });

  const handleDelete = guarded("custom", async (id: string) => {
    setErrorMsg(null);
    const response = await fetch(`/api/custom-tests/${id}`, { method: "DELETE" }).catch(() => null);
    if (!response?.ok) { setErrorMsg("Could not delete this check. Please try again."); reveal("custom-error"); return; }
    setTestsByApp((prev) => {
      const filtered = (prev[audit.appId] || []).filter((t) => t.id !== id);
      const nextMap = { ...prev, [audit.appId]: filtered };
      persistTestsMap(nextMap);
      return nextMap;
    });
  });

  const handleCopyPrompt = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text).catch(() => {});
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div className="space-y-6">
      {/* Guided Simple Text + Structured Clarification Launcher */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-black text-white flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-cyan-400" />
              <span>Custom Test &amp; Scope Prompt Generator ({audit.appName})</span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Type a short scenario in plain words — our fixed-size structured question bank (Yes/No, True/False, Options, Checkboxes) clarifies exact context with zero guesswork and compiles a runnable test.
            </p>
          </div>
          {draft && (
            <button
              type="button"
              disabled={pending} onClick={() => handleOpenCarousel(true)}
              className="px-3.5 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/50 text-amber-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <RotateCw className="w-3.5 h-3.5" />
              <span>Resume Saved Draft (Q {draft.currentIndex + 1}/{draft.questionIds.length})</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-[260px_1fr] gap-3">
          <div>
            <label htmlFor="custom-test-title" className="sr-only">
              Optional Test Title
            </label>
            <input
              id="custom-test-title"
              type="text"
              placeholder="Optional Test Title (e.g. Kingsmen Stealth)"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-slate-500"
            />
          </div>
          <div>
            <label htmlFor="custom-test-description" className="sr-only">
              Test Description
            </label>
            <input
              id="custom-test-description"
              type="text"
              placeholder="Describe simply what you want to test (e.g. Kingsmen player opens with no PowerCalc modal and unlocks on 8426)..."
              value={userText}
              onChange={(e) => setUserText(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-slate-500"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {STARTER_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => { setUserText(preset); reveal("custom-test-description"); }}
                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-medium cursor-pointer"
              >
                + {preset.slice(0, 44)}…
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={pending || !userText.trim()}
            onClick={() => handleOpenCarousel(false)}
            className="px-5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-40 text-slate-950 font-black text-xs flex items-center gap-2 cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            <span>Clarify Context &amp; Generate Scope (Carousel)</span>
          </button>
        </div>

        {busyMsg && <p className="text-xs font-mono text-cyan-300">{busyMsg}</p>}
        {errorMsg && <p id="custom-error" role="alert" className="text-xs font-mono text-rose-300">{errorMsg}</p>}
      </div>

      {/* Saved Custom Actionable Tests */}
      <div id="saved-checks" className="space-y-4">
        <h3 className="text-sm font-bold text-slate-300 uppercase tracking-wider">
          Generated Custom Tests &amp; Actionable Scope Prompts ({appTests.length})
        </h3>

        {appTests.length === 0 ? (
          <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-6 text-xs text-slate-400">
            No custom tests generated yet for {audit.appName}. Enter a short description above or click a starter chip, then complete the structured clarification carousel.
          </div>
        ) : (
          appTests.map((t) => (
            <div key={t.id} className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h4 className="text-sm font-black text-white">{t.title}</h4>
                    <span className="px-2 py-0.5 rounded-full bg-slate-800 text-cyan-300 text-[10px] font-mono">
                      {t.faces.join(", ")}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-slate-800 text-emerald-300 text-[10px] font-mono">
                      {t.deviceProfiles.join(", ")}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1">Input: "{t.userText}"</p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={pending || isRunActive}
                    onClick={() => handleRunCustomTest(t.id)}
                    className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-black text-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>{isRunActive ? "Run Active..." : "Run Actionable Test"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopyPrompt(t.id, t.scopePrompt)}
                    className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    {copiedId === t.id ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedId === t.id ? "Copied" : "Copy Prompt"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => { setExpandedSpecId(expandedSpecId === t.id ? null : t.id); reveal("spec-" + t.id); }}
                    className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Code2 className="w-3.5 h-3.5" />
                    <span>{expandedSpecId === t.id ? "Hide Spec" : "View Spec"}</span>
                  </button>
                  <button
                    type="button"
                    disabled={pending} onClick={() => handleDelete(t.id)}
                    aria-label={`Delete ${t.title}`}
                    className="p-2 rounded-xl bg-slate-800 hover:bg-rose-900/60 text-slate-400 hover:text-rose-300 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <pre className="rounded-xl bg-slate-950 border border-slate-800 p-4 text-[11px] font-mono text-slate-300 whitespace-pre-wrap">
                {t.scopePrompt}
              </pre>

              {expandedSpecId === t.id && (
                <pre id={"spec-" + t.id} className="rounded-xl bg-black border border-cyan-900/50 p-4 text-[11px] font-mono text-cyan-200 overflow-x-auto">
                  {t.cypressCode}
                </pre>
              )}
            </div>
          ))
        )}
      </div>

      <TestScopeCarouselModal
        appId={audit.appId}
        isOpen={isWizardOpen}
        initialTitle={title}
        initialUserText={userText}
        existingDraft={draft}
        onCloseKeepDraft={(saved) => {
          setDraft(saved);
          setIsWizardOpen(false);
        }}
        onComplete={handleWizardComplete}
      />
    </div>
  );
};
