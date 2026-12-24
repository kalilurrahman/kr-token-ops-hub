/**
 * Browser-safe Multi-Cloud EDP, MACC & CUD Commit Portfolio Optimizer.
 * Evaluates splitting monthly AI spend across Direct API, AWS Bedrock (EDP),
 * Azure AI Foundry (MACC), and GCP Vertex AI (CUD), accounting for commit discounts,
 * marketplace burn-down credit, latency/markup overhead, and unused-commit breakage risk.
 */

export type CloudChannelId = "direct-api" | "aws-bedrock" | "azure-foundry" | "gcp-vertex";

export interface CloudChannelInput {
  id: CloudChannelId;
  label: string;
  programName: string;
  sharePct: number;
  /** Discount applied to committed AI spend (0–40%). */
  commitDiscountPct: number;
  /** Share of AI marketplace spend that retires existing cloud EDP/MACC/CUD commit (0–100%). */
  commitBurndownCreditPct: number;
  /** Regional/marketplace price or operational premium vs Direct API (0–15%). */
  markupPct: number;
  /** Remaining annual cloud commitment shortfall eligible to absorb AI spend (USD/year). */
  annualShortfallUsd: number;
}

export interface CloudCommitOptimizerInput {
  monthlyAiSpendUsd: number;
  /** Expected annual demand volatility (P10 = 1 - vol, P90 = 1 + vol). */
  demandVolatilityPct: number;
  /** Percent of target spend locked into fixed AI commits (0–100%). */
  commitCoveragePct: number;
  channels: readonly CloudChannelInput[];
}

export interface CloudChannelResult {
  id: CloudChannelId;
  label: string;
  programName: string;
  sharePct: number;
  monthlyListSpendUsd: number;
  monthlyCommittedUsd: number;
  monthlyPaygoUsd: number;
  monthlyDiscountUsd: number;
  monthlyMarkupUsd: number;
  monthlyBurndownCreditUsd: number;
  monthlyBreakageRiskUsd: number;
  effectiveMonthlyNetCostUsd: number;
}

export interface CloudCommitOptimizerResult {
  monthlyBaselineDirectUsd: number;
  effectiveMonthlyNetCostUsd: number;
  monthlyTotalSavingsUsd: number;
  annualTotalSavingsUsd: number;
  annualBurndownRetiringUsd: number;
  monthlyBreakageRiskP10Usd: number;
  recommendedAllocation: Record<CloudChannelId, number>;
  channels: CloudChannelResult[];
}

export const DEFAULT_CLOUD_CHANNELS: readonly CloudChannelInput[] = [
  {
    id: "direct-api",
    label: "Direct APIs",
    programName: "OpenAI / Anthropic Direct",
    sharePct: 30,
    commitDiscountPct: 8,
    commitBurndownCreditPct: 0,
    markupPct: 0,
    annualShortfallUsd: 0,
  },
  {
    id: "aws-bedrock",
    label: "AWS Bedrock",
    programName: "AWS EDP Commit",
    sharePct: 35,
    commitDiscountPct: 16,
    commitBurndownCreditPct: 100,
    markupPct: 3,
    annualShortfallUsd: 280_000,
  },
  {
    id: "azure-foundry",
    label: "Azure AI Foundry",
    programName: "Microsoft MACC",
    sharePct: 20,
    commitDiscountPct: 14,
    commitBurndownCreditPct: 100,
    markupPct: 2,
    annualShortfallUsd: 160_000,
  },
  {
    id: "gcp-vertex",
    label: "GCP Vertex AI",
    programName: "Google CUD / Commit",
    sharePct: 15,
    commitDiscountPct: 18,
    commitBurndownCreditPct: 50,
    markupPct: 1,
    annualShortfallUsd: 120_000,
  },
];

