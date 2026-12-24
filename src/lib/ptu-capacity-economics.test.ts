import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { calculatePtuCapacityPlan } from "./ptu-capacity-economics";

describe("ptu-capacity-economics", () => {
  it("computes 24-hour diurnal profile and positive hybrid savings for steady high-volume demand", () => {
    const result = calculatePtuCapacityPlan({
      providerId: "openai-azure-ptu",
      peakTpm: 300_000,
      outputSharePct: 25,
      paygoInputPerMtok: 2.0,
      paygoOutputPerMtok: 10.0,
      committedUnits: 65,
      monthlyUsdPerUnit: 260,
      tpmPerUnit: 3_000,
      diurnalPattern: "global-24x7",
      weekendTrafficPct: 75,
      allowPaygoSpillover: true,
    });

    assert.equal(result.hourlyProfile.length, 24);
    assert.equal(result.ptuCeilingTpm, 195_000);
    assert.ok(result.effectiveUtilizationPct > 80);
    assert.ok(result.breakEvenUtilizationPct > 0 && result.breakEvenUtilizationPct < 100);
    assert.ok(result.hybridTotalMonthlyUsd < result.paygoOnlyMonthlyUsd);
    assert.ok(result.netMonthlySavingsVsPaygoUsd > 0);
    assert.ok(result.recommendedHybridMonthlyUsd <= result.paygoOnlyMonthlyUsd);
  });

  it("flags throttle risk when spillover is disabled and demand exceeds PTU ceiling", () => {
    const result = calculatePtuCapacityPlan({
      providerId: "google-vertex-gsu",
      peakTpm: 200_000,
      outputSharePct: 20,
      paygoInputPerMtok: 1.5,
      paygoOutputPerMtok: 7.5,
      committedUnits: 20,
      monthlyUsdPerUnit: 340,
      tpmPerUnit: 4_500,
      diurnalPattern: "business-hours",
      weekendTrafficPct: 35,
      allowPaygoSpillover: false,
    });

    assert.equal(result.spilloverMonthlyUsd, 0);
    assert.ok(result.throttledHoursPerWeekday > 0);
    assert.notEqual(result.throttleRiskLevel, "none");
  });
});
