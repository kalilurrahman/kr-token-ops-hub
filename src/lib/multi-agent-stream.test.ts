import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_CIRCUIT_BREAKER_RULES } from "./circuit-breaker-rules";
import { buildInitialSwarmTrace, simulateSwarmTick } from "./multi-agent-stream";

const BASE_CONFIG = {
  orgName: "Acme AI",
  modelName: "Claude Sonnet 4.6",
  inputPricePerMtok: 3,
  cachedInputPricePerMtok: 0.3,
  outputPricePerMtok: 15,
  longContextThreshold: 200_000,
  longContextInputPrice: 6,
  longContextOutputPrice: 22.5,
  enterpriseDiscountPct: 0,
  concurrentWorkflows: 12,
  faultPreset: "nominal" as const,
};

test("simulateSwarmTick stays nominal on healthy swarm and trips breaker on runaway loop", () => {
  const healthy = simulateSwarmTick(3, BASE_CONFIG, DEFAULT_CIRCUIT_BREAKER_RULES);
  assert.equal(healthy.roles.length, 4);
  assert.equal(healthy.evaluation.circuitHalted, false);
  assert.ok(healthy.unguardedCostPerMinUsd > 0);

  const runaway = simulateSwarmTick(
    6,
    { ...BASE_CONFIG, concurrentWorkflows: 36, faultPreset: "runaway-loop" },
    DEFAULT_CIRCUIT_BREAKER_RULES,
  );
  assert.ok(runaway.evaluation.trippedRules.length > 0);
  assert.ok(runaway.guardedCostPerMinUsd < runaway.unguardedCostPerMinUsd);
  assert.ok(runaway.savedUsdThisTick > 0);
});

test("buildInitialSwarmTrace generates ordered ticks with consistent labels", () => {
  const trace = buildInitialSwarmTrace(10, BASE_CONFIG, DEFAULT_CIRCUIT_BREAKER_RULES);
  assert.equal(trace.length, 10);
  assert.equal(trace[0].label, "T+1m");
  assert.equal(trace[9].label, "T+10m");
});
