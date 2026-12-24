import assert from "node:assert/strict";
import test from "node:test";
import { buildVarianceBridge, buildVarianceBridgeMarkdown } from "./variance-bridge";

test("buildVarianceBridge balances planned budget to actual spend exactly", () => {
  const input = {
    periodLabel: "Q4 2026",
    plannedBudgetUsd: 75_000,
    actualSpendUsd: 82_000,
    volumeGrowthDeltaUsd: 18_000,
    modelMixDeltaUsd: 6_000,
    cliffAndReasoningDeltaUsd: 4_500,
    retryLoopWasteUsd: 3_500,
    promptCacheSavingsUsd: 14_000,
    batchAndRoutingSavingsUsd: 11_000,
  };

  const result = buildVarianceBridge(input);
  assert.equal(result.totalVarianceUsd, 7_000);
  assert.equal(result.unexplainedResidualUsd, 0);
  assert.equal(result.steps[0].label, "Planned");
  assert.equal(result.steps[result.steps.length - 1].label, "Actual");
  assert.equal(result.steps[result.steps.length - 1].cumulativeUsd, 82_000);

  const md = buildVarianceBridgeMarkdown({
    orgName: "Acme AI",
    periodLabel: "Q4 2026",
    input,
    result,
    formatMoney: (usd) => `$${usd.toLocaleString("en-US")}`,
  });
  assert.match(md, /Acme AI/);
  assert.match(md, /Cache Hits/);
});

test("buildVarianceBridge adds FX/Other residual bar when drivers do not sum exactly", () => {
  const result = buildVarianceBridge({
    periodLabel: "Dec 2026",
    plannedBudgetUsd: 50_000,
    actualSpendUsd: 60_000,
    volumeGrowthDeltaUsd: 5_000,
    modelMixDeltaUsd: 0,
    cliffAndReasoningDeltaUsd: 0,
    retryLoopWasteUsd: 0,
    promptCacheSavingsUsd: 0,
    batchAndRoutingSavingsUsd: 0,
  });
  assert.equal(result.unexplainedResidualUsd, 5_000);
  assert.equal(
    result.steps.some((s) => s.id === "residual"),
    true,
  );
});
