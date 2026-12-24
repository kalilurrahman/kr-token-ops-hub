import { useMemo, useState, type ChangeEvent } from "react";
import { Link } from "@tanstack/react-router";
import {
  AlertTriangle,
  ArrowRight,
  Briefcase,
  Check,
  FileSpreadsheet,
  RotateCcw,
  Upload,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { useChartTheme } from "@/lib/chart-theme";
import {
  SAMPLE_INVOICE_LINE_ITEMS,
  auditInvoiceLineItems,
  parseInvoiceInput,
  type InvoiceLineItem,
  type InvoiceTrapFinding,
} from "@/lib/invoice-auditor";

export function InvoiceTrapAuditorPanel() {
  const { formatMoney, addBusinessCaseItem } = useWorkspace();
  const t = useChartTheme();
  const [items, setItems] = useState<InvoiceLineItem[]>(() => [...SAMPLE_INVOICE_LINE_ITEMS]);
  const [rawInput, setRawInput] = useState("");
  const [parseError, setParseError] = useState<string | null>(null);
  const [showImporter, setShowImporter] = useState(false);
  const [addedId, setAddedId] = useState<string | null>(null);
  const [addedAll, setAddedAll] = useState(false);

  const report = useMemo(() => auditInvoiceLineItems(items), [items]);

  const handleParseText = () => {
    const parsed = parseInvoiceInput(rawInput);
    if (parsed.error) {
      setParseError(parsed.error);
      return;
    }
    setParseError(null);
    setItems(parsed.items);
    setShowImporter(false);
  };

  const handleFileUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      setRawInput(text);
      const parsed = parseInvoiceInput(text);
      if (parsed.error) {
        setParseError(parsed.error);
        return;
      }
      setParseError(null);
      setItems(parsed.items);
      setShowImporter(false);
    } catch {
      setParseError("Could not read file locally. Try pasting CSV/JSON rows directly.");
    }
    event.target.value = "";
  };

  const handleAddFinding = (finding: InvoiceTrapFinding) => {
    addBusinessCaseItem({
      id: `invoice-trap-${finding.id}`,
      title: `${finding.trapLabel}: ${finding.workload}`,
      sourceTool: "Studio Invoice Auditor",
      sourcePath: "/studio?view=auditor",
      monthlyImpactUsd: finding.estimatedMonthlyWasteUsd,
      implementationCostUsd: finding.severity === "high" ? 4_500 : 2_000,
      category: "savings",
      notes: `${finding.model} — ${finding.evidence}`,
    });
    setAddedId(finding.id);
    window.setTimeout(() => setAddedId(null), 1600);
  };

  const handleAddAllToTray = () => {
    if (report.totalRecoverableUsd <= 0) return;
    addBusinessCaseItem({
      id: `invoice-audit-bundle-${report.lineItemCount}`,
      title: `Invoice Billing-Trap Remediation (${report.findings.length} findings)`,
      sourceTool: "Studio Invoice Auditor",
      sourcePath: "/studio?view=auditor",
      monthlyImpactUsd: report.totalRecoverableUsd,
      implementationCostUsd: Math.min(25_000, Math.max(5_000, report.findings.length * 2_200)),
      category: "savings",
      notes: `Recoverable ${report.recoverablePct.toFixed(1)}% of $${report.totalBilledUsd.toLocaleString()}/mo across ${report.lineItemCount} invoice lines (capped conservatively at 72%/line).`,
    });
    setAddedAll(true);
    window.setTimeout(() => setAddedAll(false), 1800);
  };

  const routeSearchFor = (finding: InvoiceTrapFinding) => {
    if (!finding.targetTab) return undefined;
    if (finding.targetRoute === "/optimize") {
      return { tab: finding.targetTab as "memory" | "prompt-diff" };
    }
    if (finding.targetRoute === "/governance") {
      return { tab: finding.targetTab as "linter" };
    }
    if (finding.targetRoute === "/models") {
      return { tab: finding.targetTab as "compare" };
    }
    return undefined;
  };

  return (
    <section
      id="invoice-trap-auditor"
      className="stack rounded-2xl border border-border bg-card p-4 sm:p-6"
      aria-labelledby="invoice-auditor-heading"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
        <div className="max-w-2xl">
          <div className="flex items-center gap-1.5 font-mono text-xs font-semibold text-money-text">
            <FileSpreadsheet size={14} aria-hidden="true" />
            <span>Invoice Anomaly &amp; Billing-Trap Auditor</span>
          </div>
          <h2 id="invoice-auditor-heading" className="mt-1 text-xl font-semibold text-foreground">
            Spot Long-Context Cliffs, Cache-Write Churn &amp; Sync Batch Waste
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Inspect December 2026 sample billing lines or upload/paste your own CSV or JSON usage
            export. Analysis runs 100% in your browser — nothing leaves this device.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowImporter((prev) => !prev)}
            className="secondary-action min-h-11 whitespace-nowrap text-xs"
          >
            <Upload size={14} aria-hidden="true" />
            <span>{showImporter ? "Hide Importer" : "Import CSV / JSON"}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setItems([...SAMPLE_INVOICE_LINE_ITEMS]);
              setParseError(null);
            }}
            className="secondary-action min-h-11 whitespace-nowrap text-xs"
          >
            <RotateCcw size={14} aria-hidden="true" />
            <span>Sample Invoice</span>
          </button>
          <button
            type="button"
            onClick={handleAddAllToTray}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90 whitespace-nowrap"
          >
            {addedAll ? (
              <Check size={14} aria-hidden="true" />
            ) : (
              <Briefcase size={14} aria-hidden="true" />
            )}
            <span>{addedAll ? "Bundle Added" : "Add All to Case Tray"}</span>
          </button>
        </div>
      </div>

      {showImporter && (
        <div className="grid gap-3 rounded-xl border border-border bg-surface-1 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-foreground">
              Paste billing CSV or JSON (requires <code>billed_usd</code> / <code>billedUsd</code>)
            </span>
            <label className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-card px-3 font-medium text-foreground hover:border-primary/60">
              <Upload size={13} aria-hidden="true" />
              <span>Choose file (.csv / .json)</span>
              <input
                type="file"
                accept=".csv,.json,text/csv,application/json"
                onChange={(e) => void handleFileUpload(e)}
                className="sr-only"
              />
            </label>
          </div>
          <textarea
            rows={5}
            value={rawInput}
            onChange={(e) => setRawInput(e.target.value)}
            placeholder="workload,provider,model,requests,input_tokens,cached_input_tokens,cache_write_tokens,output_tokens,reasoning_tokens,billed_usd,async"
            className="w-full rounded-lg border border-border bg-card p-3 font-mono text-xs text-foreground"
          />
          {parseError && (
            <p className="flex items-center gap-1.5 text-xs font-medium text-risk">
              <AlertTriangle size={13} aria-hidden="true" />
              <span>{parseError}</span>
            </p>
          )}
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowImporter(false)}
              className="secondary-action min-h-10 text-xs"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleParseText}
              className="primary-action button-action min-h-10 text-xs"
            >
              Run Audit Locally
            </button>
          </div>
        </div>
      )}

      {/* Compact 2x2 Mobile / 4-col Desktop KPI Strip */}
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4 tabular-nums">
        <article className="rounded-xl border border-border bg-surface-1 p-3 sm:p-4">
          <span className="block text-[11px] font-medium text-muted-foreground sm:text-xs">
            Audited Spend ({report.lineItemCount} lines)
          </span>
          <strong className="mt-1 block font-mono text-lg font-semibold text-foreground sm:text-2xl">
            {formatMoney(report.totalBilledUsd)}
          </strong>
        </article>
        <article className="rounded-xl border border-saving/40 bg-saving/10 p-3 sm:p-4">
          <span className="block text-[11px] font-medium text-saving sm:text-xs">
            Recoverable Waste ({report.recoverablePct.toFixed(0)}%)
          </span>
          <strong className="mt-1 block font-mono text-lg font-semibold text-saving sm:text-2xl">
            {formatMoney(report.totalRecoverableUsd)}/mo
          </strong>
        </article>
        <article className="rounded-xl border border-border bg-surface-1 p-3 sm:p-4">
          <span className="block text-[11px] font-medium text-muted-foreground sm:text-xs">
            Billing Traps Found
          </span>
          <strong className="mt-1 block font-mono text-lg font-semibold text-risk sm:text-2xl">
            {report.findings.length} ({report.highSeverityCount} high)
          </strong>
        </article>
        <article className="rounded-xl border border-border bg-surface-1 p-3 sm:p-4">
          <span className="block text-[11px] font-medium text-muted-foreground sm:text-xs">
            Blended Cache Hit
          </span>
          <strong className="mt-1 block font-mono text-lg font-semibold text-money-text sm:text-2xl">
            {report.blendedCacheHitPct.toFixed(1)}%
          </strong>
        </article>
      </div>

      {/* Breakdown Chart + Findings */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="rounded-xl border border-border bg-surface-1 p-4 lg:col-span-5">
          <h3 className="text-sm font-semibold text-foreground">Waste Attribution by Trap Type</h3>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Gross monthly waste before conservative 72% per-line cap.
          </p>
          <div className="mt-3 h-[240px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={report.trapBreakdown}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 0, bottom: 4 }}
              >
                <CartesianGrid stroke={t.grid} horizontal={false} />
                <XAxis type="number" stroke={t.axis} tick={{ fill: t.axis, fontSize: 11 }} />
                <YAxis
                  type="category"
                  dataKey="label"
                  width={136}
                  stroke={t.axis}
                  tick={{ fill: t.axis, fontSize: 11 }}
                />
                <Tooltip contentStyle={t.tooltip} />
                <Bar dataKey="wasteUsd" name="Est. Waste ($/mo)" radius={[0, 4, 4, 0]}>
                  {report.trapBreakdown.map((entry, idx) => (
                    <Cell key={entry.trapType} fill={t.series[idx % t.series.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="grid content-start gap-2.5 lg:col-span-7">
          <div className="flex items-center justify-between text-xs font-semibold text-foreground">
            <span>Prioritized Billing-Trap Findings</span>
            <span className="font-mono font-normal text-muted-foreground">
              {report.findings.length} actionable
            </span>
          </div>

          {/* Mobile Card Layout */}
          <div className="grid gap-2.5 md:hidden">
            {report.findings.map((finding) => (
              <article
                key={finding.id}
                className="grid gap-2 rounded-xl border border-border bg-surface-1 p-3.5 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-foreground">{finding.trapLabel}</div>
                    <div className="mt-0.5 text-[11px] text-muted-foreground">
                      {finding.workload} · {finding.model}
                    </div>
                  </div>
                  <div className="text-right font-mono tabular-nums">
                    <div className="font-semibold text-saving">
                      {formatMoney(finding.estimatedMonthlyWasteUsd)}/mo
                    </div>
                    <div
                      className={`text-[11px] font-medium ${
                        finding.severity === "high" ? "text-risk" : "text-muted-foreground"
                      }`}
                    >
                      {finding.severity === "high"
                        ? "High impact"
                        : finding.severity === "medium"
                          ? "Medium"
                          : "Low"}
                    </div>
                  </div>
                </div>
                <p className="m-0 leading-relaxed text-muted-foreground">{finding.evidence}</p>
                <div className="flex flex-wrap items-center gap-2 border-t border-border pt-2">
                  <button
                    type="button"
                    onClick={() => handleAddFinding(finding)}
                    className="secondary-action min-h-10 flex-1 justify-center whitespace-nowrap text-xs"
                  >
                    {addedId === finding.id ? (
                      <Check size={12} className="text-saving" aria-hidden="true" />
                    ) : (
                      <Briefcase size={12} aria-hidden="true" />
                    )}
                    <span>{addedId === finding.id ? "Added" : "Add to Case"}</span>
                  </button>
                  <Link
                    to={finding.targetRoute}
                    search={routeSearchFor(finding) as never}
                    className="inline-flex min-h-10 flex-1 items-center justify-center gap-1 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground whitespace-nowrap"
                  >
                    <span>Fix It</span>
                    <ArrowRight size={12} aria-hidden="true" />
                  </Link>
                </div>
              </article>
            ))}
          </div>

          {/* Desktop Findings Table */}
          <div className="hidden overflow-x-auto rounded-xl border border-border md:block">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="border-b border-border bg-surface-1 text-muted-foreground">
                <tr>
                  <th className="px-3 py-2.5 font-medium">Trap &amp; Workload</th>
                  <th className="px-3 py-2.5 font-medium">Evidence</th>
                  <th className="px-3 py-2.5 text-right font-medium">Est. Waste</th>
                  <th className="px-3 py-2.5 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border tabular-nums">
                {report.findings.map((finding) => (
                  <tr key={finding.id} className="hover:bg-surface-1/60">
                    <td className="px-3 py-2.5">
                      <div className="font-semibold text-foreground">{finding.trapLabel}</div>
                      <div className="text-[11px] text-muted-foreground">
                        {finding.workload} · {finding.model} ·{" "}
                        <span
                          className={
                            finding.severity === "high"
                              ? "font-semibold text-risk"
                              : "text-muted-foreground"
                          }
                        >
                          {finding.severity}
                        </span>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-muted-foreground">{finding.evidence}</td>
                    <td className="px-3 py-2.5 text-right font-mono font-semibold text-saving whitespace-nowrap">
                      {formatMoney(finding.estimatedMonthlyWasteUsd)}/mo
                    </td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleAddFinding(finding)}
                          className="rounded-md border border-border bg-card px-2 py-1 text-[11px] font-medium text-foreground hover:border-primary/60"
                        >
                          {addedId === finding.id ? "Added" : "+ Case"}
                        </button>
                        <Link
                          to={finding.targetRoute}
                          search={routeSearchFor(finding) as never}
                          className="inline-flex items-center gap-0.5 rounded-md bg-primary px-2 py-1 text-[11px] font-semibold text-primary-foreground"
                        >
                          <span>Fix</span>
                          <ArrowRight size={11} aria-hidden="true" />
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  );
}
