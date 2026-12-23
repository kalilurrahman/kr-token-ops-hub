import { clampDiscountPct } from "@/lib/workspace-context";

export interface RagRerankerInput {
  corpusDocs: number;
  avgDocTokens: number;
  monthlyChurnPct: number;
  chunkSizeTokens: number;
  chunkOverlapPct: number;
  embeddingPricePerMtok: number;
  vectorDbMonthlyUsd: number;
  monthlyQueries: number;
  naiveTopK: number;
  initialRecallTopK: number;
  rerankedTopK: number;
  rerankerCostPer1kSearchesUsd: number;
  generationInputPerMtok: number;
  generationCachedInputPerMtok: number | null;
  generationOutputPerMtok: number;
  systemPromptTokens: number;
  avgOutputTokens: number;
  cacheHitRatePct: number;
  enterpriseDiscountPct: number;
}

export interface RagCostStagePoint {
  stage: string;
  naiveUsd: number;
  rerankedUsd: number;
}

export interface RagRerankerResult {
  indexedCorpusTokens: number;
  monthlyReembeddedTokens: number;
  monthlyEmbeddingCostUsd: number;
  vectorDbMonthlyUsd: number;
  monthlyRerankCostUsd: number;
  naiveContextTokensPerQuery: number;
  rerankedContextTokensPerQuery: number;
  contextTokenReductionPct: number;
  naiveGenerationMonthlyUsd: number;
  rerankedGenerationMonthlyUsd: number;
  totalNaiveRagMonthlyUsd: number;
  totalRerankedRagMonthlyUsd: number;
  netMonthlySavingsUsd: number;
  annualSavingsUsd: number;
  savingsPct: number;
  stageBreakdown: RagCostStagePoint[];
}

