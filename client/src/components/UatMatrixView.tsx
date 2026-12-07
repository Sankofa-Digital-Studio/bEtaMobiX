import React, { useState } from "react";
import { AuditPayload } from "../types";

interface Props {
  audit: AuditPayload;
}

export const UatMatrixView: React.FC<Props> = ({ audit }) => {
  const [audienceFilter, setAudienceFilter] = useState("ALL");
  const audiences = ["ALL", "Competitors", "Tech-Centric", "First-Time User", "Volatile Survivor"];

  const filtered = audit.uatMatrix.filter(
    (u) => audienceFilter === "ALL" || u.audience === audienceFilter
  );

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/80 overflow-hidden">
      <div className="border-b border-slate-800 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-white">UAT Criteria &amp; Multi-Device Traceability Matrix</h2>
          <p className="text-xs text-slate-400">
            Mapped 1:1 to automated Vitest &amp; Cypress suites across Android, iOS, Tablet &amp; Desktop
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {audiences.map((aud) => (
            <button
              key={aud}
              type="button"
              onClick={() => setAudienceFilter(aud)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                audienceFilter === aud
                  ? "bg-cyan-500 text-slate-950"
                  : "bg-slate-800 text-slate-300 hover:bg-slate-700"
              }`}
            >
              {aud}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-950/80 text-slate-400 uppercase text-[11px]">
            <tr>
              <th className="px-4 py-3">UAT ID</th>
              <th className="px-4 py-3">Audience</th>
              <th className="px-4 py-3">Dimension</th>
              <th className="px-4 py-3">Devices</th>
              <th className="px-4 py-3">Acceptance Criteria</th>
              <th className="px-4 py-3">Automated Test Mapping</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800 text-slate-200">
            {filtered.map((row) => (
              <tr key={row.id} className="hover:bg-slate-800/40">
                <td className="px-4 py-3 font-mono font-bold text-cyan-300">{row.id}</td>
                <td className="px-4 py-3 font-semibold">{row.audience}</td>
                <td className="px-4 py-3">{row.dimension}</td>
                <td className="px-4 py-3 text-slate-300">{row.devices}</td>
                <td className="px-4 py-3 max-w-md">{row.criteria}</td>
                <td className="px-4 py-3 font-mono text-[11px] text-emerald-300">{row.testFile}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
