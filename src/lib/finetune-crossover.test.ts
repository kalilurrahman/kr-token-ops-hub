import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_FINETUNE_CROSSOVER_INPUT, simulateFinetuneCrossover } from "./finetune-crossover";

test("simulateFinetuneCrossover computes cumulative crossover months and retrain events", () => {
  const res = simulateFinetuneCrossover(DEFAULT_FINETUNE_CROSSOVER_INPUT);

  assert.equal(res.points.length, 18);
  assert.ok(res.finalCachedUsd < res.finalPaygoUsd);
  assert.ok(res.crossoverVsPaygoMonth !== null && res.crossoverVsPaygoMonth <= 18);
  assert.ok(res.points.some((p) => p.retrainEvent));
});

test("low-volume workload keeps prompt caching cheaper than fine-tuning", () => {
  const res = simulateFinetuneCrossover({
    ...DEFAULT_FINETUNE_CROSSOVER_INPUT,
    monthlyRequests: 25_000,
  });

  assert.equal(res.winningStrategy, "prompt-caching");
  assert.equal(res.crossoverVsCachedMonth, null);
  assert.ok(res.netAdvantageVsCachedUsd < 0);
});
