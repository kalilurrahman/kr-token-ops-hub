import {
  SAMPLE_FOCUS_RUNS,
  buildFocusChargebackRows,
  summarizeFocusRows,
} from "@/lib/focus-chargeback";
import { evaluateMaturityScorecard } from "@/lib/maturity-scorecard";
import { evaluateTeamBudgets } from "@/lib/team-budgets";
import { resolveEffectiveFxRate, type WorkspaceProfile } from "@/lib/workspace-context";
import type { TokenRun } from "@/types/token-tracker.types";

export interface FinopsClosePackInput {
  profile: WorkspaceProfile;
  runs: readonly TokenRun[];
  closingPeriod: string;
  financeOwner: string;
  invoiceVarianceUsd?: number;
}

export interface FinopsClosePackResult {
  closingPeriod: string;
  orgName: string;
  currency: string;
  fxRate: number;
  isLiveTelemetry: boolean;
  totalEffectiveSpend: number;
  totalBaselineSavings: number;
  overBudgetTeams: number;
  watchTeams: number;
  maturityAvg: number;
  maturityLevel: string;
  closeReadinessScore: number;
  closeMarkdown: string;
  closeJson: string;
}

export function generateFinopsClosePack(input: FinopsClosePackInput): FinopsClosePackResult {
  const { profile, runs, closingPeriod, financeOwner } = input;
  const isLiveTelemetry = runs.length > 0;
  const activeRuns = isLiveTelemetry ? runs : SAMPLE_FOCUS_RUNS;
  const fxRate = resolveEffectiveFxRate(profile.currency, profile.customFxRate);

  const focusRows = buildFocusChargebackRows(activeRuns, {
    currency: profile.currency,
    fxRate,
    enterpriseDiscountPct: profile.enterpriseDiscountPct,
  });
  const focusSummary = summarizeFocusRows(focusRows);

  const fallbackMonthlySpendUsd = isLiveTelemetry
    ? activeRuns.reduce((sum, r) => sum + r.actualCostUsd, 0)
    : profile.monthlyAiSpendUsd;

  const teamBudgetSummary = evaluateTeamBudgets({
    caps: profile.teamBudgets,
    runs,
    fallbackMonthlySpendUsd,
  });

  const maturity = evaluateMaturityScorecard(profile.maturityScores, profile.orgName);

  const invoiceVarianceUsd = Number.isFinite(input.invoiceVarianceUsd)
    ? (input.invoiceVarianceUsd ?? 0)
    : 0;

  let readiness = 40;
  if (isLiveTelemetry) readiness += 25;
  if (teamBudgetSummary.overBudgetCount === 0) readiness += 15;
  if (maturity.averageScore >= 3.5) readiness += 10;
  if (profile.zdrRequired) readiness += 10;
  const closeReadinessScore = Math.min(100, readiness);

  const periodLabel = closingPeriod.trim() || "2026-12";
  const ownerLabel = financeOwner.trim() || "AI FinOps & Engineering Lead";

  const closeMarkdown = [
    `# Month-End AI FinOps Close Pack — ${periodLabel}`,
    "",
    `**Organization:** ${profile.orgName}  `,
    `**Prepared By:** ${ownerLabel}  `,
    `**Currency & FX:** ${profile.currency} (${fxRate} per 1 USD) · **EDP Discount:** ${profile.enterpriseDiscountPct}%  `,
    `**Telemetry Source:** ${isLiveTelemetry ? `Live device-local Token Tracker (${runs.length} runs)` : "Sample preview baseline (log Tracker runs for live sign-off)"}  `,
    `**Close Readiness Score:** ${closeReadinessScore}/100`,
    "",
    `## 1. FOCUS 1.2 Spend & Optimization Summary`,
    "",
    `- **Total Consumed Tokens:** ${focusSummary.totalTokens.toLocaleString("en-US")}`,
    `- **List / Baseline Equivalent (${profile.currency}):** ${focusSummary.listCost.toFixed(2)}`,
    `- **Effective Net Spend (${profile.currency}):** ${focusSummary.effectiveCost.toFixed(2)}`,
    `- **Realized Optimization Savings (${profile.currency}):** ${focusSummary.baselineSavings.toFixed(2)}`,
    `- **Reconciled Invoice Variance (USD):** ${invoiceVarianceUsd >= 0 ? "+" : "-"}$${Math.abs(invoiceVarianceUsd).toFixed(2)}`,
    "",
    `## 2. Team & Workload Budget Variance`,
    "",
    `| Team / Workload | Monthly Cap (USD) | Actual Spend (USD) | Utilization | Variance (USD) | Status |`,
    `| --- | ---: | ---: | ---: | ---: | --- |`,
    ...teamBudgetSummary.evaluations.map(
      (ev) =>
        `| ${ev.cap.teamSlug} | $${ev.cap.monthlyCapUsd.toLocaleString("en-US")} | $${ev.actualSpendUsd.toFixed(2)} | ${ev.utilizationPct.toFixed(1)}% | ${ev.varianceUsd >= 0 ? "+" : "-"}$${Math.abs(ev.varianceUsd).toFixed(2)} | ${ev.status.toUpperCase()} |`,
    ),
    "",
    `## 3. Governance & FinOps Maturity (${maturity.averageScore.toFixed(1)}/5.0 — ${maturity.levelLabel})`,
    "",
    `- **Zero Data Retention (ZDR) Enforced:** ${profile.zdrRequired ? "Yes" : "No"}`,
    `- **Adopted Optimization Patterns:** ${profile.adoptedPatternIds.length}`,
    `- **Top Priority Pillar Gap:** ${maturity.topGaps[0]?.title ?? "None"} (${maturity.topGaps[0]?.score ?? 5}/5)`,
    "",
    `## 4. Sign-Off Checklist`,
    "",
    `- [${isLiveTelemetry ? "x" : " "}] Live Token Tracker usage imported for ${periodLabel}`,
    `- [${teamBudgetSummary.overBudgetCount === 0 ? "x" : " "}] All team budgets within monthly cap (${teamBudgetSummary.overBudgetCount} over-budget)`,
    `- [${Math.abs(invoiceVarianceUsd) <= 50 ? "x" : " "}] Vendor invoice variance investigated and documented`,
    `- [${profile.zdrRequired ? "x" : " "}] Enterprise ZDR policy verified across active models`,
  ].join("\n");

  const closeJson = JSON.stringify(
    {
      schema: "tokenops-finops-close-pack/v1",
      generatedAt: new Date().toISOString(),
      closingPeriod: periodLabel,
      financeOwner: ownerLabel,
      organization: profile.orgName,
      currency: profile.currency,
      fxRate,
      enterpriseDiscountPct: profile.enterpriseDiscountPct,
      closeReadinessScore,
      isLiveTelemetry,
      focusSummary,
      teamBudgets: teamBudgetSummary,
      maturity: {
        averageScore: maturity.averageScore,
        levelLabel: maturity.levelLabel,
        topGaps: maturity.topGaps,
      },
      focusRows,
    },
    null,
    2,
  );

  return {
    closingPeriod: periodLabel,
    orgName: profile.orgName,
    currency: profile.currency,
    fxRate,
    isLiveTelemetry,
    totalEffectiveSpend: focusSummary.effectiveCost,
    totalBaselineSavings: focusSummary.baselineSavings,
    overBudgetTeams: teamBudgetSummary.overBudgetCount,
    watchTeams: teamBudgetSummary.watchCount,
    maturityAvg: maturity.averageScore,
    maturityLevel: maturity.levelLabel,
    closeReadinessScore,
    closeMarkdown,
    closeJson,
  };
}
