import { guarded, usePending } from "../interaction";
import React, { useState } from "react";
import { ArrowLeft, ChevronDown, Download } from "lucide-react";
import { AuditPayload, StudioInfo, TestRun } from "../types";
import { exportRunReport } from "../utils/reportExport";

interface Props {
  audit: AuditPayload;
  studioInfo: StudioInfo | null;
  latestRun: TestRun | null;
  onLaunchProbe: () => void;
  score: string | null;
  onScore: (value: string | null) => void;
}

const labels: Record<string, string> = {
  "route-integrity": "Page layout and navigation",
  "synthetic-journey": "Quiz progress and privacy",
  "backend-health": "Server and marking tools",
  "pwa-offline": "Installation and offline support",
  "security-headers": "Browser security",
  "claims-governance": "N5 assessment requirements",
  stealth: "First impressions and privacy",
  "zero-knowledge": "Protection of personal data",
  conversion: "Ease of getting started",
  "survivor-safety": "Emergency controls",
  a11y: "Accessibility",
  "qa-coverage": "Automated test coverage",
  "canonical-isolation": "Separate test and live sites",
  "pwa-sw-readiness": "Installation and offline support",
  "first-paint": "Loading on slow connections",
  "a11y-ergonomics": "Mobile accessibility",
};

const computeNotes: Record<string, string> = {
  "route-integrity": "All eight pages fit a 390 px phone screen and a desktop screen. The review found no sideways scrolling or page errors.",
  "synthetic-journey": "The practice test restored all six quiz answers. Explanations stayed hidden until submission, and the exported receipt left out the original work.",
  "backend-health": "The server responded and reported a database connection and a marking service. File storage still needed setup.",
  "pwa-offline": "The installation and caching files were available. Two icons were missing, which can affect how the app appears on a phone.",
  "security-headers": "The site required a secure connection. Four browser protections were missing, including rules for loading scripts and embedding pages.",
  "claims-governance": "The review documented six learning outcomes and a marking guide. Group moderation and phone notification testing were still pending.",
};

const panel = "rounded-2xl border border-slate-800 bg-slate-900/80 p-4 sm:p-6";
const action = "flex min-h-12 items-center justify-center gap-1 rounded-xl bg-slate-800 text-sm font-semibold text-cyan-200 hover:bg-slate-700";
const phases = ["before", "after"] as const;

