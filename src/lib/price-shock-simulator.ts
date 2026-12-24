/**
 * Pure browser-safe vendor price-hike, FX shift, traffic surge, and
 * model-deprecation stress-test simulator.
 * Zero side effects; safe to call from client UI and Node unit tests.
 */

export interface PriceShockInput {
  monthlySpendUsd: number;
  monthlyBudgetUsd: number;
  /** Vendor API list-price hike in % (0 to 150). */
  vendorPriceHikePct: number;
  /** Adverse FX or regional tariff shift in % (-20 to 50). */
  fxShiftPct: number;
  /** Unplanned traffic / token-volume surge in % (-30 to 200). */
  trafficSurgePct: number;
  /** Extra unit-cost premium or migration drag from model deprecation in % (0 to 100). */
  deprecationDeltaPct: number;
  /** Estimated one-time engineering migration cost when deprecating a model ($). */
  migrationCostUsd: number;
  /** Current effective prompt cache hit rate % (0 to 95) for break-even lever sizing. */
  currentCacheHitPct: number;
}

export interface ShockScenarioRow {
  id: "baseline" | "mild" | "moderate" | "severe" | "deprecation";
  label: string;
  description: string;
  monthlyUsd: number;
  annualUsd: number;
  deltaUsd: number;
  deltaPct: number;
  overrunUsd: number;
  oneTimeMigrationUsd: number;
}

export interface MitigationLever {
  id: "caching" | "routing" | "batch";
  label: string;
  description: string;
  requiredPct: number;
  achievablePct: number;
  estimatedMonthlySavedUsd: number;
  coversShock: boolean;
}

