import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_DEPLOY_CONFIG_INPUT,
  estimateDeployGovernanceImpact,
  generateGatewayYamlConfig,
  generateGitHubPrCostGateYaml,
  generateOtelFocusSdkSnippet,
} from "./gateway-config-generator";

test("generateGatewayYamlConfig emits valid LiteLLM and Kong configs with circuit breaker params", () => {
  const litellm = generateGatewayYamlConfig(DEFAULT_DEPLOY_CONFIG_INPUT);
  assert.match(litellm.filename, /litellm-proxy\.yaml$/);
  assert.match(litellm.content, /model_list:/);
  assert.match(litellm.content, /per_tenant_breaker_usd_per_min: 0\.75/);
  assert.match(litellm.content, /team_slug/);

  const kong = generateGatewayYamlConfig({
    ...DEFAULT_DEPLOY_CONFIG_INPUT,
    gatewayFormat: "kong",
    autoFallbackOnTrip: false,
  });
  assert.match(kong.filename, /kong-ai-gateway\.yaml$/);
  assert.match(kong.content, /ai-proxy-advanced/);
  assert.match(kong.content, /breaker_action: "throttle_429"/);
});

test("generateGitHubPrCostGateYaml embeds PR budget thresholds and watched paths", () => {
  const wf = generateGitHubPrCostGateYaml({
    ...DEFAULT_DEPLOY_CONFIG_INPUT,
    ciMaxDeltaPct: 8,
    ciMaxMonthlyDeltaUsd: 350,
    ciWatchedPaths: "prompts/**, tools/mcp/**",
  });
  assert.equal(wf.filename, "tokenops-cost-gate.yml");
  assert.match(wf.content, /TOKENOPS_MAX_DELTA_PCT: "8"/);
  assert.match(wf.content, /TOKENOPS_MAX_DELTA_USD: "350"/);
  assert.match(wf.content, /tools\/mcp\/\*\*/);
});

test("generateOtelFocusSdkSnippet emits both TypeScript and Python FOCUS 1.2 wrappers", () => {
  const ts = generateOtelFocusSdkSnippet({
    ...DEFAULT_DEPLOY_CONFIG_INPUT,
    sdkLanguage: "typescript",
  });
  assert.equal(ts.filename, "tokenops-focus-telemetry.ts");
  assert.match(ts.content, /REQUIRED_FOCUS_TAGS/);
  assert.match(ts.content, /finops\.focus\.version/);

  const py = generateOtelFocusSdkSnippet({
    ...DEFAULT_DEPLOY_CONFIG_INPUT,
    sdkLanguage: "python",
  });
  assert.equal(py.filename, "tokenops_focus_telemetry.py");
  assert.match(py.content, /def invoke_with_focus_telemetry/);
  assert.match(py.content, /REQUIRED_FOCUS_TAGS/);
});

test("estimateDeployGovernanceImpact produces higher value with fallback and strict guardrails", () => {
  const strict = estimateDeployGovernanceImpact(DEFAULT_DEPLOY_CONFIG_INPUT);
  const relaxed = estimateDeployGovernanceImpact({
    ...DEFAULT_DEPLOY_CONFIG_INPUT,
    autoFallbackOnTrip: false,
    rejectUntaggedRequests: false,
    ciFailOnCacheInstability: false,
  });

  assert.ok(strict.totalMonthlyGovernanceValueUsd > relaxed.totalMonthlyGovernanceValueUsd);
  assert.ok(strict.estimatedTagVisibilityLiftPct > relaxed.estimatedTagVisibilityLiftPct);
  assert.ok(strict.guardrailChecksCount > relaxed.guardrailChecksCount);
});
