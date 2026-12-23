import { reveal } from "../interaction";
import React, { useMemo, useState } from "react";
import { AuditPayload } from "../types";

interface Props {
  audit: AuditPayload;
}

export const UatMatrixView: React.FC<Props> = ({ audit }) => {
  const [audienceFilter, setAudienceFilter] = useState("ALL");

  const uatRows = Array.isArray(audit.uatMatrix) ? audit.uatMatrix : [];
  const audiences = useMemo(() => {
    const unique = new Set<string>();
    for (const row of uatRows) {
      if (row.audience) unique.add(row.audience);
    }
    return ["ALL", ...Array.from(unique)];
  }, [uatRows]);

  const effectiveFilter = audiences.includes(audienceFilter) ? audienceFilter : "ALL";
  const filtered = uatRows.filter(
    (u) => effectiveFilter === "ALL" || u.audience === effectiveFilter
  );

  if (uatRows.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-6 space-y-2">
        <h2 className="text-base font-bold text-white">UAT Criteria &amp; Multi-Device Traceability Matrix</h2>
        <p className="text-xs text-slate-400">
          <strong>{audit.appName}</strong> is currently <code>{audit.auditState}</code> — no persona-mapped UAT acceptance matrix has been authored for this PWA yet. Use <strong>Automated Test Runner</strong> to execute live HTTP, security header, and manifest baseline probes.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/80 overflow-hidden">
      <div className="border-b border-slate-800 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-white">UAT Criteria &amp; Multi-Device Traceability Matrix</h2>
          <p className="text-xs text-slate-400">
            Check the method on each row. Physical device steps require recorded observations.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {audiences.map((aud) => (
            <button
              key={aud}
              type="button"
              onClick={() => { setAudienceFilter(aud); reveal("criteria"); }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                effectiveFilter === aud
                  ? "bg-cyan-500 text-slate-950"
                  : "bg-slate-800 text-slate-300 hover:bg-slate-700"
              }`}
            >
              {aud}
            </button>
          ))}
        </div>
      </div>

      <div
        id="criteria" role="region"
        aria-label="User Acceptance Testing Criteria Matrix"
        tabIndex={0}
        className="overflow-x-auto studio-table-region p-2 sm:p-0"
      >
        <table className="w-full text-left text-xs studio-responsive-table">
          <caption className="sr-only">
            User Acceptance Testing acceptance criteria by audience, dimension, target devices, and test mapping
          </caption>
          <thead className="bg-slate-950/80 text-slate-400 uppercase text-[11px]">
            <tr>
              <th className="px-4 py-3">UAT ID</th>
              <th className="px-4 py-3">Audience</th>
              <th className="px-4 py-3">Dimension</th>
              <th className="px-4 py-3">Devices</th>
              <th className="px-4 py-3">Acceptance Criteria</th>
              <th className="px-4 py-3">Test method</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800 text-slate-200">
            {filtered.map((row) => (
              <tr key={row.id} className="hover:bg-slate-800/40">
                <td data-label="UAT ID" className="px-4 py-3 font-mono font-bold text-cyan-300">
                  {row.id}
                </td>
                <td data-label="Audience" className="px-4 py-3 font-semibold">
                  {row.audience}
                </td>
                <td data-label="Dimension" className="px-4 py-3">
                  {row.dimension}
                </td>
                <td data-label="Devices" className="px-4 py-3 text-slate-300">
                  {row.devices}
                </td>
                <td data-label="Acceptance Criteria" className="px-4 py-3 max-w-md">
                  {row.criteria}
                </td>
                <td data-label="Test method" className="px-4 py-3 font-mono text-[11px] text-emerald-300">
                  {row.testFile}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
