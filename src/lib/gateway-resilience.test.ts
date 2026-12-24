import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_GATEWAY_RESILIENCE_INPUT, simulateGatewayResilience } from "./gateway-resilience";

test("simulateGatewayResilience reduces cost and SLO penalties during 429 retry storms", () => {
  const res = simulateGatewayResilience(DEFAULT_GATEWAY_RESILIENCE_INPUT);

  assert.ok(res.naiveRetryWasteUsd > 0);
  assert.ok(
    res.resilientMonthlyTotalUsd + res.resilientSloPenaltyUsd <
      res.naiveMonthlyTotalUsd + res.naiveSloPenaltyUsd,
  );
  assert.ok(res.monthlySavingsUsd > 0);
  assert.equal(res.sensitivityCurve.length, 8);
});

test("zero error rate yields identical base spend and zero retry waste", () => {
  const res = simulateGatewayResilience({
    ...DEFAULT_GATEWAY_RESILIENCE_INPUT,
    primaryErrorRatePct: 0,
  });

  assert.equal(res.naiveRetryWasteUsd, 0);
  assert.equal(res.naiveSloPenaltyUsd, 0);
  assert.equal(res.resilientMonthlyTotalUsd, res.healthyBaseMonthlyUsd);
});
