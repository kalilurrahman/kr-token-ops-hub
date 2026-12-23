export interface SemanticCacheInput {
  monthlyQueries: number;
  avgInputTokens: number;
  avgOutputTokens: number;
  inputPerMtok: number;
  cachedInputPerMtok: number | null;
  outputPerMtok: number;
  exactHitRatePct: number;
  semanticHitRatePct: number;
  embeddingPerMtok: number;
  vectorInfraMonthlyUsd: number;
  falsePositiveReworkPct: number;
  enterpriseDiscountPct?: number;
}

export interface SemanticCacheResult {
  uncachedMonthlyUsd: number;
  exactOnlyMonthlyUsd: number;
  twoTierSemanticMonthlyUsd: number;
  semanticNetSavingsVsExactUsd: number;
  effectiveCostReductionPct: number;
  embeddingAndInfraUsd: number;
  reworkWasteUsd: number;
  cachePaysOff: boolean;
}

export function calculateSemanticCacheEconomics(input: SemanticCacheInput): SemanticCacheResult {
  const discountMult = 1 - Math.min(60, Math.max(0, input.enterpriseDiscountPct ?? 0)) / 100;
  const queries = Math.max(0, input.monthlyQueries);
  const inMtok = Math.max(0, input.avgInputTokens) / 1_000_000;
  const outMtok = Math.max(0, input.avgOutputTokens) / 1_000_000;

  const inRate = Math.max(0, input.inputPerMtok) * discountMult;
  const readRate = Math.max(0, input.cachedInputPerMtok ?? input.inputPerMtok) * discountMult;
  const outRate = Math.max(0, input.outputPerMtok) * discountMult;
  const embedRate = Math.max(0, input.embeddingPerMtok);

  const callFullCost = inMtok * inRate + outMtok * outRate;
  const exactPrefixHitCost = inMtok * readRate + outMtok * outRate;

  const exactShare = Math.min(0.95, Math.max(0, input.exactHitRatePct / 100));
  const semShare = Math.min(0.95, Math.max(0, input.semanticHitRatePct / 100));
  const reworkFraction = Math.min(0.5, Math.max(0, input.falsePositiveReworkPct / 100));
  const infraUsd = Math.max(0, input.vectorInfraMonthlyUsd);

  const uncachedMonthlyUsd = queries * callFullCost;

  // Exact prefix cache reduces input rate on hits while still generating output tokens
  const exactOnlyMonthlyUsd =
    queries * (exactShare * exactPrefixHitCost + (1 - exactShare) * callFullCost);

  // Two-tier cache: exact response hits bypass LLM completely; remaining traffic hits semantic cache;
  // residual traffic runs on LLM with prefix cache awareness, plus embedding & false-positive rework.
  const remainingAfterExact = queries * (1 - exactShare);
  const semanticHits = remainingAfterExact * semShare;
  const llmMisses = remainingAfterExact * (1 - semShare);
  const reworkCalls = semanticHits * reworkFraction;

  // Embedding lookup runs on every non-exact query (using lightweight query portion ~25% of input)
  const queryEmbedMtok = Math.min(0.002, inMtok * 0.25);
  const embeddingUsd = remainingAfterExact * queryEmbedMtok * embedRate;
  const embeddingAndInfraUsd = embeddingUsd + infraUsd;

  const reworkWasteUsd = reworkCalls * callFullCost;
  const llmSpendOnTwoTier =
    llmMisses * (exactShare * exactPrefixHitCost + (1 - exactShare) * callFullCost);

  const twoTierSemanticMonthlyUsd = llmSpendOnTwoTier + embeddingAndInfraUsd + reworkWasteUsd;
  const semanticNetSavingsVsExactUsd = exactOnlyMonthlyUsd - twoTierSemanticMonthlyUsd;
  const effectiveCostReductionPct =
    uncachedMonthlyUsd > 0
      ? ((uncachedMonthlyUsd - twoTierSemanticMonthlyUsd) / uncachedMonthlyUsd) * 100
      : 0;

  return {
    uncachedMonthlyUsd,
    exactOnlyMonthlyUsd,
    twoTierSemanticMonthlyUsd,
    semanticNetSavingsVsExactUsd,
    effectiveCostReductionPct,
    embeddingAndInfraUsd,
    reworkWasteUsd,
    cachePaysOff: semanticNetSavingsVsExactUsd > 0,
  };
}

export interface StructuredOutputInput {
  monthlyCalls: number;
  basePromptTokens: number;
  schemaTokens: number;
  outputTokens: number;
  inputPerMtok: number;
  cachedInputPerMtok: number | null;
  outputPerMtok: number;
  jsonModeRetryPct: number;
  strictSchemaRetryPct: number;
  cacheHitRatePct: number;
  enterpriseDiscountPct?: number;
}

export interface StructuredOutputResult {
  jsonModeMonthlyUsd: number;
  strictSchemaMonthlyUsd: number;
  monthlySavingsUsd: number;
  schemaTokenTaxUsd: number;
  retryWasteSavedUsd: number;
  recommendedMode: "strict-schema" | "json-mode";
}

export function calculateStructuredOutputEconomics(
  input: StructuredOutputInput,
): StructuredOutputResult {
  const discountMult = 1 - Math.min(60, Math.max(0, input.enterpriseDiscountPct ?? 0)) / 100;
  const calls = Math.max(0, input.monthlyCalls);
  const baseInMtok = Math.max(0, input.basePromptTokens) / 1_000_000;
  const schemaMtok = Math.max(0, input.schemaTokens) / 1_000_000;
  const outMtok = Math.max(0, input.outputTokens) / 1_000_000;

  const inRate = Math.max(0, input.inputPerMtok) * discountMult;
  const readRate = Math.max(0, input.cachedInputPerMtok ?? input.inputPerMtok) * discountMult;
  const outRate = Math.max(0, input.outputPerMtok) * discountMult;

  const hitShare = Math.min(0.98, Math.max(0, input.cacheHitRatePct / 100));
  const effInRate = hitShare * readRate + (1 - hitShare) * inRate;

  const jsonRetryMult = 1 + Math.min(100, Math.max(0, input.jsonModeRetryPct)) / 100;
  const strictRetryMult = 1 + Math.min(100, Math.max(0, input.strictSchemaRetryPct)) / 100;

  const jsonSingleCall = baseInMtok * effInRate + outMtok * outRate;
  const strictSingleCall = (baseInMtok + schemaMtok) * effInRate + outMtok * outRate;

  const jsonModeMonthlyUsd = calls * jsonSingleCall * jsonRetryMult;
  const strictSchemaMonthlyUsd = calls * strictSingleCall * strictRetryMult;

  const schemaTokenTaxUsd = calls * schemaMtok * effInRate * strictRetryMult;
  const retryWasteJson = jsonModeMonthlyUsd - calls * jsonSingleCall;
  const retryWasteStrict = strictSchemaMonthlyUsd - calls * strictSingleCall;
  const retryWasteSavedUsd = retryWasteJson - retryWasteStrict;

  return {
    jsonModeMonthlyUsd,
    strictSchemaMonthlyUsd,
    monthlySavingsUsd: jsonModeMonthlyUsd - strictSchemaMonthlyUsd,
    schemaTokenTaxUsd,
    retryWasteSavedUsd,
    recommendedMode: strictSchemaMonthlyUsd <= jsonModeMonthlyUsd ? "strict-schema" : "json-mode",
  };
}
