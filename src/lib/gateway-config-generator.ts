/**
 * Browser-safe Production Config & FinOps Code Generator.
 * Produces enforceable LiteLLM / Kong AI Gateway YAML, GitHub Actions PR Token Cost-Gate
 * workflows, and OpenTelemetry + FinOps FOCUS 1.2 tagging middleware snippets.
 */

export type GatewayVendorFormat = "litellm" | "kong";
export type SdkLanguageFormat = "typescript" | "python";

export interface DeployConfigInput {
  orgSlug: string;
  environment: "production" | "staging";
  gatewayFormat: GatewayVendorFormat;
  primaryModelId: string;
  fallbackModelId: string;
  batchModelId: string;
  monthlyHardCapUsd: number;
  breakerUsdPerMin: number;
  maxRpmPerTenant: number;
  autoFallbackOnTrip: boolean;
  cacheTtlSeconds: number;
  targetCacheHitPct: number;
  maxAgentTurns: number;
  blockContextCliffTokens: number;
  enablePiiRedaction: boolean;
  requireZdr: boolean;
  enterpriseDiscountPct: number;
  // GitHub Actions PR Cost-Gate
  ciMaxDeltaPct: number;
  ciMaxMonthlyDeltaUsd: number;
  ciMonthlyRequests: number;
  ciWatchedPaths: string;
  ciFailOnCacheInstability: boolean;
  // OTel + FOCUS SDK
  sdkLanguage: SdkLanguageFormat;
  requiredFocusTags: string[];
  rejectUntaggedRequests: boolean;
  otelExporterEndpoint: string;
}

export interface GeneratedDeployArtifact {
  filename: string;
  language: string;
  title: string;
  summary: string;
  content: string;
}

export interface DeployGovernanceImpact {
  estimatedMonthlyRiskAvoidanceUsd: number;
  estimatedCiWastePreventedUsd: number;
  estimatedTagVisibilityLiftPct: number;
  totalMonthlyGovernanceValueUsd: number;
  guardrailChecksCount: number;
}

export const ALL_FOCUS_TAGS = [
  "team_slug",
  "cost_center",
  "workload",
  "environment",
  "tenant_id",
  "trace_id",
] as const;

export const DEFAULT_DEPLOY_CONFIG_INPUT: DeployConfigInput = {
  orgSlug: "acme-ai-platform",
  environment: "production",
  gatewayFormat: "litellm",
  primaryModelId: "anthropic/claude-sonnet-4-6",
  fallbackModelId: "openai/gpt-5.4-mini",
  batchModelId: "google/gemini-2.5-flash",
  monthlyHardCapUsd: 25_000,
  breakerUsdPerMin: 0.75,
  maxRpmPerTenant: 120,
  autoFallbackOnTrip: true,
  cacheTtlSeconds: 3600,
  targetCacheHitPct: 65,
  maxAgentTurns: 12,
  blockContextCliffTokens: 128_000,
  enablePiiRedaction: true,
  requireZdr: true,
  enterpriseDiscountPct: 10,
  ciMaxDeltaPct: 12,
  ciMaxMonthlyDeltaUsd: 500,
  ciMonthlyRequests: 500_000,
  ciWatchedPaths: "prompts/**, agents/**, mcp/**",
  ciFailOnCacheInstability: true,
  sdkLanguage: "typescript",
  requiredFocusTags: [
    "team_slug",
    "cost_center",
    "workload",
    "environment",
    "tenant_id",
    "trace_id",
  ],
  rejectUntaggedRequests: true,
  otelExporterEndpoint: "https://otel-collector.internal:4318/v1/traces",
};

function sanitizeSlug(raw: string): string {
  return (
    raw
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, "-")
      .replace(/^-+|-+$/g, "") || "tokenops-org"
  );
}

