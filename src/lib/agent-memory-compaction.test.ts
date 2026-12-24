import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_MEMORY_COMPACTION_INPUT,
  simulateMemoryCompaction,
} from "./agent-memory-compaction";

test("simulateMemoryCompaction shows major savings vs quadratic full history at 40 turns", () => {
  const res = simulateMemoryCompaction(DEFAULT_MEMORY_COMPACTION_INPUT);

  const full = res.strategies.find((s) => s.id === "full-history")!;
  const hier = res.strategies.find((s) => s.id === "hierarchical")!;
  const rag = res.strategies.find((s) => s.id === "rag-episodic")!;

  assert.ok(hier.monthlyCostUsd < full.monthlyCostUsd);
  assert.ok(rag.monthlyCostUsd < full.monthlyCostUsd);
  assert.ok(hier.savingsVsFullPct > 30);
  assert.ok(res.curve.length >= 6);
});
