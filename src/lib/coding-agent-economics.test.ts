import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_CODING_AGENT_ROI_INPUT, evaluateCodingAgentRoi } from "./coding-agent-economics";

test("evaluateCodingAgentRoi computes cached BYOK savings and recommends API BYOK for occasional reviewers", () => {
  const res = evaluateCodingAgentRoi(DEFAULT_CODING_AGENT_ROI_INPUT);

  assert.equal(res.totalDevs, 123);
  assert.ok(res.optimizedByokMonthlyUsd < res.rawByokMonthlyUsd);
  const occasional = res.cohorts.find((c) => c.cohort.includes("Occasional"))!;
  assert.equal(occasional.recommendedMode, "API BYOK");
  assert.ok(res.winningMonthlyUsd <= res.flatSeatsMonthlyUsd);
});
