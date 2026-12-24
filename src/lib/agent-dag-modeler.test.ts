import assert from "node:assert/strict";
import test from "node:test";
import { AGENT_DAG_PRESETS, evaluateAgentDag } from "./agent-dag-modeler";

test("evaluateAgentDag calculates expected cost, P95 tail, retry waste, and critical-path latency", () => {
  const preset = AGENT_DAG_PRESETS[0];
  const result = evaluateAgentDag(preset.nodes, preset.monthlyRuns, 10);

  assert.equal(result.nodes.length, preset.nodes.length);
  assert.ok(result.expectedCostPerRunUsd > 0);
  assert.ok(result.p95CostPerRunUsd >= result.expectedCostPerRunUsd);
  assert.ok(result.retryWastePerRunUsd > 0);
  assert.ok(result.monthlyCostUsd > 0);
  assert.ok(result.criticalPathLatencyMs > 0);
  assert.ok(result.optimizedMonthlySavingsUsd > 0);

  const shareSum = result.nodes.reduce((acc, n) => acc + n.costSharePct, 0);
  assert.ok(Math.abs(shareSum - 100) < 0.01);
});

test("evaluateAgentDag reflects zero retry waste when all node retry rates are 0", () => {
  const preset = AGENT_DAG_PRESETS[1];
  const zeroRetryNodes = preset.nodes.map((n) => ({ ...n, retryRatePct: 0 }));
  const result = evaluateAgentDag(zeroRetryNodes, preset.monthlyRuns, 0);

  assert.equal(result.retryWastePerRunUsd, 0);
  assert.equal(result.monthlyRetryWasteUsd, 0);
  assert.equal(result.p95CostPerRunUsd, result.expectedCostPerRunUsd);
});

test("evaluateAgentDag increases cost proportionally with parallel fan-out", () => {
  const preset = AGENT_DAG_PRESETS[2];
  const baseline = evaluateAgentDag(preset.nodes, 10_000, 0);
  const doubledFanOut = evaluateAgentDag(
    preset.nodes.map((n) => ({ ...n, fanOut: n.fanOut * 2 })),
    10_000,
    0,
  );
  assert.ok(Math.abs(doubledFanOut.monthlyCostUsd - baseline.monthlyCostUsd * 2) < 0.01);
});
