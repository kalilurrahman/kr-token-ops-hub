import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateSemanticCacheEconomics,
  calculateStructuredOutputEconomics,
} from "./cache-schema-economics";

test("calculateSemanticCacheEconomics shows two-tier semantic cache savings above infra & rework", () => {
  const res = calculateSemanticCacheEconomics({
    monthlyQueries: 1_000_000,
    avgInputTokens: 2000,
    avgOutputTokens: 400,
    inputPerMtok: 3,
    cachedInputPerMtok: 0.3,
    outputPerMtok: 15,
    exactHitRatePct: 20,
    semanticHitRatePct: 45,
    embeddingPerMtok: 0.02,
    vectorInfraMonthlyUsd: 250,
    falsePositiveReworkPct: 4,
  });

  assert.ok(res.exactOnlyMonthlyUsd < res.uncachedMonthlyUsd);
  assert.ok(res.twoTierSemanticMonthlyUsd < res.exactOnlyMonthlyUsd);
  assert.equal(res.cachePaysOff, true);
  assert.ok(res.semanticNetSavingsVsExactUsd > 0);
});

test("calculateSemanticCacheEconomics flags when vector infra + rework outweigh low semantic hits", () => {
  const res = calculateSemanticCacheEconomics({
    monthlyQueries: 10_000,
    avgInputTokens: 500,
    avgOutputTokens: 100,
    inputPerMtok: 0.15,
    cachedInputPerMtok: 0.04,
    outputPerMtok: 0.6,
    exactHitRatePct: 10,
    semanticHitRatePct: 5,
    embeddingPerMtok: 0.02,
    vectorInfraMonthlyUsd: 300,
    falsePositiveReworkPct: 15,
  });

  assert.equal(res.cachePaysOff, false);
  assert.ok(res.semanticNetSavingsVsExactUsd < 0);
});

test("calculateStructuredOutputEconomics compares schema tax against avoided retries", () => {
  const res = calculateStructuredOutputEconomics({
    monthlyCalls: 2_000_000,
    basePromptTokens: 1200,
    schemaTokens: 450,
    outputTokens: 350,
    inputPerMtok: 2.5,
    cachedInputPerMtok: 0.25,
    outputPerMtok: 10,
    jsonModeRetryPct: 14,
    strictSchemaRetryPct: 1,
    cacheHitRatePct: 75,
  });

  assert.equal(res.recommendedMode, "strict-schema");
  assert.ok(res.monthlySavingsUsd > 0);
  assert.ok(res.retryWasteSavedUsd > res.schemaTokenTaxUsd);
});