export function optimizeCloudCommitPortfolio(
  input: CloudCommitOptimizerInput,
): CloudCommitOptimizerResult {
  const monthlySpend = Math.max(
    0,
    Number.isFinite(input.monthlyAiSpendUsd) ? input.monthlyAiSpendUsd : 0,
  );
  const volatility = Math.min(0.6, Math.max(0.05, (input.demandVolatilityPct || 20) / 100));
  const coverage = Math.min(1, Math.max(0, (input.commitCoveragePct || 70) / 100));

  const totalShare = input.channels.reduce((sum, c) => sum + Math.max(0, c.sharePct), 0) || 1;

  const channels: CloudChannelResult[] = input.channels.map((ch) => {
    const normalizedShare = Math.max(0, ch.sharePct) / totalShare;
    const monthlyListSpendUsd = monthlySpend * normalizedShare;
    const monthlyCommittedUsd = monthlyListSpendUsd * coverage;
    const monthlyPaygoUsd = monthlyListSpendUsd - monthlyCommittedUsd;

    const discountRate = Math.min(0.45, Math.max(0, ch.commitDiscountPct / 100));
    const markupRate = Math.min(0.25, Math.max(0, ch.markupPct / 100));
    const burndownRate = Math.min(1, Math.max(0, ch.commitBurndownCreditPct / 100));

    const monthlyDiscountUsd = monthlyCommittedUsd * discountRate;
    const monthlyMarkupUsd = monthlyListSpendUsd * markupRate;

    // Marketplace burn-down value: retiring existing shortfall avoids dollar-for-dollar penalty (capped at 12% effective rebate credit for comparison clarity when shortfall > 0)
    const eligibleAnnualShortfallMonthly = Math.max(0, ch.annualShortfallUsd) / 12;
    const burnableSpend = Math.min(
      monthlyListSpendUsd * burndownRate,
      eligibleAnnualShortfallMonthly,
    );
    // Conservative effective value of avoiding unused EDP/MACC/CUD breakage penalty = 25% of shortfall retired
    const monthlyBurndownCreditUsd = burnableSpend * 0.25;

    // P10 demand downside breakage risk: if actual demand drops below committed floor
    const p10Demand = monthlyListSpendUsd * (1 - volatility);
    const unusedCommittedFloor = Math.max(0, monthlyCommittedUsd - p10Demand);
    // Weight breakage exposure by probability mass (~20% downside tail)
    const monthlyBreakageRiskUsd = unusedCommittedFloor * (1 - discountRate) * 0.2;

    const effectiveMonthlyNetCostUsd = Math.max(
      0,
      monthlyPaygoUsd +
        monthlyCommittedUsd -
        monthlyDiscountUsd +
        monthlyMarkupUsd -
        monthlyBurndownCreditUsd +
        monthlyBreakageRiskUsd,
    );

    return {
      id: ch.id,
      label: ch.label,
      programName: ch.programName,
      sharePct: normalizedShare * 100,
      monthlyListSpendUsd,
      monthlyCommittedUsd,
      monthlyPaygoUsd,
      monthlyDiscountUsd,
      monthlyMarkupUsd,
      monthlyBurndownCreditUsd,
      monthlyBreakageRiskUsd,
      effectiveMonthlyNetCostUsd,
    };
  });

  const effectiveMonthlyNetCostUsd = channels.reduce((s, c) => s + c.effectiveMonthlyNetCostUsd, 0);
  const monthlyBreakageRiskP10Usd = channels.reduce((s, c) => s + c.monthlyBreakageRiskUsd, 0);
  const annualBurndownRetiringUsd = channels.reduce(
    (s, c) =>
      s +
      Math.min(
        c.monthlyListSpendUsd,
        (input.channels.find((ch) => ch.id === c.id)?.annualShortfallUsd ?? 0) / 12,
      ) *
        12,
    0,
  );
  const monthlyTotalSavingsUsd = monthlySpend - effectiveMonthlyNetCostUsd;

  // Score each channel by net unit economics (discount - markup + burndown boost) for recommended split
  const scores = input.channels.map((ch) => {
    const shortfallFactor = ch.annualShortfallUsd > 0 ? 12 : 0;
    const score = Math.max(
      2,
      ch.commitDiscountPct - ch.markupPct + (ch.commitBurndownCreditPct / 100) * shortfallFactor,
    );
    return { id: ch.id, score };
  });
  const totalScore = scores.reduce((s, x) => s + x.score, 0) || 1;
  const recommendedAllocation = Object.fromEntries(
    scores.map((s) => [s.id, Math.round((s.score / totalScore) * 100)]),
  ) as Record<CloudChannelId, number>;

  return {
    monthlyBaselineDirectUsd: monthlySpend,
    effectiveMonthlyNetCostUsd,
    monthlyTotalSavingsUsd,
    annualTotalSavingsUsd: monthlyTotalSavingsUsd * 12,
    annualBurndownRetiringUsd,
    monthlyBreakageRiskP10Usd,
    recommendedAllocation,
    channels,
  };
}
