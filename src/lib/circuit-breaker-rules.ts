export type CircuitMetricKey =
  "tokens_per_min" | "cost_per_min_usd" | "cache_hit_pct" | "agent_loop_turns" | "context_tokens";

export type CircuitOperator = "gt" | "lt";

export type CircuitAction =
  "webhook_alert" | "throttle_50" | "fallback_utility_model" | "halt_circuit";

export type WebhookTargetFormat = "slack" | "pagerduty" | "generic_json" | "envoy_yaml";

export interface CircuitBreakerRule {
  id: string;
  name: string;
  metric: CircuitMetricKey;
  operator: CircuitOperator;
  threshold: number;
  action: CircuitAction;
  webhookFormat: WebhookTargetFormat;
  webhookTargetLabel: string;
  enabled: boolean;
}

export interface LiveTelemetrySnapshot {
  orgName: string;
  modelName: string;
  scenarioLabel: string;
  tickIndex: number;
  tokensPerMin: number;
  costPerMinUsd: number;
  cacheHitPct: number;
  maxAgentLoopTurns: number;
  peakContextTokens: number;
}

export interface CircuitRuleEvaluation {
  rule: CircuitBreakerRule;
  observedValue: number;
  observedDisplay: string;
  thresholdDisplay: string;
  status: "disabled" | "nominal" | "warning" | "tripped";
  ratioToThreshold: number;
}

export interface CircuitEvaluationSummary {
  evaluations: CircuitRuleEvaluation[];
  trippedRules: CircuitRuleEvaluation[];
  warningRules: CircuitRuleEvaluation[];
  circuitHalted: boolean;
  fallbackActive: boolean;
  throttleFactor: number;
  highestAction: CircuitAction | "none";
}

export const DEFAULT_CIRCUIT_BREAKER_RULES: CircuitBreakerRule[] = [
  {
    id: "cb-velocity",
    name: "Swarm token velocity ceiling",
    metric: "tokens_per_min",
    operator: "gt",
    threshold: 350_000,
    action: "throttle_50",
    webhookFormat: "slack",
    webhookTargetLabel: "#ai-finops-alerts",
    enabled: true,
  },
  {
    id: "cb-burn",
    name: "Per-minute spend burn breaker",
    metric: "cost_per_min_usd",
    operator: "gt",
    threshold: 4.5,
    action: "halt_circuit",
    webhookFormat: "pagerduty",
    webhookTargetLabel: "TokenOps P1 Oncall",
    enabled: true,
  },
  {
    id: "cb-cache",
    name: "Prompt cache collapse floor",
    metric: "cache_hit_pct",
    operator: "lt",
    threshold: 45,
    action: "webhook_alert",
    webhookFormat: "slack",
    webhookTargetLabel: "#platform-llm-gateway",
    enabled: true,
  },
  {
    id: "cb-loops",
    name: "Agent tool-loop depth cap",
    metric: "agent_loop_turns",
    operator: "gt",
    threshold: 10,
    action: "fallback_utility_model",
    webhookFormat: "envoy_yaml",
    webhookTargetLabel: "envoy-ai-gateway-prod",
    enabled: true,
  },
  {
    id: "cb-cliff",
    name: "Long-context pricing cliff guard",
    metric: "context_tokens",
    operator: "gt",
    threshold: 100_000,
    action: "fallback_utility_model",
    webhookFormat: "generic_json",
    webhookTargetLabel: "finops-webhook-collector",
    enabled: true,
  },
];

const VALID_METRICS = new Set<CircuitMetricKey>([
  "tokens_per_min",
  "cost_per_min_usd",
  "cache_hit_pct",
  "agent_loop_turns",
  "context_tokens",
]);

const VALID_ACTIONS = new Set<CircuitAction>([
  "webhook_alert",
  "throttle_50",
  "fallback_utility_model",
  "halt_circuit",
]);

