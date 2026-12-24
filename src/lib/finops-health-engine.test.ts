import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DEFAULT_WORKSPACE_PROFILE } from "./workspace-context";
import { buildCfoOnePagerMarkdown, evaluateWorkspaceFinOpsHealth } from "./finops-health-engine";

describe("finops-health-engine", () => {
  it("scores workspace health across 5 weighted dimensions and ranks quantified actions", () => {
    const report = evaluateWorkspaceFinOpsHealth(DEFAULT_WORKSPACE_PROFILE, []);
    assert.equal(report.dimensions.length, 5);
    assert.ok(report.overallScore >= 0 && report.overallScore <= 100);
    assert.ok(["A", "B", "C", "D"].includes(report.grade));
    assert.ok(report.actions.length >= 3);
    assert.ok(report.totalEstimatedOpportunityUsd > 0);
    assert.ok(
      report.totalEstimatedOpportunityUsd <= Math.round(report.effectiveMonthlySpendUsd * 0.55),
    );
    // Actions sorted descending by estimated monthly dollar impact
    for (let i = 1; i < report.actions.length; i += 1) {
      assert.ok(
        report.actions[i - 1].estimatedMonthlyImpactUsd >=
          report.actions[i].estimatedMonthlyImpactUsd,
      );
    }
  });

  it("generates a structured CFO One-Pager Markdown report", () => {
    const report = evaluateWorkspaceFinOpsHealth(DEFAULT_WORKSPACE_PROFILE, []);
    const md = buildCfoOnePagerMarkdown({
      profile: DEFAULT_WORKSPACE_PROFILE,
      health: report,
      runsCount: 0,
      pricingReviewedDate: "22 Dec 2026",
      formatMoney: (usd) => `$${Math.round(usd).toLocaleString("en-US")}`,
    });

    assert.ok(md.includes("# TokenOps CFO One-Pager"));
    assert.ok(md.includes("## Health Pillar Scorecard"));
    assert.ok(md.includes("## Top Quantified 30-Day Actions"));
    assert.ok(md.includes(DEFAULT_WORKSPACE_PROFILE.orgName));
  });
});
