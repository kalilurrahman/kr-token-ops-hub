import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_EVAL_COST_INPUT, calculateEvalSuiteCost } from "./eval-cost";

test("calculateEvalSuiteCost reduces spend significantly with PR sampling and judge cascading", () => {
  const res = calculateEvalSuiteCost(DEFAULT_EVAL_COST_INPUT);

  assert.ok(res.baselineMonthlyTotalUsd > res.optimizedMonthlyTotalUsd);
  assert.ok(res.savingsPct > 55);
  assert.equal(res.annualSavingsUsd, res.monthlySavingsUsd * 12);
  assert.ok(res.costPerSampledPrRunUsd < res.costPerFullSuiteRunUsd);
});

test("full PR sampling without cascading yields zero savings", () => {
  const res = calculateEvalSuiteCost({
    ...DEFAULT_EVAL_COST_INPUT,
    prSampleRatePct: 100,
    cascadedJudgeEnabled: false,
  });

  assert.ok(Math.abs(res.monthlySavingsUsd) < 1e-6);
  assert.equal(res.baselineTotalRuns, res.optimizedTotalRuns);
});