export function generateGatewayYamlConfig(input: DeployConfigInput): GeneratedDeployArtifact {
  const slug = sanitizeSlug(input.orgSlug);
  const tags =
    input.requiredFocusTags.length > 0 ? input.requiredFocusTags : ["team_slug", "workload"];
  const primaryAlias = input.primaryModelId.split("/").pop() ?? input.primaryModelId;
  const fallbackAlias = input.fallbackModelId.split("/").pop() ?? input.fallbackModelId;
  const batchAlias = input.batchModelId.split("/").pop() ?? input.batchModelId;
  const breakerAction = input.autoFallbackOnTrip ? `fallback:${fallbackAlias}` : "throttle_429";

  if (input.gatewayFormat === "kong") {
    const content = `# TokenOps Atlas — Kong AI Gateway decK Declarative Config
# Org: ${slug} | Env: ${input.environment} | EDP Discount: ${input.enterpriseDiscountPct}%
_format_version: "3.0"
_transform: true

services:
  - name: ${slug}-llm-gateway
    url: https://ai-upstream.internal:443
    routes:
      - name: ${slug}-${input.environment}-chat
        paths:
          - /v1/chat/completions
        strip_path: false
    plugins:
      - name: ai-proxy-advanced
        config:
          balancer:
            algorithm: lowest-usage
            failover_criteria:
              - http_429
              - http_502
              - http_503
          targets:
            - route_type: llm/v1/chat
              model:
                name: ${input.primaryModelId}
              weight: 80
            - route_type: llm/v1/chat
              model:
                name: ${input.fallbackModelId}
              weight: 20
      - name: ai-rate-limiting-advanced
        config:
          limit:
            - ${Math.max(10, Math.round(input.maxRpmPerTenant))}
          window_size:
            - 60
          identifier: header
          header_name: x-finops-tenant-id
          llm_providers:
            - name: primary-breaker
              window_size: [60]
              limit: [${Math.max(1000, Math.round(input.breakerUsdPerMin * 120_000))}]
      - name: ai-semantic-cache
        config:
          cache_ttl: ${Math.max(60, Math.round(input.cacheTtlSeconds))}
          embeddings_model: text-embedding-3-small
      - name: request-validator
        config:
          allowed_content_types: ["application/json"]
          parameter_schema:
${tags.map((tag) => `            - name: x-finops-${tag.replace(/_/g, "-")}\n              in: header\n              required: ${input.rejectUntaggedRequests ? "true" : "false"}`).join("\n")}
      - name: tokenops-guardrails
        config:
          monthly_hard_cap_usd: ${Math.max(100, Math.round(input.monthlyHardCapUsd))}
          breaker_usd_per_min: ${input.breakerUsdPerMin.toFixed(2)}
          breaker_action: "${breakerAction}"
          max_agent_turns: ${Math.max(1, Math.round(input.maxAgentTurns))}
          max_input_tokens: ${Math.max(4000, Math.round(input.blockContextCliffTokens))}
          redact_pii: ${input.enablePiiRedaction ? "true" : "false"}
          zero_data_retention: ${input.requireZdr ? "true" : "false"}`;

    return {
      filename: `${slug}-kong-ai-gateway.yaml`,
      language: "yaml",
      title: "Kong AI Gateway (decK) Production Config",
      summary: `Balances ${primaryAlias} → ${fallbackAlias} with ${input.breakerUsdPerMin.toFixed(2)}/min breaker and ${tags.length} FOCUS headers.`,
      content,
    };
  }

  const content = `# TokenOps Atlas — LiteLLM Proxy Production Config
# Org: ${slug} | Environment: ${input.environment} | Target Cache Hit: ${input.targetCacheHitPct}%
model_list:
  - model_name: primary-tier
    litellm_params:
      model: ${input.primaryModelId}
      api_key: os.environ/PRIMARY_PROVIDER_API_KEY
      rpm: ${Math.max(10, Math.round(input.maxRpmPerTenant * 4))}
      max_budget: ${Math.max(100, Math.round(input.monthlyHardCapUsd * 0.75))}
      budget_duration: 30d
  - model_name: fallback-tier
    litellm_params:
      model: ${input.fallbackModelId}
      api_key: os.environ/FALLBACK_PROVIDER_API_KEY
      rpm: ${Math.max(20, Math.round(input.maxRpmPerTenant * 8))}
  - model_name: batch-async-tier
    litellm_params:
      model: ${input.batchModelId}
      api_key: os.environ/BATCH_PROVIDER_API_KEY

router_settings:
  routing_strategy: cost-based-routing
  num_retries: 2
  retry_after: 2
  allowed_fails: 3
  cooldown_time: 30
  fallbacks:
    - primary-tier: ["fallback-tier"]
  context_window_fallbacks:
    - primary-tier: ["fallback-tier"]
  redis_host: os.environ/REDIS_HOST
  redis_port: 6379
  enable_pre_call_checks: true

litellm_settings:
  cache: true
  cache_params:
    type: redis
    ttl: ${Math.max(60, Math.round(input.cacheTtlSeconds))}
  turn_off_message_logging: ${input.requireZdr ? "true" : "false"}
  callbacks: ["otel"]
  success_callback: ["otel"]
  failure_callback: ["otel"]
  reject_untagged_requests: ${input.rejectUntaggedRequests ? "true" : "false"}

general_settings:
  master_key: os.environ/LITELLM_MASTER_KEY
  max_budget: ${Math.max(100, Math.round(input.monthlyHardCapUsd))}
  budget_duration: 30d
  alerting: ["slack", "webhook"]
  alerting_threshold: 0.80
  enforce_required_metadata:
${tags.map((tag) => `    - ${tag}`).join("\n")}

guardrails:
  - guardrail_name: ${slug}-agentic-circuit-breaker
    litellm_params:
      guardrail: tokenops_budget_breaker
      mode: pre_call
      per_tenant_breaker_usd_per_min: ${input.breakerUsdPerMin.toFixed(2)}
      per_tenant_rpm_limit: ${Math.max(1, Math.round(input.maxRpmPerTenant))}
      on_breaker_trip: "${breakerAction}"
      max_agent_turns: ${Math.max(1, Math.round(input.maxAgentTurns))}
      max_input_tokens_cliff: ${Math.max(4000, Math.round(input.blockContextCliffTokens))}
      redact_pii: ${input.enablePiiRedaction ? "true" : "false"}
      enterprise_edp_discount_pct: ${Math.max(0, Math.min(60, input.enterpriseDiscountPct))}`;

  return {
    filename: `${slug}-litellm-proxy.yaml`,
    language: "yaml",
    title: "LiteLLM Proxy Production Config",
    summary: `Routes ${primaryAlias} with ${fallbackAlias} circuit-breaker fallback, ${batchAlias} async batch tier, and ${tags.length} enforced FOCUS tags.`,
    content,
  };
}

