import assert from "node:assert/strict";
import test from "node:test";
import type { TokenRun } from "../types/token-tracker.types";
import { evaluateTeamBudgets, sanitizeTeamBudgets } from "./team-budgets";

const makeRun = (workload: string, actualCostUsd: number): TokenRun => ({
  id: `r-${workload}`,
  name: workload,
  workload,
  runDate: "2026-12-20",
  model: "Claude Sonnet 5.6",
  actual: { input: 1000, cachedInput: 500, output: 200 },
  baseline: { input: 1000, cachedInput: 0, output: 200 },
  actualCostUsd,
  baselineCostUsd: actualCostUsd * 1.2,
  baselineMode: "per-run",
  controls: "",
  findings: "",
  source: "manual",
  createdAt: "2026-12-20T00:00:00Z",
  updatedAt: "2026-12-20T00:00:00Z",
});

test("sanitizeTeamBudgets deduplicates slugs and clamps invalid thresholds", () => {
  const clean = sanitizeTeamBudgets([
    { teamSlug: "Support-Triage", monthlyCapUsd: 2000, warnAtPct: 120 },
    { teamSlug: "support-triage", monthlyCapUsd: 9000, warnAtPct: 50 },
    { teamSlug: "", monthlyCapUsd: 500 },
  ]);
  assert.equal(clean.length, 1);
  assert.equal(clean[0].teamSlug, "support-triage");
  assert.equal(clean[0].warnAtPct, 99);
});

test("evaluateTeamBudgets attributes live Tracker spend and flags over-budget teams", () => {
  const result = evaluateTeamBudgets({
    caps: [
      { id: "c1", teamSlug: "coding-agent", monthlyCapUsd: 5000, warnAtPct: 80 },
      { id: "c2", teamSlug: "support-triage", monthlyCapUsd: 2000, warnAtPct: 80 },
      { id: "c3", teamSlug: "pr-reviewer", monthlyCapUsd: 2000, warnAtPct: 80 },
    ],
    runs: [makeRun("coding-agent", 5600), makeRun("support-triage", 1750)],
    fallbackMonthlySpendUsd: 78_500,
  });

  assert.equal(result.overBudgetCount, 1);
  assert.equal(result.watchCount, 1);
  assert.equal(result.evaluations[0].status, "over-budget");
  assert.equal(result.evaluations[0].source, "tracker");
  assert.equal(result.evaluations[1].status, "watch");
  assert.equal(result.evaluations[2].status, "ok");
});
