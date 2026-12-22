/**
 * Pure, browser-safe platform & SaaS AI economics calculators:
 * 1. SaaS AI Margin & Power-User Stress Tester (Pareto cohort erosion + fair-use caps)
 * 2. MCP Schema Tax & Multi-Agent Fan-Out Simulator
 * 3. Fine-Tuning vs. Prompt-Caching 12-Month Break-Even Calculator
 */

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, Number.isFinite(value) ? value : min));

const nonNegative = (value: number): number => (Number.isFinite(value) ? Math.max(0, value) : 0);

export interface SaasMarginStressInput {
  paidSeats: number;
  seatPriceUsd: number;
  nonAiGrossMarginPct: number;
  avgMonthlyTokensPerSeat: number;
  topPowerUserPct: number;
  powerUserSpendSharePct: number;
  blendedCostPerMtok: number;
  fairUseCapTokensPerSeat: number;
  overagePackPricePerMtok: number;
}

export interface SaasMarginStressResult {
  monthlyRevenue: number;
  monthlyNonAiCogs: number;
  monthlyAiCogs: number;
  blendedAiCogsPerSeat: number;
  overallGrossMarginPct: number;
  powerUserSeatCount: number;
  powerUserTokensPerSeat: number;
  powerUserAiCogsPerSeat: number;
  powerUserGrossMarginPct: number;
  powerUserMonthlyContribution: number;
  medianUserTokensPerSeat: number;
  medianUserGrossMarginPct: number;
  /** Monthly overage revenue + cap savings if power users are capped or buy credit packs. */
  overageTokensPerPowerSeat: number;
  restoredMonthlyOverageRevenue: number;
  restoredOverallGrossMarginPct: number;
  isPowerUserNegativeMargin: boolean;
}

export function calculateSaasMarginStress(input: SaasMarginStressInput): SaasMarginStressResult {
  const paidSeats = Math.max(1, nonNegative(input.paidSeats));
  const seatPrice = nonNegative(input.seatPriceUsd);
  const nonAiGrossMargin = clamp(input.nonAiGrossMarginPct, 0, 100) / 100;
  const avgTokensPerSeat = nonNegative(input.avgMonthlyTokensPerSeat);
  const topPct = clamp(input.topPowerUserPct, 1, 50) / 100;
  const powerShare = clamp(input.powerUserSpendSharePct, topPct * 100, 99) / 100;
  const costPerMtok = nonNegative(input.blendedCostPerMtok);
  const fairUseCap = nonNegative(input.fairUseCapTokensPerSeat);
  const overagePricePerMtok = nonNegative(input.overagePackPricePerMtok);

  const monthlyRevenue = paidSeats * seatPrice;
  const nonAiCogsPerSeat = seatPrice * (1 - nonAiGrossMargin);
  const monthlyNonAiCogs = paidSeats * nonAiCogsPerSeat;

  const totalTokens = paidSeats * avgTokensPerSeat;
  const monthlyAiCogs = (totalTokens / 1_000_000) * costPerMtok;
  const blendedAiCogsPerSeat = monthlyAiCogs / paidSeats;

  const overallGrossProfit = monthlyRevenue - monthlyNonAiCogs - monthlyAiCogs;
  const overallGrossMarginPct =
    monthlyRevenue > 0 ? (overallGrossProfit / monthlyRevenue) * 100 : 0;

  const powerUserSeatCount = Math.max(1, Math.round(paidSeats * topPct));
  const restSeatCount = Math.max(1, paidSeats - powerUserSeatCount);

  const powerCohortTokens = totalTokens * powerShare;
  const restCohortTokens = totalTokens * (1 - powerShare);

  const powerUserTokensPerSeat = powerCohortTokens / powerUserSeatCount;
  const medianUserTokensPerSeat = restCohortTokens / restSeatCount;

  const powerUserAiCogsPerSeat = (powerUserTokensPerSeat / 1_000_000) * costPerMtok;
  const medianUserAiCogsPerSeat = (medianUserTokensPerSeat / 1_000_000) * costPerMtok;

  const powerUserProfitPerSeat = seatPrice - nonAiCogsPerSeat - powerUserAiCogsPerSeat;
  const medianUserProfitPerSeat = seatPrice - nonAiCogsPerSeat - medianUserAiCogsPerSeat;

  const powerUserGrossMarginPct = seatPrice > 0 ? (powerUserProfitPerSeat / seatPrice) * 100 : 0;
  const medianUserGrossMarginPct = seatPrice > 0 ? (medianUserProfitPerSeat / seatPrice) * 100 : 0;
  const powerUserMonthlyContribution = powerUserProfitPerSeat * powerUserSeatCount;

  const overageTokensPerPowerSeat = Math.max(0, powerUserTokensPerSeat - fairUseCap);
  const totalOverageTokens = overageTokensPerPowerSeat * powerUserSeatCount;
  const restoredMonthlyOverageRevenue = (totalOverageTokens / 1_000_000) * overagePricePerMtok;

  const restoredRevenue = monthlyRevenue + restoredMonthlyOverageRevenue;
  const restoredGrossProfit = restoredRevenue - monthlyNonAiCogs - monthlyAiCogs;
  const restoredOverallGrossMarginPct =
    restoredRevenue > 0 ? (restoredGrossProfit / restoredRevenue) * 100 : 0;

  return {
    monthlyRevenue,
    monthlyNonAiCogs,
    monthlyAiCogs,
    blendedAiCogsPerSeat,
    overallGrossMarginPct,
    powerUserSeatCount,
    powerUserTokensPerSeat,
    powerUserAiCogsPerSeat,
    powerUserGrossMarginPct,
    powerUserMonthlyContribution,
    medianUserTokensPerSeat,
    medianUserGrossMarginPct,
    overageTokensPerPowerSeat,
    restoredMonthlyOverageRevenue,
    restoredOverallGrossMarginPct,
    isPowerUserNegativeMargin: powerUserProfitPerSeat < 0,
  };
}

