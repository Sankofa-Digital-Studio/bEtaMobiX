import fs from "node:fs";
import path from "node:path";

function escHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function resolveImgSrc(urlPath, evidenceRootDir) {
  if (!urlPath) return "";
  if (evidenceRootDir && urlPath.startsWith("/api/evidence/")) {
    const parts = urlPath.replace("/api/evidence/", "").split("/");
    if (parts.length === 2) {
      const safeRun = parts[0].replace(/[^a-zA-Z0-9_-]/g, "");
      const safeFile = path.basename(parts[1]);
      const full = path.resolve(evidenceRootDir, safeRun, safeFile);
      if (fs.existsSync(full)) {
        const b64 = fs.readFileSync(full).toString("base64");
        return `data:image/png;base64,${b64}`;
      }
    }
  }
  return urlPath;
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

  const gallery = Array.isArray(run.evidenceGallery) ? run.evidenceGallery : [];
  const galleryMd =
    gallery.length > 0
      ? `\n## Test Mode Dual-Device Evidence Gallery (${gallery.length} captures)\n\n| Device | Logic Event / Name | Component | Before Description | After Description | Verdict | Recommendation |\n| :--- | :--- | :--- | :--- | :--- | :---: | :--- |\n${gallery
          .map(
            (g) =>
              `| ${g.deviceLabel} | **${g.name}** | \`${g.component}\` | ${g.beforeDescription} | ${g.afterDescription} | **${g.verdict}** | ${g.recommendation} |`
          )
          .join("\n")}\n`
      : "";

  const comments = Array.isArray(run.comments) ? run.comments : [];
  const commentsMd =
    comments.length > 0
      ? `\n## Interactive Reviewer Comments & Annotations (${comments.length})\n\n| Timestamp | Author | Type | Step / Context | Comment |\n| :--- | :--- | :--- | :--- | :--- |\n${comments
          .map(
            (c) =>
              `| ${c.createdAt || "-"} | ${c.author || "Reviewer"} | \`${c.actionType || "comment"}\` | ${c.step || "General"} | ${String(c.text || "").replace(/\r?\n/g, " ")} |`
          )
          .join("\n")}\n`
      : "";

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
${galleryMd}${commentsMd}
## Multiperspective KPI Delta (Before vs. Post-Critique)

${kpiSection}
`;
}

