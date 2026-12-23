export interface MultiAgentLoopInput {
  agents: number;
  maxTurnsPerAgent: number;
  basePrefixTokens: number;
  toolSchemaTokens: number;
  contextGrowthPerTurnTokens: number;
  outputTokensPerTurn: number;
  inputPerMtok: number;
  outputPerMtok: number;
  cachedInputPerMtok: number | null;
  cacheHitRatePct: number;
  monthlyRuns: number;
  circuitBreakerMaxTurns: number;
  circuitBreakerMaxCostPerRunUsd: number;
  enterpriseDiscountPct?: number;
}

export interface MultiAgentTurnPoint {
  turn: number;
  label: string;
  uncappedCumulativeUsd: number;
  cappedCumulativeUsd: number;
  turnTokens: number;
}

export interface MultiAgentLoopResult {
  points: MultiAgentTurnPoint[];
  uncappedRunCostUsd: number;
  cappedRunCostUsd: number;
  uncappedMonthlyUsd: number;
  cappedMonthlyUsd: number;
  monthlySavingsUsd: number;
  triggeredTurn: number | null;
  triggerReason: "none" | "turn-cap" | "cost-cap";
  schemaTaxPct: number;
}

export function simulateMultiAgentLoop(input: MultiAgentLoopInput): MultiAgentLoopResult {
  const discountMult = 1 - Math.min(60, Math.max(0, input.enterpriseDiscountPct ?? 0)) / 100;
  const agents = Math.max(1, Math.round(input.agents));
  const maxTurns = Math.max(1, Math.min(40, Math.round(input.maxTurnsPerAgent)));
  const hitRate = Math.min(1, Math.max(0, input.cacheHitRatePct / 100));
  const inRate = Math.max(0, input.inputPerMtok) * discountMult;
  const outRate = Math.max(0, input.outputPerMtok) * discountMult;
  const cacheRate = Math.max(0, input.cachedInputPerMtok ?? input.inputPerMtok) * discountMult;
  const effectiveStaticRate = hitRate * cacheRate + (1 - hitRate) * inRate;

  const staticPrefix = Math.max(0, input.basePrefixTokens) + Math.max(0, input.toolSchemaTokens);
  const growth = Math.max(0, input.contextGrowthPerTurnTokens);
  const outTokens = Math.max(0, input.outputTokensPerTurn);
  const maxTurnsCap = Math.max(1, Math.round(input.circuitBreakerMaxTurns));
  const maxCostCap = Math.max(0.001, input.circuitBreakerMaxCostPerRunUsd);

  let uncapped = 0;
  let capped = 0;
  let stopped = false;
  let triggeredTurn: number | null = null;
  let triggerReason: MultiAgentLoopResult["triggerReason"] = "none";
  let totalSchemaTokens = 0;
  let totalInputTokens = 0;

  const points: MultiAgentTurnPoint[] = [];

  for (let turn = 1; turn <= maxTurns; turn += 1) {
    const inheritedHistory = (turn - 1) * growth;
    const perAgentIn = staticPrefix + inheritedHistory;
    const turnInCost =
      agents *
      ((staticPrefix / 1_000_000) * effectiveStaticRate + (inheritedHistory / 1_000_000) * inRate);
    const turnOutCost = agents * (outTokens / 1_000_000) * outRate;
    const turnCost = turnInCost + turnOutCost;

    uncapped += turnCost;
    totalSchemaTokens += agents * Math.max(0, input.toolSchemaTokens);
    totalInputTokens += agents * perAgentIn;

    if (!stopped) {
      if (turn > maxTurnsCap) {
        stopped = true;
        triggeredTurn = turn;
        triggerReason = "turn-cap";
      } else if (capped + turnCost > maxCostCap) {
        stopped = true;
        triggeredTurn = turn;
        triggerReason = "cost-cap";
        capped = maxCostCap;
      } else {
        capped += turnCost;
      }
    }

    points.push({
      turn,
      label: `T${turn}`,
      uncappedCumulativeUsd: uncapped,
      cappedCumulativeUsd: capped,
      turnTokens: Math.round(agents * (perAgentIn + outTokens)),
    });
  }

  const runs = Math.max(0, input.monthlyRuns);
  const uncappedMonthlyUsd = uncapped * runs;
  const cappedMonthlyUsd = capped * runs;

  return {
    points,
    uncappedRunCostUsd: uncapped,
    cappedRunCostUsd: capped,
    uncappedMonthlyUsd,
    cappedMonthlyUsd,
    monthlySavingsUsd: Math.max(0, uncappedMonthlyUsd - cappedMonthlyUsd),
    triggeredTurn,
    triggerReason,
    schemaTaxPct: totalInputTokens > 0 ? (totalSchemaTokens / totalInputTokens) * 100 : 0,
  };
}

