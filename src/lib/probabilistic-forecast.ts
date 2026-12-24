/**
 * Browser-safe 12-Month Probabilistic AI Budget Forecaster (P10 / P50 / P90 bands).
 * Models compounding traffic growth, volatility spread, provider token deflation/inflation,
 * and phased TokenOps optimization ramps against a monthly budget ceiling.
 */

export interface ProbabilisticForecastInput {
  startingMonthlySpendUsd: number;
  monthlyBudgetUsd: number;
  monthlyTrafficGrowthPct: number;
  /** Annualized token price deflation (-) or inflation (+), e.g. -20% means prices drop 20%/yr. */
  annualPriceDriftPct: number;
  /** Demand uncertainty spread around median P50 (5–45%). */
  volatilityBandPct: number;
  /** Total target optimization savings from caching/routing/batch once ramped (0–70%). */
  targetOptimizationPct: number;
  /** Months to reach full optimization rollout (1–12). */
  rampMonths: number;
}

export interface ProbabilisticForecastPoint {
  monthIndex: number;
  label: string;
  p10Usd: number;
  p50Usd: number;
  p90Usd: number;
  unoptimizedP50Usd: number;
  budgetUsd: number;
  bandBaseUsd: number;
  bandSpreadUsd: number;
}

export interface ProbabilisticForecastResult {
  points: ProbabilisticForecastPoint[];
  annualUnoptimizedP50Usd: number;
  annualP10Usd: number;
  annualP50Usd: number;
  annualP90Usd: number;
  annualSavingsVsUnoptimizedUsd: number;
  p50BreachMonth: string | null;
  p90BreachMonth: string | null;
}

const FORECAST_MONTHS = [
  "M1",
  "M2",
  "M3",
  "M4",
  "M5",
  "M6",
  "M7",
  "M8",
  "M9",
  "M10",
  "M11",
  "M12",
] as const;

export function buildProbabilisticForecast(
  input: ProbabilisticForecastInput,
): ProbabilisticForecastResult {
  const start = Math.max(
    0,
    Number.isFinite(input.startingMonthlySpendUsd) ? input.startingMonthlySpendUsd : 0,
  );
  const budget = Math.max(0, Number.isFinite(input.monthlyBudgetUsd) ? input.monthlyBudgetUsd : 0);
  const growth = Math.min(0.35, Math.max(-0.2, (input.monthlyTrafficGrowthPct || 0) / 100));
  const annualDrift = Math.min(0.6, Math.max(-0.6, (input.annualPriceDriftPct || 0) / 100));
  const monthlyPriceFactor = Math.pow(1 + annualDrift, 1 / 12);
  const vol = Math.min(0.5, Math.max(0.05, (input.volatilityBandPct || 18) / 100));
  const maxOpt = Math.min(0.75, Math.max(0, (input.targetOptimizationPct || 0) / 100));
  const rampLen = Math.max(1, Math.min(12, Math.round(input.rampMonths || 4)));

  let annualUnoptimizedP50Usd = 0;
  let annualP10Usd = 0;
  let annualP50Usd = 0;
  let annualP90Usd = 0;
  let p50BreachMonth: string | null = null;
  let p90BreachMonth: string | null = null;

  const points: ProbabilisticForecastPoint[] = FORECAST_MONTHS.map((label, idx) => {
    const monthIndex = idx + 1;
    const unoptimizedP50Usd = start * Math.pow(1 + growth, idx) * Math.pow(monthlyPriceFactor, idx);
    const ramp = Math.min(1, monthIndex / rampLen);
    const p50Usd = unoptimizedP50Usd * (1 - maxOpt * ramp);

    // Uncertainty widens with square root of horizon (classic random-walk scaling)
    const horizonSpread = vol * Math.sqrt(monthIndex / 6);
    const p10Usd = Math.max(0, p50Usd * Math.max(0.45, 1 - horizonSpread));
    const p90Usd = p50Usd * (1 + horizonSpread);

    annualUnoptimizedP50Usd += unoptimizedP50Usd;
    annualP10Usd += p10Usd;
    annualP50Usd += p50Usd;
    annualP90Usd += p90Usd;

    if (budget > 0 && p50BreachMonth === null && p50Usd > budget) {
      p50BreachMonth = label;
    }
    if (budget > 0 && p90BreachMonth === null && p90Usd > budget) {
      p90BreachMonth = label;
    }

    const p10Rounded = Math.round(p10Usd);
    const p90Rounded = Math.round(p90Usd);

    return {
      monthIndex,
      label,
      p10Usd: p10Rounded,
      p50Usd: Math.round(p50Usd),
      p90Usd: p90Rounded,
      unoptimizedP50Usd: Math.round(unoptimizedP50Usd),
      budgetUsd: Math.round(budget),
      bandBaseUsd: p10Rounded,
      bandSpreadUsd: Math.max(0, p90Rounded - p10Rounded),
    };
  });

  return {
    points,
    annualUnoptimizedP50Usd: Math.round(annualUnoptimizedP50Usd),
    annualP10Usd: Math.round(annualP10Usd),
    annualP50Usd: Math.round(annualP50Usd),
    annualP90Usd: Math.round(annualP90Usd),
    annualSavingsVsUnoptimizedUsd: Math.round(annualUnoptimizedP50Usd - annualP50Usd),
    p50BreachMonth,
    p90BreachMonth,
  };
}