export function calculateRagRerankerEconomics(input: RagRerankerInput): RagRerankerResult {
  const safeDocs = Math.max(0, Number.isFinite(input.corpusDocs) ? input.corpusDocs : 0);
  const safeDocTok = Math.max(10, Number.isFinite(input.avgDocTokens) ? input.avgDocTokens : 1000);
  const safeChurnFrac =
    Math.min(200, Math.max(0, Number.isFinite(input.monthlyChurnPct) ? input.monthlyChurnPct : 0)) /
    100;
  const safeChunkSize = Math.max(
    50,
    Number.isFinite(input.chunkSizeTokens) ? input.chunkSizeTokens : 380,
  );
  const safeOverlapFrac =
    Math.min(50, Math.max(0, Number.isFinite(input.chunkOverlapPct) ? input.chunkOverlapPct : 0)) /
    100;

  const overlapMultiplier = 1 / Math.max(0.5, 1 - safeOverlapFrac);
  const indexedCorpusTokens = safeDocs * safeDocTok * overlapMultiplier;
  const monthlyReembeddedTokens = indexedCorpusTokens * safeChurnFrac;

  const safeEmbedRate = Math.max(
    0,
    Number.isFinite(input.embeddingPricePerMtok) ? input.embeddingPricePerMtok : 0,
  );
  const safeQueries = Math.max(0, Number.isFinite(input.monthlyQueries) ? input.monthlyQueries : 0);
  const queryEmbeddingTokens = safeQueries * 32; // avg query embedding tokens
  const monthlyEmbeddingCostUsd =
    ((monthlyReembeddedTokens + queryEmbeddingTokens) / 1_000_000) * safeEmbedRate;

  const vectorDbMonthlyUsd = Math.max(
    0,
    Number.isFinite(input.vectorDbMonthlyUsd) ? input.vectorDbMonthlyUsd : 0,
  );

  const safeNaiveK = Math.max(1, Number.isFinite(input.naiveTopK) ? input.naiveTopK : 16);
  const safeRerankedK = Math.max(
    1,
    Math.min(
      Math.max(1, Number.isFinite(input.initialRecallTopK) ? input.initialRecallTopK : 30),
      Number.isFinite(input.rerankedTopK) ? input.rerankedTopK : 5,
    ),
  );

  const safeRerankPer1k = Math.max(
    0,
    Number.isFinite(input.rerankerCostPer1kSearchesUsd) ? input.rerankerCostPer1kSearchesUsd : 0,
  );
  const monthlyRerankCostUsd = (safeQueries / 1_000) * safeRerankPer1k;

  const discountFactor = 1 - clampDiscountPct(input.enterpriseDiscountPct) / 100;
  const genIn =
    Math.max(0, Number.isFinite(input.generationInputPerMtok) ? input.generationInputPerMtok : 0) *
    discountFactor;
  const genCached =
    (input.generationCachedInputPerMtok !== null &&
    Number.isFinite(input.generationCachedInputPerMtok)
      ? Math.max(0, input.generationCachedInputPerMtok)
      : Math.max(
          0,
          Number.isFinite(input.generationInputPerMtok) ? input.generationInputPerMtok : 0,
        )) * discountFactor;
  const genOut =
    Math.max(
      0,
      Number.isFinite(input.generationOutputPerMtok) ? input.generationOutputPerMtok : 0,
    ) * discountFactor;

  const safeSysTokens = Math.max(
    0,
    Number.isFinite(input.systemPromptTokens) ? input.systemPromptTokens : 0,
  );
  const safeOutTokens = Math.max(
    0,
    Number.isFinite(input.avgOutputTokens) ? input.avgOutputTokens : 0,
  );
  const cacheFrac =
    Math.min(100, Math.max(0, Number.isFinite(input.cacheHitRatePct) ? input.cacheHitRatePct : 0)) /
    100;

  // System prompt can hit cache; retrieved chunks are query-dependent (billed at uncached rate).
  const sysInputPerQueryUsd =
    (safeSysTokens / 1_000_000) * (genIn * (1 - cacheFrac) + genCached * cacheFrac);
  const outputPerQueryUsd = (safeOutTokens / 1_000_000) * genOut;

  const naiveContextTokensPerQuery = safeNaiveK * safeChunkSize;
  const rerankedContextTokensPerQuery = safeRerankedK * safeChunkSize;

  const naiveContextUsdPerQuery = (naiveContextTokensPerQuery / 1_000_000) * genIn;
  const rerankedContextUsdPerQuery = (rerankedContextTokensPerQuery / 1_000_000) * genIn;

  const naiveGenerationMonthlyUsd =
    safeQueries * (sysInputPerQueryUsd + naiveContextUsdPerQuery + outputPerQueryUsd);
  const rerankedGenerationMonthlyUsd =
    safeQueries * (sysInputPerQueryUsd + rerankedContextUsdPerQuery + outputPerQueryUsd);

  const totalNaiveRagMonthlyUsd =
    monthlyEmbeddingCostUsd + vectorDbMonthlyUsd + naiveGenerationMonthlyUsd;
  const totalRerankedRagMonthlyUsd =
    monthlyEmbeddingCostUsd +
    vectorDbMonthlyUsd +
    monthlyRerankCostUsd +
    rerankedGenerationMonthlyUsd;

  const netMonthlySavingsUsd = totalNaiveRagMonthlyUsd - totalRerankedRagMonthlyUsd;
  const annualSavingsUsd = netMonthlySavingsUsd * 12;
  const savingsPct =
    totalNaiveRagMonthlyUsd > 0 ? (netMonthlySavingsUsd / totalNaiveRagMonthlyUsd) * 100 : 0;
  const contextTokenReductionPct =
    naiveContextTokensPerQuery > 0
      ? ((naiveContextTokensPerQuery - rerankedContextTokensPerQuery) /
          naiveContextTokensPerQuery) *
        100
      : 0;

  const stageBreakdown: RagCostStagePoint[] = [
    {
      stage: "Embed + Vector DB",
      naiveUsd: Math.round(monthlyEmbeddingCostUsd + vectorDbMonthlyUsd),
      rerankedUsd: Math.round(monthlyEmbeddingCostUsd + vectorDbMonthlyUsd),
    },
    {
      stage: "Reranker Pass",
      naiveUsd: 0,
      rerankedUsd: Math.round(monthlyRerankCostUsd),
    },
    {
      stage: "LLM Generation",
      naiveUsd: Math.round(naiveGenerationMonthlyUsd),
      rerankedUsd: Math.round(rerankedGenerationMonthlyUsd),
    },
    {
      stage: "Total Monthly TCO",
      naiveUsd: Math.round(totalNaiveRagMonthlyUsd),
      rerankedUsd: Math.round(totalRerankedRagMonthlyUsd),
    },
  ];

  return {
    indexedCorpusTokens,
    monthlyReembeddedTokens,
    monthlyEmbeddingCostUsd,
    vectorDbMonthlyUsd,
    monthlyRerankCostUsd,
    naiveContextTokensPerQuery,
    rerankedContextTokensPerQuery,
    contextTokenReductionPct,
    naiveGenerationMonthlyUsd,
    rerankedGenerationMonthlyUsd,
    totalNaiveRagMonthlyUsd,
    totalRerankedRagMonthlyUsd,
    netMonthlySavingsUsd,
    annualSavingsUsd,
    savingsPct,
    stageBreakdown,
  };
}
