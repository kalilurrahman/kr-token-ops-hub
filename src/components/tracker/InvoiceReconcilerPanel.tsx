import { useMemo, useRef, useState, type ChangeEvent } from "react";
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  FileSpreadsheet,
  Search,
  Upload,
} from "lucide-react";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { SAMPLE_FOCUS_RUNS } from "@/lib/focus-chargeback";
import {
  SAMPLE_VENDOR_INVOICE_CSV,
  reconcileInvoiceAgainstTracker,
  type ReconcileStatus,
} from "@/lib/invoice-reconciler";
import type { TokenRun } from "@/types/token-tracker.types";

const STATUS_META: Record<ReconcileStatus, { label: string; className: string }> = {
  matched: { label: "MATCHED", className: "text-saving" },
  "edp-gap": { label: "EDP GAP", className: "text-risk" },
  overbill: { label: "OVERBILL", className: "text-risk" },
  "shadow-untracked": { label: "SHADOW", className: "text-money-text" },
  credit: { label: "CREDIT", className: "text-saving" },
};

export function InvoiceReconcilerPanel({ runs }: { runs: readonly TokenRun[] }) {
  const { profile, formatMoney } = useWorkspace();
  const [rawInvoiceText, setRawInvoiceText] = useState(SAMPLE_VENDOR_INVOICE_CSV);
  const [tolerancePct, setTolerancePct] = useState(5);
  const [statusFilter, setStatusFilter] = useState<"all" | "flagged" | ReconcileStatus>("all");
  const [lineQuery, setLineQuery] = useState("");
  const [copiedMd, setCopiedMd] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const isPreviewSampleRuns = runs.length === 0;
  const effectiveRuns = isPreviewSampleRuns ? SAMPLE_FOCUS_RUNS : runs;

  const report = useMemo(
    () =>
      reconcileInvoiceAgainstTracker({
        rawInvoiceText,
        runs: effectiveRuns,
        enterpriseDiscountPct: profile.enterpriseDiscountPct,
        tolerancePct,
      }),
    [rawInvoiceText, effectiveRuns, profile.enterpriseDiscountPct, tolerancePct],
  );

  const visibleLines = useMemo(() => {
    const q = lineQuery.trim().toLowerCase();
    return report.lines.filter((line) => {
      if (statusFilter === "flagged" && line.status === "matched") return false;
      if (statusFilter !== "all" && statusFilter !== "flagged" && line.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        line.model.toLowerCase().includes(q) ||
        line.provider.toLowerCase().includes(q) ||
        line.workload.toLowerCase().includes(q) ||
        line.explanation.toLowerCase().includes(q)
      );
    });
  }, [report.lines, statusFilter, lineQuery]);

  const handleFileUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      setRawInvoiceText(await file.text());
    } catch {
      // Ignore unreadable file
    }
  };

  const copyMarkdown = async () => {
    try {
      await navigator.clipboard.writeText(report.auditMarkdown);
      setCopiedMd(true);
      window.setTimeout(() => setCopiedMd(false), 1800);
    } catch {
      // Clipboard may be restricted
    }
  };

  const downloadDiscrepancyCsv = () => {
    const blob = new Blob([report.auditCsv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `tokenops-invoice-reconciliation-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section
      id="invoice-reconciler"
      aria-labelledby="invoice-reconciler-heading"
      className="rounded-xl border border-border bg-card p-5 tabular-nums"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
        <div>
          <p className="eyebrow mb-1">Month-End Audit &amp; Billing Defense</p>
          <h2 id="invoice-reconciler-heading" className="m-0 text-xl font-semibold text-foreground">
            Provider Invoice vs. Token Tracker Reconciler
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Paste or upload vendor CSV/JSON invoice line items to cross-check billed spend against
            your device-local{" "}
            {isPreviewSampleRuns
              ? "sample preview runs (log Tracker runs to reconcile live usage)"
              : `${runs.length} Tracker run${runs.length === 1 ? "" : "s"}`}{" "}
            and contracted -{profile.enterpriseDiscountPct}% EDP discount.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setRawInvoiceText(SAMPLE_VENDOR_INVOICE_CSV)}
            className="secondary-action !py-1.5 !px-3 text-xs"
          >
            <FileSpreadsheet size={13} aria-hidden="true" />
            <span>Load sample invoice</span>
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="secondary-action !py-1.5 !px-3 text-xs"
          >
            <Upload size={13} aria-hidden="true" />
            <span>Upload CSV/JSON</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.json,text/csv,application/json"
            onChange={(e) => void handleFileUpload(e)}
            className="hidden"
            aria-label="Upload provider invoice CSV or JSON"
          />
          <button
            type="button"
            onClick={copyMarkdown}
            disabled={report.lines.length === 0}
            className="secondary-action !py-1.5 !px-3 text-xs"
          >
            {copiedMd ? (
              <>
                <Check size={13} className="text-saving" aria-hidden="true" />
                <span>Copied report</span>
              </>
            ) : (
              <>
                <Copy size={13} aria-hidden="true" />
                <span>Copy MD audit</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={downloadDiscrepancyCsv}
            disabled={report.lines.length === 0}
            className="primary-action !py-1.5 !px-3 text-xs"
          >
            <Download size={13} aria-hidden="true" />
            <span>Export Audit CSV</span>
          </button>
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
            <label htmlFor="invoice-raw-input" className="font-semibold text-foreground">
              Vendor invoice CSV or JSON rows
            </label>
            <label className="flex items-center gap-1.5">
              <span>Tolerance (±%)</span>
              <input
                type="number"
                min={1}
                max={30}
                value={tolerancePct}
                onChange={(e) =>
                  setTolerancePct(Math.min(30, Math.max(1, Number(e.target.value) || 5)))
                }
                className="w-16 rounded-md border border-border bg-surface-1 px-2 py-1 font-mono text-xs text-foreground"
              />
            </label>
          </div>
          <textarea
            id="invoice-raw-input"
            rows={7}
            value={rawInvoiceText}
            onChange={(e) => setRawInvoiceText(e.target.value)}
            placeholder="provider,model,workload,billed_input_tokens,billed_cached_tokens,billed_output_tokens,billed_usd"
            className="mt-2 w-full rounded-lg border border-border bg-surface-1 p-3 font-mono text-xs leading-5 text-foreground"
          />
          {report.parseWarnings.length > 0 && (
            <p className="mt-2 flex items-center gap-1.5 text-xs text-risk">
              <AlertTriangle size={13} aria-hidden="true" />
              <span>{report.parseWarnings[0]}</span>
            </p>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:col-span-7">
          <div className="rounded-lg border border-border bg-surface-1 p-3.5">
            <div className="text-xs text-muted-foreground">Total vendor billed</div>
            <div className="mt-1 font-mono text-xl font-semibold text-foreground">
              {formatMoney(report.totalBilledUsd, { maximumFractionDigits: 2 })}
            </div>
            <div className="mt-0.5 text-xs text-muted-foreground">
              {report.lines.length} invoice line{report.lines.length === 1 ? "" : "s"} parsed
            </div>
          </div>

          <div className="rounded-lg border border-border bg-surface-1 p-3.5">
            <div className="text-xs text-muted-foreground">Local Tracker matched</div>
            <div className="mt-1 font-mono text-xl font-semibold text-saving">
              {formatMoney(report.totalTrackerUsd, { maximumFractionDigits: 2 })}
            </div>
            <div className="mt-0.5 text-xs text-muted-foreground">
              Net variance:{" "}
              <span className={report.totalVarianceUsd > 0 ? "text-risk" : "text-saving"}>
                {report.totalVarianceUsd >= 0 ? "+" : "-"}
                {formatMoney(Math.abs(report.totalVarianceUsd), { maximumFractionDigits: 2 })}
              </span>
            </div>
          </div>

          <div className="rounded-lg border border-border bg-surface-1 p-3.5">
            <div className="text-xs text-muted-foreground">Untracked / shadow spend</div>
            <div
              className={`mt-1 font-mono text-xl font-semibold ${report.shadowSpendUsd > 0 ? "text-risk" : "text-saving"}`}
            >
              {formatMoney(report.shadowSpendUsd, { maximumFractionDigits: 2 })}
            </div>
            <div className="mt-0.5 text-xs text-muted-foreground">
              {report.flaggedLineCount} line{report.flaggedLineCount === 1 ? "" : "s"} flagged
            </div>
          </div>

          <div className="rounded-lg border border-border bg-surface-1 p-3.5">
            <div className="text-xs text-muted-foreground">Potential EDP credit claim</div>
            <div
              className={`mt-1 font-mono text-xl font-semibold ${report.potentialEdpCreditUsd > 0 ? "text-money-text" : "text-foreground"}`}
            >
              {formatMoney(report.potentialEdpCreditUsd, { maximumFractionDigits: 2 })}
            </div>
            <div className="mt-0.5 text-xs text-muted-foreground">
              Contracted EDP: -{profile.enterpriseDiscountPct}%
            </div>
          </div>
        </div>
      </div>

      {report.lines.length > 0 && (
        <div className="mt-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="filter-tabs" role="tablist" aria-label="Filter invoice variance lines">
              {(
                [
                  { id: "all", label: `All (${report.lines.length})` },
                  { id: "flagged", label: `Flagged (${report.flaggedLineCount})` },
                  { id: "overbill", label: "Overbill" },
                  { id: "edp-gap", label: "EDP Gap" },
                  { id: "shadow-untracked", label: "Shadow" },
                  { id: "matched", label: "Matched" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={statusFilter === tab.id}
                  onClick={() => setStatusFilter(tab.id)}
                  className={`filter-tab whitespace-nowrap ${statusFilter === tab.id ? "active" : ""}`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <div className="relative min-w-[190px]">
              <Search
                size={13}
                className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <input
                type="search"
                value={lineQuery}
                onChange={(e) => setLineQuery(e.target.value)}
                placeholder="Search provider, model, workload..."
                aria-label="Filter reconciled invoice rows"
                className="w-full rounded-lg border border-border bg-surface-1 py-1.5 pr-3 pl-8 text-xs text-foreground"
              />
            </div>
          </div>

          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full min-w-[820px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-border bg-surface-1 text-muted-foreground">
                  <th className="p-3 font-semibold text-foreground">Provider / Model</th>
                  <th className="p-3 font-semibold text-foreground">Workload</th>
                  <th className="p-3 font-semibold text-foreground">Billed</th>
                  <th className="p-3 font-semibold text-foreground">Tracker Expected</th>
                  <th className="p-3 font-semibold text-foreground">Variance</th>
                  <th className="p-3 font-semibold text-foreground">Verdict &amp; Audit Note</th>
                </tr>
              </thead>
              <tbody>
                {visibleLines.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-4 text-center text-muted-foreground">
                      No invoice lines match the active filter.
                    </td>
                  </tr>
                ) : (
                  visibleLines.map((line) => {
                    const badge = STATUS_META[line.status];
                    return (
                      <tr
                        key={`${line.lineNumber}-${line.model}-${line.workload}`}
                        className="border-b border-border align-top last:border-b-0"
                      >
                        <td className="p-3">
                          <strong className="block text-foreground">{line.model}</strong>
                          <span className="text-muted-foreground">{line.provider}</span>
                        </td>
                        <td className="p-3 text-muted-foreground">{line.workload}</td>
                        <td className="p-3 font-mono text-foreground">
                          {formatMoney(line.billedUsd, { maximumFractionDigits: 2 })}
                        </td>
                        <td className="p-3 font-mono text-foreground">
                          {formatMoney(line.trackerUsd, { maximumFractionDigits: 2 })}
                          <span className="block font-sans text-muted-foreground">
                            {line.trackerMatchedRuns} run{line.trackerMatchedRuns === 1 ? "" : "s"}
                          </span>
                        </td>
                        <td
                          className={`p-3 font-mono font-semibold ${line.varianceUsd > 0 ? "text-risk" : "text-saving"}`}
                        >
                          {line.varianceUsd >= 0 ? "+" : "-"}
                          {formatMoney(Math.abs(line.varianceUsd), { maximumFractionDigits: 2 })}
                        </td>
                        <td className="p-3 leading-5">
                          <span className={`font-mono font-bold ${badge.className}`}>
                            {badge.label}
                          </span>
                          <p className="mt-0.5 m-0 text-muted-foreground">{line.explanation}</p>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
