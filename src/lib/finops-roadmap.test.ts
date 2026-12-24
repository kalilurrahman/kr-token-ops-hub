import test from "node:test";
import assert from "node:assert/strict";
import {
  buildFinOpsRoadmap,
  exportRoadmapJiraCsv,
  exportRoadmapLinearMarkdown,
} from "./finops-roadmap.ts";
import type { BusinessCaseItem } from "./workspace-context.ts";

const SAMPLE_ITEMS: BusinessCaseItem[] = [
  {
    id: "breaker",
    title: "Deploy Gateway Circuit Breaker",
    sourceTool: "Gateway Simulator",
    sourcePath: "/dashboard",
    monthlyImpactUsd: 6_500,
    implementationCostUsd: 2_500,
    category: "risk-avoidance",
    notes: "Cap runaway multi-agent loops at $1.50/min.",
    addedAt: "2026-12-20",
  },
  {
    id: "tiering",
    title: "Cascade Support Traffic to Mini Tier",
    sourceTool: "Counterfactual Replay",
    sourcePath: "/token-tracker",
    monthlyImpactUsd: 4_200,
    implementationCostUsd: 6_000,
    category: "savings",
    notes: "Shift 65% of routine prompts.",
    addedAt: "2026-12-20",
  },
  {
    id: "saas-tiers",
    title: "Restructure SaaS AI Credit Packs",
    sourceTool: "SaaS Tier Designer",
    sourcePath: "/calculator",
    monthlyImpactUsd: 9_000,
    implementationCostUsd: 15_000,
    category: "margin-lift",
    notes: "Introduce overage top-ups for power users.",
    addedAt: "2026-12-20",
  },
];

test("buildFinOpsRoadmap sequences initiatives across 30/60/90-day phases", () => {
  const plan = buildFinOpsRoadmap(SAMPLE_ITEMS);
  assert.equal(plan.initiativeCount, 3);
  assert.equal(plan.phases[0].initiatives[0].item.id, "breaker");
  assert.equal(plan.phases[1].initiatives[0].item.id, "tiering");
  assert.equal(plan.phases[2].initiatives[0].item.id, "saas-tiers");
  assert.equal(plan.totalMonthlyImpactUsd, 19_700);
});

test("exportRoadmapJiraCsv and exportRoadmapLinearMarkdown emit structured exports", () => {
  const plan = buildFinOpsRoadmap(SAMPLE_ITEMS);
  const csv = exportRoadmapJiraCsv("Acme AI", plan);
  const md = exportRoadmapLinearMarkdown("Acme AI", plan);

  assert.match(csv, /Summary.*Issue Type.*Story Points/);
  assert.match(csv, /\[TokenOps\] Deploy Gateway Circuit Breaker/);
  assert.match(md, /Days 1–30 · Quick Wins & Risk Caps/);
  assert.match(md, /Restructure SaaS AI Credit Packs/);
});