export function generateGitHubPrCostGateYaml(input: DeployConfigInput): GeneratedDeployArtifact {
  const slug = sanitizeSlug(input.orgSlug);
  const paths = input.ciWatchedPaths
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  const safePaths = paths.length > 0 ? paths : ["prompts/**", "agents/**", "mcp/**"];
  const maxDeltaPct = Math.max(1, Math.min(100, Math.round(input.ciMaxDeltaPct)));
  const maxDeltaUsd = Math.max(10, Math.round(input.ciMaxMonthlyDeltaUsd));
  const monthlyReqs = Math.max(1000, Math.round(input.ciMonthlyRequests));

  const content = `# TokenOps Atlas — GitHub Actions PR Token Cost-Gate
# Blocks PR merges that regress prompt token spend or break cache prefix stability.
name: TokenOps PR Cost Gate (${slug})

on:
  pull_request:
    branches: ["main", "master"]
    paths:
${safePaths.map((p) => `      - "${p}"`).join("\n")}

permissions:
  contents: read
  pull-requests: write

jobs:
  token-cost-diff:
    name: Audit Prompt & MCP Token Delta
    runs-on: ubuntu-latest
    env:
      TOKENOPS_MODEL: "${input.primaryModelId}"
      TOKENOPS_MONTHLY_REQUESTS: "${monthlyReqs}"
      TOKENOPS_CACHE_HIT_PCT: "${Math.max(0, Math.min(95, Math.round(input.targetCacheHitPct)))}"
      TOKENOPS_EDP_DISCOUNT_PCT: "${Math.max(0, Math.min(60, Math.round(input.enterpriseDiscountPct)))}"
      TOKENOPS_MAX_DELTA_PCT: "${maxDeltaPct}"
      TOKENOPS_MAX_DELTA_USD: "${maxDeltaUsd}"
      TOKENOPS_MAX_INPUT_CLIFF: "${Math.max(4000, Math.round(input.blockContextCliffTokens))}"
      TOKENOPS_REQUIRE_CACHE_PREFIX: "${input.ciFailOnCacheInstability ? "true" : "false"}"
    steps:
      - name: Checkout PR branch
        uses: actions/checkout@v4
        with:
          fetch-depth: 0

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: "22"

      - name: Evaluate Token & Cache Prefix Diff
        id: cost_gate
        run: |
          node - <<'EOF'
          const { execSync } = require("node:child_process");
          const fs = require("node:fs");

          const baseSha = process.env.GITHUB_BASE_REF ? \`origin/\${process.env.GITHUB_BASE_REF}\` : "HEAD~1";
          const changed = execSync(\`git diff --name-only \${baseSha}...HEAD\`, { encoding: "utf8" })
            .split("\\n")
            .filter((f) => /\\.(md|txt|json|ya?ml|ts|py)$/i.test(f));

          const estimateTokens = (text) => Math.ceil((text || "").length / 4);
          let baseTokens = 0;
          let prTokens = 0;
          let unstablePrefix = false;

          for (const file of changed) {
            let before = "";
            try { before = execSync(\`git show \${baseSha}:\${file}\`, { encoding: "utf8" }); } catch {}
            const after = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
            baseTokens += estimateTokens(before);
            prTokens += estimateTokens(after);
            if (/\\{\\{\\s*(timestamp|now|request_id|uuid)\\s*\\}\\}/i.test(after.slice(0, 600))) {
              unstablePrefix = true;
            }
          }

          const deltaTokens = prTokens - baseTokens;
          const deltaPct = baseTokens > 0 ? (deltaTokens / baseTokens) * 100 : 0;
          const reqs = Number(process.env.TOKENOPS_MONTHLY_REQUESTS);
          const cacheHit = Number(process.env.TOKENOPS_CACHE_HIT_PCT) / 100;
          const discount = 1 - Number(process.env.TOKENOPS_EDP_DISCOUNT_PCT) / 100;
          const effectiveRatePerMtok = 3.0 * discount * (1 - cacheHit * 0.9);
          const monthlyDeltaUsd = (deltaTokens / 1_000_000) * reqs * effectiveRatePerMtok;

          const failed =
            deltaPct > Number(process.env.TOKENOPS_MAX_DELTA_PCT) ||
            monthlyDeltaUsd > Number(process.env.TOKENOPS_MAX_DELTA_USD) ||
            prTokens > Number(process.env.TOKENOPS_MAX_INPUT_CLIFF) ||
            (process.env.TOKENOPS_REQUIRE_CACHE_PREFIX === "true" && unstablePrefix);

          const summary = [
            "### TokenOps PR Cost-Gate Report",
            \`- **Model:** \\\`\${process.env.TOKENOPS_MODEL}\\\`\`,
            \`- **Token Delta:** \${deltaTokens >= 0 ? "+" : ""}\${deltaTokens.toLocaleString()} tokens (\${deltaPct.toFixed(1)}%)\`,
            \`- **Projected Monthly Impact:** \${monthlyDeltaUsd >= 0 ? "+" : "-"}$\${Math.abs(monthlyDeltaUsd).toFixed(2)}/mo\`,
            \`- **Cache Prefix Stability:** \${unstablePrefix ? "FAIL (dynamic token in head)" : "PASS"}\`,
            \`- **Verdict:** \${failed ? "BLOCKED — exceeds FinOps threshold" : "PASSED"}\`,
          ].join("\\n");

          fs.writeFileSync("tokenops-pr-report.md", summary);
          if (failed) {
            console.error(summary);
            process.exit(1);
          }
          console.log(summary);
          EOF

      - name: Post PR Cost-Gate Comment
        if: always()
        uses: actions/github-script@v7
        with:
          script: |
            const fs = require("node:fs");
            const body = fs.existsSync("tokenops-pr-report.md")
              ? fs.readFileSync("tokenops-pr-report.md", "utf8")
              : "TokenOps Cost-Gate completed.";
            await github.rest.issues.createComment({
              owner: context.repo.owner,
              repo: context.repo.repo,
              issue_number: context.issue.number,
              body,
            });`;

  return {
    filename: `tokenops-cost-gate.yml`,
    language: "yaml",
    title: "GitHub Actions PR Token Cost-Gate Workflow",
    summary: `Blocks PRs exceeding +${maxDeltaPct}% tokens or +$${maxDeltaUsd}/mo across ${monthlyReqs.toLocaleString()} monthly runs.`,
    content,
  };
}

