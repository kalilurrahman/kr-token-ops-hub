/**
 * Browser-safe Token Incident Post-Mortem & Blameless RCA Generator.
 * Quantifies financial blast radius from LLM burn incidents, pairs with archetype-specific
 * engineering & gateway guardrails, and renders Markdown / Jira post-mortem artifacts.
 */

export type IncidentArchetypeId =
  | "cache-prefix-drift"
  | "agent-infinite-loop"
  | "context-cliff-repricing"
  | "unbounded-grounding"
  | "retry-storm-429";

export interface IncidentArchetype {
  id: IncidentArchetypeId;
  label: string;
  severityDefault: "SEV-1" | "SEV-2" | "SEV-3";
  summaryTemplate: string;
  rootCauseTemplate: string;
  defaultBaselineHourlyUsd: number;
  defaultPeakHourlyUsd: number;
  defaultDurationHours: number;
  preventionGuardrails: readonly { owner: string; action: string; artifact: string }[];
}

export const INCIDENT_ARCHETYPES: readonly IncidentArchetype[] = [
  {
    id: "cache-prefix-drift",
    label: "Prompt Cache-Prefix Drift",
    severityDefault: "SEV-2",
    summaryTemplate:
      "A dynamic timestamp/request-ID injected above the static system prompt invalidated prompt caching across production traffic, causing a 6× spike in billable input tokens.",
    rootCauseTemplate:
      "Middleware prepended per-request trace metadata before the cached system prompt and MCP tool schemas, forcing cache-write surcharges on every turn.",
    defaultBaselineHourlyUsd: 42,
    defaultPeakHourlyUsd: 265,
    defaultDurationHours: 14,
    preventionGuardrails: [
      {
        owner: "AI Platform",
        action: "Add Prompt Linter CI check blocking volatile tokens in first 2K prefix chars",
        artifact: "Governance Prompt Linter + GitHub Action",
      },
      {
        owner: "SRE / Gateway",
        action: "Alert when rolling 15-min cache hit rate drops below 40%",
        artifact: "Circuit-Breaker Rule (cache_hit_pct < 40)",
      },
      {
        owner: "App Eng",
        action: "Move user metadata & timestamps to final user turn message",
        artifact: "Prompt Assembly Template",
      },
    ],
  },
  {
    id: "agent-infinite-loop",
    label: "Runaway Multi-Agent Tool Loop",
    severityDefault: "SEV-1",
    summaryTemplate:
      "An autonomous coding/triage agent entered a recursive tool-retry cycle after receiving malformed schema responses, repeating 40+ turns with growing inherited context.",
    rootCauseTemplate:
      "Agent orchestrator lacked a hard per-run max-turn limit and cumulative dollar circuit breaker; each retry appended full stack traces to conversation history.",
    defaultBaselineHourlyUsd: 65,
    defaultPeakHourlyUsd: 640,
    defaultDurationHours: 6,
    preventionGuardrails: [
      {
        owner: "Agent Platform",
        action: "Enforce max_turns=12 and per-run $1.50 hard dollar cap in orchestrator",
        artifact: "Envoy / LiteLLM Policy YAML",
      },
      {
        owner: "SRE / FinOps",
        action: "Enable halt_circuit rule when agent_loop_turns > 10",
        artifact: "Circuit-Breaker Webhook (PagerDuty)",
      },
      {
        owner: "App Eng",
        action: "Truncate tool error outputs to 1,500 chars and deduplicate repeated calls",
        artifact: "Tool Result Compactor Middleware",
      },
    ],
  },
  {
    id: "context-cliff-repricing",
    label: "Long-Context Cliff Repricing (2× / 5×)",
    severityDefault: "SEV-2",
    summaryTemplate:
      "Long customer threads crossed the provider's 100K/200K/272K long-context threshold, silently repricing the entire request (input + output) at 2×–5× tier rates.",
    rootCauseTemplate:
      "Conversation memory and RAG chunks were appended without rolling summarization or token-budget gating before dispatch.",
    defaultBaselineHourlyUsd: 55,
    defaultPeakHourlyUsd: 310,
    defaultDurationHours: 18,
    preventionGuardrails: [
      {
        owner: "AI Platform",
        action: "Trigger rolling thread compaction at 80% of provider cliff threshold",
        artifact: "Context Budget Gate",
      },
      {
        owner: "FinOps",
        action: "Monitor context_tokens > 95K alert rule in OTel telemetry",
        artifact: "OTel GenAI + FOCUS Policy",
      },
      {
        owner: "Search / RAG",
        action: "Add cross-encoder reranker to prune top-20 chunks down to top-5",
        artifact: "RAG Reranker Pipeline",
      },
    ],
  },
  {
    id: "unbounded-grounding",
    label: "Unbounded Search Grounding & Tool Fees",
    severityDefault: "SEV-2",
    summaryTemplate:
      "Built-in web search grounding fired on routine FAQ and internal-doc queries, generating unexpected per-request grounding surcharges outside token budgets.",
    rootCauseTemplate:
      "Grounding tool flag was enabled globally at the gateway default level rather than gated behind low-confidence RAG retrieval fallback.",
    defaultBaselineHourlyUsd: 38,
    defaultPeakHourlyUsd: 195,
    defaultDurationHours: 24,
    preventionGuardrails: [
      {
        owner: "AI Platform",
        action: "Disable default web grounding; invoke only when local vector score < 0.72",
        artifact: "Cascade Confidence Router",
      },
      {
        owner: "FinOps",
        action: "Track non-token tool surcharges separately in monthly invoice reconciliation",
        artifact: "Tracker Invoice Reconciler",
      },
    ],
  },
  {
    id: "retry-storm-429",
    label: "HTTP 429 Retry Storm & Frontier Failover",
    severityDefault: "SEV-1",
    summaryTemplate:
      "Aggressive client retries during a PTU rate-limit spike triggered automatic failover from utility tier to a 10× more expensive frontier reasoning model.",
    rootCauseTemplate:
      "Fallback routing chain pointed directly to flagship reasoning SKU without exponential backoff jitter or tier-matched secondary region.",
    defaultBaselineHourlyUsd: 80,
    defaultPeakHourlyUsd: 590,
    defaultDurationHours: 5,
    preventionGuardrails: [
      {
        owner: "SRE / Gateway",
        action: "Pair fallback routes with same-tier cross-region SKUs before escalating",
        artifact: "Envoy / Portkey Failover Policy",
      },
      {
        owner: "Capacity / FinOps",
        action: "Enable PayGo spillover burst on PTU baseline with hourly spend cap",
        artifact: "PTU Capacity Plan",
      },
    ],
  },
];

