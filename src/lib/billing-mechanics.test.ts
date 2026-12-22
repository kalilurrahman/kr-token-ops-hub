import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateBlendedSavings,
  calculateCacheTtlBreakEven,
  calculateContextCliff,
  calculateReasoningTax,
} from "./billing-mechanics";

test("calculateBlendedSavings applies real cached read and cache write prices instead of zero-cost cache", () => {
  const res = calculateBlendedSavings({
    requestsPerMonth: 1_000_000,
    inputTokens: 1_000,
    outputTokens: 0,
    cacheHitRatePercent: 50,
    batchSharePercent: 0,
    cheapModelSharePercent: 0,
    implementationCost: 1000,
    premiumInput: 8,
    premiumOutput: 40,
    premiumCachedInput: 0.4,
    premiumCacheWrite: 10,
    cheapInput: 0.1,
    cheapOutput: 0.5,
    cheapCachedInput: 0.01,
    cheapCacheWrite: 0.1,
  });

  // Baseline: 1000M tokens * $8 = $8000
  assert.equal(res.baselineMonthly, 8000);
  // Optimized: 50% hits at $0.40 + 50% misses at $10.00 = $5.20/M -> $5200
  assert.ok(Math.abs(res.optimizedMonthly - 5200) < 0.001);
  assert.ok(Math.abs(res.savings - 2800) < 0.001);
  assert.equal(res.premiumCliffTriggered, false);
});

test("calculateBlendedSavings triggers whole-request long-context repricing above threshold", () => {
  const res = calculateBlendedSavings({
    requestsPerMonth: 1000,
    inputTokens: 300_000,
    outputTokens: 1_000,
    cacheHitRatePercent: 0,
    batchSharePercent: 0,
    cheapModelSharePercent: 0,
    implementationCost: 0,
    premiumInput: 8,
    premiumOutput: 40,
    premiumCachedInput: 0.4,
    premiumCacheWrite: 10,
    premiumLongContextThreshold: 272_000,
    premiumLongContextInput: 16,
    premiumLongContextOutput: 60,
    cheapInput: 0.1,
    cheapOutput: 0.5,
    cheapCachedInput: 0.01,
    cheapCacheWrite: 0.1,
  });

  assert.equal(res.premiumCliffTriggered, true);
  assert.equal(res.effectivePremiumInput, 16);
  assert.equal(res.effectivePremiumOutput, 60);
  // 1000 * (300K * 16 + 1K * 60) / 1M = 4800 + 60 = 4860
  assert.equal(res.baselineMonthly, 4860);
});

test("calculateReasoningTax quantifies hidden thinking tokens billed at output rate", () => {
  const res = calculateReasoningTax({
    requestsPerMonth: 100_000,
    inputTokens: 1_000,
    visibleOutputTokens: 500,
    thinkingMultiplier: 6,
    targetThinkingMultiplier: 2,
    inputPrice: 2,
    outputPrice: 10,
  });

  assert.equal(res.baselineThinkingTokensPerReq, 3000);
  // Input: 100M * 2 = $200, visible out: 50M * 10 = $500, thinking: 300M * 10 = $3000 -> total $3700
  assert.equal(res.hiddenThinkingTaxMonthly, 3000);
  assert.equal(res.baselineMonthly, 3700);
  // Target thinking: 100M * 10 = $1000 -> total $1700 -> savings $2000
  assert.equal(res.targetMonthly, 1700);
  assert.equal(res.monthlySavings, 2000);
});

test("calculateContextCliff isolates whole-request surcharge and net compaction savings", () => {
  const res = calculateContextCliff({
    requestsPerMonth: 10_000,
    inputTokens: 120_000,
    outputTokens: 1_000,
    compactedInputTokens: 60_000,
    cliffThresholdTokens: 100_000,
    standardInputPrice: 0.1,
    standardOutputPrice: 0.5,
    longContextInputPrice: 0.5,
    longContextOutputPrice: 2.5,
    compactionMonthlyOverhead: 50,
  });

  assert.equal(res.crossesCliff, true);
  assert.equal(res.tokensOverCliff, 20_000);
  // Uncompacted: 10k * (120k * 0.5 + 1k * 2.5) / 1M = 600 + 25 = 625
  assert.equal(res.uncompactedMonthly, 625);
  // Compacted: 10k * (60k * 0.1 + 1k * 0.5) / 1M + 50 = 60 + 5 + 50 = 115
  assert.equal(res.compactedMonthly, 115);
  assert.equal(res.netMonthlySavings, 510);
});

test("calculateCacheTtlBreakEven warns when traffic is too sparse to pay off cache write surcharge", () => {
  const sparse = calculateCacheTtlBreakEven({
    prefixTokens: 10_000,
    requestsPerMinute: 0.01,
    ttlMinutes: 5,
    inputPrice: 4,
    cacheWritePrice: 5,
    cacheReadPrice: 0.2,
    hoursPerDay: 12,
  });
  assert.equal(sparse.isWorthwhile, false);
  assert.ok(sparse.monthlyNetDifference < 0);
  assert.ok(sparse.breakEvenRpm !== null && sparse.breakEvenRpm > 0.01);

  const busy = calculateCacheTtlBreakEven({
    prefixTokens: 10_000,
    requestsPerMinute: 2,
    ttlMinutes: 5,
    inputPrice: 4,
    cacheWritePrice: 5,
    cacheReadPrice: 0.2,
    hoursPerDay: 12,
  });
  assert.equal(busy.isWorthwhile, true);
  assert.ok(busy.monthlyNetDifference > 0);
});
