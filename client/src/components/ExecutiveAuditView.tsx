import React, { useState } from "react";
import { ShieldCheck, TrendingUp, AlertTriangle, CheckCircle2, Layers, Download, Play } from "lucide-react";
import { AuditPayload, StudioInfo, TestRun } from "../types";
import { exportRunReport } from "../utils/reportExport";

interface Props {
  audit: AuditPayload;
  studioInfo: StudioInfo | null;
  latestRun: TestRun | null;
  onLaunchProbe: () => void;
}

export const ExecutiveAuditView: React.FC<Props> = ({
  audit,
  studioInfo,
  latestRun,
  onLaunchProbe,
}) => {
  const isCloud = studioInfo?.runtimeMode === "vercel-cloud";
  const [selectedPersonaId, setSelectedPersonaId] = useState(audit.personas[0]?.id || "");
  const [exportErr, setExportErr] = useState<string | null>(null);
  const activePersona = audit.personas.find((p) => p.id === selectedPersonaId) || audit.personas[0];

  const hasKpis = Array.isArray(audit.summaryKpis) && audit.summaryKpis.length > 0;
  const avgBefore = hasKpis
    ? Math.round(audit.summaryKpis.reduce((sum, k) => sum + k.before, 0) / audit.summaryKpis.length)
    : null;
  const avgAfter = hasKpis
    ? Math.round(audit.summaryKpis.reduce((sum, k) => sum + k.after, 0) / audit.summaryKpis.length)
    : null;

  const handleExport = async (format: "html" | "md") => {
    if (!latestRun) return;
    setExportErr(null);
    try {
      await exportRunReport(latestRun, format, isCloud);
    } catch (err) {
      setExportErr(String(err instanceof Error ? err.message : err));
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Executive Hero Banner */}
      <div className="rounded-2xl border border-slate-800 bg-gradient-to-br from-slate-900 via-slate-900 to-cyan-950/30 p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-950/80 border border-cyan-700/60 text-cyan-300 text-xs font-bold uppercase tracking-wider">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>
              {audit.auditState === "AUDITED"
                ? `${audit.client} · Ingestion Audit Complete`
                : `${audit.client} · Staged in Portfolio Registry`}
            </span>
          </div>
          <h2 className="text-2xl font-black text-white tracking-tight">
            {audit.appName}{" "}
            <span className="text-cyan-400 font-mono text-base ml-1">
              {audit.version && audit.version !== "staged" ? `v${audit.version}` : "STAGED"}
            </span>
          </h2>
          <p className="text-sm text-slate-300 max-w-2xl">
            {audit.auditState === "AUDITED" ? (
              <>
                Multiperspective Peer Review (
                <code className="text-cyan-300">ARGUMENTATIVE | ZERO_PRIOR_KNOWLEDGE | CRITIC_LOOP</code>
                ) across Competitors, Tech-Centric, First-Time Tech Users &amp; Highly Volatile Survivors.
              </>
            ) : (
              <>
                Target <code className="text-cyan-300">{audit.liveUrl}</code> is registered and ready for live Cloud HTTP probes, edge security header verification, and multi-device emulator previews. Full ingestion peer review has not yet been authored for this app.
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {hasKpis ? (
            <>
              <div className="rounded-xl bg-slate-950/90 border border-slate-800 px-4 py-3 text-center min-w-[120px]">
                <div className="text-[11px] uppercase tracking-wider text-slate-400 font-bold">
                  Pre-Critique
                </div>
                <div className="text-2xl font-black text-rose-400 tabular-nums">{avgBefore}/100</div>
              </div>
              <div className="rounded-xl bg-emerald-950/50 border border-emerald-700/60 px-4 py-3 text-center min-w-[130px]">
                <div className="text-[11px] uppercase tracking-wider text-emerald-300 font-bold">
                  Post-Critique
                </div>
                <div className="text-2xl font-black text-emerald-400 tabular-nums">{avgAfter}/100</div>
              </div>
            </>
          ) : (
            <button
              type="button"
              onClick={onLaunchProbe}
              className="inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs cursor-pointer transition-colors"
            >
              <Play className="w-4 h-4" />
              <span>Run Live Cloud Probe</span>
            </button>
          )}

          {latestRun && (
            <div className="flex flex-col gap-1.5">
              <button
                type="button"
                onClick={() => handleExport("html")}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-slate-950 font-bold text-xs transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Stakeholder HTML Report</span>
              </button>
              <button
                type="button"
                onClick={() => handleExport("md")}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-[11px] border border-slate-700 transition-colors cursor-pointer"
              >
                <span>Export Markdown / GitHub</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {exportErr && (
        <div className="rounded-xl border border-rose-800/60 bg-rose-950/30 px-4 py-2 text-xs text-rose-200 font-mono">
          {exportErr}
        </div>
      )}

      {!hasKpis ? (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-6 space-y-3">
          <h3 className="text-base font-bold text-white">STAGED · Live Probe Baseline Ready</h3>
          <p className="text-xs text-slate-300 leading-relaxed max-w-3xl">
            Supported automated scopes for <span className="font-semibold text-white">{audit.appName}</span>:{" "}
            <span className="font-mono text-cyan-300">{(audit.suites || []).join(", ")}</span>. Open{" "}
            <strong>Device Emulator</strong> to inspect live routes or run{" "}
            <strong>Automated Test Runner</strong> to generate a verified stakeholder report for this PWA.
          </p>
        </div>
      ) : (
        <>
          {/* KPI Delta Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {audit.summaryKpis.map((kpi) => {
              const delta = kpi.after - kpi.before;
              return (
                <div key={kpi.id} className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-bold text-white">{kpi.label}</h3>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-950 text-emerald-300 border border-emerald-800 text-xs font-bold tabular-nums">
                      <TrendingUp className="w-3 h-3" />+{delta}
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs font-mono">
                      <span className="text-rose-300">Before: {kpi.before}{kpi.unit}</span>
                      <span className="text-emerald-300 font-bold">After: {kpi.after}{kpi.unit}</span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-800 overflow-hidden relative">
                      <div
                        className="absolute inset-y-0 left-0 bg-emerald-500 rounded-full"
                        style={{ width: `${kpi.after}%` }}
                      />
                      <div
                        className="absolute inset-y-0 left-0 bg-rose-500/70 rounded-full"
                        style={{ width: `${kpi.before}%` }}
                      />
                    </div>
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">{kpi.evidence}</p>
                </div>
              );
            })}
          </div>

          {/* Multiperspective Peer Review Critic Loop */}
          {audit.personas?.length > 0 && (
            <details open className="rounded-2xl border border-slate-800 bg-slate-900/80 overflow-hidden group">
              <summary className="border-b border-slate-800 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer list-none select-none">
                <div>
                  <h3 className="text-base font-bold text-white flex items-center gap-2">
                    <span>Multiperspective Peer Review · Critic Loop</span>
                    <span className="px-2 py-0.5 rounded-full bg-slate-800 text-[10px] font-mono text-slate-300">
                      {audit.personas.length} personas
                    </span>
                  </h3>
                  <p className="text-xs text-slate-400">
                    Zero-prior-knowledge adversarial attacks &amp; verified engineering resolutions
                  </p>
                </div>
                <span className="text-[11px] font-mono text-cyan-400">
                  <span className="group-open:hidden">Expand</span>
                  <span className="hidden group-open:inline">Collapse</span>
                </span>
              </summary>

              <div className="px-5 pt-4 flex flex-wrap gap-1.5">
                {audit.personas.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedPersonaId(p.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                      selectedPersonaId === p.id
                        ? "bg-cyan-500 text-slate-950"
                        : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                    }`}
                  >
                    {p.name} ({p.beforeScore}→{p.afterScore})
                  </button>
                ))}
              </div>

              {activePersona && (
                <div className="p-5 grid grid-cols-1 lg:grid-cols-3 gap-4 text-xs">
                  <div className="rounded-xl bg-rose-950/25 border border-rose-800/50 p-4 space-y-2">
                    <div className="flex items-center gap-2 text-rose-300 font-bold uppercase tracking-wider text-[11px]">
                      <AlertTriangle className="w-4 h-4" />
                      <span>Round 1 · Adversarial Critique</span>
                    </div>
                    <p className="text-slate-200 leading-relaxed">"{activePersona.attack}"</p>
                  </div>

                  <div className="rounded-xl bg-amber-950/20 border border-amber-800/50 p-4 space-y-2">
                    <div className="flex items-center gap-2 text-amber-300 font-bold uppercase tracking-wider text-[11px]">
                      <Layers className="w-4 h-4" />
                      <span>Defender Rebuttal &amp; Evidence</span>
                    </div>
                    <p className="text-slate-200 leading-relaxed">{activePersona.rebuttal}</p>
                  </div>

                  <div className="rounded-xl bg-emerald-950/25 border border-emerald-800/50 p-4 space-y-2">
                    <div className="flex items-center gap-2 text-emerald-300 font-bold uppercase tracking-wider text-[11px]">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Post-Critique Hardening ({activePersona.afterScore}/100)</span>
                    </div>
                    <ul className="space-y-1.5 text-slate-200">
                      {activePersona.resolution.map((item) => (
                        <li key={item} className="flex gap-1.5">
                          <span className="text-emerald-400 font-bold">✓</span>
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}
            </details>
          )}

          {/* Metacognitive Top 2% Growth Matrix & NO-AUTOPILOT Guardrails */}
          {audit.growthMatrix?.length > 0 && (
            <details className="rounded-2xl border border-slate-800 bg-slate-900/80 overflow-hidden group">
              <summary className="border-b border-slate-800 px-5 py-4 flex items-center justify-between gap-3 cursor-pointer list-none select-none">
                <h3 className="text-base font-bold text-white">
                  Metacognitive Exponential Growth Matrix (Top 15% Secrets · Top 2% Execution · NO AUTOPILOT)
                </h3>
                <span className="text-[11px] font-mono text-cyan-400 shrink-0">
                  <span className="group-open:hidden">Expand ({audit.growthMatrix.length})</span>
                  <span className="hidden group-open:inline">Collapse</span>
                </span>
              </summary>
              <div
                role="region"
                aria-label="Metacognitive Growth Matrix"
                tabIndex={0}
                className="overflow-x-auto studio-table-region p-2 sm:p-0"
              >
                <table className="w-full text-left text-xs studio-responsive-table">
                  <caption className="sr-only">
                    Metacognitive Exponential Growth Matrix pillars, industry secrets, implemented architecture, and guardrails
                  </caption>
                  <thead className="bg-slate-950/80 text-slate-400 uppercase text-[11px]">
                    <tr>
                      <th className="px-4 py-3">Pillar</th>
                      <th className="px-4 py-3">Top 15% Industry Secret</th>
                      <th className="px-4 py-3">Implemented Architecture</th>
                      <th className="px-4 py-3">No-Autopilot Guardrail</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800 text-slate-200">
                    {audit.growthMatrix.map((row) => (
                      <tr key={row.pillar} className="hover:bg-slate-800/40">
                        <td data-label="Pillar" className="px-4 py-3 font-bold text-cyan-300">
                          {row.pillar}
                        </td>
                        <td data-label="Top 15% Industry Secret" className="px-4 py-3">
                          {row.secret}
                        </td>
                        <td data-label="Implemented Architecture" className="px-4 py-3">
                          {row.execution}
                        </td>
                        <td data-label="No-Autopilot Guardrail" className="px-4 py-3 text-emerald-300 font-medium">
                          {row.guardrail}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          )}
        </>
      )}
    </div>
  );
};
