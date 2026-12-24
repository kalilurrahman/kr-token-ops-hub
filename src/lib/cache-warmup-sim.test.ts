import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_CACHE_WARMUP_INPUT, simulateCacheWarmup } from "./cache-warmup-sim";

test("simulateCacheWarmup compares uncached, 5m, 1h, and keep-alive strategies accurately", () => {
  const res = simulateCacheWarmup(DEFAULT_CACHE_WARMUP_INPUT);

  assert.equal(res.strategies.length, 4);
  const uncached = res.strategies.find((s) => s.id === "uncached")!;
  assert.ok(res.winner.monthlyTotalUsd < uncached.monthlyTotalUsd);
  assert.ok(res.winner.savingsVsUncachedPct > 50);
});

test("very sparse off-peak traffic makes 1-hr TTL or keep-alive beat naive 5m TTL", () => {
  const res = simulateCacheWarmup({
    ...DEFAULT_CACHE_WARMUP_INPUT,
    peakRequestsPerHour: 15,
    offPeakRequestsPerHour: 6,
    cacheShards: 1,
  });

  assert.ok(res.winner.id !== "uncached");
  assert.ok(res.monthlySavingsOverNaive5mUsd >= 0);
});
