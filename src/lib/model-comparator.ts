/**
 * Browser-safe Head-to-Head Model Workload Comparator Engine.
 * Derives all hosted rates from ModelCatalogueEntry (data/pricing.json).
 * Preserves null pricing for self-hosted/open models without inventing zero cost.
 */

import type { ModelCatalogueEntry } from "@/types/model-economics.types";

export interface HeadToHeadWorkloadInput {
  requestsPerMonth: number;
  inputTokens: number;
  outputTokens: number;
  reasoningTokens: number;
  cacheHitPct: number;
  batchSharePct: number;
  enterpriseDiscountPct: number;
}

export interface HeadToHeadModelRow {
  model: ModelCatalogueEntry;
  isSelfHosted: boolean;
  exceedsContextWindow: boolean;
  cliffTriggered: boolean;
  effectiveInputRate: number | null;
  effectiveCachedRate: number | null;
  effectiveOutputRate: number | null;
  inputCostUsd: number | null;
  cachedCostUsd: number | null;
  outputCostUsd: number | null;
  monthlyCostUsd: number | null;
  annualCostUsd: number | null;
  costPer1kReqUsd: number | null;
  deltaVsCheapestUsd: number | null;
  deltaVsCheapestPct: number | null;
}

export interface HeadToHeadComparisonResult {
  rows: HeadToHeadModelRow[];
  cheapestHostedId: string | null;
  mostExpensiveHostedId: string | null;
  maxMonthlySpreadUsd: number;
}

export const DEFAULT_HEAD_TO_HEAD_WORKLOAD: HeadToHeadWorkloadInput = {
  requestsPerMonth: 250_000,
  inputTokens: 6_500,
  outputTokens: 650,
  reasoningTokens: 0,
  cacheHitPct: 60,
  batchSharePct: 20,
  enterpriseDiscountPct: 0,
};

export function compareModelsHeadToHead(
  models: readonly ModelCatalogueEntry[],
  input: HeadToHeadWorkloadInput,
): HeadToHeadComparisonResult {
  const reqs = Math.max(1, input.requestsPerMonth);
  const inTok = Math.max(1, input.inputTokens);
  const outTok = Math.max(0, input.outputTokens);
  const reasonTok = Math.max(0, input.reasoningTokens);
  const cacheRatio = Math.min(0.95, Math.max(0, input.cacheHitPct / 100));
  const batchRatio = Math.min(1, Math.max(0, input.batchSharePct / 100));
  const discountFactor = 1 - Math.min(80, Math.max(0, input.enterpriseDiscountPct)) / 100;
  // 24h Batch APIs discount ~50% on the batched share
  const batchFactor = 1 - batchRatio * 0.5;

  const rawRows: HeadToHeadModelRow[] = models.map((model) => {
    const isSelfHosted = model.inputPrice === null || model.outputPrice === null;
    const exceedsContextWindow = inTok + outTok + reasonTok > model.contextTokens;
    const cliffTriggered =
      model.longContextThreshold !== null && inTok > model.longContextThreshold;

    if (isSelfHosted) {
      return {
        model,
        isSelfHosted: true,
        exceedsContextWindow,
        cliffTriggered,
        effectiveInputRate: null,
        effectiveCachedRate: null,
        effectiveOutputRate: null,
        inputCostUsd: null,
        cachedCostUsd: null,
        outputCostUsd: null,
        monthlyCostUsd: null,
        annualCostUsd: null,
        costPer1kReqUsd: null,
        deltaVsCheapestUsd: null,
        deltaVsCheapestPct: null,
      };
    }

    const baseIn =
      cliffTriggered && model.longContextInputPrice !== null
        ? model.longContextInputPrice
        : model.inputPrice!;
    const baseOut =
      cliffTriggered && model.longContextOutputPrice !== null
        ? model.longContextOutputPrice
        : model.outputPrice!;
    const baseCached =
      model.cachedInputPrice !== null
        ? cliffTriggered && model.longContextInputPrice !== null && model.inputPrice! > 0
          ? model.cachedInputPrice * (model.longContextInputPrice / model.inputPrice!)
          : model.cachedInputPrice
        : baseIn;

    const effectiveInputRate = baseIn * discountFactor * batchFactor;
    const effectiveCachedRate = baseCached * discountFactor * batchFactor;
    const effectiveOutputRate = baseOut * discountFactor * batchFactor;

    const uncachedInPerReq = inTok * (1 - cacheRatio);
    const cachedInPerReq = inTok * cacheRatio;

    // Include modest cache-write surcharge on 15% of misses when model charges cache-write premium
    const writeRate =
      model.cacheWriteShortPrice !== null && cacheRatio > 0
        ? model.cacheWriteShortPrice * discountFactor * batchFactor
        : effectiveInputRate;
    const writeShareOfMisses = cacheRatio > 0 ? 0.15 : 0;

    const inputCostUsd =
      ((uncachedInPerReq * (1 - writeShareOfMisses) * effectiveInputRate +
        uncachedInPerReq * writeShareOfMisses * writeRate) /
        1_000_000) *
      reqs;
    const cachedCostUsd = ((cachedInPerReq * effectiveCachedRate) / 1_000_000) * reqs;

    // Always-on thinking models emit internal reasoning tokens even when user sets 0
    const billedReasoningTok =
      model.thinkingAlwaysOn && reasonTok === 0 ? Math.round(outTok * 0.65) : reasonTok;
    const outputCostUsd =
      (((outTok + billedReasoningTok) * effectiveOutputRate) / 1_000_000) * reqs;

    const monthlyCostUsd = inputCostUsd + cachedCostUsd + outputCostUsd;

    return {
      model,
      isSelfHosted: false,
      exceedsContextWindow,
      cliffTriggered,
      effectiveInputRate,
      effectiveCachedRate,
      effectiveOutputRate,
      inputCostUsd,
      cachedCostUsd,
      outputCostUsd,
      monthlyCostUsd,
      annualCostUsd: monthlyCostUsd * 12,
      costPer1kReqUsd: (monthlyCostUsd / reqs) * 1000,
      deltaVsCheapestUsd: null,
      deltaVsCheapestPct: null,
    };
  });

  const hosted = rawRows.filter((r) => !r.isSelfHosted && r.monthlyCostUsd !== null);
  let cheapestHostedId: string | null = null;
  let mostExpensiveHostedId: string | null = null;
  let minCost = Number.POSITIVE_INFINITY;
  let maxCost = 0;

  for (const row of hosted) {
    const cost = row.monthlyCostUsd!;
    if (cost < minCost) {
      minCost = cost;
      cheapestHostedId = row.model.id;
    }
    if (cost > maxCost) {
      maxCost = cost;
      mostExpensiveHostedId = row.model.id;
    }
  }

  const rows = rawRows.map((row) => {
    if (row.isSelfHosted || row.monthlyCostUsd === null || !Number.isFinite(minCost)) {
      return row;
    }
    const delta = Math.max(0, row.monthlyCostUsd - minCost);
    const deltaPct = minCost > 0 ? (delta / minCost) * 100 : 0;
    return {
      ...row,
      deltaVsCheapestUsd: delta,
      deltaVsCheapestPct: deltaPct,
    };
  });

  return {
    rows,
    cheapestHostedId,
    mostExpensiveHostedId,
    maxMonthlySpreadUsd: Number.isFinite(minCost) ? Math.max(0, maxCost - minCost) : 0,
  };
}
