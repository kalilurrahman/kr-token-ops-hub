import assert from "node:assert/strict";
import test from "node:test";
import { hostedModelOptions } from "@/tokenops/data";
import {
  calculateEdpBurndown,
  calculateModelMigrationDiff,
  calculatePtuBreakEven,
} from "./migration-edp-economics";

test("calculateModelMigrationDiff derives live rates from pricing.json and computes savings & payback", () => {
  const expensive =
    hostedModelOptions.find((m) => (m.inputPrice ?? 0) >= 2) ?? hostedModelOptions[0];
  const cheaper =
    hostedModelOptions.reduce((best, cur) =>
      (cur.inputPrice ?? Infinity) < (best.inputPrice ?? Infinity) ? cur : best,
    ) ?? hostedModelOptions[1];

  const diff = calculateModelMigrationDiff({
    sourceModelId: expensive.id,
    targetModelId: cheaper.id,
    monthlyRequests: 1_000_000,
    avgInputTokens: 2_000,
    avgOutputTokens: 500,
    cacheHitRatePct: 50,
    longContextSharePct: 0,
    thinkingTokenMultiplier: 1,
    batchSharePct: 20,
    enterpriseDiscountPct: 10,
    migrationOneTimeCostUsd: 10_000,
  });

  assert.equal(diff.source.model.id, expensive.id);
  assert.equal(diff.target.model.id, cheaper.id);
  assert.ok(diff.monthlyDeltaUsd > 0, "Expected positive monthly savings moving to cheaper model");
  assert.ok(diff.savingsPct > 0 && diff.savingsPct < 100);
  assert.ok(diff.paybackMonths !== null && diff.paybackMonths > 0);
});

test("calculateEdpBurndown flags under-burn forfeiture risk and computes required catch-up burn", () => {
  const result = calculateEdpBurndown({
    annualCommitUsd: 600_000,
    monthsElapsed: 6,
    actualSpendToDateUsd: 180_000,
    projectedMonthlyBurnUsd: 35_000,
    rolloverAllowedPct: 10,
  });

  assert.equal(result.linearTargetToDateUsd, 300_000);
  assert.equal(result.paceVarianceUsd, -120_000);
  assert.equal(result.projectedYearEndUsd, 390_000);
  assert.equal(result.projectedShortfallUsd, 210_000);
  // $60k protected by 10% rollover -> $150k forfeited at risk
  assert.equal(result.forfeitedAtRiskUsd, 150_000);
  assert.equal(result.requiredMonthlyBurnUsd, 70_000);
  assert.equal(result.status, "Under-burn risk");
});

test("calculatePtuBreakEven compares reserved utilization against PAYG cleanly", () => {
  const reserveWins = calculatePtuBreakEven({
    reservedMonthlyCostUsd: 40_000,
    paygAtFullCapacityUsd: 80_000,
    currentUtilizationPct: 75,
    burstSpilloverPct: 5,
  });
  assert.equal(reserveWins.breakEvenUtilizationPct, 50);
  assert.equal(reserveWins.monthlyNetSavingsUsd, 20_000);
  assert.equal(reserveWins.recommendation, "Reserve PTU / GSU");

  const paygWins = calculatePtuBreakEven({
    reservedMonthlyCostUsd: 40_000,
    paygAtFullCapacityUsd: 80_000,
    currentUtilizationPct: 30,
    burstSpilloverPct: 0,
  });
  assert.equal(paygWins.monthlyNetSavingsUsd, -16_000);
  assert.equal(paygWins.recommendation, "Stay PAYG + Cache");
});
