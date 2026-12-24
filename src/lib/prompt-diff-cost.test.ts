import test from "node:test";
import assert from "node:assert/strict";
import {
  PROMPT_DIFF_PRESETS,
  estimatePromptTokens,
  evaluatePromptDiffCost,
} from "./prompt-diff-cost.ts";

test("estimatePromptTokens returns positive deterministic token estimates", () => {
  assert.equal(estimatePromptTokens(""), 0);
  assert.ok(estimatePromptTokens('{"key":"value","count":10}') > 5);
});

test("evaluatePromptDiffCost detects dynamic timestamp prefix breaker and computes monthly savings", () => {
  const preset = PROMPT_DIFF_PRESETS[0];
  const res = evaluatePromptDiffCost({
    beforePrompt: preset.beforePrompt,
    afterPrompt: preset.afterPrompt,
    beforeOutputTokens: preset.beforeOutputTokens,
    afterOutputTokens: preset.afterOutputTokens,
    requestsPerMonth: 500_000,
    cacheHitPct: 75,
    inputPricePerMtok: 3.0,
    cachedInputPricePerMtok: 0.3,
    outputPricePerMtok: 15.0,
    enterpriseDiscountPct: 0,
  });

  assert.equal(res.beforeHasDynamicPrefixBreaker, true);
  assert.equal(res.afterHasDynamicPrefixBreaker, false);
  assert.ok(res.afterInputTokens < res.beforeInputTokens);
  assert.ok(res.monthlySavingsUsd > 1_000);
  assert.ok(res.savingsPct > 40);
});

test("evaluatePromptDiffCost flags cost regression when prompt expands", () => {
  const res = evaluatePromptDiffCost({
    beforePrompt: "Classify ticket: P0, P1, P2.",
    afterPrompt:
      "You are an enterprise classification assistant. Please output a comprehensive 5-paragraph justification for every single support ticket along with full quoted policy manuals and audit logs.",
    beforeOutputTokens: 40,
    afterOutputTokens: 400,
    requestsPerMonth: 100_000,
    cacheHitPct: 50,
    inputPricePerMtok: 3.0,
    cachedInputPricePerMtok: 0.3,
    outputPricePerMtok: 15.0,
    enterpriseDiscountPct: 0,
  });

  assert.ok(res.monthlySavingsUsd < 0);
  assert.ok(res.inputTokenDelta > 0);
});