export interface BatchArbitrageInput {
  monthlyJobs: number;
  avgInputTokens: number;
  avgOutputTokens: number;
  syncInputPerMtok: number;
  syncOutputPerMtok: number;
  batchDiscountPct: number;
  retryRatePct: number;
  deadlineMissRatePct: number;
  queueInfraMonthlyUsd: number;
  enterpriseDiscountPct?: number;
}

export interface BatchArbitrageResult {
  syncMonthlyUsd: number;
  batchGrossMonthlyUsd: number;
  batchNetMonthlyUsd: number;
  monthlySavingsUsd: number;
  effectiveDiscountPct: number;
  breakEvenJobs: number | null;
  recommendedShards: number;
}

export function calculateBatchArbitrage(input: BatchArbitrageInput): BatchArbitrageResult {
  const discountMult = 1 - Math.min(60, Math.max(0, input.enterpriseDiscountPct ?? 0)) / 100;
  const jobs = Math.max(0, input.monthlyJobs);
  const syncPerJob =
    ((Math.max(0, input.avgInputTokens) / 1_000_000) * Math.max(0, input.syncInputPerMtok) +
      (Math.max(0, input.avgOutputTokens) / 1_000_000) * Math.max(0, input.syncOutputPerMtok)) *
    discountMult;

  const batchMult = 1 - Math.min(90, Math.max(0, input.batchDiscountPct)) / 100;
  const retryMult = 1 + Math.min(100, Math.max(0, input.retryRatePct)) / 100;
  const missShare = Math.min(1, Math.max(0, input.deadlineMissRatePct / 100));
  const queueInfra = Math.max(0, input.queueInfraMonthlyUsd);

  const syncMonthlyUsd = jobs * syncPerJob;
  const batchGrossMonthlyUsd = jobs * syncPerJob * batchMult;
  const batchWithRetriesPerJob = syncPerJob * batchMult * retryMult;
  const fallbackSyncPerJob = syncPerJob * missShare;
  const variableBatchPerJob = batchWithRetriesPerJob * (1 - missShare) + fallbackSyncPerJob;

  const batchNetMonthlyUsd = jobs * variableBatchPerJob + queueInfra;
  const monthlySavingsUsd = syncMonthlyUsd - batchNetMonthlyUsd;
  const effectiveDiscountPct = syncMonthlyUsd > 0 ? (monthlySavingsUsd / syncMonthlyUsd) * 100 : 0;

  const perJobDelta = syncPerJob - variableBatchPerJob;
  const breakEvenJobs =
    perJobDelta > 0 ? Math.ceil(queueInfra / perJobDelta) : queueInfra === 0 ? 0 : null;

  // Target ~10K jobs per shard or minimum 1 shard for clean 24h queue retries
  const recommendedShards = jobs === 0 ? 1 : Math.min(48, Math.max(1, Math.ceil(jobs / 25_000)));

  return {
    syncMonthlyUsd,
    batchGrossMonthlyUsd,
    batchNetMonthlyUsd,
    monthlySavingsUsd,
    effectiveDiscountPct,
    breakEvenJobs,
    recommendedShards,
  };
}

