function escHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function renderRunReportMarkdown(run, audit) {
  const suiteSummary = (run.results || [])
    .map(
      (r) =>
        `| \`${r.suite}\` | ${r.status} | ${r.passed ?? "-"} | ${r.failed ?? "-"} | ${r.durationMs} ms |`
    )
    .join("\n");

  const summaryKpis = Array.isArray(audit.summaryKpis) ? audit.summaryKpis : [];
  const kpiSection =
    summaryKpis.length > 0
      ? `| KPI Dimension | Pre-Critique | Post-Critique | Delta | Verified Evidence |
| :--- | :---: | :---: | :---: | :--- |
${summaryKpis
  .map(
    (k) =>
      `| ${k.label} | ${k.before}${k.unit} | **${k.after}${k.unit}** | +${k.after - k.before} | ${k.evidence} |`
  )
  .join("\n")}`
      : "*Ingestion audit pending — showing live probe and automated execution telemetry only.*";

  return `# _bEtaMobiX Executive QA & Stakeholder Audit Report

- **Run ID:** \`${run.id}\`
- **App:** ${audit.appName} (\`${audit.version || audit.auditState || "staged"}\`)
- **Client:** ${audit.client || "Sankofa Digital"}
- **Status:** **${run.status}**
- **Target Mode:** \`${run.targetMode}\` · **Device Profile:** \`${run.deviceProfile}\`
- **Target URL:** ${run.targetUrl}
- **Triggered By / Origin:** ${run.triggeredFrom || "Studio Web Console"}
- **Started:** ${run.startedAt} · **Finished:** ${run.finishedAt || "Running"}

## Automated Test Suite Results

${
  suiteSummary
    ? `| Suite | Status | Passed | Failed | Duration |
| :--- | :--- | :---: | :---: | :---: |
${suiteSummary}`
    : "*No suite results recorded yet.*"
}

## Multiperspective KPI Delta (Before vs. Post-Critique)

${kpiSection}
`;
}

export function renderRunReportHtml(run, audit) {
  const suiteRows = (run.results || [])
    .map(
      (r) => `<tr>
        <td><code>${escHtml(r.suite)}</code></td>
        <td><span class="badge ${r.status === "PASSED" ? "ok" : "fail"}">${escHtml(r.status)}</span></td>
        <td>${escHtml(r.passed ?? "-")}</td>
        <td>${escHtml(r.failed ?? "-")}</td>
        <td>${escHtml(r.durationMs)} ms</td>
      </tr>`
    )
    .join("");

  const summaryKpis = Array.isArray(audit.summaryKpis) ? audit.summaryKpis : [];
  const kpiRows = summaryKpis
    .map(
      (k) => `<tr>
        <td><strong>${escHtml(k.label)}</strong></td>
        <td>${escHtml(k.before)}${escHtml(k.unit)}</td>
        <td><strong>${escHtml(k.after)}${escHtml(k.unit)}</strong></td>
        <td class="delta">+${escHtml(k.after - k.before)}</td>
        <td>${escHtml(k.evidence)}</td>
      </tr>`
    )
    .join("");

  const kpiSectionHtml = kpiRows
    ? `<table>
        <thead><tr><th>KPI Dimension</th><th>Before</th><th>After</th><th>Delta</th><th>Evidence</th></tr></thead>
        <tbody>${kpiRows}</tbody>
      </table>`
    : `<p style="margin:0;color:#94a3b8;font-size:13px;">Ingestion audit pending — showing live probe and automated execution telemetry only.</p>`;

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>_bEtaMobiX Audit Report — ${escHtml(run.id)}</title>
  <style>
    body { font-family: system-ui, -apple-system, Segoe UI, sans-serif; background: #0b1120; color: #e2e8f0; margin: 0; padding: 32px; }
    .wrap { max-width: 1020px; margin: 0 auto; }
    .card { background: #111827; border: 1px solid #1e293b; border-radius: 14px; padding: 20px 24px; margin-bottom: 20px; }
    h1 { margin: 0 0 6px; font-size: 22px; color: #38bdf8; }
    h2 { margin: 0 0 12px; font-size: 16px; color: #f8fafc; }
    .meta { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 10px; font-size: 13px; color: #cbd5e1; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { border-bottom: 1px solid #1e293b; padding: 10px 8px; text-align: left; }
    th { color: #94a3b8; font-size: 11px; text-transform: uppercase; letter-spacing: .06em; }
    .badge { padding: 3px 9px; border-radius: 999px; font-weight: 700; font-size: 11px; }
    .ok { background: #064e3b; color: #6ee7b7; }
    .fail { background: #7f1d1d; color: #fca5a5; }
    .delta { color: #34d399; font-weight: 700; }
    pre { background: #020617; padding: 14px; border-radius: 10px; overflow-x: auto; font-size: 12px; color: #cbd5e1; max-height: 360px; }
    @media print { body { background: #fff; color: #0f172a; } .card { background: #fff; border-color: #cbd5e1; } }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="card">
      <h1>_bEtaMobiX Executive Stakeholder & Implementation Audit Report</h1>
      <p style="margin:0 0 14px;color:#94a3b8;font-size:13px;">Sankofa Digital · Candidate: ${escHtml(audit.appName)} (${escHtml(audit.version)})</p>
      <div class="meta">
        <div><strong>Run ID:</strong> ${escHtml(run.id)}</div>
        <div><strong>Status:</strong> <span class="badge ${run.status === "PASSED" ? "ok" : "fail"}">${escHtml(run.status)}</span></div>
        <div><strong>Device Profile:</strong> ${escHtml(run.deviceProfile)}</div>
        <div><strong>Target Mode:</strong> ${escHtml(run.targetMode)}</div>
        <div><strong>Target URL:</strong> ${escHtml(run.targetUrl)}</div>
        <div><strong>Timestamp:</strong> ${escHtml(run.startedAt)}</div>
      </div>
    </div>

    <div class="card">
      <h2>Automated Suite Execution Results</h2>
      <table>
        <thead><tr><th>Suite</th><th>Status</th><th>Passed</th><th>Failed</th><th>Duration</th></tr></thead>
        <tbody>${suiteRows}</tbody>
      </table>
    </div>

    <div class="card">
      <h2>Multiperspective KPI Delta (Pre-Critique vs. Post-Critique)</h2>
      ${kpiSectionHtml}
    </div>

    <div class="card">
      <h2>Execution Log Excerpt</h2>
      <pre>${escHtml((run.logs || []).slice(-120).join("\n"))}</pre>
    </div>
  </div>
</body>
</html>`;
}
