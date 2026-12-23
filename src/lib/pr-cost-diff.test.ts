import assert from "node:assert/strict";
import test from "node:test";
import { PR_COST_DIFF_PRESETS, evaluatePrCostDiff } from "./pr-cost-diff";

test("evaluatePrCostDiff detects cache regression and budget breach on bloated PR", () => {
  const preset = PR_COST_DIFF_PRESETS[0];
  const result = evaluatePrCostDiff({
    prTitle: preset.prTitle,
    modelName: "Flagship Sonnet",
    inputPricePerMtok: 3,
    cachedInputPricePerMtok: 0.3,
    basePrompt: preset.basePrompt,
    baseSchemaJson: preset.baseSchemaJson,
    prPrompt: preset.prPrompt,
    prSchemaJson: preset.prSchemaJson,
    monthlyRequests: 500_000,
    turnsPerRun: 4,
    cacheHitRatePct: 80,
    monthlyDeltaBudgetUsd: 250,
    enterpriseDiscountPct: 0,
  });

  assert.equal(result.verdict, "fail");
  assert.equal(result.cacheRegressionDetected, true);
  assert.equal(result.pr.effectiveCacheHitPct, 0);
  assert.ok(result.prefixTokenDelta > 0);
  assert.ok(result.monthlyCostDeltaUsd > 250);
  assert.match(result.prCommentMarkdown, /TokenOps PR Cost Diff Gate — \*\*FAIL\*\*/);
});

test("evaluatePrCostDiff passes and computes savings when prompt and schemas are trimmed", () => {
  const preset = PR_COST_DIFF_PRESETS[1];
  const result = evaluatePrCostDiff({
    prTitle: preset.prTitle,
    modelName: "Flagship Sonnet",
    inputPricePerMtok: 3,
    cachedInputPricePerMtok: 0.3,
    basePrompt: preset.basePrompt,
    baseSchemaJson: preset.baseSchemaJson,
    prPrompt: preset.prPrompt,
    prSchemaJson: preset.prSchemaJson,
    monthlyRequests: 1_000_000,
    turnsPerRun: 3,
    cacheHitRatePct: 70,
    monthlyDeltaBudgetUsd: 100,
    enterpriseDiscountPct: 20,
  });

  assert.equal(result.verdict, "pass");
  assert.equal(result.cacheRegressionDetected, false);
  assert.ok(result.prefixTokenDelta < 0);
  assert.ok(result.monthlyCostDeltaUsd < 0);
  assert.ok(result.annualCostDeltaUsd < 0);
  assert.match(result.prCommentMarkdown, /TokenOps PR Cost Diff Gate — \*\*PASS\*\*/);
});
