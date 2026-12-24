import assert from "node:assert/strict";
import test from "node:test";
import { createLiveTokenTick, summarizeLiveStreamWindow } from "./live-token-stream";

test("createLiveTokenTick triggers fallback routing during retry storms above breaker threshold", () => {
  const events = Array.from({ length: 12 }, (_, idx) =>
    createLiveTokenTick({
      seq: idx + 1,
      profile: "retry-storm",
      breakerThresholdUsdPerMin: 0.4,
      autoFallbackEnabled: true,
      timestampMs: 1_700_000_000_000 + idx * 1000,
    }),
  );

  const summary = summarizeLiveStreamWindow(events, 12);
  assert.equal(summary.eventCount, 12);
  assert.ok(summary.breakerTrips > 0);
  assert.equal(summary.fallbackCount, summary.breakerTrips);
  assert.ok(summary.windowSavedUsd > 0);
  assert.ok(summary.tokensPerSec > 0);
});

test("createLiveTokenTick throttles requests when auto-fallback is disabled", () => {
  const events = Array.from({ length: 10 }, (_, idx) =>
    createLiveTokenTick({
      seq: idx + 50,
      profile: "retry-storm",
      breakerThresholdUsdPerMin: 0.3,
      autoFallbackEnabled: false,
      timestampMs: 1_700_000_000_000 + idx * 1000,
    }),
  );
  const throttled = events.filter((e) => e.status === "breaker-tripped");
  assert.ok(throttled.length > 0);
  assert.equal(events.filter((e) => e.status === "fallback").length, 0);
});
