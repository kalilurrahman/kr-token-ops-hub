import assert from "node:assert/strict";
import test from "node:test";
import { evaluateRoiRealization, realizationStatusLabel } from "./roi-realization.ts";
import type { BusinessCaseItem } from "./workspace-context.ts";
import type { TokenRun } from "../types/token-tracker.types.ts";

function makeInitiative(overrides: Partial<BusinessCaseItem> & { id: string }): BusinessCaseItem {
  return {
    title: "Initiative",
    sourceTool: "Calculator",
    sourcePath: "/calculator",
    monthlyImpactUsd: 1000,
    implementationCostUsd: 200,
    category: "savings",
    notes: "",
    addedAt: "2026-12-01",
    ...overrides,
  };
}

function makeRun(overrides: Partial<TokenRun> & { id: string }): TokenRun {
  return {
    name: "Run",
    workload: "support",
    runDate: "2026-12-15",
    model: "GPT-6 Luna",
    actual: { input: 1000, cachedInput: 500, output: 200 },
    baseline: { input: 2000, cachedInput: 0, output: 400 },
    actualCostUsd: 100,
    baselineCostUsd: 500,
    baselineMode: "per-run",
    controls: "",
    findings: "",
    source: "manual",
    createdAt: "2026-12-15T10:00:00Z",
    updatedAt: "2026-12-15T10:00:00Z",
    ...overrides,
  };
}

test("evaluateRoiRealization handles empty initiatives and runs cleanly", () => {
  const result = evaluateRoiRealization([], []);
  assert.equal(result.totalInitiatives, 0);
  assert.equal(result.trackedInitiatives, 0);
  assert.equal(result.portfolioRealizationPct, null);
  assert.equal(result.totalProjectedMonthlyUsd, 0);
  assert.equal(result.totalRealizedSavingsUsd, 0);
  assert.equal(result.unlinkedRunsCount, 0);
});

test("evaluateRoiRealization sums linked run savings and classifies statuses", () => {
  const initiatives = [
    makeInitiative({ id: "cache", title: "Prefix caching", monthlyImpactUsd: 1000 }),
    makeInitiative({ id: "route", title: "Model routing", monthlyImpactUsd: 500 }),
    makeInitiative({ id: "batch", title: "Batch jobs", monthlyImpactUsd: 800 }),
    makeInitiative({ id: "regress", title: "Retry cap", monthlyImpactUsd: 400 }),
  ];

  const runs = [
    makeRun({
      id: "r1",
      initiativeId: "cache",
      baselineCostUsd: 700,
      actualCostUsd: 200,
      runDate: "2026-12-10",
    }), // +500
    makeRun({
      id: "r2",
      initiativeId: "cache",
      baselineCostUsd: 500,
      actualCostUsd: 200,
      runDate: "2026-12-20",
    }), // +300 => 800 (80%, on-track)
    makeRun({ id: "r3", initiativeId: "route", baselineCostUsd: 900, actualCostUsd: 250 }), // +650 => 130% exceeded
    makeRun({ id: "r4", initiativeId: "regress", baselineCostUsd: 200, actualCostUsd: 350 }), // -150 regression
    makeRun({ id: "r5", baselineCostUsd: 300, actualCostUsd: 200 }), // unlinked (+100)
    makeRun({ id: "r6", initiativeId: "deleted-init", baselineCostUsd: 400, actualCostUsd: 100 }), // orphaned (+300)
  ];

  const result = evaluateRoiRealization(initiatives, runs);
  assert.equal(result.totalInitiatives, 4);
  assert.equal(result.trackedInitiatives, 3);
  assert.equal(result.untrackedInitiatives, 1);
  assert.equal(result.totalProjectedMonthlyUsd, 2700);
  assert.equal(result.totalRealizedSavingsUsd, 1300); // 800 + 650 - 150
  assert.equal(result.totalVarianceUsd, -1400);
  assert.equal(Math.round(result.portfolioRealizationPct ?? 0), 48);

  assert.equal(result.unlinkedRunsCount, 1);
  assert.equal(result.unlinkedSavingsUsd, 100);
  assert.equal(result.orphanedRunsCount, 1);
  assert.equal(result.orphanedSavingsUsd, 300);

  const byId = new Map(result.initiatives.map((r) => [r.initiative.id, r]));
  assert.equal(byId.get("cache")?.status, "on-track");
  assert.equal(byId.get("cache")?.latestRunDate, "2026-12-20");
  assert.equal(byId.get("route")?.status, "exceeded");
  assert.equal(byId.get("batch")?.status, "untracked");
  assert.equal(byId.get("batch")?.realizationRatePct, null);
  assert.equal(byId.get("regress")?.status, "regression");
  assert.equal(realizationStatusLabel("behind"), "Below target");
});
