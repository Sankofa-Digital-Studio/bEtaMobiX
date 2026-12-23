import { motion } from "../interaction";
import React, { useEffect, useRef, useState } from "react";
import { X, RotateCcw, ArrowLeft, ArrowRight, CheckCircle2 } from "lucide-react";
import {
  ClarificationQuestion,
  WizardAnswers,
  inferDefaultsFromText,
  selectQuestionsForInput,
} from "../data/questionBank";

export const WIZARD_DRAFT_STORAGE_KEY = "betamobix_scope_wizard_draft_v2";

export function draftStorageKeyForApp(appId: string): string {
  return `${WIZARD_DRAFT_STORAGE_KEY}:${String(appId || "umk-commercial").toLowerCase()}`;
}

export interface WizardDraft {
  appId: string;
  title: string;
  userText: string;
  currentIndex: number;
  questionIds: string[];
  answers: WizardAnswers;
  updatedAt: string;
}

interface Props {
  appId: string;
  isOpen: boolean;
  initialTitle: string;
  initialUserText: string;
  existingDraft: WizardDraft | null;
  onCloseKeepDraft: (draft: WizardDraft) => void;
  onComplete: (payload: { title: string; userText: string; answers: WizardAnswers }) => void;
}

export const TestScopeCarouselModal: React.FC<Props> = ({
  appId,
  isOpen,
  initialTitle,
  initialUserText,
  existingDraft,
  onCloseKeepDraft,
  onComplete,
}) => {
  const [questions, setQuestions] = useState<ClarificationQuestion[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<WizardAnswers>({});
  const [title, setTitle] = useState(initialTitle);
  const [userText, setUserText] = useState(initialUserText);
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  useEffect(() => {
    dialogRef.current?.querySelector(".overflow-y-auto")?.scrollTo({ top: 0, behavior: motion() });
  }, [currentIndex]);
  const pointerDownOnBackdropRef = useRef(false);

  useEffect(() => {
    if (!isOpen) return;
    if (
      existingDraft &&
      existingDraft.appId === appId &&
      existingDraft.userText === initialUserText &&
      existingDraft.questionIds.length >= 5
    ) {
      const allQs = selectQuestionsForInput(existingDraft.userText);
      const map = new Map(allQs.map((q) => [q.id, q]));
      const restored = existingDraft.questionIds
        .map((id) => map.get(id))
        .filter((q): q is ClarificationQuestion => Boolean(q));
      setQuestions(restored.length >= 5 ? restored : allQs);
      setCurrentIndex(Math.min(existingDraft.currentIndex, Math.max(0, restored.length - 1)));
      setAnswers(existingDraft.answers);
      setTitle(existingDraft.title);
      setUserText(existingDraft.userText);
    } else {
      const qs = selectQuestionsForInput(initialUserText);
      setQuestions(qs);
      setCurrentIndex(0);
      setAnswers(inferDefaultsFromText(initialUserText));
      setTitle(initialTitle);
      setUserText(initialUserText);
    }
  }, [appId, isOpen, initialTitle, initialUserText, existingDraft]);

  useEffect(() => {
    const dialogEl = dialogRef.current;
    if (!dialogEl) return;
    if (isOpen && questions.length > 0) {
      if (!dialogEl.open) {
        try {
          dialogEl.showModal();
        } catch {
          dialogEl.setAttribute("open", "true");
        }
      }
    } else if (dialogEl.open) {
      dialogEl.close();
    }
    return () => {
      if (dialogEl.open) {
        dialogEl.close();
      }
    };
  }, [isOpen, questions.length]);

  const persistDraft = (nextIdx: number, nextAnswers: WizardAnswers) => {
    if (!isOpen || questions.length === 0) return;
    const draft: WizardDraft = {
      appId,
      title,
      userText,
      currentIndex: nextIdx,
      questionIds: questions.map((q) => q.id),
      answers: nextAnswers,
      updatedAt: new Date().toISOString(),
    };
    try {
      localStorage.setItem(draftStorageKeyForApp(appId), JSON.stringify(draft));
    } catch {
      /* ignore storage restriction */
    }
    return draft;
  };

  if (!isOpen || questions.length === 0) return null;

  const q = questions[currentIndex];
  const val = answers[q.id];
  const isLast = currentIndex === questions.length - 1;

  const updateAnswer = (nextVal: string | boolean | string[]) => {
    const updated = { ...answers, [q.id]: nextVal };
    setAnswers(updated);
    persistDraft(currentIndex, updated);
  };

  const toggleMultiCheck = (optionVal: string) => {
    const arr = Array.isArray(val) ? [...val] : [];
    const next = arr.includes(optionVal)
      ? arr.filter((x) => x !== optionVal)
      : [...arr, optionVal];
    updateAnswer(next);
  };

  const handleReset = () => {
    const fresh = inferDefaultsFromText(userText);
    setAnswers(fresh);
    setCurrentIndex(0);
    persistDraft(0, fresh);
  };

  const handleCancelOrClose = () => {
    const saved = persistDraft(currentIndex, answers);
    if (saved) onCloseKeepDraft(saved);
  };

  const handleNextOrProceed = () => {
    if (!isLast) {
      const nextIdx = currentIndex + 1;
      setCurrentIndex(nextIdx);
      persistDraft(nextIdx, answers);
    } else {
      try {
        localStorage.removeItem(draftStorageKeyForApp(appId));
      } catch {
        /* ignore */
      }
      onComplete({ title, userText, answers });
    }
  };

  const typeBadge =
    q.type === "yes_no"
      ? "YES / NO"
      : q.type === "true_false"
      ? "TRUE / FALSE"
      : q.type === "single_select"
      ? "SELECT ONE"
      : "CHECKBOXES";

  return (
    <dialog
      ref={dialogRef}
      aria-modal="true"
      aria-labelledby="scope-carousel-title"
      onCancel={(e) => {
        e.preventDefault();
        handleCancelOrClose();
      }}
      onPointerDown={(e) => {
        pointerDownOnBackdropRef.current = e.target === e.currentTarget;
      }}
      onPointerUp={(e) => {
        if (pointerDownOnBackdropRef.current && e.target === e.currentTarget) {
          handleCancelOrClose();
        }
        pointerDownOnBackdropRef.current = false;
      }}
      className="m-auto p-0 bg-transparent border-0 text-slate-100 max-w-none max-h-none overflow-visible"
    >
      {/* Fixed, invariant width & height across every carousel slide */}
      <div className="w-[680px] max-w-[94vw] h-[540px] max-h-[88vh] bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl grid grid-rows-[auto_1fr_auto] overflow-hidden">
        {/* Fixed Header */}
        <div className="px-6 py-4 border-b border-slate-800 bg-slate-950/70 space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="text-xs font-mono font-bold text-cyan-400">
                Question {currentIndex + 1} of {questions.length}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-[10px] font-mono text-slate-300">
                {typeBadge}
              </span>
            </div>
            <button
              type="button"
              onClick={handleCancelOrClose}
              aria-label="Close and save draft"
              title="Close (progress auto-saved to continue later)"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-cyan-500 transition-all duration-200"
              style={{ width: `${((currentIndex + 1) / questions.length) * 100}%` }}
            />
          </div>
        </div>

        {/* Fixed-Height Scrollable Slide Body */}
        <div className="overflow-y-auto px-6 py-5 space-y-4">
          <div className="space-y-1.5">
            <h3 id="scope-carousel-title" className="text-base font-bold text-white leading-snug">
              {q.prompt}
            </h3>
            <p className="text-xs text-slate-400">{q.rationale}</p>
          </div>

          {(q.type === "yes_no" || q.type === "true_false") && (
            <div role="radiogroup" aria-labelledby="scope-carousel-title" className="grid grid-cols-2 gap-3 pt-2">
              {[
                { v: true, label: q.type === "yes_no" ? "Yes" : "True", desc: "Enforce this rule in generated test" },
                { v: false, label: q.type === "yes_no" ? "No" : "False", desc: "Skip this check for this scenario" },
              ].map((choice) => {
                const selected = val === choice.v;
                return (
                  <button
                    key={choice.label}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => updateAnswer(choice.v)}
                    className={`p-4 rounded-xl border text-left transition-all cursor-pointer ${
                      selected
                        ? "bg-cyan-500/15 border-cyan-400 text-white"
                        : "bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-black">{choice.label}</span>
                      {selected && <CheckCircle2 className="w-4 h-4 text-cyan-400" />}
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1">{choice.desc}</p>
                  </button>
                );
              })}
            </div>
          )}

          {q.type === "single_select" && (
            <div role="radiogroup" aria-labelledby="scope-carousel-title" className="space-y-2 pt-1">
              {(q.options || []).map((opt) => {
                const selected = val === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => updateAnswer(opt.value)}
                    className={`w-full p-3.5 rounded-xl border text-left flex items-center justify-between gap-3 transition-all cursor-pointer ${
                      selected
                        ? "bg-cyan-500/15 border-cyan-400 text-white"
                        : "bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700"
                    }`}
                  >
                    <div>
                      <div className="text-xs font-bold">{opt.label}</div>
                      {opt.hint && <div className="text-[11px] text-slate-400 mt-0.5">{opt.hint}</div>}
                    </div>
                    <div
                      className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                        selected ? "border-cyan-400" : "border-slate-600"
                      }`}
                    >
                      {selected && <div className="w-2 h-2 rounded-full bg-cyan-400" />}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {q.type === "multi_check" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              {(q.options || []).map((opt) => {
                const checked = Array.isArray(val) && val.includes(opt.value);
                return (
                  <label
                    key={opt.value}
                    className={`p-3 rounded-xl border flex items-center gap-2.5 cursor-pointer text-xs transition-all ${
                      checked
                        ? "bg-cyan-500/15 border-cyan-400 text-white"
                        : "bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleMultiCheck(opt.value)}
                      className="rounded border-slate-600 bg-slate-900 text-cyan-500"
                    />
                    <span className="font-semibold">{opt.label}</span>
                  </label>
                );
              })}
            </div>
          )}
        </div>

        {/* Fixed Footer */}
        <div className="px-6 py-4 border-t border-slate-800 bg-slate-950/70 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCancelOrClose}
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={currentIndex === 0}
              onClick={() => {
                const prevIdx = Math.max(0, currentIndex - 1);
                setCurrentIndex(prevIdx);
                persistDraft(prevIdx, answers);
              }}
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 text-xs font-semibold flex items-center gap-1 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back</span>
            </button>
            <button
              type="button"
              onClick={handleNextOrProceed}
              className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-black flex items-center gap-1.5 cursor-pointer"
            >
              <span>{isLast ? "Proceed & Generate" : "Next"}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
};
