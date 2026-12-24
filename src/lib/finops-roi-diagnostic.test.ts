import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_FINOPS_DIAGNOSTIC_INPUT, runFinOpsDiagnostic } from "./finops-roi-diagnostic";

test("runFinOpsDiagnostic calculates conservative monthly & annual savings with overlap haircut", () => {
  const result = runFinOpsDiagnostic(DEFAULT_FINOPS_DIAGNOSTIC_INPUT);
  assert.equal(result.baselineMonthlySpendUsd, 35_000);
  assert.ok(result.conservativeMonthlySavingsUsd > 0);
  assert.equal(result.conservativeAnnualSavingsUsd, result.conservativeMonthlySavingsUsd * 12);
  assert.ok(result.savingsPct > 15 && result.savingsPct <= 72);
  assert.equal(result.topActions.length, 3);
  assert.ok(result.topActions[0].impactUsdPerMonth >= result.topActions[1].impactUsdPerMonth);
});

test("runFinOpsDiagnostic yields lower leakage for already well-tuned FinOps setups", () => {
  const unoptimized = runFinOpsDiagnostic(DEFAULT_FINOPS_DIAGNOSTIC_INPUT);
  const tuned = runFinOpsDiagnostic({
    monthlyAiSpendUsd: 35_000,
    workload: "rag-support",
    currentCacheHitPct: 75,
    cheapTierSharePct: 65,
    hasCircuitBreakers: true,
  });

  assert.ok(tuned.conservativeMonthlySavingsUsd < unoptimized.conservativeMonthlySavingsUsd);
  assert.equal(tuned.postureLabel, "FinOps Tuned");
});
