/**
 * Browser-safe 30-Second FinOps ROI Diagnostic Engine for Home.
 * Estimates immediate monthly/annual savings across caching, model tiering,
 * output/batch optimization, and circuit-breaker risk avoidance with overlap haircut.
 */

export type DiagnosticWorkloadType =
  "rag-support" | "coding-agents" | "doc-extraction" | "multi-agent-workflows";

export interface FinOpsDiagnosticInput {
  monthlyAiSpendUsd: number;
  workload: DiagnosticWorkloadType;
  currentCacheHitPct: number;
  cheapTierSharePct: number;
  hasCircuitBreakers: boolean;
}

export interface DiagnosticActionRecommendation {
  title: string;
  impactUsdPerMonth: number;
  detail: string;
  to: string;
  hash?: string;
  search?: Record<string, string>;
}

export interface FinOpsDiagnosticResult {
  baselineMonthlySpendUsd: number;
  optimizedMonthlySpendUsd: number;
  conservativeMonthlySavingsUsd: number;
  conservativeAnnualSavingsUsd: number;
  savingsPct: number;
  paybackWeeks: number;
  postureLabel: "High Leakage" | "Optimization Ready" | "FinOps Tuned";
  levers: {
    cachingUsd: number;
    tieringUsd: number;
    batchAndCompactionUsd: number;
    breakerRiskAvoidanceUsd: number;
  };
  topActions: DiagnosticActionRecommendation[];
}

export const DEFAULT_FINOPS_DIAGNOSTIC_INPUT: FinOpsDiagnosticInput = {
  monthlyAiSpendUsd: 35_000,
  workload: "multi-agent-workflows",
  currentCacheHitPct: 18,
  cheapTierSharePct: 15,
  hasCircuitBreakers: false,
};

const WORKLOAD_MULTIPLIERS: Record<
  DiagnosticWorkloadType,
  { cacheCeilingPct: number; tierCeilingPct: number; batchCapPct: number; riskFactor: number }
> = {
  "rag-support": { cacheCeilingPct: 75, tierCeilingPct: 65, batchCapPct: 0.12, riskFactor: 0.08 },
  "coding-agents": { cacheCeilingPct: 80, tierCeilingPct: 50, batchCapPct: 0.1, riskFactor: 0.14 },
  "doc-extraction": {
    cacheCeilingPct: 60,
    tierCeilingPct: 75,
    batchCapPct: 0.28,
    riskFactor: 0.07,
  },
  "multi-agent-workflows": {
    cacheCeilingPct: 72,
    tierCeilingPct: 60,
    batchCapPct: 0.16,
    riskFactor: 0.16,
  },
};

export function runFinOpsDiagnostic(input: FinOpsDiagnosticInput): FinOpsDiagnosticResult {
  const spend = Math.max(500, input.monthlyAiSpendUsd);
  const cachePct = Math.min(95, Math.max(0, input.currentCacheHitPct));
  const tierPct = Math.min(95, Math.max(0, input.cheapTierSharePct));
  const profile = WORKLOAD_MULTIPLIERS[input.workload];

  // Caching lift: assume input tokens are ~70% of bill, cached reads save ~85% on input
  const cacheGapRatio = Math.max(0, (profile.cacheCeilingPct - cachePct) / 100);
  const cachingUsd = Math.round(spend * 0.65 * cacheGapRatio * 0.78);

  // Model tiering lift: shifting eligible traffic to mini/flash saves ~75% on shifted share
  const tierGapRatio = Math.max(0, (profile.tierCeilingPct - tierPct) / 100);
  const tieringUsd = Math.round(spend * tierGapRatio * 0.62);

  // Batch & payload/output compaction lift
  const batchAndCompactionUsd = Math.round(spend * profile.batchCapPct);

  // Runaway loop / noisy-neighbor risk avoidance
  const breakerRiskAvoidanceUsd = input.hasCircuitBreakers
    ? Math.round(spend * 0.02)
    : Math.round(spend * profile.riskFactor);

  // Apply 22% overlap haircut so combined savings remain conservative and CFO-defensible
  const grossSavings = cachingUsd + tieringUsd + batchAndCompactionUsd + breakerRiskAvoidanceUsd;
  const conservativeMonthlySavingsUsd = Math.min(
    Math.round(spend * 0.72),
    Math.round(grossSavings * 0.78),
  );
  const optimizedMonthlySpendUsd = Math.max(0, spend - conservativeMonthlySavingsUsd);
  const savingsPct = spend > 0 ? (conservativeMonthlySavingsUsd / spend) * 100 : 0;

  const estimatedImplCost = Math.max(2_500, Math.min(18_000, spend * 0.18));
  const paybackWeeks =
    conservativeMonthlySavingsUsd > 0
      ? Math.max(1, Math.round((estimatedImplCost / conservativeMonthlySavingsUsd) * 4.3))
      : 52;

  const postureLabel: FinOpsDiagnosticResult["postureLabel"] =
    savingsPct >= 38 ? "High Leakage" : savingsPct >= 20 ? "Optimization Ready" : "FinOps Tuned";

  const topActions: DiagnosticActionRecommendation[] = [
    {
      title: "Freeze prompt prefixes & size cache TTL",
      impactUsdPerMonth: cachingUsd,
      detail: `Lift prefix cache hit rate from ${cachePct}% toward ${profile.cacheCeilingPct}%.`,
      to: "/calculator",
      hash: "cache-warmup-sim",
    },
    {
      title: "Model cascade & counterfactual replay",
      impactUsdPerMonth: tieringUsd,
      detail: `Shift ${Math.max(0, profile.tierCeilingPct - tierPct)}% of routine traffic to small/mini tiers.`,
      to: "/token-tracker",
      hash: "counterfactual-replay",
    },
    {
      title: input.hasCircuitBreakers
        ? "Optimize multi-agent DAG retries"
        : "Deploy gateway budget circuit breakers",
      impactUsdPerMonth: breakerRiskAvoidanceUsd,
      detail: input.hasCircuitBreakers
        ? "Trim fan-out and retry amplification across agent stages."
        : "Generate LiteLLM/Kong YAML & PR Cost-Gate to stop runaway loops.",
      to: input.hasCircuitBreakers ? "/optimize" : "/governance",
      hash: input.hasCircuitBreakers ? "agent-dag-modeler" : undefined,
      search: input.hasCircuitBreakers ? undefined : { tab: "deploy" },
    },
  ].sort((a, b) => b.impactUsdPerMonth - a.impactUsdPerMonth);

  return {
    baselineMonthlySpendUsd: Math.round(spend),
    optimizedMonthlySpendUsd: Math.round(optimizedMonthlySpendUsd),
    conservativeMonthlySavingsUsd,
    conservativeAnnualSavingsUsd: conservativeMonthlySavingsUsd * 12,
    savingsPct,
    paybackWeeks,
    postureLabel,
    levers: {
      cachingUsd,
      tieringUsd,
      batchAndCompactionUsd,
      breakerRiskAvoidanceUsd,
    },
    topActions,
  };
}