export function renderRunReportHtml(run, audit, options = {}) {
  const evidenceRootDir = options.evidenceRootDir || null;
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

  const gallery = Array.isArray(run.evidenceGallery) ? run.evidenceGallery : [];
  const galleryCardsHtml = gallery
    .map((g) => {
      const verdictClass =
        g.verdict === "PASS" ? "ok" : g.verdict === "FALSE_POSITIVE" ? "warn" : "fail";
      const beforeSrc = resolveImgSrc(g.beforeUrl, evidenceRootDir);
      const afterSrc = resolveImgSrc(g.afterUrl, evidenceRootDir);
      return `<div class="ev-card">
        <div class="ev-head">
          <div>
            <div class="ev-title">${escHtml(g.name)}</div>
            <div class="ev-sub">${escHtml(g.deviceLabel)} · Component: <code>${escHtml(g.component)}</code></div>
          </div>
          <span class="badge ${verdictClass}">${escHtml(g.verdict)}</span>
        </div>
        <div class="ev-grid">
          <div class="ev-pane">
            <div class="ev-label">BEFORE</div>
            ${beforeSrc ? `<img src="${beforeSrc}" alt="Before ${escHtml(g.name)}" />` : `<div class="ev-missing">No before capture</div>`}
            <p class="ev-desc">${escHtml(g.beforeDescription)}</p>
          </div>
          <div class="ev-pane">
            <div class="ev-label">AFTER</div>
            ${afterSrc ? `<img src="${afterSrc}" alt="After ${escHtml(g.name)}" />` : `<div class="ev-missing">No after capture</div>`}
            <p class="ev-desc">${escHtml(g.afterDescription)}</p>
          </div>
        </div>
        <div class="ev-rec"><strong>Recommendation:</strong> ${escHtml(g.recommendation)}</div>
      </div>`;
    })
    .join("");

  const phys = run.physicalSnapshots;
  const physHtml = phys
    ? `<div class="card">
        <h2>Physical Hardware Snapshots (ADB + iOS USB)</h2>
        <div class="ev-grid">
          <div class="ev-pane">
            <div class="ev-label">PHYSICAL ANDROID (ADB)</div>
            ${phys.android?.ok ? `<img src="${resolveImgSrc(phys.android.url, evidenceRootDir)}" alt="Physical Android" />` : `<p class="ev-desc">${escHtml(phys.android?.error || "Not attached")}</p>`}
          </div>
          <div class="ev-pane">
            <div class="ev-label">PHYSICAL IPHONE (USB)</div>
            ${phys.ios?.ok ? `<img src="${resolveImgSrc(phys.ios.url, evidenceRootDir)}" alt="Physical iPhone" />` : `<p class="ev-desc">${escHtml(phys.ios?.error || "Not attached")}</p>`}
          </div>
        </div>
      </div>`
    : "";

  const gallerySectionHtml = gallery.length
    ? `<div class="card">
        <h2>Test Mode Dual-Device Evidence Gallery (${gallery.length} Logic-Block Captures)</h2>
        ${galleryCardsHtml}
      </div>`
    : "";

  const comments = Array.isArray(run.comments) ? run.comments : [];
  const commentsHtml = comments.length
    ? `<div class="card">
        <h2>Interactive Reviewer Comments &amp; Annotations (${comments.length})</h2>
        <table>
          <thead><tr><th>Time</th><th>Author</th><th>Type</th><th>Step / Context</th><th>Comment</th></tr></thead>
          <tbody>${comments
            .map(
              (c) => `<tr>
                <td>${escHtml(c.createdAt || "-")}</td>
                <td>${escHtml(c.author || "Reviewer")}</td>
                <td><span class="badge warn">${escHtml(c.actionType || "comment")}</span></td>
                <td><code>${escHtml(c.step || "General")}</code></td>
                <td>${escHtml(c.text)}</td>
              </tr>`
            )
            .join("")}</tbody>
        </table>
      </div>`
    : "";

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
    .wrap { max-width: 1080px; margin: 0 auto; }
    .card { background: #111827; border: 1px solid #1e293b; border-radius: 14px; padding: 20px 24px; margin-bottom: 20px; }
    h1 { margin: 0 0 6px; font-size: 22px; color: #38bdf8; }
    h2 { margin: 0 0 12px; font-size: 16px; color: #f8fafc; }
    .meta { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 10px; font-size: 13px; color: #cbd5e1; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { border-bottom: 1px solid #1e293b; padding: 10px 8px; text-align: left; }
    th { color: #94a3b8; font-size: 11px; text-transform: uppercase; letter-spacing: .06em; }
    .badge { padding: 3px 9px; border-radius: 999px; font-weight: 700; font-size: 11px; }
    .ok { background: #064e3b; color: #6ee7b7; }
    .warn { background: #78350f; color: #fde68a; }
    .fail { background: #7f1d1d; color: #fca5a5; }
    .delta { color: #34d399; font-weight: 700; }
    .ev-card { border: 1px solid #1e293b; background: #020617; border-radius: 12px; padding: 14px; margin-bottom: 14px; }
    .ev-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; margin-bottom: 10px; }
    .ev-title { font-weight: 700; font-size: 14px; color: #f8fafc; }
    .ev-sub { font-size: 12px; color: #94a3b8; margin-top: 2px; }
    .ev-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 12px; }
    .ev-pane { background: #0f172a; border: 1px solid #1e293b; border-radius: 10px; padding: 10px; }
    .ev-label { font-size: 10px; font-weight: 800; letter-spacing: .08em; color: #38bdf8; margin-bottom: 6px; }
    .ev-pane img { width: 100%; max-height: 380px; object-fit: contain; border-radius: 6px; background: #000; border: 1px solid #334155; }
    .ev-missing { padding: 24px; text-align: center; color: #64748b; font-size: 12px; border: 1px dashed #334155; border-radius: 6px; }
    .ev-desc { font-size: 12px; color: #cbd5e1; margin: 8px 0 0; line-height: 1.45; }
    .ev-rec { margin-top: 10px; padding: 8px 10px; border-radius: 8px; background: #0f172a; font-size: 12px; color: #e2e8f0; border-left: 3px solid #38bdf8; }
    pre { background: #020617; padding: 14px; border-radius: 10px; overflow-x: auto; font-size: 12px; color: #cbd5e1; max-height: 360px; }
    @media print { body { background: #fff; color: #0f172a; } .card, .ev-card, .ev-pane { background: #fff; border-color: #cbd5e1; color: #0f172a; } }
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

    ${gallerySectionHtml}
    ${physHtml}
    ${commentsHtml}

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

function escXml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function escCsv(value) {
  const s = String(value ?? "");
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function renderRunReportJunitXml(run, audit) {
  const results = Array.isArray(run.results) ? run.results : [];
  const gallery = Array.isArray(run.evidenceGallery) ? run.evidenceGallery : [];
  const totalTests = results.length + gallery.length;
  const totalFailures =
    results.filter((r) => r.status !== "PASSED").length +
    gallery.filter((g) => g.verdict !== "PASS").length;
  const totalTimeSec = (
    results.reduce((acc, r) => acc + (Number(r.durationMs) || 0), 0) / 1000
  ).toFixed(3);

  const suiteCases = results
    .map((r) => {
      const timeSec = ((Number(r.durationMs) || 0) / 1000).toFixed(3);
      const passedBody =
        r.status === "PASSED"
          ? ""
          : `\n      <failure message="Suite ${escXml(r.suite)} failed (passed=${r.passed ?? 0}, failed=${r.failed ?? 1})" />`;
      return `    <testcase classname="${escXml(audit.appId || run.appId)}" name="${escXml(r.suite)}" time="${timeSec}">${passedBody}
    </testcase>`;
    })
    .join("\n");

  const galleryCases = gallery
    .map((g) => {
      const failBody =
        g.verdict === "PASS"
          ? ""
          : `\n      <failure type="${escXml(g.verdict)}" message="${escXml(g.recommendation)}" />`;
      return `    <testcase classname="${escXml(audit.appId || run.appId)}.evidence.${escXml(g.device)}" name="${escXml(g.name)}" time="0.000">${failBody}
    </testcase>`;
    })
    .join("\n");

  const commentsNote = (run.comments || [])
    .map((c) => `[${c.createdAt}] (${c.actionType || "comment"}) ${c.author || "Reviewer"} @ ${c.step || "General"}: ${c.text}`)
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<testsuites name="_bEtaMobiX QA Report — ${escXml(run.id)}" tests="${totalTests}" failures="${totalFailures}" time="${totalTimeSec}">
  <testsuite name="${escXml(audit.appName || run.appId)}" tests="${totalTests}" failures="${totalFailures}" time="${totalTimeSec}" timestamp="${escXml(run.startedAt)}">
    <properties>
      <property name="runId" value="${escXml(run.id)}" />
      <property name="status" value="${escXml(run.status)}" />
      <property name="deviceProfile" value="${escXml(run.deviceProfile)}" />
      <property name="targetMode" value="${escXml(run.targetMode)}" />
      <property name="targetUrl" value="${escXml(run.targetUrl)}" />
    </properties>
${suiteCases}${suiteCases && galleryCases ? "\n" : ""}${galleryCases}
    <system-out>${escXml(commentsNote || (run.logs || []).slice(-40).join("\n"))}</system-out>
  </testsuite>
</testsuites>
`;
}

export function renderRunReportCsv(run, audit) {
  const rows = [
    ["recordType", "runId", "appId", "nameOrSuite", "deviceOrStep", "statusOrVerdict", "passed", "failed", "durationMs", "notes"],
  ];
  for (const r of run.results || []) {
    rows.push([
      "suite",
      run.id,
      audit.appId || run.appId,
      r.suite,
      run.deviceProfile,
      r.status,
      r.passed ?? "",
      r.failed ?? "",
      r.durationMs ?? "",
      "",
    ]);
  }
  for (const g of run.evidenceGallery || []) {
    rows.push([
      "evidence",
      run.id,
      audit.appId || run.appId,
      g.name,
      g.deviceLabel,
      g.verdict,
      g.verdict === "PASS" ? 1 : 0,
      g.verdict === "PASS" ? 0 : 1,
      "",
      g.recommendation,
    ]);
  }
  for (const c of run.comments || []) {
    rows.push([
      "comment",
      run.id,
      audit.appId || run.appId,
      c.actionType || "comment",
      c.step || "General",
      c.author || "Reviewer",
      "",
      "",
      "",
      c.text,
    ]);
  }
  return rows.map((row) => row.map(escCsv).join(",")).join("\n") + "\n";
}
