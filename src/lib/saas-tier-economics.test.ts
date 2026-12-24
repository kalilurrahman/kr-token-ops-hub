import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_SAAS_TIERS, calculateSaasTierEconomics } from "./saas-tier-economics";

test("calculateSaasTierEconomics models heavy-tail power users, metered top-ups, and blended margin", () => {
  const result = calculateSaasTierEconomics({
    tiers: DEFAULT_SAAS_TIERS,
    inputPricePerMtok: 2.5,
    outputPricePerMtok: 10.0,
    cachedInputPricePerMtok: 0.25,
    outputSharePct: 20,
    cacheHitRatePct: 60,
    creditPackPricePerMtokUsd: 8.0,
    infraCogsPerSeatUsd: 1.2,
    enterpriseDiscountPct: 0,
  });

  assert.equal(result.tiers.length, 4);
  assert.ok(result.totalRevenueUsd > 0);
  assert.ok(
    result.totalTopUpRevenueUsd > 0,
    "Metered top-up tiers should generate overage revenue",
  );
  assert.ok(result.blendedGrossMarginPct > 50);

  // Free tier has zero subscription revenue and negative gross profit
  const freeTier = result.tiers.find((t) => t.id === "free");
  assert.ok(freeTier);
  assert.equal(freeTier.subscriptionRevenueUsd, 0);
  assert.ok(freeTier.grossProfitUsd < 0);
});

test("hard-cap policy caps power-user token burn below soft-throttle and metered-topup", () => {
  const baseTier = {
    id: "pro",
    name: "Pro",
    seats: 100,
    seatPriceMonthlyUsd: 29,
    includedMtokPerSeat: 1.0,
    medianUsageMtok: 0.8,
    powerUserPct: 10,
    powerUserMultiplier: 8,
  };

  const common = {
    inputPricePerMtok: 3.0,
    outputPricePerMtok: 15.0,
    cachedInputPricePerMtok: 0.3,
    outputSharePct: 25,
    cacheHitRatePct: 50,
    creditPackPricePerMtokUsd: 10.0,
    infraCogsPerSeatUsd: 1.0,
  };

  const hardCap = calculateSaasTierEconomics({
    ...common,
    tiers: [{ ...baseTier, overagePolicy: "hard-cap" }],
  });
  const softThrottle = calculateSaasTierEconomics({
    ...common,
    tiers: [{ ...baseTier, overagePolicy: "soft-throttle" }],
  });
  const metered = calculateSaasTierEconomics({
    ...common,
    tiers: [{ ...baseTier, overagePolicy: "metered-topup" }],
  });

  assert.ok(hardCap.totalAiCogsUsd < softThrottle.totalAiCogsUsd);
  assert.ok(softThrottle.totalAiCogsUsd < metered.totalAiCogsUsd);
  assert.equal(hardCap.totalTopUpRevenueUsd, 0);
  assert.ok(metered.totalTopUpRevenueUsd > 0);
});
