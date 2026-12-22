import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateFineTuneVsCache,
  calculateMcpFanOut,
  calculateSaasMarginStress,
} from "./platform-economics";

test("calculateSaasMarginStress detects negative-margin power-user cohort and computes fair-use recovery", () => {
  const res = calculateSaasMarginStress({
    paidSeats: 1_000,
    seatPriceUsd: 50,
    nonAiGrossMarginPct: 86,
    avgMonthlyTokensPerSeat: 3_000_000,
    topPowerUserPct: 5,
    powerUserSpendSharePct: 50,
    blendedCostPerMtok: 4,
    fairUseCapTokensPerSeat: 10_000_000,
    overagePackPricePerMtok: 8,
  });

  // 1,000 seats * $50 = $50,000 revenue; 50 power seats consume 50% of 3B tokens = 1.5B -> 30M tok/seat
  assert.equal(res.monthlyRevenue, 50_000);
  assert.equal(res.powerUserSeatCount, 50);
  assert.equal(res.powerUserTokensPerSeat, 30_000_000);
  // 30M * $4/M = $120 AI COGS on a $50 seat -> negative margin
  assert.equal(res.powerUserAiCogsPerSeat, 120);
  assert.equal(res.isPowerUserNegativeMargin, true);
  assert.ok(res.powerUserGrossMarginPct < 0);
  assert.ok(res.restoredOverallGrossMarginPct > res.overallGrossMarginPct);
  // 20M overage per power seat * 50 seats = 1,000M tokens * $8/M = $8,000 overage revenue
  assert.equal(res.restoredMonthlyOverageRevenue, 8_000);
});

test("calculateMcpFanOut quantifies multi-agent schema multiplication and lazy-discovery savings", () => {
  const res = calculateMcpFanOut({
    monthlyRuns: 10_000,
    toolCount: 40,
    avgTokensPerToolSchema: 250,
    turnsPerRun: 5,
    subAgentFanOut: 2,
    inputPricePerMtok: 4,
    cachedInputPricePerMtok: 0.4,
    cacheHitRatePct: 50,
    lazyToolCount: 5,
    schemaPruningPct: 20,
  });

  // 10k * 5 * 2 = 100k calls; 40 * 250 = 10,000 schema tok/call -> 1,000M tok/mo -> $4,000 uncached
  assert.equal(res.totalCallsPerMonth, 100_000);
  assert.equal(res.baselineSchemaTokensPerCall, 10_000);
  assert.equal(res.optimizedSchemaTokensPerCall, 1_000);
  assert.equal(res.schemaReductionPct, 90);
  assert.equal(res.baselineMonthlyUncachedUsd, 4_000);
  // Blended rate = 0.5 * 4 + 0.5 * 0.4 = 2.2
  assert.ok(Math.abs(res.baselineMonthlyWithCacheUsd - 2_200) < 0.01);
  assert.ok(Math.abs(res.optimizedMonthlyWithCacheUsd - 220) < 0.01);
  assert.ok(res.monthlySavingsVsCached > 1_900);
});

test("calculateFineTuneVsCache distinguishes cached API advantage from high-volume fine-tuning payback", () => {
  const stayApi = calculateFineTuneVsCache({
    monthlyRequests: 200_000,
    inputTokens: 2_000,
    outputTokens: 300,
    apiInputPricePerMtok: 2,
    apiCachedInputPricePerMtok: 0.2,
    apiOutputPricePerMtok: 10,
    apiCacheHitRatePct: 80,
    initialTrainingAndEvalUsd: 20_000,
    monthlyRetrainingAndEvalUsd: 3_000,
    monthlyDedicatedGpuUsd: 6_000,
    promptReductionFromFineTunePct: 0,
    months: 12,
  });

  assert.equal(stayApi.recommendation, "stay-cached-api");
  assert.equal(stayApi.breakEvenMonth, null);
  assert.ok(stayApi.netHorizonDeltaUsd < 0);

  const fineTuneWins = calculateFineTuneVsCache({
    monthlyRequests: 5_000_000,
    inputTokens: 3_000,
    outputTokens: 500,
    apiInputPricePerMtok: 4,
    apiCachedInputPricePerMtok: 0.4,
    apiOutputPricePerMtok: 20,
    apiCacheHitRatePct: 70,
    initialTrainingAndEvalUsd: 25_000,
    monthlyRetrainingAndEvalUsd: 4_000,
    monthlyDedicatedGpuUsd: 8_000,
    promptReductionFromFineTunePct: 0,
    months: 12,
  });

  assert.equal(fineTuneWins.recommendation, "fine-tune-wins");
  assert.ok(fineTuneWins.breakEvenMonth !== null && fineTuneWins.breakEvenMonth <= 2);
  assert.ok(fineTuneWins.netHorizonDeltaUsd > 0);
});
