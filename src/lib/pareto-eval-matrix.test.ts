import assert from "node:assert/strict";
import test from "node:test";
import {
  EVAL_SUITE_PRESETS,
  buildMigrationSignoffMarkdown,
  evaluateParetoMatrix,
  type EvalCandidateInput,
} from "./pareto-eval-matrix";

const SAMPLE_CANDIDATES: EvalCandidateInput[] = [
  {
    id: "frontier-a",
    modelName: "Frontier Alpha",
    provider: "Provider A",
    inputPricePerMtok: 10,
    outputPricePerMtok: 30,
    cachedInputPricePerMtok: 1,
    passRatePct: 97,
    p95LatencyMs: 3200,
  },
  {
    id: "balanced-b",
    modelName: "Balanced Beta",
    provider: "Provider B",
    inputPricePerMtok: 2,
    outputPricePerMtok: 8,
    cachedInputPricePerMtok: 0.2,
    passRatePct: 95,
    p95LatencyMs: 1300,
  },
  {
    id: "dominated-c",
    modelName: "Overpriced Gamma",
    provider: "Provider C",
    inputPricePerMtok: 6,
    outputPricePerMtok: 20,
    cachedInputPricePerMtok: 1.5,
    passRatePct: 90,
    p95LatencyMs: 2400,
  },
  {
    id: "fast-d",
    modelName: "Utility Delta",
    provider: "Provider D",
    inputPricePerMtok: 0.3,
    outputPricePerMtok: 1.2,
    cachedInputPricePerMtok: 0.05,
    passRatePct: 82,
    p95LatencyMs: 520,
  },
];

test("evaluateParetoMatrix identifies Pareto frontier and quality-gated recommendation", () => {
  const result = evaluateParetoMatrix(SAMPLE_CANDIDATES, {
    avgInputTokens: 2000,
    avgOutputTokens: 400,
    cacheHitRatePct: 50,
    monthlyVolume: 100_000,
    minAcceptablePassRatePct: 90,
    retryOnFailure: true,
    baselineModelId: "frontier-a",
  });

  // Dominated model (higher cost and lower pass rate than balanced-b) must NOT be on Pareto frontier
  const dominated = result.candidates.find((c) => c.id === "dominated-c");
  assert.ok(dominated);
  assert.equal(dominated.isParetoOptimal, false);

  // Frontier, Balanced, and Fast are all Pareto-optimal trade-offs
  assert.equal(result.paretoFrontierIds.includes("frontier-a"), true);
  assert.equal(result.paretoFrontierIds.includes("balanced-b"), true);
  assert.equal(result.paretoFrontierIds.includes("fast-d"), true);

  // Recommended migration must meet >=90% quality bar and minimize cost => Balanced Beta
  assert.equal(result.recommendedMigration?.id, "balanced-b");
  assert.ok(result.maxMonthlySavingsUsd > 0);
  assert.ok((result.recommendedMigration?.effectiveAttemptsPerAccepted ?? 0) > 1);
});

test("evaluateParetoMatrix preserves exact custom SKU pricing without applying global EDP discount", () => {
  const customSku: EvalCandidateInput = {
    id: "custom/internal-70b",
    modelName: "Internal Llama 70B",
    provider: "Private Enterprise",
    isCustomSku: true,
    inputPricePerMtok: 1.0,
    outputPricePerMtok: 2.0,
    cachedInputPricePerMtok: 1.0,
    passRatePct: 94,
    p95LatencyMs: 900,
  };

  const withDiscount = evaluateParetoMatrix([customSku], {
    avgInputTokens: 1000,
    avgOutputTokens: 1000,
    cacheHitRatePct: 0,
    monthlyVolume: 1000,
    minAcceptablePassRatePct: 90,
    retryOnFailure: false,
    enterpriseDiscountPct: 40,
  });

  // 1000 calls * (1000 * $1 + 1000 * $2) / 1e6 = $3.00 exact (discount ignored for custom SKU)
  assert.ok(Math.abs(withDiscount.candidates[0].monthlySpendUsd - 3) < 1e-6);
});

test("buildMigrationSignoffMarkdown includes preset label, recommendation, and candidate table", () => {
  const preset = EVAL_SUITE_PRESETS[0];
  const result = evaluateParetoMatrix(SAMPLE_CANDIDATES, {
    avgInputTokens: preset.avgInputTokens,
    avgOutputTokens: preset.avgOutputTokens,
    cacheHitRatePct: preset.cacheHitRatePct,
    monthlyVolume: preset.monthlyVolume,
    minAcceptablePassRatePct: preset.minAcceptablePassRatePct,
    retryOnFailure: true,
    baselineModelId: "frontier-a",
  });

  const md = buildMigrationSignoffMarkdown({
    orgName: "Acme AI",
    suiteLabel: preset.label,
    result,
    minPassRatePct: preset.minAcceptablePassRatePct,
    monthlyVolume: preset.monthlyVolume,
    formatMoney: (usd) => `$${usd.toFixed(0)}`,
  });

  assert.match(md, /Acme AI/);
  assert.match(md, /Balanced Beta/);
  assert.match(md, /PARETO/);
});
