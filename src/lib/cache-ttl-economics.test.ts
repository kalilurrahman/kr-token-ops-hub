import assert from "node:assert/strict";
import test from "node:test";
import { calculateCacheTtlCurves, fixedWindowMissRate } from "./cache-ttl-economics";

test("fixedWindowMissRate decreases monotonically with higher request frequency", () => {
  assert.ok(fixedWindowMissRate(1, 1) > fixedWindowMissRate(12, 1));
  assert.equal(fixedWindowMissRate(1, 1), 0.5);
  assert.equal(fixedWindowMissRate(0, 1), 1);
});

test("calculateCacheTtlCurves models Anthropic-style 1.25x / 2x write surcharges and break-even points", () => {
  const analysis = calculateCacheTtlCurves({
    baseInputPerMtok: 3,
    cachedReadPerMtok: 0.3,
    cacheWriteShortPerMtok: 3.75,
    cacheWriteLongPerMtok: 6,
    prefixTokens: 25_000,
    enterpriseDiscountPct: 0,
  });

  const low = analysis.points.find((p) => p.requestsPerHour === 0.25)!;
  const mid = analysis.points.find((p) => p.requestsPerHour === 2)!;
  const high = analysis.points.find((p) => p.requestsPerHour === 60)!;

  assert.equal(low.recommended, "No cache");
  assert.equal(mid.recommended, "1-hr TTL");
  assert.ok(high.longTtlPerMtok < high.shortTtlPerMtok);
  assert.ok(high.shortTtlPerMtok < high.noCachePerMtok);

  assert.ok(analysis.shortVsUncachedBreakEvenRph !== null);
  assert.ok(Math.abs(analysis.shortVsUncachedBreakEvenRph - 3.3333) < 0.01);
  assert.ok(analysis.longVsUncachedBreakEvenRph !== null);
  assert.ok(analysis.longVsUncachedBreakEvenRph < analysis.shortVsUncachedBreakEvenRph);
});

test("enterpriseDiscountPct scales all effective rates proportionally", () => {
  const full = calculateCacheTtlCurves({
    baseInputPerMtok: 5,
    cachedReadPerMtok: 0.5,
    cacheWriteShortPerMtok: 6.25,
    cacheWriteLongPerMtok: 10,
    prefixTokens: 10_000,
    enterpriseDiscountPct: 0,
  });
  const discounted = calculateCacheTtlCurves({
    baseInputPerMtok: 5,
    cachedReadPerMtok: 0.5,
    cacheWriteShortPerMtok: 6.25,
    cacheWriteLongPerMtok: 10,
    prefixTokens: 10_000,
    enterpriseDiscountPct: 20,
  });
  assert.ok(
    Math.abs(discounted.points[0].noCachePerMtok - full.points[0].noCachePerMtok * 0.8) < 1e-9,
  );
  assert.ok(
    Math.abs(discounted.points[4].longTtlMonthlyUsd - full.points[4].longTtlMonthlyUsd * 0.8) <
      1e-9,
  );
});
