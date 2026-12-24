import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_CIRCUIT_BREAKER_RULES,
  buildWebhookPayloadPreview,
  evaluateCircuitBreakerRules,
  sanitizeCircuitBreakerRules,
} from "./circuit-breaker-rules";

test("evaluateCircuitBreakerRules trips halt, fallback, and cache rules accurately", () => {
  const snapshot = {
    orgName: "Acme AI",
    modelName: "Claude Sonnet 4.6",
    scenarioLabel: "Runaway Loop",
    tickIndex: 8,
    tokensPerMin: 520_000,
    costPerMinUsd: 6.4,
    cacheHitPct: 24,
    maxAgentLoopTurns: 15,
    peakContextTokens: 135_000,
  };

  const summary = evaluateCircuitBreakerRules(DEFAULT_CIRCUIT_BREAKER_RULES, snapshot);
  assert.equal(summary.trippedRules.length, 5);
  assert.equal(summary.circuitHalted, true);
  assert.equal(summary.throttleFactor, 0);
  assert.equal(summary.highestAction, "halt_circuit");

  const slackPayload = buildWebhookPayloadPreview("slack", snapshot, summary);
  assert.match(slackPayload, /TRIPPED/);
  assert.match(slackPayload, /HALT_CIRCUIT/);

  const pdPayload = buildWebhookPayloadPreview("pagerduty", snapshot, summary);
  assert.match(pdPayload, /"event_action": "trigger"/);

  const envoyYaml = buildWebhookPayloadPreview("envoy_yaml", snapshot, summary);
  assert.match(envoyYaml, /AIGatewayRoute/);
  assert.match(envoyYaml, /REJECT_429/);
});

test("sanitizeCircuitBreakerRules recovers defaults and deduplicates IDs", () => {
  const defaults = sanitizeCircuitBreakerRules("bad");
  assert.equal(defaults.length, DEFAULT_CIRCUIT_BREAKER_RULES.length);

  const custom = sanitizeCircuitBreakerRules([
    {
      id: "r1",
      name: "Burn guard",
      metric: "cost_per_min_usd",
      operator: "gt",
      threshold: 2.5,
      action: "throttle_50",
      webhookFormat: "generic_json",
      webhookTargetLabel: "ops",
      enabled: true,
    },
    { id: "r1", name: "Duplicate" },
  ]);
  assert.equal(custom.length, 1);
  assert.equal(custom[0].threshold, 2.5);
});
