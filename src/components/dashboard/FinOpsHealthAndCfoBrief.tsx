import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  Activity,
  ArrowRight,
  Download,
  FileSpreadsheet,
  Printer,
  ShieldCheck,
  TrendingDown,
} from "lucide-react";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { pricingReviewedDate } from "@/tokenops/data";
import {
  buildCfoOnePagerMarkdown,
  evaluateWorkspaceFinOpsHealth,
} from "@/lib/finops-health-engine";
import type { TokenRun } from "@/types/token-tracker.types";

interface FinOpsHealthAndCfoBriefProps {
  runs: readonly TokenRun[];
  isLive: boolean;
}

export function FinOpsHealthAndCfoBrief({ runs, isLive }: FinOpsHealthAndCfoBriefProps) {
  const { profile, formatMoney } = useWorkspace();
  const [showCfoPreview, setShowCfoPreview] = useState(true);

  const health = useMemo(() => evaluateWorkspaceFinOpsHealth(profile, runs), [profile, runs]);

  const downloadCfoMarkdown = () => {
    const md = buildCfoOnePagerMarkdown({
      profile,
      health,
      runsCount: runs.length,
      pricingReviewedDate,
      formatMoney: (usd) => formatMoney(usd, { applyDiscount: false }),
    });
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `tokenops-cfo-brief-${profile.orgName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.md`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const gradeBadgeClass =
    health.grade === "A"
      ? "border-saving/50 bg-saving/10 text-saving"
      : health.grade === "B"
        ? "border-primary/40 bg-primary/10 text-primary"
        : health.grade === "C"
          ? "border-money/50 bg-money/10 text-money-text"
          : "border-risk/50 bg-risk/10 text-risk";

  return (
    <div className="space-y-6">
      {/* Live Workspace FinOps Health Score & Action Feed */}
      <section
        id="finops-health"
        aria-labelledby="finops-health-heading"
        className="rounded-xl border border-border bg-card p-6 break-inside-avoid"
      >
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
          <div>
            <p className="eyebrow mb-1 flex items-center gap-1.5">
              <Activity className="h-3.5 w-3.5" aria-hidden="true" />
              Live Workspace FinOps Health &amp; Opportunity Engine
            </p>
            <h2 id="finops-health-heading" className="text-xl font-bold text-foreground">
              {profile.orgName} — Health Score &amp; Quantified Action Feed
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Synthesizes your browser-local {isLive ? `${runs.length} telemetry runs, ` : ""}
              team budget caps, cache efficiency, circuit-breaker rules, and maturity profile into
              ranked monthly dollar actions.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 tabular-nums">
            <div className={`rounded-xl border px-4 py-2 text-center ${gradeBadgeClass}`}>
              <p className="text-xs font-medium uppercase tracking-wider">Score</p>
              <p className="font-mono text-2xl font-bold">
                {health.overallScore}
                <span className="text-sm font-normal">/100</span>
              </p>
              <p className="text-xs font-semibold">Grade {health.grade}</p>
            </div>
            <div className="rounded-xl border border-saving/40 bg-saving/10 px-4 py-2 text-right">
              <p className="text-xs font-medium text-muted-foreground">
                Overlap-Adjusted Savings Upside
              </p>
              <p className="font-mono text-xl font-bold text-saving">
                {formatMoney(health.totalEstimatedOpportunityUsd, { applyDiscount: false })}/mo
              </p>
              <p className="text-xs text-muted-foreground">
                {formatMoney(health.totalEstimatedOpportunityUsd * 12, { applyDiscount: false })}
                /yr annualized
              </p>
            </div>
          </div>
        </div>

        {/* 5-Pillar Health Breakdown */}
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5 tabular-nums">
          {health.dimensions.map((dim) => {
            const barClass =
              dim.status === "healthy"
                ? "fill-saving"
                : dim.status === "watch"
                  ? "fill-money"
                  : "fill-risk";
            const textClass =
              dim.status === "healthy"
                ? "text-saving"
                : dim.status === "watch"
                  ? "text-money-text"
                  : "text-risk";
            return (
              <div
                key={dim.id}
                className="flex flex-col justify-between rounded-lg border border-border bg-surface-1 p-3"
              >
                <div>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xs font-semibold text-foreground">{dim.label}</span>
                    <span className={`font-mono text-sm font-bold ${textClass}`}>{dim.score}</span>
                  </div>
                  <svg
                    viewBox="0 0 100 4"
                    preserveAspectRatio="none"
                    className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-card"
                    aria-hidden="true"
                  >
                    <rect
                      x={0}
                      y={0}
                      width={Math.max(4, Math.min(100, dim.score))}
                      height={4}
                      className={barClass}
                    />
                  </svg>
                </div>
                <p className="mt-2 text-xs text-muted-foreground">{dim.detail}</p>
              </div>
            );
          })}
        </div>

        {/* Ranked Quantified Action Feed */}
        <div className="mt-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
              <TrendingDown className="h-4 w-4 text-saving" aria-hidden="true" />
              Prioritized Quantified Actions ({health.actions.length})
            </h3>
            <span className="text-xs text-muted-foreground">{health.statusLabel}</span>
          </div>

          <div className="mt-3 space-y-2.5">
            {health.actions.map((action, index) => (
              <div
                key={action.id}
                className="flex flex-col gap-3 rounded-lg border border-border bg-surface-1 p-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-muted-foreground">
                      0{index + 1}
                    </span>
                    <strong className="text-sm text-foreground">{action.title}</strong>
                    <span
                      className={`rounded border px-1.5 py-0.5 text-xs font-medium ${
                        action.severity === "high"
                          ? "border-risk/40 bg-risk/10 text-risk"
                          : "border-money/40 bg-money/10 text-money-text"
                      }`}
                    >
                      {action.effort}
                    </span>
                  </div>
                  <p className="m-0 text-xs text-muted-foreground">{action.rationale}</p>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-3 sm:flex-col sm:items-end">
                  <span className="font-mono text-sm font-bold text-saving tabular-nums">
                    ~{formatMoney(action.estimatedMonthlyImpactUsd, { applyDiscount: false })}/mo
                  </span>
                  <Link
                    to={action.targetPath}
                    hash={action.targetHash}
                    className="inline-flex items-center gap-1 text-xs font-medium text-primary underline-offset-4 hover:underline print:hidden"
                  >
                    <span>{action.ctaLabel}</span>
                    <ArrowRight className="h-3 w-3" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Executive Print-Ready CFO One-Pager & QBR Export */}
      <section
        id="cfo-brief"
        aria-labelledby="cfo-brief-heading"
        className="rounded-xl border border-border bg-card p-6 break-inside-avoid"
      >
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
          <div>
            <p className="eyebrow mb-1 flex items-center gap-1.5">
              <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
              Executive Print-Ready CFO One-Pager &amp; QBR Pack
            </p>
            <h2 id="cfo-brief-heading" className="text-xl font-bold text-foreground">
              Board &amp; CFO AI Spend Executive Summary
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Print-ready Paper Light one-pager combining run-rate variance, FinOps Health Grade,
              savings pipeline, and governance readiness — generated 100% locally.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <button
              type="button"
              onClick={() => setShowCfoPreview((prev) => !prev)}
              className="secondary-action !py-1.5 !px-3 text-xs"
            >
              <span>{showCfoPreview ? "Hide Brief Preview" : "Show Brief Preview"}</span>
            </button>
            <button
              type="button"
              onClick={downloadCfoMarkdown}
              className="secondary-action !py-1.5 !px-3 text-xs"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Download CFO One-Pager (.md)</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="primary-action !py-1.5 !px-3 text-xs"
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Print / Save CFO PDF</span>
            </button>
            <Link to="/roadmap" className="secondary-action !py-1.5 !px-3 text-xs">
              <span>Full 4-Slide QBR Deck</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>

        <div
          className={
            showCfoPreview ? "mt-5 space-y-5" : "hidden print:mt-5 print:block print:space-y-5"
          }
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2 rounded-lg border border-border bg-surface-1 px-4 py-3 text-xs">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-saving" aria-hidden="true" />
              <strong className="text-foreground">{profile.orgName}</strong>
              <span className="text-muted-foreground">
                · ZDR: {profile.zdrRequired ? "Enforced" : "Standard"} · EDP Discount:{" "}
                {profile.enterpriseDiscountPct}%
              </span>
            </div>
            <span className="font-mono text-muted-foreground tabular-nums">
              Pricing verified {pricingReviewedDate} · Reporting Currency: {profile.currency}
            </span>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 tabular-nums">
            <div className="rounded-lg border border-border bg-surface-1 p-3.5">
              <p className="text-xs text-muted-foreground">Monthly AI Run-Rate</p>
              <p className="mt-1 font-mono text-lg font-bold text-foreground">
                {formatMoney(health.effectiveMonthlySpendUsd, { applyDiscount: false })}
              </p>
              <p className="text-xs text-muted-foreground">
                vs {formatMoney(health.effectiveBudgetUsd, { applyDiscount: false })} cap (
                {health.budgetUtilizationPct.toFixed(0)}%)
              </p>
            </div>
            <div className="rounded-lg border border-border bg-surface-1 p-3.5">
              <p className="text-xs text-muted-foreground">Annualized Savings Pipeline</p>
              <p className="mt-1 font-mono text-lg font-bold text-saving">
                {formatMoney(health.totalEstimatedOpportunityUsd * 12, { applyDiscount: false })}
              </p>
              <p className="text-xs text-muted-foreground">
                {formatMoney(health.totalEstimatedOpportunityUsd, { applyDiscount: false })}/mo net
                of overlap
              </p>
            </div>
            <div className="rounded-lg border border-border bg-surface-1 p-3.5">
              <p className="text-xs text-muted-foreground">FinOps Health Grade</p>
              <p className="mt-1 font-mono text-lg font-bold text-foreground">
                {health.overallScore}/100 ({health.grade})
              </p>
              <p className="text-xs text-muted-foreground">{health.statusLabel}</p>
            </div>
            <div className="rounded-lg border border-border bg-surface-1 p-3.5">
              <p className="text-xs text-muted-foreground">Cache Efficiency &amp; Evidence</p>
              <p className="mt-1 font-mono text-lg font-bold text-foreground">
                {health.effectiveCacheHitPct.toFixed(1)}% hit
              </p>
              <p className="text-xs text-muted-foreground">
                {runs.length > 0
                  ? `${runs.length} verified telemetry runs`
                  : "Workspace baseline estimate"}
              </p>
            </div>
          </div>

          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full border-collapse text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-border bg-surface-1 text-muted-foreground">
                  <th className="px-3 py-2 font-medium">Executive Priority (Next 30 Days)</th>
                  <th className="px-3 py-2 font-medium">Horizon</th>
                  <th className="px-3 py-2 text-right font-medium">Est. Monthly Impact</th>
                  <th className="px-3 py-2 text-right font-medium">Annualized</th>
                </tr>
              </thead>
              <tbody>
                {health.actions.slice(0, 3).map((item) => (
                  <tr key={item.id} className="border-b border-border/60">
                    <td className="px-3 py-2 font-medium text-foreground">{item.title}</td>
                    <td className="px-3 py-2 text-muted-foreground">{item.effort}</td>
                    <td className="px-3 py-2 text-right font-mono font-semibold text-saving">
                      {formatMoney(item.estimatedMonthlyImpactUsd, { applyDiscount: false })}
                    </td>
                    <td className="px-3 py-2 text-right font-mono text-foreground">
                      {formatMoney(item.estimatedMonthlyImpactUsd * 12, { applyDiscount: false })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}
