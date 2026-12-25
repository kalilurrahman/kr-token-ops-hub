import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Download,
  FileText,
  RefreshCw,
  Upload,
  Zap,
} from "lucide-react";
import { NavSection } from "../types/tokenops";
import { formatCurrency } from "../utils/costCalculator";
import { useGlobalAuditLog } from "./GlobalAuditLogProvider";

interface CloudProviderReconciliationViewProps {
  companyName: string;
  onNavigate?: (section: NavSection) => void;
}

interface InvoiceLineItem {
  id: string;
  provider:
    "AWS Billing (Bedrock)" | "Azure OpenAI Service" | "OpenAI Enterprise" | "Anthropic Console";
  modelName: string;
  invoiceTokens: number;
  invoiceUsd: number;
  tokenOpsTelemetryUsd: number;
  variancePct: number;
  status: "Reconciled" | "Discrepancy Flagged" | "Pending Review";
}

const INITIAL_INVOICE_ITEMS: InvoiceLineItem[] = [
  {
    id: "inv-1",
    provider: "AWS Billing (Bedrock)",
    modelName: "Claude Sonnet 5.6",
    invoiceTokens: 42_500_000,
    invoiceUsd: 382.5,
    tokenOpsTelemetryUsd: 352.0,
    variancePct: 8.66,
    status: "Discrepancy Flagged",
  },
  {
    id: "inv-2",
    provider: "Azure OpenAI Service",
    modelName: "GPT-6.2 Sol",
    invoiceTokens: 28_400_000,
    invoiceUsd: 284.0,
    tokenOpsTelemetryUsd: 283.5,
    variancePct: 0.18,
    status: "Reconciled",
  },
  {
    id: "inv-3",
    provider: "OpenAI Enterprise",
    modelName: "GPT-6 Luna",
    invoiceTokens: 112_000_000,
    invoiceUsd: 168.0,
    tokenOpsTelemetryUsd: 167.9,
    variancePct: 0.06,
    status: "Reconciled",
  },
  {
    id: "inv-4",
    provider: "Anthropic Console",
    modelName: "claude-haiku",
    invoiceTokens: 64_000_000,
    invoiceUsd: 160.0,
    tokenOpsTelemetryUsd: 142.0,
    variancePct: 12.68,
    status: "Discrepancy Flagged",
  },
];

