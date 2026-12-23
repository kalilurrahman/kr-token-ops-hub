import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateBatchArbitrage,
  calculateReasoningEffortCurve,
  simulateMultiAgentLoop,
} from "./agent-batch-reasoning";

test("simulateMultiAgentLoop enforces cost and turn circuit breakers accurately", () => {
  const res = simulateMultiAgentLoop({
    agents: 3,
    maxTurnsPerAgent: 12,
    basePrefixTokens: 4000,
    toolSchemaTokens: 2000,
    contextGrowthPerTurnTokens: 1500,
    outputTokensPerTurn: 600,
    inputPerMtok: 3,
    outputPerMtok: 15,
    cachedInputPerMtok: 0.3,
    cacheHitRatePct: 70,
    monthlyRuns: 1000,
    circuitBreakerMaxTurns: 6,
    circuitBreakerMaxCostPerRunUsd: 0.5,
  });

  assert.equal(res.points.length, 12);
  assert.ok(res.cappedRunCostUsd < res.uncappedRunCostUsd);
  assert.ok(res.monthlySavingsUsd > 0);
  assert.equal(res.triggerReason, "turn-cap");
  assert.ok(res.schemaTaxPct > 0);
});

test("calculateBatchArbitrage accounts for retries, SLA fallbacks, and queue infra break-even", () => {
  const res = calculateBatchArbitrage({
    monthlyJobs: 500_000,
    avgInputTokens: 1800,
    avgOutputTokens: 450,
    syncInputPerMtok: 3,
    syncOutputPerMtok: 15,
    batchDiscountPct: 50,
    retryRatePct: 5,
    deadlineMissRatePct: 4,
    queueInfraMonthlyUsd: 250,
  });

  assert.ok(res.batchNetMonthlyUsd < res.syncMonthlyUsd);
  assert.ok(res.monthlySavingsUsd > 0);
  assert.ok(res.effectiveDiscountPct > 35 && res.effectiveDiscountPct < 50);
  assert.ok(res.breakEvenJobs !== null && res.breakEvenJobs > 0);
});

test("calculateReasoningEffortCurve marks exactly one optimal tier per complexity", () => {
  const simple = calculateReasoningEffortCurve({
    monthlyTasks: 100_000,
    promptTokens: 1000,
    visibleOutputTokens: 250,
    inputPerMtok: 3,
    outputPerMtok: 15,
    complexity: "simple",
  });
  const complex = calculateReasoningEffortCurve({
    monthlyTasks: 100_000,
    promptTokens: 1000,
    visibleOutputTokens: 250,
    inputPerMtok: 3,
    outputPerMtok: 15,
    complexity: "complex",
  });

  assert.equal(simple.filter((p) => p.isOptimal).length, 1);
  assert.equal(simple.find((p) => p.isOptimal)!.tier, "minimal");
  assert.equal(complex.find((p) => p.isOptimal)!.tier, "high");
});
