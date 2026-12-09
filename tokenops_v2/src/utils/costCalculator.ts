import { MODEL_CATALOG } from '../data/mockData';
import { FeaturePolicy, ModelSpec } from '../types/tokenops';

export interface FeatureCostBreakdown {
  baselineUsd: number;
  optimizedUsd: number;
  totalSavingsUsd: number;
  routingSavingsUsd: number;
  semanticCacheSavingsUsd: number;
  prefixCacheSavingsUsd: number;
  batchSavingsUsd: number;
  unitCostBaselineUsd: number;
  unitCostOptimizedUsd: number;
  effectiveModelName: string;
}

export function getModelById(id: string): ModelSpec {
  return (
    MODEL_CATALOG.find((m) => m.id === id) ??
    MODEL_CATALOG[0]
  );
}

export function computeFeatureCost(
  feature: FeaturePolicy,
  timeframeMultiplier = 1
): FeatureCostBreakdown {
  const calls = feature.monthlyCalls * timeframeMultiplier;
  const baselineModel = getModelById(feature.baselineModelId);
  const targetModel = getModelById(feature.targetModelId);

  const totalInputM = (calls * feature.avgInputTokens) / 1_000_000;
  const totalOutputM = (calls * feature.avgOutputTokens) / 1_000_000;

  const baselineUsd =
    totalInputM * baselineModel.inputPer1M +
    totalOutputM * baselineModel.outputPer1M;

  // Step 1: Smart Routing (78% traffic routed to target model, 22% stays/escalates to frontier)
  let currentCost = baselineUsd;
  let routingSavingsUsd = 0;

  if (feature.smartRoutingEnabled && targetModel.id !== baselineModel.id) {
    const targetFullUsd =
      totalInputM * targetModel.inputPer1M +
      totalOutputM * targetModel.outputPer1M;
    const routedShare = 0.82;
    const routedCost =
      routedShare * targetFullUsd + (1 - routedShare) * baselineUsd;
    routingSavingsUsd = Math.max(0, currentCost - routedCost);
    currentCost = routedCost;
  }

  // Step 2: Semantic Cache hit rate based on similarity threshold
  let semanticCacheSavingsUsd = 0;
  if (feature.semanticCacheEnabled) {
    const hitRate = Math.max(
      0.08,
      Math.min(0.36, (1 - feature.cacheThreshold) * 2.8)
    );
    semanticCacheSavingsUsd = currentCost * hitRate;
    currentCost -= semanticCacheSavingsUsd;
  }

  // Step 3: Prefix Cache (reduces ~45% of remaining input token cost by ~75% discount)
  let prefixCacheSavingsUsd = 0;
  if (feature.prefixCacheEnabled) {
    const activeModel =
      feature.smartRoutingEnabled ? targetModel : baselineModel;
    const prefixInputRatio = 0.45;
    const discountRatio =
      1 - activeModel.cachedInputPer1M / Math.max(0.01, activeModel.inputPer1M);
    const inputShareOfCost =
      (totalInputM * activeModel.inputPer1M) /
      Math.max(
        0.01,
        totalInputM * activeModel.inputPer1M +
          totalOutputM * activeModel.outputPer1M
      );
    prefixCacheSavingsUsd =
      currentCost * inputShareOfCost * prefixInputRatio * discountRatio * 0.65;
    currentCost -= prefixCacheSavingsUsd;
  }

  // Step 4: Async Batch Offload (50% discount on remaining cost)
  let batchSavingsUsd = 0;
  if (feature.batchOffloadEnabled) {
    batchSavingsUsd = currentCost * 0.45;
    currentCost -= batchSavingsUsd;
  }

  const totalSavingsUsd = Math.max(0, baselineUsd - currentCost);

  return {
    baselineUsd,
    optimizedUsd: currentCost,
    totalSavingsUsd,
    routingSavingsUsd,
    semanticCacheSavingsUsd,
    prefixCacheSavingsUsd,
    batchSavingsUsd,
    unitCostBaselineUsd: calls > 0 ? baselineUsd / calls : 0,
    unitCostOptimizedUsd: calls > 0 ? currentCost / calls : 0,
    effectiveModelName:
      feature.smartRoutingEnabled && targetModel.id !== baselineModel.id
        ? `${targetModel.name} -> ${baselineModel.name}`
        : baselineModel.name,
  };
}

export function formatCurrency(value: number, decimals = 0): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

export function formatCompactNumber(value: number): string {
  return new Intl.NumberFormat('en-US', {
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(value);
}
