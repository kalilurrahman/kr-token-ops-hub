import assert from "node:assert/strict";
import test from "node:test";
import { modelCatalogue } from "../tokenops/data";
import {
  DEFAULT_BOARD_BRIEF_INPUT,
  DEFAULT_GOVERNANCE_CONFIG,
  LINTER_PRESETS,
  generateBoardUnitEconomicsBrief,
  generatePolicyArtifact,
  getEligibleModels,
  lintPromptAndSchema,
} from "./governance-tools";

test("getEligibleModels excludes non-ZDR models when requireZdr is enabled", () => {
  const strict = getEligibleModels(
    { ...DEFAULT_GOVERNANCE_CONFIG, requireZdr: true },
    modelCatalogue,
  );
  const relaxed = getEligibleModels(
    { ...DEFAULT_GOVERNANCE_CONFIG, requireZdr: false },
    modelCatalogue,
  );

  assert.ok(strict.every((m) => m.zdrEligible));
  assert.ok(relaxed.length > strict.length);
  assert.equal(
    strict.some((m) => m.id === "anthropic/claude-opus-5-6"),
    false,
    "Claude Opus 5.6 requires 30-day retention unless ZDR approved",
  );
});

test("generatePolicyArtifact emits valid LiteLLM, Envoy, GitHub Action, and OTel FOCUS artifacts", () => {
  const eligible = getEligibleModels(DEFAULT_GOVERNANCE_CONFIG, modelCatalogue);

  const litellm = generatePolicyArtifact(DEFAULT_GOVERNANCE_CONFIG, "litellm", eligible);
  assert.match(litellm.content, /max_budget: 25000/);
  assert.match(litellm.content, /turn_off_message_logging: true/);

  const envoy = generatePolicyArtifact(DEFAULT_GOVERNANCE_CONFIG, "envoy", eligible);
  assert.match(envoy.content, /kind: AIGatewayRoute/);
  assert.match(envoy.content, /x-tokenops-tenant-id/);

  const gha = generatePolicyArtifact(DEFAULT_GOVERNANCE_CONFIG, "github-action", eligible);
  assert.match(gha.content, /name: TokenOps PR Cost Gate/);

  const otel = generatePolicyArtifact(DEFAULT_GOVERNANCE_CONFIG, "otel-focus", eligible, [
    { id: "tb-1", teamSlug: "coding-agent", monthlyCapUsd: 12000, warnAtPct: 80 },
  ]);
  const parsed = JSON.parse(otel.content) as {
    schema_version: string;
    governance_policy: { team_budgets: unknown[] };
  };
  assert.equal(parsed.schema_version, "tokenops-focus-1.2");
  assert.equal(parsed.governance_policy.team_budgets.length, 1);

  const portkey = generatePolicyArtifact(DEFAULT_GOVERNANCE_CONFIG, "portkey", eligible);
  assert.match(portkey.content, /"mode": "semantic"/);

  const kong = generatePolicyArtifact(DEFAULT_GOVERNANCE_CONFIG, "kong", eligible);
  assert.match(kong.content, /_format_version: "3.0"/);
});

test("lintPromptAndSchema flags dynamic variables in cache prefix head and approves stabilized presets", () => {
  const broken = lintPromptAndSchema(
    LINTER_PRESETS.brokenCache.prompt,
    LINTER_PRESETS.brokenCache.schema,
    LINTER_PRESETS.brokenCache.turnsPerRun,
    LINTER_PRESETS.brokenCache.monthlyRuns,
  );
  assert.equal(broken.cachePrefixStable, false);
  assert.ok(broken.dynamicTokensInHead.length >= 2);
  assert.equal(broken.toolCount, 2);
  assert.ok(broken.diagnostics.some((d) => d.code === "CACHE_PREFIX_UNSTABLE"));

  const clean = lintPromptAndSchema(
    LINTER_PRESETS.mcpCodingAgent.prompt,
    LINTER_PRESETS.mcpCodingAgent.schema,
    LINTER_PRESETS.mcpCodingAgent.turnsPerRun,
    LINTER_PRESETS.mcpCodingAgent.monthlyRuns,
  );
  assert.equal(clean.cachePrefixStable, true);
  assert.equal(clean.toolCount, 3);
  assert.equal(clean.schemaValid, true);
});

test("generateBoardUnitEconomicsBrief calculates AI COGS share, budget variance, and markdown brief", () => {
  const brief = generateBoardUnitEconomicsBrief(DEFAULT_BOARD_BRIEF_INPUT);
  assert.ok(brief.aiCogsPctOfMrr > 9 && brief.aiCogsPctOfMrr < 10);
  assert.equal(brief.status, "watch");
  assert.ok(brief.projectedAnnualSavingsUsd > 0);
  assert.ok(brief.postOptimizationAiCogsPct < brief.aiCogsPctOfMrr);
  assert.match(brief.markdown, /AI Unit-Economics & TokenOps Brief/);
  assert.match(brief.filename, /-cfo-board-brief\.md$/);
});
