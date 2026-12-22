export interface ForecastInput {
  baselineMonthlyUsd: number;
  /** Compounding monthly volume/request growth (0–30%). */
  monthlyGrowthPct: number;
  /** Expected total savings from caching improvements (0–50%). */
  cacheSavingsPct: number;
  /** Expected total savings from model routing + batch offload (0–60%). */
  routingSavingsPct: number;
  /** Fixed monthly budget ceiling (USD). */
  monthlyBudgetUsd: number;
}

export interface ForecastPoint {
  monthIndex: number;
  label: string;
  baselineUsd: number;
  optimizedUsd: number;
  budgetUsd: number;
  monthlySavingsUsd: number;
  cumulativeSavingsUsd: number;
  overBudget: boolean;
}

export interface ForecastResult {
  points: ForecastPoint[];
  annualBaselineUsd: number;
  annualOptimizedUsd: number;
  annualSavingsUsd: number;
  baselineOverBudgetMonths: number;
  optimizedOverBudgetMonths: number;
}

const MONTH_LABELS = [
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

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.min(max, Math.max(min, v));
}

export function buildTwelveMonthForecast(input: ForecastInput): ForecastResult {
  const base = Math.max(0, input.baselineMonthlyUsd);
  const growth = clamp(input.monthlyGrowthPct, -20, 40) / 100;
  const maxCacheSave = clamp(input.cacheSavingsPct, 0, 55) / 100;
  const maxRouteSave = clamp(input.routingSavingsPct, 0, 65) / 100;
  const budget = Math.max(0, input.monthlyBudgetUsd);

  let cumulativeSavingsUsd = 0;
  let annualBaselineUsd = 0;
  let annualOptimizedUsd = 0;
  let baselineOverBudgetMonths = 0;
  let optimizedOverBudgetMonths = 0;

  const points: ForecastPoint[] = MONTH_LABELS.map((label, idx) => {
    const monthIndex = idx + 1;
    const baselineUsd = base * Math.pow(1 + growth, idx);
    // Ramp optimizations realistically across months 1–4
    const ramp = Math.min(1, monthIndex / 4);
    const combinedFactor = (1 - maxCacheSave * ramp) * (1 - maxRouteSave * ramp);
    const optimizedUsd = baselineUsd * combinedFactor;
    const monthlySavingsUsd = baselineUsd - optimizedUsd;
    cumulativeSavingsUsd += monthlySavingsUsd;
    annualBaselineUsd += baselineUsd;
    annualOptimizedUsd += optimizedUsd;
    if (baselineUsd > budget && budget > 0) baselineOverBudgetMonths += 1;
    if (optimizedUsd > budget && budget > 0) optimizedOverBudgetMonths += 1;

    return {
      monthIndex,
      label,
      baselineUsd: Math.round(baselineUsd),
      optimizedUsd: Math.round(optimizedUsd),
      budgetUsd: Math.round(budget),
      monthlySavingsUsd: Math.round(monthlySavingsUsd),
      cumulativeSavingsUsd: Math.round(cumulativeSavingsUsd),
      overBudget: optimizedUsd > budget && budget > 0,
    };
  });

  return {
    points,
    annualBaselineUsd: Math.round(annualBaselineUsd),
    annualOptimizedUsd: Math.round(annualOptimizedUsd),
    annualSavingsUsd: Math.round(annualBaselineUsd - annualOptimizedUsd),
    baselineOverBudgetMonths,
    optimizedOverBudgetMonths,
  };
}

export interface AnomalyRuleInput {
  monthlySpendUsd: number;
  monthlyBudgetUsd: number;
  spikeThresholdPct: number;
  cacheHitRatePct: number;
  minCacheHitFloorPct: number;
  longContextBreachCount: number;
  maxContextBreaches: number;
}

export interface AnomalyAlertStatus {
  id: string;
  rule: string;
  observed: string;
  threshold: string;
  triggered: boolean;
  remediationHref: string;
  remediationLabel: string;
}

export function evaluateAnomalyAlerts(input: AnomalyRuleInput): AnomalyAlertStatus[] {
  const budget = Math.max(1, input.monthlyBudgetUsd);
  const spendDeltaPct = ((Math.max(0, input.monthlySpendUsd) - budget) / budget) * 100;
  const spikeTriggered = spendDeltaPct >= input.spikeThresholdPct;
  const cacheTriggered = input.cacheHitRatePct < input.minCacheHitFloorPct;
  const cliffTriggered = input.longContextBreachCount > input.maxContextBreaches;

  return [
    {
      id: "spend-spike",
      rule: "Monthly budget variance cap",
      observed: `${spendDeltaPct >= 0 ? "+" : ""}${spendDeltaPct.toFixed(1)}% vs budget`,
      threshold: `>= +${input.spikeThresholdPct}%`,
      triggered: spikeTriggered,
      remediationHref: "/models",
      remediationLabel: "Simulate model migration diff",
    },
    {
      id: "cache-floor",
      rule: "Prompt cache hit-rate floor",
      observed: `${Math.round(input.cacheHitRatePct)}% hit rate`,
      threshold: `< ${Math.round(input.minCacheHitFloorPct)}%`,
      triggered: cacheTriggered,
      remediationHref: "/governance",
      remediationLabel: "Audit prefix in Prompt Linter",
    },
    {
      id: "context-cliff",
      rule: "Long-context cliff breaches",
      observed: `${input.longContextBreachCount} calls`,
      threshold: `> ${input.maxContextBreaches} calls`,
      triggered: cliffTriggered,
      remediationHref: "/toolkit",
      remediationLabel: "Check context-window fit",
    },
  ];
}
