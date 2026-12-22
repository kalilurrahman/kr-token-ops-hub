import { hostedModelOptions } from "@/tokenops/data";
import { applyEnterpriseDiscount } from "@/lib/workspace-context";
import type { ModelCatalogueEntry } from "@/types/model-economics.types";

export interface MigrationDiffInput {
  sourceModelId: string;
  targetModelId: string;
  monthlyRequests: number;
  avgInputTokens: number;
  avgOutputTokens: number;
  /** 0–100: percentage of input tokens served from prompt cache. */
  cacheHitRatePct: number;
  /** 0–100: percentage of requests that cross a model's long-context cliff. */
  longContextSharePct: number;
  /** Multiplier applied to output tokens (e.g. 1.0 standard, 2.5 heavy reasoning). */
  thinkingTokenMultiplier: number;
  /** 0–100: percentage of requests processed via async Batch API (~50% discount). */
  batchSharePct: number;
  /** 0–60: negotiated enterprise committed-spend discount applied to both models. */
  enterpriseDiscountPct: number;
  /** One-time engineering + eval cost to execute the migration. */
  migrationOneTimeCostUsd: number;
}

export interface ModelCostBreakdown {
  model: ModelCatalogueEntry;
  uncachedInputUsd: number;
  cachedInputUsd: number;
  longContextSurchargeUsd: number;
  outputUsd: number;
  batchDiscountUsd: number;
  monthlyTotalUsd: number;
  annualTotalUsd: number;
  blendedPerMtokUsd: number;
  cliffApplied: boolean;
}

