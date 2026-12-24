import assert from "node:assert/strict";
import test from "node:test";
import {
  SAMPLE_COUNTERFACTUAL_RUNS,
  replayHistoricalRuns,
  type CounterfactualReplayConfig,
} from "./counterfactual-replay";

const BASE_CONFIG: CounterfactualReplayConfig = {
  targetModelId: "openai/gpt-5.4-mini",
  targetModelName: "GPT-5.4 Mini",
  targetInputPricePerMtok: 0.75,
  targetOutputPricePerMtok: 4.5,
  targetCachedInputPricePerMtok: 0.075,
  targetCacheHitPct: 70,
  batchSharePct: 40,
  batchDiscountPct: 50,
  outputCapReductionPct: 20,
  enterpriseDiscountPct: 10,
  runsPerMonthMultiplier: 30,
};

test("replayHistoricalRuns computes exact counterfactual savings across workloads", () => {
  const result = replayHistoricalRuns(SAMPLE_COUNTERFACTUAL_RUNS, BASE_CONFIG);
  assert.equal(result.pricingAvailable, true);
  assert.equal(result.runCount, SAMPLE_COUNTERFACTUAL_RUNS.length);
  assert.ok(result.totalOriginalCostUsd > result.totalCounterfactualCostUsd);
  assert.ok(result.totalSavingsUsd > 0);
  assert.ok(result.savingsPct > 50);
  assert.equal(result.regressionCount, 0);
  assert.equal(
    Math.round(result.projectedMonthlySavingsUsd),
    Math.round(result.totalSavingsUsd * BASE_CONFIG.runsPerMonthMultiplier),
  );
  assert.ok(result.byWorkload.length === 4);
});

test("replayHistoricalRuns flags regressions when replaying onto a pricier frontier model", () => {
  const result = replayHistoricalRuns(SAMPLE_COUNTERFACTUAL_RUNS, {
    ...BASE_CONFIG,
    targetInputPricePerMtok: 25,
    targetOutputPricePerMtok: 90,
    targetCachedInputPricePerMtok: 20,
    targetCacheHitPct: 0,
    batchSharePct: 0,
    outputCapReductionPct: 0,
    enterpriseDiscountPct: 0,
  });
  assert.ok(result.totalSavingsUsd < 0);
  assert.ok(result.regressionCount > 0);
});

test("replayHistoricalRuns preserves null self-hosted pricing without inventing zero cost", () => {
  const result = replayHistoricalRuns(SAMPLE_COUNTERFACTUAL_RUNS, {
    ...BASE_CONFIG,
    targetInputPricePerMtok: null,
    targetOutputPricePerMtok: null,
    targetCachedInputPricePerMtok: null,
  });
  assert.equal(result.pricingAvailable, false);
  assert.equal(result.runs.length, 0);
});
