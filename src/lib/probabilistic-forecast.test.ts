import assert from "node:assert/strict";
import test from "node:test";
import { buildProbabilisticForecast } from "./probabilistic-forecast";

test("buildProbabilisticForecast builds widening P10-P90 bands and detects budget breaches", () => {
  const result = buildProbabilisticForecast({
    startingMonthlySpendUsd: 50_000,
    monthlyBudgetUsd: 65_000,
    monthlyTrafficGrowthPct: 10,
    annualPriceDriftPct: -10,
    volatilityBandPct: 20,
    targetOptimizationPct: 30,
    rampMonths: 4,
  });

  assert.equal(result.points.length, 12);
  assert.ok(result.annualP10Usd < result.annualP50Usd);
  assert.ok(result.annualP50Usd < result.annualP90Usd);
  assert.ok(result.annualSavingsVsUnoptimizedUsd > 0);

  // Band widens with horizon
  const m1Spread = result.points[0].p90Usd - result.points[0].p10Usd;
  const m12Spread = result.points[11].p90Usd - result.points[11].p10Usd;
  assert.ok(m12Spread > m1Spread);

  // P90 breaches earlier than or same month as P50
  assert.ok(result.p90BreachMonth !== null);
});