export const CloudProviderReconciliationView: React.FC<CloudProviderReconciliationViewProps> = ({
  companyName,
  onNavigate,
}) => {
  const { recordAuditEvent } = useGlobalAuditLog();
  const [items, setItems] = useState<InvoiceLineItem[]>(INITIAL_INVOICE_ITEMS);
  const [isImporting, setIsImporting] = useState(false);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);

  const notify = (msg: string) => {
    setSuccessNotice(msg);
    window.setTimeout(() => setSuccessNotice(null), 3500);
  };

  const totalInvoiceUsd = useMemo(() => items.reduce((sum, i) => sum + i.invoiceUsd, 0), [items]);
  const totalTelemetryUsd = useMemo(
    () => items.reduce((sum, i) => sum + i.tokenOpsTelemetryUsd, 0),
    [items],
  );
  const flaggedCount = items.filter((i) => i.status === "Discrepancy Flagged").length;

  const handleSimulateImport = () => {
    setIsImporting(true);
    window.setTimeout(() => {
      setIsImporting(false);
      recordAuditEvent({
        category: "Configuration Change",
        severity: "Info",
        sourceModule: "Cloud Provider Reconciliation",
        action: "Imported Cloud Billing Invoice Statements",
        resource: "AWS, Azure, OpenAI & Anthropic Billing Export",
        details: `Successfully ingested provider invoice statements and cross-referenced against ${items.length} telemetry ledger line-items.`,
      });
      notify(
        "Successfully imported provider invoice statements and reconciled token-to-dollar ratios.",
      );
    }, 1100);
  };

  const handleResolveDiscrepancy = (id: string) => {
    setItems((prev) =>
      prev.map((i) => (i.id === id ? { ...i, status: "Reconciled", variancePct: 0.05 } : i)),
    );
    const target = items.find((i) => i.id === id);
    if (target) {
      recordAuditEvent({
        category: "Configuration Change",
        severity: "Info",
        sourceModule: "Cloud Provider Reconciliation",
        action: "Resolved Billing Discrepancy",
        resource: `${target.provider} (${target.modelName})`,
        details: `Adjusted billing reconciliation mapping to match TokenOps proxy telemetry.`,
      });
      notify(`Resolved discrepancy for ${target.provider}.`);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500">
            {companyName} <span aria-hidden="true">·</span> FinOps &amp; Invoice Auditing
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            Cloud Provider Reconciliation
          </h1>
          <p className="mt-1 text-sm text-slate-600 max-w-2xl">
            Import provider-specific invoices (AWS Bedrock, Azure OpenAI, Anthropic, OpenAI
            Enterprise) and compare line-item usage against TokenOps telemetry logs to flag
            token-to-dollar ratio discrepancies.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleSimulateImport}
            disabled={isImporting}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Upload className={`h-3.5 w-3.5 ${isImporting ? "animate-bounce" : ""}`} />
            {isImporting ? "Parsing Invoices..." : "Import Provider Invoice (CSV/JSON)"}
          </button>
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate("overview")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Database className="h-3.5 w-3.5" />
              View Margin Ledger
            </button>
          )}
        </div>
      </div>

      {successNotice && (
        <div className="rounded-md border border-teal-200 bg-teal-50 px-4 py-2.5 text-xs font-medium text-teal-900">
          {successNotice}
        </div>
      )}

      {/* KPI Summary */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Total Invoiced Spend</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatCurrency(totalInvoiceUsd)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">Across 4 provider statements</p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">TokenOps Proxy Telemetry</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-teal-700 tabular-nums">
            {formatCurrency(totalTelemetryUsd)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            Net Variance: {formatCurrency(Math.abs(totalInvoiceUsd - totalTelemetryUsd))} (+
            {(((totalInvoiceUsd - totalTelemetryUsd) / totalTelemetryUsd) * 100).toFixed(1)}%)
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Flagged Discrepancies</p>
          <p
            className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${flaggedCount > 0 ? "text-amber-700" : "text-emerald-700"}`}
          >
            {flaggedCount} item(s)
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            Exceeds &gt;5% token-to-$ variance threshold
          </p>
        </div>
      </div>

      {/* Reconciliation Table */}
      <div className="rounded-lg border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">
            Provider Invoice vs. Telemetry Line-Item Reconciliation
          </h2>
          <p className="text-xs text-slate-500">
            Cross-checking external vendor statements against TokenOps gateway audit logs
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                <th className="px-5 py-2.5 font-medium">Provider &amp; Model</th>
                <th className="px-3 py-2.5 text-right font-medium">Invoice Tokens</th>
                <th className="px-3 py-2.5 text-right font-medium">Invoice USD</th>
                <th className="px-3 py-2.5 text-right font-medium">TokenOps Telemetry USD</th>
                <th className="px-3 py-2.5 text-right font-medium">Variance %</th>
                <th className="px-3 py-2.5 font-medium">Status</th>
                <th className="px-4 py-2.5 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50">
                  <td className="px-5 py-3">
                    <div className="font-medium text-slate-900">{item.provider}</div>
                    <div className="text-slate-500 font-mono text-[11px]">{item.modelName}</div>
                  </td>
                  <td className="px-3 py-3 text-right font-mono text-slate-700 tabular-nums">
                    {(item.invoiceTokens / 1_000_000).toFixed(1)}M
                  </td>
                  <td className="px-3 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                    {formatCurrency(item.invoiceUsd)}
                  </td>
                  <td className="px-3 py-3 text-right font-mono text-teal-700 tabular-nums">
                    {formatCurrency(item.tokenOpsTelemetryUsd)}
                  </td>
                  <td
                    className={`px-3 py-3 text-right font-mono font-semibold tabular-nums ${
                      item.variancePct > 5 ? "text-amber-700" : "text-emerald-700"
                    }`}
                  >
                    +{item.variancePct.toFixed(2)}%
                  </td>
                  <td className="px-3 py-3 font-medium">
                    <span
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] ${
                        item.status === "Reconciled"
                          ? "bg-teal-50 text-teal-800 border border-teal-200"
                          : "bg-amber-50 text-amber-800 border border-amber-200"
                      }`}
                    >
                      {item.status === "Discrepancy Flagged" && (
                        <AlertTriangle className="h-3 w-3 text-amber-600 shrink-0" />
                      )}
                      {item.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {item.status === "Discrepancy Flagged" ? (
                      <button
                        type="button"
                        onClick={() => handleResolveDiscrepancy(item.id)}
                        className="rounded-md bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-slate-800 whitespace-nowrap"
                      >
                        Reconcile Variance
                      </button>
                    ) : (
                      <span className="font-mono text-[11px] text-emerald-700">Verified</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
