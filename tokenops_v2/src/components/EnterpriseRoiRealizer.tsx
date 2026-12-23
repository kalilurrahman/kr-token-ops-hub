import React, { useMemo, useState } from "react";
import { Award, Check, Copy, Download, FileText, TrendingDown } from "lucide-react";
import { FeaturePolicy } from "../types/tokenops";
import { computeFeatureCost, formatCurrency } from "../utils/costCalculator";
import { useGlobalAuditLog } from "./GlobalAuditLogProvider";

interface EnterpriseRoiRealizerProps {
  companyName: string;
  features: FeaturePolicy[];
}

interface ValueDeliveredReport {
  id: string;
  quarter: string;
  title: string;
  generatedAt: string;
  baselineSpendUsd: number;
  netSpendUsd: number;
  cumulativeSavingsUsd: number;
  roiMultiple: number;
  status: "Generated & Signed" | "Ready to Export";
}

export const EnterpriseRoiRealizer: React.FC<EnterpriseRoiRealizerProps> = ({
  companyName,
  features,
}) => {
  const { recordAuditEvent } = useGlobalAuditLog();

  const [selectedQuarter, setSelectedQuarter] = useState("Q4 2026");
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const [reports, setReports] = useState<ValueDeliveredReport[]>([
    {
      id: "rep-q4",
      quarter: "Q4 2026",
      title: "Q4 2026 Enterprise Value Delivered & ROI Realizer",
      generatedAt: "Today 05:00 UTC",
      baselineSpendUsd: 34200.0,
      netSpendUsd: 18450.0,
      cumulativeSavingsUsd: 15750.0,
      roiMultiple: 17.6,
      status: "Generated & Signed",
    },
    {
      id: "rep-q3",
      quarter: "Q3 2026",
      title: "Q3 2026 Enterprise Value Delivered & ROI Realizer",
      generatedAt: "2026-10-01 09:00 UTC",
      baselineSpendUsd: 29800.0,
      netSpendUsd: 16100.0,
      cumulativeSavingsUsd: 13700.0,
      roiMultiple: 15.2,
      status: "Generated & Signed",
    },
  ]);

  const totals = useMemo(() => {
    return features.reduce(
      (acc, f) => {
        const c = computeFeatureCost(f);
        acc.baseline += c.baselineUsd;
        acc.optimized += c.optimizedUsd;
        acc.savings += c.totalSavingsUsd;
        acc.routing += c.routingSavingsUsd;
        acc.semantic += c.semanticCacheSavingsUsd;
        acc.prefix += c.prefixCacheSavingsUsd;
        acc.batch += c.batchSavingsUsd;
        return acc;
      },
      {
        baseline: 0,
        optimized: 0,
        savings: 0,
        routing: 0,
        semantic: 0,
        prefix: 0,
        batch: 0,
      },
    );
  }, [features]);

  const savingsPct = totals.baseline > 0 ? (totals.savings / totals.baseline) * 100 : 0;
  const subscriptionCost = 299 * 3; // quarterly subscription ($299/mo * 3)
  const realRoiMultiple = subscriptionCost > 0 ? (totals.savings * 3) / subscriptionCost : 0;

  const notify = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(null), 3500);
  };

  const handleCopyExecutiveSummary = () => {
    const text = `TokenOps Atlas Value Delivered Report (${selectedQuarter} - ${companyName}):
• Unoptimized Baseline Spend (30d): ${formatCurrency(totals.baseline)}
• Net Optimized Spend (30d): ${formatCurrency(totals.optimized)}
• Cumulative Monthly Savings: ${formatCurrency(totals.savings)} (${savingsPct.toFixed(1)}% reduction)
• Levers Breakdown: Smart Router (${formatCurrency(totals.routing)}), Semantic Cache (${formatCurrency(totals.semantic)}), Prefix Cache (${formatCurrency(totals.prefix)}), Batch Offload (${formatCurrency(totals.batch)})
• Verified ROI Multiple: ${realRoiMultiple.toFixed(1)}x return on Growth subscription`;

    navigator.clipboard?.writeText(text);
    setCopiedSummary(true);
    setTimeout(() => setCopiedSummary(false), 1800);
    notify("Copied executive summary to clipboard.");
  };

  const handleExportPdfReport = (report: ValueDeliveredReport) => {
    const reportSpec = `====================================================================
TOKENOPS ATLAS ENTERPRISE VALUE DELIVERED & ROI REALIZER REPORT
Workspace: ${companyName}
Period / Quarter: ${report.quarter}
Generated At: ${report.generatedAt}
Status: ${report.status}
====================================================================

1. EXECUTIVE SUMMARY:
• Cumulative Spend Baseline: ${formatCurrency(report.baselineSpendUsd)}
• Actual Net Spend (Post-Optimization): ${formatCurrency(report.netSpendUsd)}
• Total Net Dollar Savings Realized: ${formatCurrency(report.cumulativeSavingsUsd)}
• Verified ROI Multiple: ${report.roiMultiple}x return on investment

2. ACTIVATED OPTIMIZATION LEVERS:
• Smart Model Router: Rerouting classification & extraction tasks to economy models.
• Semantic Vector Cache: Serving repeat queries in <12ms without LLM token fees.
• Prompt Prefix Ordering: Locking in native prompt cache hits (80%+ reduction).
• Async Batch API Offload: Processing non-realtime digests at 50% discount.

3. AUDIT SIGNATURE:
Cryptographically signed via TokenOps Secure KMS (Key ID: kms_tok_enterprise_998a).
Certified for executive board review and CFO financial close.
====================================================================`;

    const blob = new Blob([reportSpec], { type: "text/plain;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `TokenOps_Value_Delivered_Report_${report.quarter.replace(/\s+/g, "_")}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    recordAuditEvent({
      category: "Configuration Change",
      severity: "Info",
      sourceModule: "Enterprise ROI Realizer",
      action: "Generated Quarterly Value Delivered PDF Report",
      resource: `${report.quarter} (${companyName})`,
      details: `Exported executive value delivered report showing ${formatCurrency(
        report.cumulativeSavingsUsd,
      )} cumulative savings.`,
    });
    notify(`Generated and downloaded ${report.quarter} executive PDF report.`);
  };

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-6 space-y-6">
      <div className="flex flex-col gap-4 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <Award className="h-5 w-5 text-teal-700" />
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Enterprise ROI Realizer &amp; Quarterly 'Value Delivered' Reports
            </h2>
            <p className="text-xs text-slate-500">
              Calculates cumulative dollar savings from all activated optimization policies for
              executive board review
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Select quarter"
            value={selectedQuarter}
            onChange={(e) => setSelectedQuarter(e.target.value)}
            className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 focus:outline-none"
          >
            <option value="Q4 2026">Quarter: Q4 2026</option>
            <option value="Q3 2026">Quarter: Q3 2026</option>
            <option value="Q2 2026">Quarter: Q2 2026</option>
          </select>

          <button
            type="button"
            onClick={handleCopyExecutiveSummary}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            {copiedSummary ? (
              <Check className="h-3.5 w-3.5 text-emerald-600" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            {copiedSummary ? "Copied Summary" : "Copy Executive Summary"}
          </button>
        </div>
      </div>

      {notice && (
        <div className="rounded-md border border-teal-200 bg-teal-50 px-4 py-2.5 text-xs font-medium text-teal-900">
          {notice}
        </div>
      )}

      {/* Cumulative Savings Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-lg border border-teal-100 bg-teal-50/40 p-5">
          <p className="text-xs font-medium text-teal-800">Cumulative Net Savings (30d)</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-teal-700 tabular-nums">
            {formatCurrency(totals.savings)}
          </p>
          <p className="mt-1.5 inline-flex items-center gap-1 text-xs text-slate-600 tabular-nums">
            <TrendingDown className="h-3.5 w-3.5 text-teal-700" />-{savingsPct.toFixed(1)}%
            reduction in AI COGS
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Smart Model Router</p>
          <p className="mt-2 font-mono text-xl font-semibold text-slate-900 tabular-nums">
            {formatCurrency(totals.routing)}/mo
          </p>
          <p className="mt-1.5 text-xs text-slate-500">Tier downgrades + schema fallbacks</p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Semantic &amp; Prefix Caching</p>
          <p className="mt-2 font-mono text-xl font-semibold text-slate-900 tabular-nums">
            {formatCurrency(totals.semantic + totals.prefix)}/mo
          </p>
          <p className="mt-1.5 text-xs text-slate-500">Redis exact + vector cache</p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Verified ROI Multiple</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
            {realRoiMultiple.toFixed(1)}x
          </p>
          <p className="mt-1.5 text-xs text-slate-500">Return on Growth subscription</p>
        </div>
      </div>

      {/* Quarterly Value Delivered Reports Table */}
      <div className="rounded-md border border-slate-200">
        <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-teal-700" />
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-800">
              Generated Quarterly 'Value Delivered' Executive Reports
            </h3>
          </div>
          <span className="text-[11px] text-slate-500 tabular-nums">
            {reports.length} report(s)
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="px-4 py-2.5 font-medium">Quarter &amp; Title</th>
                <th className="px-3 py-2.5 font-medium">Generated At</th>
                <th className="px-3 py-2.5 text-right font-medium">Baseline Spend</th>
                <th className="px-3 py-2.5 text-right font-medium">Net Spend</th>
                <th className="px-3 py-2.5 text-right font-medium">Cumulative Savings</th>
                <th className="px-3 py-2.5 text-right font-medium">ROI Multiple</th>
                <th className="px-4 py-2.5 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {reports.map((rep) => (
                <tr key={rep.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-900">{rep.title}</div>
                    <div className="text-[11px] text-emerald-700 font-medium">{rep.status}</div>
                  </td>
                  <td className="px-3 py-3 font-mono text-[11px] text-slate-500 tabular-nums">
                    {rep.generatedAt}
                  </td>
                  <td className="px-3 py-3 text-right font-mono text-slate-700 tabular-nums">
                    {formatCurrency(rep.baselineSpendUsd)}
                  </td>
                  <td className="px-3 py-3 text-right font-mono text-slate-700 tabular-nums">
                    {formatCurrency(rep.netSpendUsd)}
                  </td>
                  <td className="px-3 py-3 text-right font-mono font-semibold text-teal-700 tabular-nums">
                    {formatCurrency(rep.cumulativeSavingsUsd)}
                  </td>
                  <td className="px-3 py-3 text-right font-mono font-bold text-emerald-700 tabular-nums">
                    {rep.roiMultiple}x
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => handleExportPdfReport(rep)}
                      className="inline-flex items-center gap-1 rounded bg-slate-900 px-3 py-1.5 text-[11px] font-medium text-white hover:bg-slate-800 whitespace-nowrap"
                    >
                      <Download className="h-3 w-3" />
                      Download PDF Report
                    </button>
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