export interface McpFanOutInput {
  monthlyRuns: number;
  toolCount: number;
  avgTokensPerToolSchema: number;
  turnsPerRun: number;
  subAgentFanOut: number;
  inputPricePerMtok: number;
  cachedInputPricePerMtok: number;
  cacheHitRatePct: number;
  /** Number of tools exposed on-demand after lazy discovery / tool search. */
  lazyToolCount: number;
  /** Percentage trimmed from verbose JSON descriptions/examples per remaining tool. */
  schemaPruningPct: number;
}

export interface McpFanOutResult {
  baselineSchemaTokensPerCall: number;
  optimizedSchemaTokensPerCall: number;
  totalCallsPerMonth: number;
  baselineMonthlySchemaTokens: number;
  optimizedMonthlySchemaTokens: number;
  baselineMonthlyUncachedUsd: number;
  baselineMonthlyWithCacheUsd: number;
  optimizedMonthlyWithCacheUsd: number;
  monthlySavingsVsUncached: number;
  monthlySavingsVsCached: number;
  schemaReductionPct: number;
}

export function calculateMcpFanOut(input: McpFanOutInput): McpFanOutResult {
  const runs = nonNegative(input.monthlyRuns);
  const toolCount = nonNegative(input.toolCount);
  const tokensPerTool = nonNegative(input.avgTokensPerToolSchema);
  const turns = Math.max(1, nonNegative(input.turnsPerRun));
  const subAgents = Math.max(1, nonNegative(input.subAgentFanOut));
  const inputPrice = nonNegative(input.inputPricePerMtok);
  const cachedPrice = nonNegative(input.cachedInputPricePerMtok);
  const cacheHit = clamp(input.cacheHitRatePct, 0, 100) / 100;
  const lazyTools = clamp(input.lazyToolCount, 0, toolCount);
  const pruning = clamp(input.schemaPruningPct, 0, 90) / 100;

  const totalCallsPerMonth = runs * turns * subAgents;
  const baselineSchemaTokensPerCall = toolCount * tokensPerTool;
  const optimizedSchemaTokensPerCall = lazyTools * tokensPerTool * (1 - pruning);

  const baselineMonthlySchemaTokens = totalCallsPerMonth * baselineSchemaTokensPerCall;
  const optimizedMonthlySchemaTokens = totalCallsPerMonth * optimizedSchemaTokensPerCall;

  const blendedRate = inputPrice * (1 - cacheHit) + cachedPrice * cacheHit;

  const baselineMonthlyUncachedUsd = (baselineMonthlySchemaTokens / 1_000_000) * inputPrice;
  const baselineMonthlyWithCacheUsd = (baselineMonthlySchemaTokens / 1_000_000) * blendedRate;
  const optimizedMonthlyWithCacheUsd = (optimizedMonthlySchemaTokens / 1_000_000) * blendedRate;

  const schemaReductionPct =
    baselineSchemaTokensPerCall > 0
      ? ((baselineSchemaTokensPerCall - optimizedSchemaTokensPerCall) /
          baselineSchemaTokensPerCall) *
        100
      : 0;

  return {
    baselineSchemaTokensPerCall,
    optimizedSchemaTokensPerCall,
    totalCallsPerMonth,
    baselineMonthlySchemaTokens,
    optimizedMonthlySchemaTokens,
    baselineMonthlyUncachedUsd,
    baselineMonthlyWithCacheUsd,
    optimizedMonthlyWithCacheUsd,
    monthlySavingsVsUncached: baselineMonthlyUncachedUsd - optimizedMonthlyWithCacheUsd,
    monthlySavingsVsCached: baselineMonthlyWithCacheUsd - optimizedMonthlyWithCacheUsd,
    schemaReductionPct,
  };
}

