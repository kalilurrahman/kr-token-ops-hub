import assert from "node:assert/strict";
import test from "node:test";
import {
  decodeShockParams,
  encodeShockParams,
  simulatePriceShock,
} from "./price-shock-simulator.ts";

test("simulatePriceShock returns baseline unchanged when all shocks are zero", () => {
  const res = simulatePriceShock({
    monthlySpendUsd: 20_000,
    monthlyBudgetUsd: 25_000,
    vendorPriceHikePct: 0,
    fxShiftPct: 0,
    trafficSurgePct: 0,
    deprecationDeltaPct: 0,
    migrationCostUsd: 0,
    currentCacheHitPct: 50,
  });

  assert.equal(res.stressedMonthlyUsd, 20_000);
  assert.equal(res.deltaMonthlyUsd, 0);
  assert.equal(res.stressedOverrunUsd, 0);
  assert.equal(res.baselineHeadroomUsd, 5_000);
  assert.equal(res.riskTier, "Contained");
  assert.equal(res.scenarios.length, 5);
});

test("simulatePriceShock compounds price hike, FX, deprecation, and traffic surge", () => {
  const res = simulatePriceShock({
    monthlySpendUsd: 10_000,
    monthlyBudgetUsd: 12_000,
    vendorPriceHikePct: 20,
    fxShiftPct: 10,
    trafficSurgePct: 25,
    deprecationDeltaPct: 10,
    migrationCostUsd: 15_000,
    currentCacheHitPct: 30,
  });

  const expectedMult = 1.2 * 1.1 * 1.1 * 1.25;
  assert.ok(Math.abs(res.effectiveMultiplier - expectedMult) < 1e-9);
  assert.ok(Math.abs(res.stressedMonthlyUsd - 10_000 * expectedMult) < 1e-6);
  assert.ok(res.stressedOverrunUsd > 0);
  assert.equal(res.riskTier, "Critical");
  assert.ok(Math.abs(res.totalFirstYearExposureUsd - (res.deltaAnnualUsd + 15_000)) < 1e-6);
  assert.equal(res.mitigations.length, 3);
  assert.ok(res.recommendedMitigationMonthlyUsd > 0);
});

test("encodeShockParams and decodeShockParams round-trip accurately", () => {
  const input = {
    monthlySpendUsd: 42_000,
    monthlyBudgetUsd: 45_000,
    vendorPriceHikePct: 18,
    fxShiftPct: 6,
    trafficSurgePct: 22,
    deprecationDeltaPct: 10,
    migrationCostUsd: 12_000,
    currentCacheHitPct: 60,
  };
  const encoded = encodeShockParams(input);
  const decoded = decodeShockParams(encoded);
  assert.deepEqual(decoded, input);
  assert.equal(decodeShockParams("invalid"), null);
});