const VALID_WEBHOOKS = new Set<WebhookTargetFormat>([
  "slack",
  "pagerduty",
  "generic_json",
  "envoy_yaml",
]);

export function sanitizeCircuitBreakerRules(raw: unknown): CircuitBreakerRule[] {
  if (!Array.isArray(raw)) {
    return DEFAULT_CIRCUIT_BREAKER_RULES.map((rule) => ({ ...rule }));
  }
  const seen = new Set<string>();
  const clean: CircuitBreakerRule[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const r = item as Partial<CircuitBreakerRule>;
    const id =
      typeof r.id === "string" && r.id.trim().length > 0
        ? r.id.trim().slice(0, 64)
        : `cb-rule-${clean.length + 1}`;
    if (seen.has(id)) continue;
    seen.add(id);

    const metric: CircuitMetricKey =
      typeof r.metric === "string" && VALID_METRICS.has(r.metric as CircuitMetricKey)
        ? (r.metric as CircuitMetricKey)
        : "cost_per_min_usd";
    const operator: CircuitOperator = r.operator === "lt" ? "lt" : "gt";
    const threshold =
      typeof r.threshold === "number" && Number.isFinite(r.threshold)
        ? Math.max(0, r.threshold)
        : 10;
    const action: CircuitAction =
      typeof r.action === "string" && VALID_ACTIONS.has(r.action as CircuitAction)
        ? (r.action as CircuitAction)
        : "webhook_alert";
    const webhookFormat: WebhookTargetFormat =
      typeof r.webhookFormat === "string" &&
      VALID_WEBHOOKS.has(r.webhookFormat as WebhookTargetFormat)
        ? (r.webhookFormat as WebhookTargetFormat)
        : "slack";
    const name =
      typeof r.name === "string" && r.name.trim().length > 0
        ? r.name.trim().slice(0, 96)
        : "Custom breaker rule";
    const webhookTargetLabel =
      typeof r.webhookTargetLabel === "string" && r.webhookTargetLabel.trim().length > 0
        ? r.webhookTargetLabel.trim().slice(0, 80)
        : "#ai-finops-alerts";

    clean.push({
      id,
      name,
      metric,
      operator,
      threshold,
      action,
      webhookFormat,
      webhookTargetLabel,
      enabled: typeof r.enabled === "boolean" ? r.enabled : true,
    });
    if (clean.length >= 20) break;
  }
  return clean;
}

export function formatCircuitMetricValue(metric: CircuitMetricKey, value: number): string {
  switch (metric) {
    case "tokens_per_min":
      return `${Math.round(value).toLocaleString("en-US")} tok/m`;
    case "cost_per_min_usd":
      return `$${value.toFixed(2)}/m`;
    case "cache_hit_pct":
      return `${value.toFixed(1)}%`;
    case "agent_loop_turns":
      return `${Math.round(value)} turns`;
    case "context_tokens":
      return `${Math.round(value / 1000).toLocaleString("en-US")}K tok`;
  }
}

function readSnapshotMetric(snapshot: LiveTelemetrySnapshot, metric: CircuitMetricKey): number {
  switch (metric) {
    case "tokens_per_min":
      return snapshot.tokensPerMin;
    case "cost_per_min_usd":
      return snapshot.costPerMinUsd;
    case "cache_hit_pct":
      return snapshot.cacheHitPct;
    case "agent_loop_turns":
      return snapshot.maxAgentLoopTurns;
    case "context_tokens":
      return snapshot.peakContextTokens;
  }
}

const ACTION_SEVERITY: Record<CircuitAction, number> = {
  webhook_alert: 1,
  throttle_50: 2,
  fallback_utility_model: 3,
  halt_circuit: 4,
};

