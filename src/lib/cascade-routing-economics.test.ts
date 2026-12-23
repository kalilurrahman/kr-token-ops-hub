import assert from "node:assert/strict";
import test from "node:test";
import { calculateCascadeRoutingEconomics } from "./cascade-routing-economics";

test("calculateCascadeRoutingEconomics computes savings, break-even ceiling, and Recharts curve", () => {
  const result = calculateCascadeRoutingEconomics({
    primaryModelName: "Nano Tier",
    primaryInputPerMtok: 0.25,
    primaryCachedInputPerMtok: 0.03,
    primaryOutputPerMtok: 1.5,
    frontierModelName: "Frontier Opus",
    frontierInputPerMtok: 5,
    frontierCachedInputPerMtok: 0.5,
    frontierOutputPerMtok: 25,
    monthlyRequests: 1_000_000,
    avgInputTokens: 2000,
    avgOutputTokens: 500,
    cacheHitRatePct: 60,
    confidenceThresholdPct: 86,
    escalationRatePct: 18,
    judgeEnabled: true,
    judgeTokensPerCall: 180,
    judgePricePerMtok: 0.4,
    enterpriseDiscountPct: 10,
  });

  assert.equal(result.isCostEffective, true);
  assert.ok(result.cascadedMonthlyUsd < result.alwaysFrontierMonthlyUsd);
  assert.ok(result.savingsPct > 70);
  assert.ok(result.breakEvenEscalationPct > 90 && result.breakEvenEscalationPct < 100);
  assert.equal(result.curve.length, 10);
  assert.equal(result.curve[0].escalationPct, 0);
  assert.equal(result.curve[9].escalationPct, 100);
  assert.ok(result.curve[9].monthlySavingsUsd < 0);
});

test("calculateCascadeRoutingEconomics detects negative savings above break-even escalation", () => {
  const result = calculateCascadeRoutingEconomics({
    primaryModelName: "Mid Tier",
    primaryInputPerMtok: 1.5,
    primaryCachedInputPerMtok: 0.15,
    primaryOutputPerMtok: 6,
    frontierModelName: "Frontier Tier",
    frontierInputPerMtok: 3,
    frontierCachedInputPerMtok: 0.3,
    frontierOutputPerMtok: 12,
    monthlyRequests: 100_000,
    avgInputTokens: 1500,
    avgOutputTokens: 400,
    cacheHitRatePct: 0,
    confidenceThresholdPct: 95,
    escalationRatePct: 75,
    judgeEnabled: false,
    judgeTokensPerCall: 0,
    judgePricePerMtok: 0,
    enterpriseDiscountPct: 0,
  });

  // 50% cost primary + 75% * 100% frontier = 125% vs always frontier
  assert.equal(result.isCostEffective, false);
  assert.ok(result.monthlySavingsUsd < 0);
  assert.equal(Math.round(result.breakEvenEscalationPct), 50);
});
