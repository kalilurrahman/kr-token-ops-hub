import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_KV_CACHE_INPUT, calculateKvCacheSizing } from "./kv-cache-sizer";

test("calculateKvCacheSizing sizes weights, KV-cache, and fits check accurately", () => {
  const fp8 = calculateKvCacheSizing(DEFAULT_KV_CACHE_INPUT);
  const fp16 = calculateKvCacheSizing({ ...DEFAULT_KV_CACHE_INPUT, quantization: "fp16" });

  assert.ok(fp8.modelWeightsVramGb < fp16.modelWeightsVramGb);
  assert.ok(fp8.totalVramRequiredGb < fp16.totalVramRequiredGb);
  assert.ok(fp8.impliedUsdPerMillionTokens !== null && fp8.impliedUsdPerMillionTokens > 0);
  assert.ok(fp8.fitsInCluster);
  assert.equal(fp16.fitsInCluster, false);
});

test("calculateKvCacheSizing returns null implied token cost when throughput or utilization is zero", () => {
  const zeroUtil = calculateKvCacheSizing({ ...DEFAULT_KV_CACHE_INPUT, utilizationPct: 0 });
  const zeroTps = calculateKvCacheSizing({ ...DEFAULT_KV_CACHE_INPUT, expectedTokPerSecPerGpu: 0 });

  assert.equal(zeroUtil.impliedUsdPerMillionTokens, null);
  assert.equal(zeroTps.impliedUsdPerMillionTokens, null);
});
