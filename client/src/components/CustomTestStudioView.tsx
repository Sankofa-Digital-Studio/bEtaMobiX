import React, { useEffect, useState } from "react";
import { Sparkles, Play, Trash2, Copy, Check, RotateCw, Code2 } from "lucide-react";
import {
  TestScopeCarouselModal,
  WIZARD_DRAFT_STORAGE_KEY,
  WizardDraft,
} from "./TestScopeCarouselModal";
import { WizardAnswers } from "../data/questionBank";
import { StudioInfo, TestRun } from "../types";

export interface CustomTestRecord {
  id: string;
  slug: string;
  title: string;
  userText: string;
  answers: WizardAnswers;
  scopePrompt: string;
  mappedVitestSuites: string[];
  executionMode: string;
  targetEnvironment: string;
  deviceProfiles: string[];
  faces: string[];
  cypressCode: string;
  createdAt: string;
}

interface Props {
  studioInfo?: StudioInfo | null;
  onCustomRunStarted: (run: TestRun) => void;
}

const CUSTOM_TESTS_STORAGE_KEY = "betamobix_custom_tests_v1";

function mergeCustomTests(serverTests: CustomTestRecord[], localTests: CustomTestRecord[]): CustomTestRecord[] {
  const seen = new Set<string>();
  const merged: CustomTestRecord[] = [];
  for (const t of [...serverTests, ...localTests]) {
    if (t && t.id && !seen.has(t.id)) {
      seen.add(t.id);
      merged.push(t);
    }
  }
  return merged;
}

const STARTER_PRESETS = [
  "Test Well of Christ Kingsmen Player opens without PowerCalc onboarding and unlocks on 8426",
  "Verify R30 prepaid purchase never triggers duress on Android and iOS",
  "Verify PIN 9999 duress shows coherent R200 math and wipes storage on Escape",
  "Check App Launcher switches cleanly to PowerCalc SA and Kingsmen Player",
];

export const CustomTestStudioView: React.FC<Props> = ({ studioInfo, onCustomRunStarted }) => {
  const [title, setTitle] = useState("");
  const [userText, setUserText] = useState("");
  const [customTests, setCustomTests] = useState<CustomTestRecord[]>(() => {
    try {
      const raw = localStorage.getItem(CUSTOM_TESTS_STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [isWizardOpen, setIsWizardOpen] = useState(false);
  const [draft, setDraft] = useState<WizardDraft | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [expandedSpecId, setExpandedSpecId] = useState<string | null>(null);
  const [busyMsg, setBusyMsg] = useState<string | null>(null);

  const persistTests = (tests: CustomTestRecord[]) => {
    try {
      localStorage.setItem(CUSTOM_TESTS_STORAGE_KEY, JSON.stringify(tests.slice(0, 50)));
    } catch {
      /* ignore quota errors */
    }
  };

  useEffect(() => {
    fetch("/api/custom-tests")
      .then((r) => r.json())
      .then((j) => {
        setCustomTests((prev) => {
          const merged = mergeCustomTests(j.tests || [], prev);
          persistTests(merged);
          return merged;
        });
      })
      .catch(() => {});

    try {
      const raw = localStorage.getItem(WIZARD_DRAFT_STORAGE_KEY);
      if (raw) setDraft(JSON.parse(raw));
    } catch {
      /* ignore */
    }
  }, []);

  const handleOpenCarousel = (resume = false) => {
    if (!resume && !userText.trim()) return;
    if (resume && draft) {
      setTitle(draft.title);
      setUserText(draft.userText);
    }
    setIsWizardOpen(true);
  };

  const handleWizardComplete = async (payload: {
    title: string;
    userText: string;
    answers: WizardAnswers;
  }) => {
    setIsWizardOpen(false);
    setDraft(null);
    setBusyMsg("Generating Test Scope Prompt & executable Cypress spec...");
    try {
      const res = await fetch("/api/custom-tests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (json.test) {
        setCustomTests((prev) => {
          const next = mergeCustomTests([json.test], prev);
          persistTests(next);
          return next;
        });
        setTitle("");
        setUserText("");
      }
    } finally {
      setBusyMsg(null);
    }
  };

  const handleRunCustomTest = async (id: string) => {
    const customTest = customTests.find((t) => t.id === id);
    setBusyMsg(
      studioInfo?.runtimeMode === "vercel-cloud"
        ? "Running Cloud Live Probe against target deployment..."
        : "Launching actionable test run..."
    );
    try {
      const res = await fetch(`/api/custom-tests/${id}/run`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ customTest }),
      });
      const json = await res.json();
      if (json.run) onCustomRunStarted(json.run);
    } finally {
      setBusyMsg(null);
    }
  };

  const handleDelete = async (id: string) => {
    await fetch(`/api/custom-tests/${id}`, { method: "DELETE" }).catch(() => {});
    setCustomTests((prev) => {
      const next = prev.filter((t) => t.id !== id);
      persistTests(next);
      return next;
    });
  };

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
              <span>Custom Test &amp; Scope Prompt Generator</span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Type a short scenario in plain words — our fixed-size structured question bank (Yes/No, True/False, Options, Checkboxes) clarifies exact context with zero guesswork and compiles a runnable test.
            </p>
          </div>
          {draft && (
            <button
              type="button"
              onClick={() => handleOpenCarousel(true)}
              className="px-3.5 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/50 text-amber-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <RotateCw className="w-3.5 h-3.5" />
              <span>Resume Saved Draft (Q {draft.currentIndex + 1}/{draft.questionIds.length})</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-[260px_1fr] gap-3">
          <input
            type="text"
            placeholder="Optional Test Title (e.g. Kingsmen Stealth)"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-slate-500"
          />
          <input
            type="text"
            placeholder="Describe simply what you want to test (e.g. Kingsmen player opens with no PowerCalc modal and unlocks on 8426)..."
            value={userText}
            onChange={(e) => setUserText(e.target.value)}
            className="bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-slate-500"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {STARTER_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setUserText(preset)}
                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-medium cursor-pointer"
              >
                + {preset.slice(0, 44)}…
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={!userText.trim()}
            onClick={() => handleOpenCarousel(false)}
            className="px-5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-40 text-slate-950 font-black text-xs flex items-center gap-2 cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            <span>Clarify Context &amp; Generate Scope (Carousel)</span>
          </button>
        </div>

        {busyMsg && <p className="text-xs font-mono text-cyan-300">{busyMsg}</p>}
      </div>

      {/* Saved Custom Actionable Tests */}
      <div className="space-y-4">
        <h3 className="text-sm font-bold text-slate-300 uppercase tracking-wider">
          Generated Custom Tests &amp; Actionable Scope Prompts ({customTests.length})
        </h3>

        {customTests.length === 0 ? (
          <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-6 text-xs text-slate-400">
            No custom tests generated yet. Enter a short description above or click a starter chip, then complete the structured clarification carousel.
          </div>
        ) : (
          customTests.map((t) => (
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
                    onClick={() => handleRunCustomTest(t.id)}
                    className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>Run Actionable Test</span>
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
                    onClick={() => setExpandedSpecId(expandedSpecId === t.id ? null : t.id)}
                    className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Code2 className="w-3.5 h-3.5" />
                    <span>{expandedSpecId === t.id ? "Hide Spec" : "View Spec"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(t.id)}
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
                <pre className="rounded-xl bg-black border border-cyan-900/50 p-4 text-[11px] font-mono text-cyan-200 overflow-x-auto">
                  {t.cypressCode}
                </pre>
              )}
            </div>
          ))
        )}
      </div>

      <TestScopeCarouselModal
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
