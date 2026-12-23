import { clampDiscountPct } from "@/lib/workspace-context";

export interface CascadeRoutingInput {
  primaryModelName: string;
  primaryInputPerMtok: number;
  primaryCachedInputPerMtok: number | null;
  primaryOutputPerMtok: number;
  frontierModelName: string;
  frontierInputPerMtok: number;
  frontierCachedInputPerMtok: number | null;
  frontierOutputPerMtok: number;
  monthlyRequests: number;
  avgInputTokens: number;
  avgOutputTokens: number;
  cacheHitRatePct: number;
  confidenceThresholdPct: number;
  escalationRatePct: number;
  judgeEnabled: boolean;
  judgeTokensPerCall: number;
  judgePricePerMtok: number;
  enterpriseDiscountPct: number;
}

export interface CascadeCurvePoint {
  escalationPct: number;
  label: string;
  cascadedMonthlyUsd: number;
  alwaysFrontierMonthlyUsd: number;
  monthlySavingsUsd: number;
}

export interface CascadeRoutingResult {
  primaryPerCallUsd: number;
  frontierPerCallUsd: number;
  judgePerCallUsd: number;
  blendedPerCallUsd: number;
  primaryMonthlyUsd: number;
  escalationMonthlyUsd: number;
  judgeMonthlyUsd: number;
  cascadedMonthlyUsd: number;
  alwaysFrontierMonthlyUsd: number;
  monthlySavingsUsd: number;
  annualSavingsUsd: number;
  savingsPct: number;
  breakEvenEscalationPct: number;
  isCostEffective: boolean;
  impliedCoveragePct: number;
  thresholdGapPct: number;
  curve: CascadeCurvePoint[];
}

function perCallCostUsd(
  inputPerMtok: number,
  cachedPerMtok: number | null,
  outputPerMtok: number,
  avgInputTokens: number,
  avgOutputTokens: number,
  cacheHitFrac: number,
  discountFactor: number,
): number {
  const safeInputRate =
    Math.max(0, Number.isFinite(inputPerMtok) ? inputPerMtok : 0) * discountFactor;
  const safeCachedRate =
    (cachedPerMtok !== null && Number.isFinite(cachedPerMtok)
      ? Math.max(0, cachedPerMtok)
      : Math.max(0, Number.isFinite(inputPerMtok) ? inputPerMtok : 0)) * discountFactor;
  const safeOutputRate =
    Math.max(0, Number.isFinite(outputPerMtok) ? outputPerMtok : 0) * discountFactor;

  const blendedInputRate = safeInputRate * (1 - cacheHitFrac) + safeCachedRate * cacheHitFrac;
  return (
    (avgInputTokens / 1_000_000) * blendedInputRate + (avgOutputTokens / 1_000_000) * safeOutputRate
  );
}

const CURVE_ESCALATION_POINTS = [0, 10, 20, 30, 40, 50, 60, 75, 90, 100] as const;

