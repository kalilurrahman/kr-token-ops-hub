import assert from "node:assert/strict";
import test from "node:test";
import { modelCatalogue } from "../tokenops/data";
import {
  DEFAULT_INTAKE_INPUT,
  DEFAULT_ROADMAP_INPUT,
  generateArchitecturePrescription,
  generateRoadmapPlan,
} from "./roadmap-wizard";

test("generateRoadmapPlan produces 30/60/90 phases and tailored ZDR markdown export", () => {
  const plan = generateRoadmapPlan(DEFAULT_ROADMAP_INPUT);
  assert.equal(plan.phases.length, 3);
  assert.equal(plan.phases[0].window, "Days 1–30");
  assert.equal(plan.phases[1].window, "Days 31–60");
  assert.equal(plan.phases[2].window, "Days 61–90");
  assert.match(plan.markdown, /Zero Data Retention/);
  assert.match(plan.markdown, /lazy MCP tool discovery/i);
  assert.match(plan.filename, /\.md$/);
});

test("generateArchitecturePrescription respects sovereign self-hosted and ZDR enterprise constraints", () => {
  const zdr = generateArchitecturePrescription(DEFAULT_INTAKE_INPUT, modelCatalogue);
  assert.equal(zdr.calculatorAnchor, "#mcp-fanout");
  assert.equal(zdr.studioSection, "agents");
  assert.ok(zdr.topLevers.length === 4);

  const sovereign = generateArchitecturePrescription(
    {
      workload: "batch-extraction",
      spendBand: "over-250k",
      latencySla: "async-batch",
      dataSensitivity: "self-hosted-sovereign",
    },
    modelCatalogue,
  );
  assert.match(sovereign.primaryRoute.priceSummary, /Self-hosted/i);
  assert.equal(sovereign.calculatorAnchor, "#finetune-vs-cache");
  assert.match(sovereign.guardrails[0], /VPC/i);
});