export interface MigrationDiffResult {
  source: ModelCostBreakdown;
  target: ModelCostBreakdown;
  monthlyDeltaUsd: number; // positive = savings, negative = cost increase
  annualDeltaUsd: number;
  savingsPct: number;
  paybackMonths: number | null;
  warnings: string[];
  totalMonthlyTokensM: number;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function computeSide(model: ModelCatalogueEntry, input: MigrationDiffInput): ModelCostBreakdown {
  const requests = Math.max(0, input.monthlyRequests);
  const inputM = (requests * Math.max(0, input.avgInputTokens)) / 1_000_000;
  const outputM =
    (requests * Math.max(0, input.avgOutputTokens) * clamp(input.thinkingTokenMultiplier, 1, 10)) /
    1_000_000;

  const cacheShare = clamp(input.cacheHitRatePct, 0, 100) / 100;
  const longShare = clamp(input.longContextSharePct, 0, 100) / 100;
  const batchShare = clamp(input.batchSharePct, 0, 100) / 100;
  const edp = clamp(input.enterpriseDiscountPct, 0, 60);

  const baseIn = applyEnterpriseDiscount(model.inputPrice ?? 0, edp);
  const baseOut = applyEnterpriseDiscount(model.outputPrice ?? 0, edp);
  const cachedIn = applyEnterpriseDiscount(model.cachedInputPrice ?? model.inputPrice ?? 0, edp);

  const hasCliff =
    model.longContextThreshold !== null &&
    (model.longContextInputPrice !== null || model.longContextOutputPrice !== null);

  const cliffIn =
    hasCliff && model.longContextInputPrice !== null
      ? applyEnterpriseDiscount(model.longContextInputPrice, edp)
      : baseIn;
  const cliffOut =
    hasCliff && model.longContextOutputPrice !== null
      ? applyEnterpriseDiscount(model.longContextOutputPrice, edp)
      : baseOut;

  const uncachedInputM = inputM * (1 - cacheShare);
  const cachedInputM = inputM * cacheShare;

  const uncachedInputUsd = uncachedInputM * baseIn;
  const cachedInputUsd = cachedInputM * cachedIn;
  const outputUsd = outputM * baseOut;

  // Incremental surcharge from the fraction of requests that cross the cliff threshold
  const longContextSurchargeUsd =
    hasCliff && longShare > 0
      ? longShare *
        (uncachedInputM * Math.max(0, cliffIn - baseIn) + outputM * Math.max(0, cliffOut - baseOut))
      : 0;

  const grossUsd = uncachedInputUsd + cachedInputUsd + outputUsd + longContextSurchargeUsd;
  const batchDiscountUsd = grossUsd * batchShare * 0.5;
  const monthlyTotalUsd = Math.max(0, grossUsd - batchDiscountUsd);
  const totalM = inputM + outputM;

  return {
    model,
    uncachedInputUsd,
    cachedInputUsd,
    longContextSurchargeUsd,
    outputUsd,
    batchDiscountUsd,
    monthlyTotalUsd,
    annualTotalUsd: monthlyTotalUsd * 12,
    blendedPerMtokUsd: totalM > 0 ? monthlyTotalUsd / totalM : 0,
    cliffApplied: hasCliff && longShare > 0,
  };
}

export function calculateModelMigrationDiff(
  input: MigrationDiffInput,
  catalogue: readonly ModelCatalogueEntry[] = hostedModelOptions,
): MigrationDiffResult {
  const sourceModel = catalogue.find((m) => m.id === input.sourceModelId) ?? catalogue[0];
  const targetModel =
    catalogue.find((m) => m.id === input.targetModelId) ?? catalogue[1] ?? catalogue[0];

  const source = computeSide(sourceModel, input);
  const target = computeSide(targetModel, input);

  const monthlyDeltaUsd = source.monthlyTotalUsd - target.monthlyTotalUsd;
  const annualDeltaUsd = monthlyDeltaUsd * 12;
  const savingsPct =
    source.monthlyTotalUsd > 0 ? (monthlyDeltaUsd / source.monthlyTotalUsd) * 100 : 0;

  const paybackMonths =
    monthlyDeltaUsd > 0 && input.migrationOneTimeCostUsd > 0
      ? input.migrationOneTimeCostUsd / monthlyDeltaUsd
      : null;

  const warnings: string[] = [];
  if (sourceModel.zdrEligible && !targetModel.zdrEligible) {
    warnings.push(
      `ZDR downgrade: ${sourceModel.name} is Zero-Data-Retention eligible, while ${targetModel.name} is standard retention.`,
    );
  }
  if (targetModel.contextTokens < sourceModel.contextTokens) {
    warnings.push(
      `Smaller context window: ${targetModel.name} (${Math.round(targetModel.contextTokens / 1000)}K) is smaller than ${sourceModel.name} (${Math.round(sourceModel.contextTokens / 1000)}K).`,
    );
  }
  if (!sourceModel.thinkingAlwaysOn && targetModel.thinkingAlwaysOn) {
    warnings.push(
      `Always-on reasoning: ${targetModel.name} bills reasoning tokens on every call — test output multiplier >= 2.0x.`,
    );
  }
  if (sourceModel.id === targetModel.id) {
    warnings.push("Source and target models are identical — choose a different target to diff.");
  }

  const totalMonthlyTokensM =
    (Math.max(0, input.monthlyRequests) *
      (Math.max(0, input.avgInputTokens) +
        Math.max(0, input.avgOutputTokens) * clamp(input.thinkingTokenMultiplier, 1, 10))) /
    1_000_000;

  return {
    source,
    target,
    monthlyDeltaUsd,
    annualDeltaUsd,
    savingsPct,
    paybackMonths,
    warnings,
    totalMonthlyTokensM,
  };
}

export interface EdpBurndownInput {
  annualCommitUsd: number;
  monthsElapsed: number;
  actualSpendToDateUsd: number;
  projectedMonthlyBurnUsd: number;
  /** 0–50: percentage of unused annual commit allowed to roll over into next term. */
  rolloverAllowedPct: number;
}

export interface EdpBurndownResult {
  linearTargetToDateUsd: number;
  paceVarianceUsd: number; // positive = ahead of pace, negative = behind pace
  pacePct: number; // actual / annual commit * 100
  expectedPacePct: number; // monthsElapsed / 12 * 100
  projectedYearEndUsd: number;
  projectedShortfallUsd: number;
  projectedOverageUsd: number;
  forfeitedAtRiskUsd: number;
  requiredMonthlyBurnUsd: number;
  remainingMonths: number;
  status: "On track" | "Under-burn risk" | "Over-burn";
}

export function calculateEdpBurndown(input: EdpBurndownInput): EdpBurndownResult {
  const commit = Math.max(0, input.annualCommitUsd);
  const elapsed = clamp(input.monthsElapsed, 0, 12);
  const remainingMonths = Math.max(0, 12 - elapsed);
  const spent = Math.max(0, input.actualSpendToDateUsd);
  const monthlyBurn = Math.max(0, input.projectedMonthlyBurnUsd);
  const rolloverPct = clamp(input.rolloverAllowedPct, 0, 50) / 100;

  const linearTargetToDateUsd = (commit / 12) * elapsed;
  const paceVarianceUsd = spent - linearTargetToDateUsd;
  const pacePct = commit > 0 ? (spent / commit) * 100 : 0;
  const expectedPacePct = (elapsed / 12) * 100;

  const projectedYearEndUsd = spent + monthlyBurn * remainingMonths;
  const projectedShortfallUsd = Math.max(0, commit - projectedYearEndUsd);
  const projectedOverageUsd = Math.max(0, projectedYearEndUsd - commit);
  const rolloverProtectedUsd = commit * rolloverPct;
  const forfeitedAtRiskUsd = Math.max(0, projectedShortfallUsd - rolloverProtectedUsd);

  const requiredMonthlyBurnUsd =
    remainingMonths > 0 ? Math.max(0, commit - spent) / remainingMonths : 0;

  let status: EdpBurndownResult["status"] = "On track";
  if (projectedYearEndUsd < commit * 0.92) {
    status = "Under-burn risk";
  } else if (projectedYearEndUsd > commit * 1.1) {
    status = "Over-burn";
  }

  return {
    linearTargetToDateUsd,
    paceVarianceUsd,
    pacePct,
    expectedPacePct,
    projectedYearEndUsd,
    projectedShortfallUsd,
    projectedOverageUsd,
    forfeitedAtRiskUsd,
    requiredMonthlyBurnUsd,
    remainingMonths,
    status,
  };
}

export interface PtuBreakEvenInput {
  /** Monthly price of dedicated PTU / GSU reserved throughput allocation. */
  reservedMonthlyCostUsd: number;
  /** Equivalent PAYG monthly bill if that reserved allocation ran at 100% utilization. */
  paygAtFullCapacityUsd: number;
  /** Current steady-state utilization of reserved capacity (0–100%). */
  currentUtilizationPct: number;
  /** Extra PAYG spillover cost above reserved cap (0–100% of full capacity). */
  burstSpilloverPct: number;
}

export interface PtuBreakEvenResult {
  breakEvenUtilizationPct: number;
  effectivePaygMonthlyUsd: number;
  effectiveReservedPlusBurstUsd: number;
  monthlyNetSavingsUsd: number; // positive = reserved wins
  recommendation: "Reserve PTU / GSU" | "Hybrid: shrink reserve + PAYG burst" | "Stay PAYG + Cache";
}

export function calculatePtuBreakEven(input: PtuBreakEvenInput): PtuBreakEvenResult {
  const reserved = Math.max(0, input.reservedMonthlyCostUsd);
  const fullPayg = Math.max(0, input.paygAtFullCapacityUsd);
  const util = clamp(input.currentUtilizationPct, 0, 100) / 100;
  const burst = clamp(input.burstSpilloverPct, 0, 100) / 100;

  const breakEvenUtilizationPct = fullPayg > 0 ? Math.min(100, (reserved / fullPayg) * 100) : 100;
  const burstCostUsd = fullPayg * burst;
  const effectivePaygMonthlyUsd = fullPayg * util + burstCostUsd;
  const effectiveReservedPlusBurstUsd = reserved + burstCostUsd;
  const monthlyNetSavingsUsd = effectivePaygMonthlyUsd - effectiveReservedPlusBurstUsd;

  let recommendation: PtuBreakEvenResult["recommendation"] = "Stay PAYG + Cache";
  if (monthlyNetSavingsUsd > 0 && burst <= 0.15) {
    recommendation = "Reserve PTU / GSU";
  } else if (monthlyNetSavingsUsd > 0 && burst > 0.15) {
    recommendation = "Hybrid: shrink reserve + PAYG burst";
  }

  return {
    breakEvenUtilizationPct,
    effectivePaygMonthlyUsd,
    effectiveReservedPlusBurstUsd,
    monthlyNetSavingsUsd,
    recommendation,
  };
}
