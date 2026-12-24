import assert from "node:assert/strict";
import test from "node:test";
import {
  buildUnifiedExecutiveReport,
  computeReportMetrics,
  DEFAULT_REPORT_SECTIONS,
} from "./executive-report.ts";
import { DEFAULT_WORKSPACE_PROFILE } from "./workspace-context.ts";

test("computeReportMetrics calculates annualized spend, maturity band, and tray value", () => {
  const profile = {
    ...DEFAULT_WORKSPACE_PROFILE,
    monthlyAiSpendUsd: 30_000,
    monthlyAiBudgetUsd: 40_000,
    maturityScores: {
      visibility: 4,
      caching: 4,
      routing: 3,
      governance: 3,
      economics: 4,
    },
    businessCaseItems: [
      {
        id: "bc-1",
        title: "Prompt caching rollout",
        sourceTool: "Hub Stress Test",
        sourcePath: "/hub?tab=stress",
        monthlyImpactUsd: 6_000,
        implementationCostUsd: 2_000,
        category: "savings" as const,
        notes: "",
        addedAt: "2026-12-24",
      },
      {
        id: "bc-2",
        title: "Vendor hike mitigation",
        sourceTool: "Hub Stress Test",
        sourcePath: "/hub?tab=stress",
        monthlyImpactUsd: 4_000,
        implementationCostUsd: 1_000,
        category: "risk-avoidance" as const,
        notes: "",
        addedAt: "2026-12-24",
      },
    ],
  };

  const metrics = computeReportMetrics(profile, {
    runCount: 5,
    actualSpendUsd: 800,
    baselineSpendUsd: 1_250,
    cachedTokenSharePct: 62.5,
    lastRunDate: "2026-12-20",
  });

  assert.equal(metrics.annualizedSpendUsd, 360_000);
  assert.equal(metrics.budgetUtilizationPct, 75);
  assert.equal(metrics.maturityAverage, 3.6);
  assert.equal(metrics.maturityBand, "Optimized");
  assert.equal(metrics.trayMonthlySavingsUsd, 6_000);
  assert.equal(metrics.trayMonthlyRiskAvoidanceUsd, 4_000);
  assert.equal(metrics.trayNetFirstYearUsd, 117_000);
  assert.equal(metrics.trackerSavedUsd, 450);
});

test("buildUnifiedExecutiveReport respects section toggles", () => {
  const md = buildUnifiedExecutiveReport({
    profile: { ...DEFAULT_WORKSPACE_PROFILE, orgName: "Northstar AI" },
    sections: {
      ...DEFAULT_REPORT_SECTIONS,
      maturityScorecard: false,
      trackerEvidence: false,
    },
    tracker: {
      runCount: 0,
      actualSpendUsd: 0,
      baselineSpendUsd: 0,
      cachedTokenSharePct: 0,
      lastRunDate: null,
    },
    generatedDate: "2026-12-24",
  });

  assert.match(md, /Northstar AI/);
  assert.match(md, /## 1\. Executive Spend & Budget Snapshot/);
  assert.doesNotMatch(md, /## 2\. Five-Pillar TokenOps Maturity Scorecard/);
  assert.match(md, /## 3\. 30 \/ 60 \/ 90-Day Execution Roadmap/);
  assert.match(md, /## 4\. Business Case Tray Portfolio/);
  assert.doesNotMatch(md, /## 5\. Local Tracker Verification Evidence/);
});