export function generateOtelFocusSdkSnippet(input: DeployConfigInput): GeneratedDeployArtifact {
  const slug = sanitizeSlug(input.orgSlug);
  const tags =
    input.requiredFocusTags.length > 0
      ? input.requiredFocusTags
      : ["team_slug", "cost_center", "workload"];
  const endpoint =
    input.otelExporterEndpoint.trim() || "https://otel-collector.internal:4318/v1/traces";

  if (input.sdkLanguage === "python") {
    const requiredList = tags.map((t) => `"${t}"`).join(", ");
    const content = `# TokenOps Atlas — OpenTelemetry GenAI + FinOps FOCUS 1.2 Python Wrapper
# Org: ${slug} | Environment: ${input.environment}
from __future__ import annotations
from dataclasses import dataclass
from typing import Any, Callable, Dict
from opentelemetry import trace
from opentelemetry.exporter.otlp.proto.http.trace_exporter import OTLPSpanExporter
from opentelemetry.sdk.resources import Resource
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.trace.export import BatchSpanProcessor

REQUIRED_FOCUS_TAGS = (${requiredList},)
BREAKER_USD_PER_MIN = ${input.breakerUsdPerMin.toFixed(2)}
EDP_DISCOUNT_MULTIPLIER = ${(1 - Math.max(0, Math.min(60, input.enterpriseDiscountPct)) / 100).toFixed(2)}
REJECT_UNTAGGED = ${input.rejectUntaggedRequests ? "True" : "False"}

provider = TracerProvider(resource=Resource.create({
    "service.name": "${slug}-llm-gateway",
    "deployment.environment": "${input.environment}",
}))
provider.add_span_processor(BatchSpanProcessor(OTLPSpanExporter(endpoint="${endpoint}")))
trace.set_tracer_provider(provider)
tracer = trace.get_tracer("tokenops.finops.focus")


@dataclass
class FocusMetadata:
${tags.map((t) => `    ${t}: str`).join("\n")}


def invoke_with_focus_telemetry(
    model_id: str,
    meta: Dict[str, str],
    fn: Callable[[], Any],
    input_rate_per_mtok: float = 3.0,
    output_rate_per_mtok: float = 15.0,
) -> Any:
    missing = [k for k in REQUIRED_FOCUS_TAGS if not meta.get(k)]
    if missing and REJECT_UNTAGGED:
        raise ValueError(f"Missing required FinOps FOCUS 1.2 tags: {', '.join(missing)}")

    with tracer.start_as_current_span("gen_ai.chat.completions") as span:
        span.set_attribute("gen_ai.request.model", model_id)
        span.set_attribute("finops.focus.version", "1.2")
        span.set_attribute("finops.org_slug", "${slug}")
        for key in REQUIRED_FOCUS_TAGS:
            span.set_attribute(f"finops.{key}", meta.get(key, "unallocated"))

        response = fn()
        usage = getattr(response, "usage", None)
        in_tok = getattr(usage, "prompt_tokens", 0) or 0
        out_tok = getattr(usage, "completion_tokens", 0) or 0
        cached_tok = getattr(getattr(usage, "prompt_tokens_details", None), "cached_tokens", 0) or 0
        uncached_in = max(0, in_tok - cached_tok)

        cost_usd = (
            (uncached_in / 1_000_000) * input_rate_per_mtok
            + (cached_tok / 1_000_000) * (input_rate_per_mtok * 0.1)
            + (out_tok / 1_000_000) * output_rate_per_mtok
        ) * EDP_DISCOUNT_MULTIPLIER

        span.set_attribute("gen_ai.usage.input_tokens", in_tok)
        span.set_attribute("gen_ai.usage.cached_input_tokens", cached_tok)
        span.set_attribute("gen_ai.usage.output_tokens", out_tok)
        span.set_attribute("finops.billed_cost_usd", round(cost_usd, 6))
        if cost_usd > BREAKER_USD_PER_MIN:
            span.add_event("tokenops.circuit_breaker.threshold_exceeded", {"cost_usd": cost_usd})
        return response`;

    return {
      filename: `tokenops_focus_telemetry.py`,
      language: "python",
      title: "Python OpenTelemetry + FOCUS 1.2 Wrapper",
      summary: `Instruments GenAI spans with ${tags.length} mandatory FOCUS 1.2 attributes and EDP-adjusted cost telemetry.`,
      content,
    };
  }

  const requiredTs = tags.map((t) => `"${t}"`).join(", ");
  const content = `// TokenOps Atlas — OpenTelemetry GenAI + FinOps FOCUS 1.2 TypeScript Middleware
// Org: ${slug} | Environment: ${input.environment}
import { trace, SpanStatusCode } from "@opentelemetry/api";

export const REQUIRED_FOCUS_TAGS = [${requiredTs}] as const;
export type FocusTagKey = (typeof REQUIRED_FOCUS_TAGS)[number];

export interface FocusCallMetadata {
${tags.map((t) => `  ${t}: string;`).join("\n")}
}

export interface TokenUsageSnapshot {
  inputTokens: number;
  cachedInputTokens?: number;
  outputTokens: number;
}

const tracer = trace.getTracer("${slug}-finops-focus", "1.2.0");
const EDP_MULTIPLIER = ${(1 - Math.max(0, Math.min(60, input.enterpriseDiscountPct)) / 100).toFixed(2)};
const REJECT_UNTAGGED = ${input.rejectUntaggedRequests ? "true" : "false"};
const BREAKER_USD_PER_MIN = ${input.breakerUsdPerMin.toFixed(2)};
export const OTEL_COLLECTOR_ENDPOINT = "${endpoint}";

export async function withFocusTelemetry<T extends { usage?: TokenUsageSnapshot }>(
  modelId: string,
  metadata: Partial<FocusCallMetadata>,
  rates: { inputPerMtok: number; outputPerMtok: number; cachedInputPerMtok?: number },
  execute: () => Promise<T>,
): Promise<T> {
  const missing = REQUIRED_FOCUS_TAGS.filter((key) => !metadata[key]?.trim());
  if (missing.length > 0 && REJECT_UNTAGGED) {
    throw new Error(\`FinOps FOCUS tag violation: missing \${missing.join(", ")}\`);
  }

  return tracer.startActiveSpan("gen_ai.request", async (span) => {
    try {
      span.setAttribute("gen_ai.request.model", modelId);
      span.setAttribute("finops.focus.version", "1.2");
      span.setAttribute("finops.org_slug", "${slug}");
      span.setAttribute("deployment.environment", "${input.environment}");

      for (const key of REQUIRED_FOCUS_TAGS) {
        span.setAttribute(\`finops.\${key}\`, metadata[key]?.trim() || "unallocated");
      }

      const result = await execute();
      const usage = result.usage;
      if (usage) {
        const cached = Math.min(usage.inputTokens, usage.cachedInputTokens ?? 0);
        const uncached = Math.max(0, usage.inputTokens - cached);
        const cachedRate = rates.cachedInputPerMtok ?? rates.inputPerMtok * 0.1;
        const billedUsd =
          ((uncached / 1_000_000) * rates.inputPerMtok +
            (cached / 1_000_000) * cachedRate +
            (usage.outputTokens / 1_000_000) * rates.outputPerMtok) *
          EDP_MULTIPLIER;

        span.setAttribute("gen_ai.usage.input_tokens", usage.inputTokens);
        span.setAttribute("gen_ai.usage.cached_input_tokens", cached);
        span.setAttribute("gen_ai.usage.output_tokens", usage.outputTokens);
        span.setAttribute("finops.billed_cost_usd", Number(billedUsd.toFixed(6)));

        if (billedUsd > BREAKER_USD_PER_MIN) {
          span.addEvent("tokenops.circuit_breaker.tripped", {
            "finops.billed_cost_usd": billedUsd,
            "finops.breaker_threshold_usd": BREAKER_USD_PER_MIN,
          });
        }
      }
      return result;
    } catch (error) {
      span.setStatus({
        code: SpanStatusCode.ERROR,
        message: error instanceof Error ? error.message : "LLM request failed",
      });
      throw error;
    } finally {
      span.end();
    }
  });
}`;

  return {
    filename: `tokenops-focus-telemetry.ts`,
    language: "typescript",
    title: "TypeScript OpenTelemetry + FOCUS 1.2 Middleware",
    summary: `Wraps LLM calls with GenAI spans, ${tags.length} enforced FOCUS 1.2 tags, and EDP-adjusted cost attribution.`,
    content,
  };
}