export interface FineTuneVsCacheInput {
  monthlyRequests: number;
  inputTokens: number;
  outputTokens: number;
  /** Prompt-cached hosted API pricing */
  apiInputPricePerMtok: number;
  apiCachedInputPricePerMtok: number;
  apiOutputPricePerMtok: number;
  apiCacheHitRatePct: number;
  /** Fine-tuned / distilled model economics */
  initialTrainingAndEvalUsd: number;
  monthlyRetrainingAndEvalUsd: number;
  monthlyDedicatedGpuUsd: number;
  /** Optional reduction in prompt length when instructions move into weights (0-80%). */
  promptReductionFromFineTunePct: number;
  /** Horizon in months (typically 12). */
  months: number;
}

export interface FineTuneVsCacheResult {
  monthlyCachedApiUsd: number;
  monthlyFineTunedRunRateUsd: number;
  horizonCachedApiTotalUsd: number;
  horizonFineTunedTotalUsd: number;
  netHorizonDeltaUsd: number;
  breakEvenMonth: number | null;
  monthlyRunRateSavingsUsd: number;
  recommendation: "stay-cached-api" | "fine-tune-wins" | "marginal";
}

export function calculateFineTuneVsCache(input: FineTuneVsCacheInput): FineTuneVsCacheResult {
  const requests = nonNegative(input.monthlyRequests);
  const inputTokens = nonNegative(input.inputTokens);
  const outputTokens = nonNegative(input.outputTokens);
  const apiIn = nonNegative(input.apiInputPricePerMtok);
  const apiCachedIn = nonNegative(input.apiCachedInputPricePerMtok);
  const apiOut = nonNegative(input.apiOutputPricePerMtok);
  const cacheHit = clamp(input.apiCacheHitRatePct, 0, 100) / 100;
  const initTrain = nonNegative(input.initialTrainingAndEvalUsd);
  const monthlyRetrain = nonNegative(input.monthlyRetrainingAndEvalUsd);
  const monthlyGpu = nonNegative(input.monthlyDedicatedGpuUsd);
  const months = Math.max(1, Math.round(clamp(input.months, 1, 36)));

  const effectiveInputRate = apiIn * (1 - cacheHit) + apiCachedIn * cacheHit;
  const monthlyCachedApiUsd =
    requests *
    ((inputTokens / 1_000_000) * effectiveInputRate + (outputTokens / 1_000_000) * apiOut);

  const monthlyFineTunedRunRateUsd = monthlyGpu + monthlyRetrain;
  const monthlyRunRateSavingsUsd = monthlyCachedApiUsd - monthlyFineTunedRunRateUsd;

  const horizonCachedApiTotalUsd = monthlyCachedApiUsd * months;
  const horizonFineTunedTotalUsd = initTrain + monthlyFineTunedRunRateUsd * months;
  const netHorizonDeltaUsd = horizonCachedApiTotalUsd - horizonFineTunedTotalUsd;

  let breakEvenMonth: number | null = null;
  if (monthlyRunRateSavingsUsd > 0) {
    const rawMonth = initTrain / monthlyRunRateSavingsUsd;
    if (rawMonth <= months) {
      breakEvenMonth = Math.max(1, Math.ceil(rawMonth));
    }
  }

  let recommendation: FineTuneVsCacheResult["recommendation"] = "stay-cached-api";
  if (netHorizonDeltaUsd > horizonCachedApiTotalUsd * 0.15 && breakEvenMonth !== null) {
    recommendation = "fine-tune-wins";
  } else if (netHorizonDeltaUsd > 0 && breakEvenMonth !== null) {
    recommendation = "marginal";
  }

  return {
    monthlyCachedApiUsd,
    monthlyFineTunedRunRateUsd,
    horizonCachedApiTotalUsd,
    horizonFineTunedTotalUsd,
    netHorizonDeltaUsd,
    breakEvenMonth,
    monthlyRunRateSavingsUsd,
    recommendation,
  };
}