export function evaluateCircuitBreakerRules(
  rules: readonly CircuitBreakerRule[],
  snapshot: LiveTelemetrySnapshot,
): CircuitEvaluationSummary {
  const evaluations: CircuitRuleEvaluation[] = rules.map((rule) => {
    const observedValue = readSnapshotMetric(snapshot, rule.metric);
    const observedDisplay = formatCircuitMetricValue(rule.metric, observedValue);
    const thresholdDisplay = `${rule.operator === "gt" ? ">" : "<"} ${formatCircuitMetricValue(rule.metric, rule.threshold)}`;

    if (!rule.enabled) {
      return {
        rule,
        observedValue,
        observedDisplay,
        thresholdDisplay,
        status: "disabled",
        ratioToThreshold: 0,
      };
    }

    const safeThreshold = Math.max(0.0001, rule.threshold);
    let tripped = false;
    let warning = false;
    let ratio = 0;

    if (rule.operator === "gt") {
      ratio = observedValue / safeThreshold;
      tripped = observedValue > rule.threshold;
      warning = !tripped && ratio >= 0.82;
    } else {
      ratio = safeThreshold / Math.max(0.0001, observedValue);
      tripped = observedValue < rule.threshold;
      warning = !tripped && observedValue <= rule.threshold * 1.15;
    }

    return {
      rule,
      observedValue,
      observedDisplay,
      thresholdDisplay,
      status: tripped ? "tripped" : warning ? "warning" : "nominal",
      ratioToThreshold: ratio,
    };
  });

  const trippedRules = evaluations.filter((e) => e.status === "tripped");
  const warningRules = evaluations.filter((e) => e.status === "warning");

  let highestAction: CircuitAction | "none" = "none";
  let maxSeverity = 0;
  for (const item of trippedRules) {
    const sev = ACTION_SEVERITY[item.rule.action];
    if (sev > maxSeverity) {
      maxSeverity = sev;
      highestAction = item.rule.action;
    }
  }

  const circuitHalted = trippedRules.some((e) => e.rule.action === "halt_circuit");
  const fallbackActive =
    !circuitHalted && trippedRules.some((e) => e.rule.action === "fallback_utility_model");
  const throttleFactor = circuitHalted
    ? 0
    : trippedRules.some((e) => e.rule.action === "throttle_50")
      ? 0.5
      : 1;

  return {
    evaluations,
    trippedRules,
    warningRules,
    circuitHalted,
    fallbackActive,
    throttleFactor,
    highestAction,
  };
}