export interface PriceShockResult {
  baselineMonthlyUsd: number;
  baselineAnnualUsd: number;
  stressedMonthlyUsd: number;
  stressedAnnualUsd: number;
  deltaMonthlyUsd: number;
  deltaAnnualUsd: number;
  deltaPct: number;
  budgetCapUsd: number;
  baselineHeadroomUsd: number;
  stressedOverrunUsd: number;
  totalFirstYearExposureUsd: number;
  effectiveMultiplier: number;
  riskTier: "Contained" | "Elevated" | "Critical";
  scenarios: ShockScenarioRow[];
  mitigations: MitigationLever[];
  recommendedMitigationMonthlyUsd: number;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export const DEFAULT_PRICE_SHOCK_INPUT: PriceShockInput = {
  monthlySpendUsd: 25_000,
  monthlyBudgetUsd: 30_000,
  vendorPriceHikePct: 20,
  fxShiftPct: 8,
  trafficSurgePct: 15,
  deprecationDeltaPct: 12,
  migrationCostUsd: 18_000,
  currentCacheHitPct: 45,
};

export function simulatePriceShock(raw: PriceShockInput): PriceShockResult {
  const baselineMonthlyUsd = Math.max(
    0,
    Number.isFinite(raw.monthlySpendUsd) ? raw.monthlySpendUsd : 0,
  );
  const budgetCapUsd = Math.max(
    0,
    Number.isFinite(raw.monthlyBudgetUsd) ? raw.monthlyBudgetUsd : 0,
  );
  const hike = clamp(raw.vendorPriceHikePct, 0, 150) / 100;
  const fx = clamp(raw.fxShiftPct, -20, 50) / 100;
  const traffic = clamp(raw.trafficSurgePct, -30, 200) / 100;
  const dep = clamp(raw.deprecationDeltaPct, 0, 100) / 100;
  const migrationCostUsd = Math.max(
    0,
    Number.isFinite(raw.migrationCostUsd) ? raw.migrationCostUsd : 0,
  );
  const currentCacheHitPct = clamp(raw.currentCacheHitPct, 0, 95);

  // Compounding multiplier: unit rate (price + FX + forced deprecation tier) * traffic volume.
  const effectiveMultiplier = Math.max(0, (1 + hike) * (1 + fx) * (1 + dep) * (1 + traffic));
  const stressedMonthlyUsd = baselineMonthlyUsd * effectiveMultiplier;
  const baselineAnnualUsd = baselineMonthlyUsd * 12;
  const stressedAnnualUsd = stressedMonthlyUsd * 12;
  const deltaMonthlyUsd = stressedMonthlyUsd - baselineMonthlyUsd;
  const deltaAnnualUsd = deltaMonthlyUsd * 12;
  const deltaPct = baselineMonthlyUsd > 0 ? (deltaMonthlyUsd / baselineMonthlyUsd) * 100 : 0;

  const baselineHeadroomUsd = budgetCapUsd - baselineMonthlyUsd;
  const stressedOverrunUsd = Math.max(0, stressedMonthlyUsd - budgetCapUsd);
  const totalFirstYearExposureUsd = deltaAnnualUsd + migrationCostUsd;

  const riskTier: PriceShockResult["riskTier"] =
    deltaPct >= 45 || (budgetCapUsd > 0 && stressedMonthlyUsd > budgetCapUsd * 1.2)
      ? "Critical"
      : deltaPct >= 18 || stressedOverrunUsd > 0
        ? "Elevated"
        : "Contained";

  const makeScenario = (
    id: ShockScenarioRow["id"],
    label: string,
    description: string,
    mult: number,
    oneTimeMigrationUsd: number,
  ): ShockScenarioRow => {
    const monthlyUsd = baselineMonthlyUsd * mult;
    const dUsd = monthlyUsd - baselineMonthlyUsd;
    return {
      id,
      label,
      description,
      monthlyUsd,
      annualUsd: monthlyUsd * 12,
      deltaUsd: dUsd,
      deltaPct: baselineMonthlyUsd > 0 ? (dUsd / baselineMonthlyUsd) * 100 : 0,
      overrunUsd: Math.max(0, monthlyUsd - budgetCapUsd),
      oneTimeMigrationUsd,
    };
  };

  const scenarios: ShockScenarioRow[] = [
    makeScenario("baseline", "Baseline", "Current run-rate spend", 1, 0),
    makeScenario("mild", "Mild (+12%)", "Minor FX swing or 10% rate adjustment", 1.12, 0),
    makeScenario(
      "moderate",
      "Moderate (+28%)",
      "15% vendor hike + 11% traffic growth",
      1.15 * 1.11,
      0,
    ),
    makeScenario(
      "severe",
      "Severe (+65%)",
      "Compounded price hike, FX, and peak surge",
      1.25 * 1.1 * 1.2,
      0,
    ),
    makeScenario(
      "deprecation",
      "Active Shock",
      "Your configured hike, FX, surge & deprecation",
      effectiveMultiplier,
      migrationCostUsd,
    ),
  ];

  // Break-even mitigation sizing against the positive monthly shock delta.
  const positiveDelta = Math.max(0, deltaMonthlyUsd);
  const shockShareOfStressed =
    stressedMonthlyUsd > 0 ? (positiveDelta / stressedMonthlyUsd) * 100 : 0;

  const cacheHeadroomPts = Math.max(0, 88 - currentCacheHitPct);
  const cacheAchievablePct = Math.min(28, cacheHeadroomPts * 0.45);
  const routingAchievablePct = 34;
  const batchAchievablePct = 18;

  const mitigations: MitigationLever[] = [
    {
      id: "caching",
      label: "Expand Prompt Prefix Caching",
      description: `Lift hit rate from ${Math.round(currentCacheHitPct)}% toward 80%+ via static prefix ordering.`,
      requiredPct: shockShareOfStressed,
      achievablePct: cacheAchievablePct,
      estimatedMonthlySavedUsd: stressedMonthlyUsd * (cacheAchievablePct / 100),
      coversShock: cacheAchievablePct >= shockShareOfStressed && positiveDelta > 0,
    },
    {
      id: "routing",
      label: "Utility-Tier Model Routing",
      description:
        "Shift triage, extraction, and classification off flagship SKUs to nano/flash tiers.",
      requiredPct: shockShareOfStressed,
      achievablePct: routingAchievablePct,
      estimatedMonthlySavedUsd: stressedMonthlyUsd * (routingAchievablePct / 100),
      coversShock: routingAchievablePct >= shockShareOfStressed && positiveDelta > 0,
    },
    {
      id: "batch",
      label: "Async Batch API Offload",
      description:
        "Route non-interactive evals, backfills, and enrichment to 50%-discounted batch queues.",
      requiredPct: shockShareOfStressed,
      achievablePct: batchAchievablePct,
      estimatedMonthlySavedUsd: stressedMonthlyUsd * (batchAchievablePct / 100),
      coversShock: batchAchievablePct >= shockShareOfStressed && positiveDelta > 0,
    },
  ];

  // Realistic combined mitigation ceiling (compounding, capped at 55% of stressed spend).
  const combinedFactor =
    1 -
    (1 - cacheAchievablePct / 100) *
      (1 - routingAchievablePct / 100) *
      (1 - batchAchievablePct / 100);
  const recommendedMitigationMonthlyUsd = stressedMonthlyUsd * Math.min(0.55, combinedFactor);

  return {
    baselineMonthlyUsd,
    baselineAnnualUsd,
    stressedMonthlyUsd,
    stressedAnnualUsd,
    deltaMonthlyUsd,
    deltaAnnualUsd,
    deltaPct,
    budgetCapUsd,
    baselineHeadroomUsd,
    stressedOverrunUsd,
    totalFirstYearExposureUsd,
    effectiveMultiplier,
    riskTier,
    scenarios,
    mitigations,
    recommendedMitigationMonthlyUsd,
  };
}

/** Compact URL encoding for shareable `?shock=` state. */
export function encodeShockParams(input: PriceShockInput): string {
  const values = [
    Math.round(input.monthlySpendUsd),
    Math.round(input.monthlyBudgetUsd),
    Math.round(input.vendorPriceHikePct),
    Math.round(input.fxShiftPct),
    Math.round(input.trafficSurgePct),
    Math.round(input.deprecationDeltaPct),
    Math.round(input.migrationCostUsd),
    Math.round(input.currentCacheHitPct),
  ];
  return values.join(",");
}

export function decodeShockParams(raw: string | undefined): Partial<PriceShockInput> | null {
  if (!raw) return null;
  const parts = raw.split(",").map((p) => Number(p.trim()));
  if (parts.length !== 8 || parts.some((n) => !Number.isFinite(n))) return null;
  return {
    monthlySpendUsd: Math.max(0, parts[0]),
    monthlyBudgetUsd: Math.max(0, parts[1]),
    vendorPriceHikePct: clamp(parts[2], 0, 150),
    fxShiftPct: clamp(parts[3], -20, 50),
    trafficSurgePct: clamp(parts[4], -30, 200),
    deprecationDeltaPct: clamp(parts[5], 0, 100),
    migrationCostUsd: Math.max(0, parts[6]),
    currentCacheHitPct: clamp(parts[7], 0, 95),
  };
}
