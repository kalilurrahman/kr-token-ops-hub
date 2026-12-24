import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_CLOUD_CHANNELS, optimizeCloudCommitPortfolio } from "./cloud-commit-optimizer";

test("optimizeCloudCommitPortfolio quantifies discounts, burndown credit, and P10 breakage risk", () => {
  const result = optimizeCloudCommitPortfolio({
    monthlyAiSpendUsd: 100_000,
    demandVolatilityPct: 25,
    commitCoveragePct: 75,
    channels: DEFAULT_CLOUD_CHANNELS,
  });

  assert.equal(result.monthlyBaselineDirectUsd, 100_000);
  assert.equal(result.channels.length, 4);
  assert.ok(result.effectiveMonthlyNetCostUsd < 100_000);
  assert.ok(result.monthlyTotalSavingsUsd > 0);
  assert.ok(result.annualBurndownRetiringUsd > 0);
  assert.equal(result.annualTotalSavingsUsd, result.monthlyTotalSavingsUsd * 12);

  // Sum of recommended allocation should be close to 100%
  const recSum = Object.values(result.recommendedAllocation).reduce((a, b) => a + b, 0);
  assert.ok(recSum >= 98 && recSum <= 102);
});

test("higher demand volatility increases P10 breakage risk when commit coverage is fixed", () => {
  const lowVol = optimizeCloudCommitPortfolio({
    monthlyAiSpendUsd: 80_000,
    demandVolatilityPct: 10,
    commitCoveragePct: 90,
    channels: DEFAULT_CLOUD_CHANNELS,
  });
  const highVol = optimizeCloudCommitPortfolio({
    monthlyAiSpendUsd: 80_000,
    demandVolatilityPct: 40,
    commitCoveragePct: 90,
    channels: DEFAULT_CLOUD_CHANNELS,
  });

  assert.ok(highVol.monthlyBreakageRiskP10Usd > lowVol.monthlyBreakageRiskP10Usd);
});
