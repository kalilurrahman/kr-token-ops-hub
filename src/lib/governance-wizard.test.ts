import test from "node:test";
import assert from "node:assert/strict";
import { GOVERNANCE_SUITE_GROUPS, recommendGovernanceTabs } from "./governance-wizard";

test("GOVERNANCE_SUITE_GROUPS covers all 15 Governance tabs without duplicates", () => {
  const seen = new Set<string>();
  for (const group of GOVERNANCE_SUITE_GROUPS) {
    for (const tab of group.tabs) {
      assert.equal(seen.has(tab), false, `duplicate tab ${tab}`);
      seen.add(tab);
    }
  }
  assert.equal(seen.size, 15);
});

test("recommendGovernanceTabs layers regulated & chargeback requirements onto base goal", () => {
  const rec = recommendGovernanceTabs({
    goal: "deploy-gateway",
    regulatedIndustry: true,
    multiTeamChargeback: true,
  });
  assert.equal(rec.recommendedGroup, "guardrails");
  assert.ok(rec.recommendedTabs.includes("policy"));
  assert.ok(rec.recommendedTabs.includes("deploy"));
  assert.ok(rec.recommendedTabs.includes("compliance"));
  assert.ok(rec.recommendedTabs.includes("showback"));
  assert.ok(rec.recommendedTabs.includes("tags"));
});
