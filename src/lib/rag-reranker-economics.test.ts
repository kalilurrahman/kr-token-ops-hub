import assert from "node:assert/strict";
import test from "node:test";
import { calculateRagRerankerEconomics } from "./rag-reranker-economics";

test("calculateRagRerankerEconomics proves chunk pruning + reranker pays off over naive large top-k", () => {
  const result = calculateRagRerankerEconomics({
    corpusDocs: 50_000,
    avgDocTokens: 1_800,
    monthlyChurnPct: 15,
    chunkSizeTokens: 380,
    chunkOverlapPct: 15,
    embeddingPricePerMtok: 0.02,
    vectorDbMonthlyUsd: 350,
    monthlyQueries: 1_000_000,
    naiveTopK: 16,
    initialRecallTopK: 30,
    rerankedTopK: 5,
    rerankerCostPer1kSearchesUsd: 2,
    generationInputPerMtok: 3,
    generationCachedInputPerMtok: 0.3,
    generationOutputPerMtok: 15,
    systemPromptTokens: 1200,
    avgOutputTokens: 350,
    cacheHitRatePct: 70,
    enterpriseDiscountPct: 0,
  });

  assert.ok(result.netMonthlySavingsUsd > 5_000);
  assert.ok(result.contextTokenReductionPct > 60);
  assert.equal(result.monthlyRerankCostUsd, 2_000);
  assert.equal(result.stageBreakdown.length, 4);
  assert.ok(result.totalRerankedRagMonthlyUsd < result.totalNaiveRagMonthlyUsd);
});

test("calculateRagRerankerEconomics increases re-embedded volume with higher chunk overlap", () => {
  const lowOverlap = calculateRagRerankerEconomics({
    corpusDocs: 10_000,
    avgDocTokens: 1_000,
    monthlyChurnPct: 20,
    chunkSizeTokens: 400,
    chunkOverlapPct: 0,
    embeddingPricePerMtok: 0.1,
    vectorDbMonthlyUsd: 100,
    monthlyQueries: 50_000,
    naiveTopK: 10,
    initialRecallTopK: 20,
    rerankedTopK: 4,
    rerankerCostPer1kSearchesUsd: 2,
    generationInputPerMtok: 2,
    generationCachedInputPerMtok: 0.2,
    generationOutputPerMtok: 10,
    systemPromptTokens: 800,
    avgOutputTokens: 200,
    cacheHitRatePct: 50,
    enterpriseDiscountPct: 0,
  });

  const highOverlap = calculateRagRerankerEconomics({
    corpusDocs: 10_000,
    avgDocTokens: 1_000,
    monthlyChurnPct: 20,
    chunkSizeTokens: 400,
    chunkOverlapPct: 30,
    embeddingPricePerMtok: 0.1,
    vectorDbMonthlyUsd: 100,
    monthlyQueries: 50_000,
    naiveTopK: 10,
    initialRecallTopK: 20,
    rerankedTopK: 4,
    rerankerCostPer1kSearchesUsd: 2,
    generationInputPerMtok: 2,
    generationCachedInputPerMtok: 0.2,
    generationOutputPerMtok: 10,
    systemPromptTokens: 800,
    avgOutputTokens: 200,
    cacheHitRatePct: 50,
    enterpriseDiscountPct: 0,
  });

  assert.ok(highOverlap.monthlyEmbeddingCostUsd > lowOverlap.monthlyEmbeddingCostUsd);
});
