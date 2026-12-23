import assert from "node:assert/strict";
import test from "node:test";
import { calculateGpuApiBreakEven } from "./gpu-tco-economics";

test("calculateGpuApiBreakEven identifies break-even token volume and utilization curve", () => {
  const res = calculateGpuApiBreakEven({
    gpusPerReplica: 4,
    replicas: 1,
    gpuHourlyRateUsd: 2.85,
    sustainedUtilizationPct: 60,
    throughputTokPerSecPerGpu: 95,
    monthlyOpsOverheadUsd: 4000,
    monthlyTokenVolumeMillions: 500,
    inputSharePct: 80,
    hostedInputUsdPerMtok: 2.5,
    hostedOutputUsdPerMtok: 12.5,
    enterpriseDiscountPct: 0,
  });

  // 4 GPUs * $2.85 * 730 = $8,322 compute + $4,000 ops = $12,322
  assert.equal(Math.round(res.monthlyGpuComputeUsd), 8322);
  assert.equal(Math.round(res.totalMonthlySelfHostedUsd), 12322);
  // Hosted blended = 0.8*2.5 + 0.2*12.5 = $4.50 / Mtok => 500M = $2,250
  assert.ok(Math.abs(res.hostedBlendedPerMtokUsd - 4.5) < 0.001);
  // At 500M/mo, hosted ($2,250) beats fixed cluster ($12,322)
  assert.equal(res.verdict, "hosted-wins");
  assert.ok(res.breakEvenMillionTokensPerMonth !== null);
  assert.ok(Math.abs(res.breakEvenMillionTokensPerMonth - 12322 / 4.5) < 1);
  assert.equal(res.utilizationCurve.length, 5);
  assert.ok(
    res.utilizationCurve[4].selfHostedPerMtokUsd < res.utilizationCurve[0].selfHostedPerMtokUsd,
    "Higher GPU utilization reduces self-hosted $/Mtok",
  );
});

test("calculateGpuApiBreakEven detects self-hosted win above break-even volume within capacity", () => {
  const res = calculateGpuApiBreakEven({
    gpusPerReplica: 2,
    replicas: 1,
    gpuHourlyRateUsd: 3.75,
    sustainedUtilizationPct: 75,
    throughputTokPerSecPerGpu: 125,
    monthlyOpsOverheadUsd: 2500,
    monthlyTokenVolumeMillions: 450,
    inputSharePct: 60,
    hostedInputUsdPerMtok: 12.0,
    hostedOutputUsdPerMtok: 48.0,
    enterpriseDiscountPct: 10,
  });

  assert.equal(res.overCapacity, false);
  assert.equal(res.verdict, "self-hosted-wins");
  assert.ok(res.monthlySavingsUsd > 0);
});