export function buildWebhookPayloadPreview(
  format: WebhookTargetFormat,
  snapshot: LiveTelemetrySnapshot,
  summary: CircuitEvaluationSummary,
): string {
  const activeAlerts =
    summary.trippedRules.length > 0 ? summary.trippedRules : summary.warningRules;
  const headline =
    summary.trippedRules.length > 0
      ? `[TRIPPED] ${summary.trippedRules.length} TokenOps circuit-breaker rule(s) fired on ${snapshot.orgName}`
      : `[NOMINAL] TokenOps telemetry heartbeat for ${snapshot.orgName}`;

  if (format === "slack") {
    return JSON.stringify(
      {
        channel: activeAlerts[0]?.rule.webhookTargetLabel ?? "#ai-finops-alerts",
        text: headline,
        blocks: [
          {
            type: "header",
            text: { type: "plain_text", text: headline },
          },
          {
            type: "section",
            fields: [
              { type: "mrkdwn", text: `*Model:*\n${snapshot.modelName}` },
              { type: "mrkdwn", text: `*Burn Rate:*\n$${snapshot.costPerMinUsd.toFixed(2)}/min` },
              {
                type: "mrkdwn",
                text: `*Token Velocity:*\n${Math.round(snapshot.tokensPerMin).toLocaleString("en-US")} tok/min`,
              },
              { type: "mrkdwn", text: `*Enforcement:*\n${summary.highestAction.toUpperCase()}` },
            ],
          },
          ...activeAlerts.map((a) => ({
            type: "context",
            elements: [
              {
                type: "mrkdwn",
                text: `Rule *${a.rule.name}* — observed ${a.observedDisplay} (threshold ${a.thresholdDisplay}) -> action: \`${a.rule.action}\``,
              },
            ],
          })),
        ],
      },
      null,
      2,
    );
  }

  if (format === "pagerduty") {
    return JSON.stringify(
      {
        routing_key: "<PAGERDUTY_INTEGRATION_KEY>",
        event_action: summary.trippedRules.length > 0 ? "trigger" : "resolve",
        dedup_key: `tokenops-${snapshot.orgName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${snapshot.modelName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
        payload: {
          summary: headline,
          severity: summary.circuitHalted ? "critical" : "warning",
          source: "tokenops-atlas-local-breaker",
          custom_details: {
            scenario: snapshot.scenarioLabel,
            tokens_per_min: Math.round(snapshot.tokensPerMin),
            cost_per_min_usd: Number(snapshot.costPerMinUsd.toFixed(3)),
            cache_hit_pct: Number(snapshot.cacheHitPct.toFixed(1)),
            max_agent_turns: snapshot.maxAgentLoopTurns,
            peak_context_tokens: snapshot.peakContextTokens,
            tripped_rules: summary.trippedRules.map((t) => ({
              id: t.rule.id,
              name: t.rule.name,
              action: t.rule.action,
              observed: t.observedDisplay,
              threshold: t.thresholdDisplay,
            })),
          },
        },
      },
      null,
      2,
    );
  }

  if (format === "envoy_yaml") {
    const enabled = summary.evaluations.filter((e) => e.rule.enabled);
    const maxTok =
      enabled.find((e) => e.rule.metric === "tokens_per_min")?.rule.threshold ?? 350_000;
    const maxTurns =
      enabled.find((e) => e.rule.metric === "agent_loop_turns")?.rule.threshold ?? 10;
    const maxCtx =
      enabled.find((e) => e.rule.metric === "context_tokens")?.rule.threshold ?? 100_000;
    return [
      "# Envoy AI Gateway + TokenOps Circuit-Breaker Policy",
      `# Generated locally for ${snapshot.orgName}`,
      "apiVersion: aigateway.envoyproxy.io/v1alpha1",
      "kind: AIGatewayRoute",
      "metadata:",
      `  name: ${snapshot.orgName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-circuit-guard`,
      "spec:",
      "  rateLimits:",
      "    - name: token-velocity-breaker",
      `      tokensPerMinute: ${Math.round(maxTok)}`,
      `      action: ${summary.circuitHalted ? "REJECT_429" : "THROTTLE_50"}`,
      "  agentGuardrails:",
      `    maxToolLoopTurns: ${Math.round(maxTurns)}`,
      `    compactContextAboveTokens: ${Math.round(maxCtx)}`,
      `    fallbackModelTier: "utility-fast"`,
      `    enforcementMode: "${summary.highestAction}"`,
    ].join("\n");
  }

  return JSON.stringify(
    {
      schema: "tokenops-circuit-webhook/v1",
      timestamp: new Date().toISOString(),
      organization: snapshot.orgName,
      model: snapshot.modelName,
      scenario: snapshot.scenarioLabel,
      tick: snapshot.tickIndex,
      enforcement: {
        highestAction: summary.highestAction,
        circuitHalted: summary.circuitHalted,
        fallbackActive: summary.fallbackActive,
        throttleFactor: summary.throttleFactor,
      },
      telemetry: {
        tokensPerMin: Math.round(snapshot.tokensPerMin),
        costPerMinUsd: Number(snapshot.costPerMinUsd.toFixed(4)),
        cacheHitPct: Number(snapshot.cacheHitPct.toFixed(1)),
        maxAgentLoopTurns: snapshot.maxAgentLoopTurns,
        peakContextTokens: snapshot.peakContextTokens,
      },
      trippedRules: summary.trippedRules.map((t) => ({
        id: t.rule.id,
        name: t.rule.name,
        metric: t.rule.metric,
        observed: t.observedDisplay,
        threshold: t.thresholdDisplay,
        action: t.rule.action,
      })),
    },
    null,
    2,
  );
}
