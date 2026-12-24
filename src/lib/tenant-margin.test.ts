import assert from "node:assert/strict";
import test from "node:test";
import { SAMPLE_TENANT_PORTFOLIO, evaluateTenantMarginPortfolio } from "./tenant-margin";

test("evaluateTenantMarginPortfolio flags underwater noisy neighbors and sorts worst margin first", () => {
  const result = evaluateTenantMarginPortfolio(SAMPLE_TENANT_PORTFOLIO, 70);

  assert.equal(result.tenants.length, SAMPLE_TENANT_PORTFOLIO.length);
  assert.ok(result.underwaterCount >= 2);
  assert.ok(
    result.tenants[0].grossMarginPct <= result.tenants[result.tenants.length - 1].grossMarginPct,
  );
  assert.ok(result.totalRecoverableSurchargeUsd > 0);
  assert.ok(result.noisyNeighborCostSharePct > 0 && result.noisyNeighborCostSharePct <= 100);
});

test("evaluateTenantMarginPortfolio computes exact margin and zero surcharge for healthy tenants", () => {
  const result = evaluateTenantMarginPortfolio(
    [
      {
        id: "t1",
        name: "Healthy Co",
        tier: "Enterprise",
        monthlyMrrUsd: 10_000,
        activeSeats: 100,
        monthlyAiCostUsd: 2_000,
        monthlyTokensMillions: 500,
        cacheHitRatePct: 80,
      },
    ],
    70,
  );

  assert.equal(result.blendedGrossMarginPct, 80);
  assert.equal(result.healthyCount, 1);
  assert.equal(result.underwaterCount, 0);
  assert.equal(result.tenants[0].suggestedMonthlySurchargeUsd, 0);
  assert.equal(result.tenants[0].aiCostPerSeatUsd, 20);
});