export function calculateCascadeRoutingEconomics(input: CascadeRoutingInput): CascadeRoutingResult {
  const safeRequests = Math.max(
    0,
    Number.isFinite(input.monthlyRequests) ? input.monthlyRequests : 0,
  );
  const safeInputTokens = Math.max(
    0,
    Number.isFinite(input.avgInputTokens) ? input.avgInputTokens : 0,
  );
  const safeOutputTokens = Math.max(
    0,
    Number.isFinite(input.avgOutputTokens) ? input.avgOutputTokens : 0,
  );
  const safeCacheFrac =
    Math.min(100, Math.max(0, Number.isFinite(input.cacheHitRatePct) ? input.cacheHitRatePct : 0)) /
    100;
  const safeEscalationPct = Math.min(
    100,
    Math.max(0, Number.isFinite(input.escalationRatePct) ? input.escalationRatePct : 0),
  );
  const safeThresholdPct = Math.min(
    99,
    Math.max(50, Number.isFinite(input.confidenceThresholdPct) ? input.confidenceThresholdPct : 85),
  );
  const discountFactor = 1 - clampDiscountPct(input.enterpriseDiscountPct) / 100;

  const primaryPerCallUsd = perCallCostUsd(
    input.primaryInputPerMtok,
    input.primaryCachedInputPerMtok,
    input.primaryOutputPerMtok,
    safeInputTokens,
    safeOutputTokens,
    safeCacheFrac,
    discountFactor,
  );

  const frontierPerCallUsd = perCallCostUsd(
    input.frontierInputPerMtok,
    input.frontierCachedInputPerMtok,
    input.frontierOutputPerMtok,
    safeInputTokens,
    safeOutputTokens,
    safeCacheFrac,
    discountFactor,
  );

  const safeJudgeTokens = Math.max(
    0,
    Number.isFinite(input.judgeTokensPerCall) ? input.judgeTokensPerCall : 0,
  );
  const safeJudgeRate =
    Math.max(0, Number.isFinite(input.judgePricePerMtok) ? input.judgePricePerMtok : 0) *
    discountFactor;
  const judgePerCallUsd = input.judgeEnabled ? (safeJudgeTokens / 1_000_000) * safeJudgeRate : 0;

  const escalationFrac = safeEscalationPct / 100;
  const blendedPerCallUsd =
    primaryPerCallUsd + judgePerCallUsd + frontierPerCallUsd * escalationFrac;

  const primaryMonthlyUsd = primaryPerCallUsd * safeRequests;
  const judgeMonthlyUsd = judgePerCallUsd * safeRequests;
  const escalationMonthlyUsd = frontierPerCallUsd * escalationFrac * safeRequests;
  const cascadedMonthlyUsd = primaryMonthlyUsd + judgeMonthlyUsd + escalationMonthlyUsd;
  const alwaysFrontierMonthlyUsd = frontierPerCallUsd * safeRequests;
  const monthlySavingsUsd = alwaysFrontierMonthlyUsd - cascadedMonthlyUsd;
  const annualSavingsUsd = monthlySavingsUsd * 12;
  const savingsPct =
    alwaysFrontierMonthlyUsd > 0 ? (monthlySavingsUsd / alwaysFrontierMonthlyUsd) * 100 : 0;

  const rawBreakEven =
    frontierPerCallUsd > 0
      ? ((frontierPerCallUsd - primaryPerCallUsd - judgePerCallUsd) / frontierPerCallUsd) * 100
      : 0;
  const breakEvenEscalationPct = Math.min(100, Math.max(0, rawBreakEven));

  const curve: CascadeCurvePoint[] = CURVE_ESCALATION_POINTS.map((escPct) => {
    const pointPerCall = primaryPerCallUsd + judgePerCallUsd + frontierPerCallUsd * (escPct / 100);
    const cascaded = pointPerCall * safeRequests;
    return {
      escalationPct: escPct,
      label: `${escPct}%`,
      cascadedMonthlyUsd: cascaded,
      alwaysFrontierMonthlyUsd,
      monthlySavingsUsd: alwaysFrontierMonthlyUsd - cascaded,
    };
  });

  const impliedCoveragePct = Math.max(0, Math.min(100, 100 - safeEscalationPct));
  return {
    primaryPerCallUsd,
    frontierPerCallUsd,
    judgePerCallUsd,
    blendedPerCallUsd,
    primaryMonthlyUsd,
    escalationMonthlyUsd,
    judgeMonthlyUsd,
    cascadedMonthlyUsd,
    alwaysFrontierMonthlyUsd,
    monthlySavingsUsd,
    annualSavingsUsd,
    savingsPct,
    breakEvenEscalationPct,
    isCostEffective: monthlySavingsUsd > 0,
    impliedCoveragePct,
    thresholdGapPct: impliedCoveragePct - safeThresholdPct,
    curve,
  };
}