export type ReasoningComplexity = "simple" | "moderate" | "complex";
export type ReasoningEffortTier = "minimal" | "low" | "medium" | "high" | "xhigh";

export interface ReasoningCurveInput {
  monthlyTasks: number;
  promptTokens: number;
  visibleOutputTokens: number;
  inputPerMtok: number;
  outputPerMtok: number;
  complexity: ReasoningComplexity;
  enterpriseDiscountPct?: number;
}

export interface ReasoningCurvePoint {
  tier: ReasoningEffortTier;
  label: string;
  thinkingTokens: number;
  accuracyPct: number;
  costPerTaskUsd: number;
  monthlyCostUsd: number;
  costPerSolvedTaskUsd: number;
  isOptimal: boolean;
}

const THINKING_TOKENS_BY_TIER: Record<ReasoningEffortTier, number> = {
  minimal: 0,
  low: 450,
  medium: 1500,
  high: 4200,
  xhigh: 9500,
};

const ACCURACY_CURVES: Record<ReasoningComplexity, Record<ReasoningEffortTier, number>> = {
  simple: { minimal: 91, low: 95, medium: 96, high: 96.5, xhigh: 96.6 },
  moderate: { minimal: 64, low: 79, medium: 89, high: 93, xhigh: 94 },
  complex: { minimal: 38, low: 54, medium: 71, high: 86, xhigh: 91 },
};

const TIER_LABELS: Record<ReasoningEffortTier, string> = {
  minimal: "Minimal (0)",
  low: "Low (~450)",
  medium: "Medium (~1.5K)",
  high: "High (~4.2K)",
  xhigh: "X-High (~9.5K)",
};

export function calculateReasoningEffortCurve(input: ReasoningCurveInput): ReasoningCurvePoint[] {
  const discountMult = 1 - Math.min(60, Math.max(0, input.enterpriseDiscountPct ?? 0)) / 100;
  const inRate = Math.max(0, input.inputPerMtok) * discountMult;
  const outRate = Math.max(0, input.outputPerMtok) * discountMult;
  const tasks = Math.max(1, input.monthlyTasks);
  const basePrompt = Math.max(0, input.promptTokens);
  const visibleOut = Math.max(0, input.visibleOutputTokens);
  const tiers: ReasoningEffortTier[] = ["minimal", "low", "medium", "high", "xhigh"];

  const raw = tiers.map((tier) => {
    const thinkingTokens = THINKING_TOKENS_BY_TIER[tier];
    const accuracyPct = ACCURACY_CURVES[input.complexity][tier];
    const totalOutTokens = visibleOut + thinkingTokens;
    const costPerTaskUsd =
      (basePrompt / 1_000_000) * inRate + (totalOutTokens / 1_000_000) * outRate;
    const monthlyCostUsd = costPerTaskUsd * tasks;
    const solvedTasks = tasks * (accuracyPct / 100);
    const costPerSolvedTaskUsd = solvedTasks > 0 ? monthlyCostUsd / solvedTasks : Infinity;
    return {
      tier,
      label: TIER_LABELS[tier],
      thinkingTokens,
      accuracyPct,
      costPerTaskUsd,
      monthlyCostUsd,
      costPerSolvedTaskUsd,
      isOptimal: false,
    };
  });

  // Choose lowest cost per solved task among tiers meeting minimum viability threshold
  const minAccuracy =
    input.complexity === "complex" ? 80 : input.complexity === "moderate" ? 85 : 90;
  const eligible = raw.filter((p) => p.accuracyPct >= minAccuracy);
  const pool = eligible.length > 0 ? eligible : raw;
  const best = pool.reduce((a, b) => (a.costPerSolvedTaskUsd <= b.costPerSolvedTaskUsd ? a : b));
  return raw.map((p) => ({ ...p, isOptimal: p.tier === best.tier }));
}