export interface IncidentRcaInput {
  incidentId: string;
  orgName: string;
  archetypeId: IncidentArchetypeId;
  severity: "SEV-1" | "SEV-2" | "SEV-3";
  serviceName: string;
  affectedModel: string;
  incidentDate: string;
  baselineHourlyUsd: number;
  peakHourlyUsd: number;
  durationHours: number;
  detectionMinutes: number;
  mitigationMinutes: number;
  summary: string;
  rootCause: string;
  expectedRecurrencePerYear: number;
}

export interface IncidentRcaReport {
  baselineExpectedUsd: number;
  actualBurnUsd: number;
  excessBlastRadiusUsd: number;
  burnMultiplier: number;
  annualizedRiskPreventedUsd: number;
  mttrMinutes: number;
  archetype: IncidentArchetype;
  markdown: string;
  jiraDescription: string;
}

export function buildIncidentRcaReport(
  input: IncidentRcaInput,
  formatMoney: (usd: number) => string,
): IncidentRcaReport {
  const archetype =
    INCIDENT_ARCHETYPES.find((a) => a.id === input.archetypeId) ?? INCIDENT_ARCHETYPES[0];

  const baseHr = Math.max(
    0,
    Number.isFinite(input.baselineHourlyUsd) ? input.baselineHourlyUsd : 0,
  );
  const peakHr = Math.max(0, Number.isFinite(input.peakHourlyUsd) ? input.peakHourlyUsd : 0);
  const hours = Math.max(0.25, Number.isFinite(input.durationHours) ? input.durationHours : 1);
  const recurrences = Math.max(
    1,
    Math.min(
      24,
      Number.isFinite(input.expectedRecurrencePerYear) ? input.expectedRecurrencePerYear : 3,
    ),
  );

  const baselineExpectedUsd = baseHr * hours;
  const actualBurnUsd = peakHr * hours;
  const excessBlastRadiusUsd = Math.max(0, actualBurnUsd - baselineExpectedUsd);
  const burnMultiplier = baseHr > 0 ? peakHr / baseHr : 1;
  const annualizedRiskPreventedUsd = excessBlastRadiusUsd * recurrences;
  const mttrMinutes = Math.max(1, Math.round(input.detectionMinutes + input.mitigationMinutes));

  const markdown = [
    `# Blameless TokenOps Post-Mortem — ${input.incidentId}`,
    `**Organization:** ${input.orgName} | **Date:** ${input.incidentDate} | **Severity:** ${input.severity}`,
    `**Service:** ${input.serviceName} | **Model:** ${input.affectedModel} | **Taxonomy:** ${archetype.label}`,
    "",
    "## Financial Blast Radius",
    `- **Excess Token Spend (Blast Radius):** ${formatMoney(excessBlastRadiusUsd)} (${burnMultiplier.toFixed(1)}× normal burn over ${hours}h)`,
    `- **Actual Incident Burn:** ${formatMoney(actualBurnUsd)} vs. ${formatMoney(baselineExpectedUsd)} baseline`,
    `- **Time to Detect (MTTD):** ${input.detectionMinutes} min | **Total MTTR:** ${mttrMinutes} min`,
    `- **Annualized Recurrence Risk Avoided (after guardrails):** ${formatMoney(annualizedRiskPreventedUsd)}/yr (est. ${recurrences}×/yr)`,
    "",
    "## Incident Summary",
    input.summary.trim() || archetype.summaryTemplate,
    "",
    "## Blameless Root Cause",
    input.rootCause.trim() || archetype.rootCauseTemplate,
    "",
    "## Prevention Guardrails & Action Items",
    "| Status | Owner | Action | TokenOps Artifact |",
    "| --- | --- | --- | --- |",
    ...archetype.preventionGuardrails.map(
      (g) => `| [ ] Open | ${g.owner} | ${g.action} | ${g.artifact} |`,
    ),
    "",
    "---",
    "_Blameless FinOps RCA generated locally in TokenOps Atlas._",
  ].join("\n");

  const jiraDescription = [
    `h2. [${input.severity}] TokenOps RCA: ${archetype.label} (${input.serviceName})`,
    `*Blast Radius:* ${formatMoney(excessBlastRadiusUsd)} excess spend (${burnMultiplier.toFixed(1)}x baseline for ${hours}h)`,
    `*Model:* ${input.affectedModel} | *MTTD:* ${input.detectionMinutes}m | *MTTR:* ${mttrMinutes}m`,
    "",
    "h3. Root Cause",
    input.rootCause.trim() || archetype.rootCauseTemplate,
    "",
    "h3. Remediation Checklist",
    ...archetype.preventionGuardrails.map((g) => `* (${g.owner}) ${g.action} — [${g.artifact}]`),
  ].join("\n");

  return {
    baselineExpectedUsd,
    actualBurnUsd,
    excessBlastRadiusUsd,
    burnMultiplier,
    annualizedRiskPreventedUsd,
    mttrMinutes,
    archetype,
    markdown,
    jiraDescription,
  };
}
