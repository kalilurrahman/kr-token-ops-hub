import assert from "node:assert/strict";
import test from "node:test";
import { estimateGreenOpsEmissions } from "./greenops-emissions";

test("estimateGreenOpsEmissions scales with grid carbon intensity and rewards caching/tiering", () => {
  const hydro = estimateGreenOpsEmissions({
    monthlyTokens: 500_000_000,
    outputSharePct: 25,
    region: "eu-nordics",
    modelTier: "frontier",
    cacheHitRatePct: 40,
    batchSharePct: 20,
  });
  const coal = estimateGreenOpsEmissions({
    monthlyTokens: 500_000_000,
    outputSharePct: 25,
    region: "ap-south-coal",
    modelTier: "frontier",
    cacheHitRatePct: 40,
    batchSharePct: 20,
  });

  assert.ok(coal.kgCo2ePerMonth > hydro.kgCo2ePerMonth * 10);
  assert.ok(hydro.optimizedKgCo2e < hydro.kgCo2ePerMonth);
  assert.ok(hydro.potentialReductionPct > 50);
  assert.equal(hydro.regionComparison.length, 5);
});

test("estimateGreenOpsEmissions returns zero for zero tokens", () => {
  const zero = estimateGreenOpsEmissions({
    monthlyTokens: 0,
    outputSharePct: 25,
    region: "us-west-hydro",
    modelTier: "balanced",
    cacheHitRatePct: 50,
    batchSharePct: 10,
  });
  assert.equal(zero.kwhPerMonth, 0);
  assert.equal(zero.kgCo2ePerMonth, 0);
  assert.equal(zero.potentialReductionPct, 0);
});
