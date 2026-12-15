import { TestRun } from "../types";

export type ReportFormat = "html" | "md" | "json" | "junit" | "csv";

function extensionForFormat(format: ReportFormat): string {
  if (format === "md") return "audit.md";
  if (format === "junit") return "junit.xml";
  if (format === "csv") return "summary.csv";
  return "audit.json";
}

export async function exportRunReport(
  run: TestRun,
  format: ReportFormat,
  isCloud: boolean
): Promise<void> {
  if (!isCloud) {
    const url = `/api/runs/${encodeURIComponent(run.id)}/report?format=${format}`;
    if (format === "html") {
      window.open(url, "_blank", "noopener,noreferrer");
      return;
    }
    const res = await fetch(url);
    if (res.ok) {
      const blob = await res.blob();
      triggerBlobDownload(blob, `${run.id}-${extensionForFormat(format)}`);
      return;
    }
    // Fall back to stateless POST /api/reports/render if local JSON cache rotated or run is localStorage-only
  }

  const res = await fetch("/api/reports/render", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ run, format }),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => `HTTP ${res.status}`);
    throw new Error(`Unable to render report: ${errText}`);
  }

  const blob = await res.blob();
  if (format === "html") {
    const blobUrl = URL.createObjectURL(blob);
    window.open(blobUrl, "_blank", "noopener,noreferrer");
    setTimeout(() => URL.revokeObjectURL(blobUrl), 15000);
  } else {
    triggerBlobDownload(blob, `${run.id}-${extensionForFormat(format)}`);
  }
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const blobUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = blobUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(blobUrl), 15000);
}