export function estimateDeployGovernanceImpact(input: DeployConfigInput): DeployGovernanceImpact {
  const cap = Math.max(100, input.monthlyHardCapUsd);
  const breakerFactor = input.autoFallbackOnTrip ? 0.14 : 0.08;
  const cliffBonus = input.blockContextCliffTokens <= 150_000 ? 0.04 : 0.01;
  const estimatedMonthlyRiskAvoidanceUsd = Math.round(cap * (breakerFactor + cliffBonus));

  const ciWasteRate = input.ciFailOnCacheInstability ? 0.065 : 0.04;
  const estimatedCiWastePreventedUsd = Math.round(
    Math.max(input.ciMaxMonthlyDeltaUsd * 1.5, cap * ciWasteRate),
  );

  const tagCoverage = Math.min(
    100,
    Math.round((input.requiredFocusTags.length / ALL_FOCUS_TAGS.length) * 100),
  );
  const estimatedTagVisibilityLiftPct = input.rejectUntaggedRequests
    ? tagCoverage
    : Math.round(tagCoverage * 0.72);

  let guardrailChecksCount = 0;
  if (input.autoFallbackOnTrip) guardrailChecksCount += 1;
  if (input.enablePiiRedaction) guardrailChecksCount += 1;
  if (input.requireZdr) guardrailChecksCount += 1;
  if (input.ciFailOnCacheInstability) guardrailChecksCount += 1;
  if (input.rejectUntaggedRequests) guardrailChecksCount += 1;
  if (input.requiredFocusTags.length >= 4) guardrailChecksCount += 1;

  return {
    estimatedMonthlyRiskAvoidanceUsd,
    estimatedCiWastePreventedUsd,
    estimatedTagVisibilityLiftPct,
    totalMonthlyGovernanceValueUsd: estimatedMonthlyRiskAvoidanceUsd + estimatedCiWastePreventedUsd,
    guardrailChecksCount,
  };
}