export function ExecutiveAuditView({ audit, studioInfo, latestRun, onLaunchProbe, score, onScore }: Props) {
  const preparing = usePending("report");
  const [error, setError] = useState("");
  const metrics = audit.summaryKpis;
  const count = metrics.length;
  const selected = phases.find(phase => phase === score);
  const totals = phases.map(phase => metrics.reduce((sum, item) => sum + item[phase], 0));
  const download = guarded("report", async (format: "html" | "md") => {
    if (!latestRun) return;
    setError("");
    try {
      await exportRunReport(latestRun, format, studioInfo?.runtimeMode === "vercel-cloud");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  });

  return (
    <article className="space-y-6 text-sm [overflow-wrap:break-word] leading-relaxed text-slate-300">
      <section className={panel + " space-y-4"}>
        {selected && <button className="flex min-h-11 items-center gap-2 text-cyan-300" onClick={() => onScore(null)}>
          <ArrowLeft size={17}/> Back to app review
        </button>}
        <header>
          <p className="text-slate-400">{audit.client}</p>
          <h2 className="text-xl sm:text-2xl font-bold text-white text-balance">{audit.appName}</h2>
          <p className="mt-1 text-cyan-300">{audit.auditState === "AUDITED" ? "Review complete" : "Awaiting review"}</p>
          {audit.version && audit.version !== "staged" && <p className="text-xs text-slate-400">Version {audit.version}</p>}
        </header>
        {count > 0 ? <>
          <h3 className="text-lg font-semibold text-white">{selected ? "How the scores were calculated" : "Review scores"}</h3>
          <p>{selected
            ? "Each area has equal weight. Add the ratings for each column, divide by the number of areas and round to the nearest whole number."
            : "Compare the original review with the follow-up. Tap either score to see how it was calculated."}</p>
          <div className="grid grid-cols-2 gap-3 max-w-lg">
            {phases.map((phase, index) => (
              <button key={phase} aria-pressed={selected === phase} onClick={() => onScore(phase)}
                className={"rounded-xl border py-3 hover:border-cyan-300 " + (selected === phase ? "border-cyan-300 bg-cyan-950" : "border-slate-700 bg-slate-950")}>
                <span className="block font-medium capitalize">{phase}</span>
                <strong className={"text-2xl tabular-nums " + (index ? "text-emerald-300" : "text-white")}>{Math.round(totals[index] / count)}</strong> / 100
              </button>
            ))}
          </div>
          {selected && <>
            <p className="tabular-nums"><b className="capitalize">{selected}</b> · {metrics.map(item => item[selected]).join(" + ")} = {totals[phases.indexOf(selected)]}</p>
            <p>{totals[phases.indexOf(selected)]} ÷ {count} = {(totals[phases.indexOf(selected)] / count).toFixed(2)} before rounding.</p>
            <p>These are saved review ratings. The notes explain the findings but don’t specify how many points each finding earned. Running website checks won’t change these scores.</p>
          </>}
        </> : <>
          <p>This app is ready to test. Review scores will appear once the review is complete.</p>
          <button className={action + " px-4"} onClick={onLaunchProbe}>Open website checks</button>
        </>}
        {!selected && latestRun && <div className="border-t border-slate-700 pt-4 text-center">
          <p className="mb-3">Latest test report</p>
          <div className="mx-auto grid max-w-sm grid-cols-2 gap-4">
            {(["html", "md"] as const).map(format => <button key={format} className={action}
              disabled={preparing} onClick={() => download(format)}><Download className="hidden min-[375px]:block" size={15}/>{format === "html" ? "HTML" : "Markdown"}</button>)}
          </div>
          {error && <p role="alert" className="text-rose-300">{error}</p>}
        </div>}
      </section>
      {count > 0 && <section className="space-y-3">
        <h3 className="text-lg font-semibold text-white">What changed</h3>
        <p>Open an area to read the review findings. Scores are out of 100.</p>
        <div className="grid gap-3 lg:grid-cols-2 items-start">
          {metrics.map(item => {
            const change = item.after - item.before;
            const note = audit.appId === "sankofa-computelab" && computeNotes[item.id];
            return <details key={item.id} className="group rounded-xl border border-slate-800 bg-slate-900">
              <summary className="cursor-pointer list-none p-4">
                <span className="flex items-center justify-between gap-3 font-semibold text-white">
                  {labels[item.id] || item.label}<ChevronDown className="shrink-0 text-cyan-300 group-open:rotate-180" size={18}/>
                </span>
                <span className="mt-3 flex items-center gap-3 tabular-nums">
                  <span>Before <b>{item.before}</b></span> → <span>After <b className="text-white">{item.after}</b></span>
                  <span className="ml-auto text-cyan-300">{change > 0 ? "+" : ""}{change}</span>
                </span>
              </summary>
              <div className="border-t border-slate-800 p-4">
                {note ? <><p>{note}</p><details className="mt-3"><summary className="cursor-pointer text-cyan-300 py-2">Technical evidence</summary>{item.evidence}</details></> : item.evidence}
              </div>
            </details>;
          })}
        </div>
      </section>}
      {!selected && audit.personas.length > 0 && <section className={panel}>
        <h3 className="text-lg font-semibold text-white">User concerns and changes</h3>
        {audit.personas.map(person => <details key={person.id} className="border-b border-slate-800 py-2">
          <summary className="cursor-pointer py-3 text-cyan-200">{person.name} · {person.beforeScore} → {person.afterScore}</summary>
          <p>Concern · {person.attack}</p>
          <p className="my-3">Review findings · {person.rebuttal}</p>
          <ul className="list-disc pl-5">{person.resolution.map(text => <li key={text}>{text}</li>)}</ul>
        </details>)}
      </section>}
      {!selected && audit.growthMatrix.length > 0 && <details className={panel}>
        <summary className="cursor-pointer text-base font-semibold text-white">Technical improvements</summary>
        {audit.growthMatrix.map(row => <section key={row.pillar} className="mt-4 border-t border-slate-700 pt-4 space-y-2">
          <h4 className="font-semibold text-cyan-200">{row.pillar}</h4>
          <p>{row.secret}</p><p>{row.execution}</p><p>What to check · {row.guardrail.replace(/^No Autopilot:\s*/i, "")}</p>
        </section>)}
      </details>}
    </article>
  );
}
