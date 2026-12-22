import assert from "node:assert/strict";
import test from "node:test";
import { buildTwelveMonthForecast, evaluateAnomalyAlerts } from "./spend-forecast";

test("buildTwelveMonthForecast compounds growth and ramps caching/routing savings", () => {
  const forecast = buildTwelveMonthForecast({
    baselineMonthlyUsd: 50_000,
    monthlyGrowthPct: 5,
    cacheSavingsPct: 20,
    routingSavingsPct: 25,
    monthlyBudgetUsd: 55_000,
  });

  assert.equal(forecast.points.length, 12);
  assert.ok(forecast.annualBaselineUsd > 600_000);
  assert.ok(forecast.annualOptimizedUsd < forecast.annualBaselineUsd);
  assert.ok(forecast.annualSavingsUsd > 150_000);
  assert.ok(forecast.baselineOverBudgetMonths > forecast.optimizedOverBudgetMonths);
});

test("evaluateAnomalyAlerts flags spend spikes, cache drops, and cliff breaches accurately", () => {
  const alerts = evaluateAnomalyAlerts({
    monthlySpendUsd: 95_000,
    monthlyBudgetUsd: 75_000,
    spikeThresholdPct: 15,
    cacheHitRatePct: 38,
    minCacheHitFloorPct: 60,
    longContextBreachCount: 12,
    maxContextBreaches: 5,
  });

  assert.equal(alerts.length, 3);
  assert.equal(alerts[0].triggered, true);
  assert.equal(alerts[1].triggered, true);
  assert.equal(alerts[2].triggered, true);

  const healthy = evaluateAnomalyAlerts({
    monthlySpendUsd: 70_000,
    monthlyBudgetUsd: 75_000,
    spikeThresholdPct: 15,
    cacheHitRatePct: 78,
    minCacheHitFloorPct: 60,
    longContextBreachCount: 1,
    maxContextBreaches: 5,
  });
  assert.equal(
    healthy.every((a) => !a.triggered),
    true,
  );
});
