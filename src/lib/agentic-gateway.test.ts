import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_AGENTIC_GATEWAY_INPUT, simulateAgenticGateway } from "./agentic-gateway";

test("simulateAgenticGateway calculates multi-tenant circuit breaker trips and fallback savings", () => {
  const result = simulateAgenticGateway({
    ...DEFAULT_AGENTIC_GATEWAY_INPUT,
    avgRequestsPerMinutePerTenant: 250,
    circuitBreakerThresholdUsdPerMinute: 0.1,
  });

  assert.equal(result.tenants.length, DEFAULT_AGENTIC_GATEWAY_INPUT.tenantsCount);
  assert.ok(result.totalMonthlySpendUsd > result.optimizedMonthlySpendUsd);
  assert.ok(result.monthlySavingsUsd > 0);
  assert.ok(result.savingsPct > 0 && result.savingsPct < 90);
  assert.ok(result.trippedBreakerCount > 0);
  assert.ok(result.fallbackActiveCount <= result.trippedBreakerCount);
});

test("simulateAgenticGateway without auto-fallback handles throttling correctly", () => {
  const result = simulateAgenticGateway({
    ...DEFAULT_AGENTIC_GATEWAY_INPUT,
    avgRequestsPerMinutePerTenant: 250,
    circuitBreakerThresholdUsdPerMinute: 0.1,
    autoFallbackEnabled: false,
  });

  assert.equal(
    result.tenants.filter((t) => t.status === "throttled").length,
    result.trippedBreakerCount,
  );
  assert.ok(result.monthlySavingsUsd > 0);
});
