import React, { useMemo, useState } from "react";
import { Check, Copy, RotateCcw, ShieldAlert } from "lucide-react";
import { FeaturePolicy } from "../types/tokenops";
import { formatCompactNumber, formatCurrency } from "../utils/costCalculator";

interface AgentTrajectoryStudioProps {
  companyName: string;
  features: FeaturePolicy[];
}

interface AgentStep {
  stepNumber: number;
  kind: "LLM Reasoning" | "MCP Tool Call" | "RAG Retrieval";
  actor: string;
  summary: string;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
  costUsd: number;
  isLoopRepeat?: boolean;
  isSensitiveTool?: boolean;
  compactionEligible?: boolean;
  payloadPreview: string;
}

interface AgentTraceScenario {
  id: string;
  name: string;
  framework: "LangGraph" | "OpenAI Agents SDK" | "Claude MCP Server";
  monthlyRuns: number;
  triggerSource: string;
  steps: AgentStep[];
}

const AGENT_SCENARIOS: AgentTraceScenario[] = [
  {
    id: "contract-redliner",
    name: "Enterprise Contract Redliner",
    framework: "LangGraph",
    monthlyRuns: 14_500,
    triggerSource: "Deal Desk MSA Review",
    steps: [
      {
        stepNumber: 1,
        kind: "LLM Reasoning",
        actor: "Claude Sonnet 5.6",
        summary: "Parse 38-page MSA PDF and extract liability clauses",
        inputTokens: 8_400,
        outputTokens: 920,
        latencyMs: 1_420,
        costUsd: 0.039,
        payloadPreview:
          "Plan: Locate indemnification, limitation of liability, and DPA addendum sections.",
      },
      {
        stepNumber: 2,
        kind: "RAG Retrieval",
        actor: "mcp://legal-playbook-search",
        summary: "Fetch approved fallback clauses from Legal Playbook KB",
        inputTokens: 1_850,
        outputTokens: 6_200,
        latencyMs: 310,
        costUsd: 0.008,
        compactionEligible: true,
        payloadPreview:
          "Returned 14 historical redline precedents (6,200 raw tokens including HTML headers).",
      },
      {
        stepNumber: 3,
        kind: "LLM Reasoning",
        actor: "Claude Sonnet 5.6",
        summary: "Draft counter-redlines against Section 9.2 cap",
        inputTokens: 16_450,
        outputTokens: 1_340,
        latencyMs: 2_180,
        costUsd: 0.069,
        compactionEligible: true,
        payloadPreview: "Drafted 3x annual fee cap counter-proposal; invoking schema validator.",
      },
      {
        stepNumber: 4,
        kind: "MCP Tool Call",
        actor: "mcp://clause-compliance-check",
        summary: "Validate clause diff against SOC2 & GDPR policy rules",
        inputTokens: 18_100,
        outputTokens: 1_240,
        latencyMs: 420,
        costUsd: 0.022,
        payloadPreview:
          "Warning: Sub-processor notice window is 15 days (policy requires 30 days).",
      },
      {
        stepNumber: 5,
        kind: "MCP Tool Call",
        actor: "mcp://clause-compliance-check",
        summary: "Retry compliance check with identical clause hash (loop #1)",
        inputTokens: 24_600,
        outputTokens: 1_240,
        latencyMs: 440,
        costUsd: 0.074,
        isLoopRepeat: true,
        compactionEligible: true,
        payloadPreview:
          "Duplicate tool hash 0x8f1a detected — agent re-submitted unchanged paragraph.",
      },
      {
        stepNumber: 6,
        kind: "MCP Tool Call",
        actor: "mcp://clause-compliance-check",
        summary: "Retry compliance check with identical clause hash (loop #2)",
        inputTokens: 31_400,
        outputTokens: 1_240,
        latencyMs: 465,
        costUsd: 0.094,
        isLoopRepeat: true,
        compactionEligible: true,
        payloadPreview:
          "Duplicate tool hash 0x8f1a detected (3rd consecutive call). Context now 32.6k.",
      },
      {
        stepNumber: 7,
        kind: "LLM Reasoning",
        actor: "Claude Sonnet 5.6",
        summary: "Synthesize final Word diff and executive risk memo",
        inputTokens: 39_800,
        outputTokens: 1_850,
        latencyMs: 3_410,
        costUsd: 0.147,
        compactionEligible: true,
        payloadPreview:
          "Generated redline summary memo with full conversation transcript appended.",
      },
    ],
  },
  {
    id: "tier2-support",
    name: "Tier-2 Billing & Refund Resolver",
    framework: "OpenAI Agents SDK",
    monthlyRuns: 28_000,
    triggerSource: "Zendesk Priority Escalation",
    steps: [
      {
        stepNumber: 1,
        kind: "LLM Reasoning",
        actor: "GPT-6.2 Sol",
        summary: "Classify billing dispute and inspect customer tier",
        inputTokens: 3_200,
        outputTokens: 480,
        latencyMs: 890,
        costUsd: 0.013,
        payloadPreview:
          "Customer reports duplicate annual invoice charge ($1,490). Fetching Stripe ledger.",
      },
      {
        stepNumber: 2,
        kind: "MCP Tool Call",
        actor: "mcp://stripe-ledger-read",
        summary: "Read last 24 invoices and payment intents for cus_92kA",
        inputTokens: 4_100,
        outputTokens: 9_400,
        latencyMs: 380,
        costUsd: 0.011,
        compactionEligible: true,
        payloadPreview: "Returned 24 raw JSON Stripe invoice objects (9,400 tokens of metadata).",
      },
      {
        stepNumber: 3,
        kind: "LLM Reasoning",
        actor: "GPT-6.2 Sol",
        summary: "Verify duplicate charge and compute pro-rated credit",
        inputTokens: 14_200,
        outputTokens: 690,
        latencyMs: 1_310,
        costUsd: 0.043,
        compactionEligible: true,
        payloadPreview:
          "Confirmed duplicate payment intent pi_3Qx81. Proposing $1,490 full refund.",
      },
      {
        stepNumber: 4,
        kind: "MCP Tool Call",
        actor: "mcp://stripe-issue-refund",
        summary: "Execute live Stripe refund ($1,490.00) on production ledger",
        inputTokens: 15_100,
        outputTokens: 320,
        latencyMs: 510,
        costUsd: 0.041,
        isSensitiveTool: true,
        payloadPreview:
          'POST /v1/refunds { payment_intent: "pi_3Qx81", amount: 149000 } — HIGH-RISK WRITE.',
      },
      {
        stepNumber: 5,
        kind: "LLM Reasoning",
        actor: "GPT-6.2 Sol",
        summary: "Compose customer resolution email and close Zendesk ticket",
        inputTokens: 17_800,
        outputTokens: 540,
        latencyMs: 1_120,
        costUsd: 0.05,
        compactionEligible: true,
        payloadPreview: "Drafted confirmation response referencing refund receipt and SLA credit.",
      },
    ],
  },
  {
    id: "sql-analyst",
    name: "Autonomous Revenue SQL Analyst",
    framework: "Claude MCP Server",
    monthlyRuns: 9_200,
    triggerSource: "Slack #revops-bi Bot",
    steps: [
      {
        stepNumber: 1,
        kind: "LLM Reasoning",
        actor: "Claude Sonnet 5.6",
        summary: "Translate natural language ARR cohort question into SQL",
        inputTokens: 4_600,
        outputTokens: 620,
        latencyMs: 1_040,
        costUsd: 0.023,
        payloadPreview: "SELECT account_id, segment, net_mrr FROM fct_subscriptions WHERE ...",
      },
      {
        stepNumber: 2,
        kind: "MCP Tool Call",
        actor: "mcp://snowflake-query-exec",
        summary: "Run unpaginated warehouse query without LIMIT clause",
        inputTokens: 5_400,
        outputTokens: 21_500,
        latencyMs: 2_840,
        costUsd: 0.045,
        isSensitiveTool: true,
        compactionEligible: true,
        payloadPreview:
          "Returned 4,200 unaggregated rows (21.5k tokens dumped directly into context).",
      },
      {
        stepNumber: 3,
        kind: "LLM Reasoning",
        actor: "Claude Sonnet 5.6",
        summary: "Attempt JSON aggregation over 21.5k raw row context",
        inputTokens: 27_900,
        outputTokens: 1_420,
        latencyMs: 3_190,
        costUsd: 0.105,
        compactionEligible: true,
        payloadPreview: "Parsing 4,200 rows inside LLM context window instead of SQL GROUP BY.",
      },
      {
        stepNumber: 4,
        kind: "MCP Tool Call",
        actor: "mcp://snowflake-query-exec",
        summary: "Re-run query after syntax mismatch on cohort_month",
        inputTokens: 30_400,
        outputTokens: 8_200,
        latencyMs: 1_910,
        costUsd: 0.098,
        isLoopRepeat: true,
        compactionEligible: true,
        payloadPreview: "Duplicate scan on fct_subscriptions without partition filter.",
      },
      {
        stepNumber: 5,
        kind: "LLM Reasoning",
        actor: "Claude Sonnet 5.6",
        summary: "Render Slack executive summary table",
        inputTokens: 39_100,
        outputTokens: 890,
        latencyMs: 2_610,
        costUsd: 0.131,
        compactionEligible: true,
        payloadPreview: "Finalized NRR breakdown: Enterprise 118.4%, Mid-Market 106.2%.",
      },
    ],
  },
];

type SdkTab = "langgraph" | "openai-agents" | "mcp-gateway";

export const AgentTrajectoryStudio: React.FC<AgentTrajectoryStudioProps> = ({
  companyName,
  features,
}) => {
  const [selectedScenarioId, setSelectedScenarioId] = useState(AGENT_SCENARIOS[0].id);
  const [selectedStepNumber, setSelectedStepNumber] = useState(5);

  // Live governance policy controls
  const [maxSteps, setMaxSteps] = useState(6);
  const [runCostCeilingUsd, setRunCostCeilingUsd] = useState(0.22);
  const [compactionTurn, setCompactionTurn] = useState(3);
  const [enableLoopBreaker, setEnableLoopBreaker] = useState(true);
  const [gateSensitiveTools, setGateSensitiveTools] = useState(true);

  const [sdkTab, setSdkTab] = useState<SdkTab>("langgraph");
  const [copiedSdk, setCopiedSdk] = useState(false);

  const activeScenario = useMemo(
    () => AGENT_SCENARIOS.find((s) => s.id === selectedScenarioId) ?? AGENT_SCENARIOS[0],
    [selectedScenarioId],
  );

  // Scale runs gently based on active company volume
  const volumeScale = useMemo(() => {
    const totalCalls = features.reduce((sum, f) => sum + f.monthlyCalls, 0);
    return Math.max(0.6, Math.min(2.2, totalCalls / 900_000));
  }, [features]);

  const evaluatedSteps = useMemo(() => {
    let runningCost = 0;
    let halted = false;
    let haltReason = "";
    let compactedSavingsTokens = 0;
    let peakUnconstrainedTokens = 0;
    let peakGovernedTokens = 0;
    let gatedToolCount = 0;
    let blockedLoopCount = 0;

    const steps = activeScenario.steps.map((step) => {
      const unconstrainedTokens = step.inputTokens + step.outputTokens;
      peakUnconstrainedTokens = Math.max(peakUnconstrainedTokens, step.inputTokens);

      if (halted) {
        return {
          ...step,
          governedTokens: 0,
          governedCostUsd: 0,
          status: haltReason,
          outcomeKind: "blocked" as const,
        };
      }

      if (step.stepNumber > maxSteps) {
        halted = true;
        haltReason = `Halted: Step Cap (${maxSteps})`;
        return {
          ...step,
          governedTokens: 0,
          governedCostUsd: 0,
          status: haltReason,
          outcomeKind: "blocked" as const,
        };
      }

      if (enableLoopBreaker && step.isLoopRepeat) {
        blockedLoopCount += 1;
        return {
          ...step,
          governedTokens: 0,
          governedCostUsd: 0,
          status: "Blocked: Repeat Tool Loop",
          outcomeKind: "blocked" as const,
        };
      }

      if (gateSensitiveTools && step.isSensitiveTool) {
        gatedToolCount += 1;
        return {
          ...step,
          governedTokens: Math.round(step.inputTokens * 0.25),
          governedCostUsd: Number((step.costUsd * 0.12).toFixed(3)),
          status: "Gated: Human Approval",
          outcomeKind: "gated" as const,
        };
      }

      const applyCompaction = step.compactionEligible && step.stepNumber >= compactionTurn;
      const effectiveInput = applyCompaction
        ? Math.round(step.inputTokens * 0.38)
        : step.inputTokens;
      const effectiveCost = applyCompaction
        ? Number((step.costUsd * 0.44).toFixed(3))
        : step.costUsd;

      if (runningCost + effectiveCost > runCostCeilingUsd) {
        halted = true;
        haltReason = `Halted: $${runCostCeilingUsd.toFixed(2)} Cap`;
        return {
          ...step,
          governedTokens: 0,
          governedCostUsd: 0,
          status: haltReason,
          outcomeKind: "blocked" as const,
        };
      }

      runningCost += effectiveCost;
      if (applyCompaction) {
        compactedSavingsTokens += step.inputTokens - effectiveInput;
      }
      peakGovernedTokens = Math.max(peakGovernedTokens, effectiveInput);

      return {
        ...step,
        governedTokens: effectiveInput + step.outputTokens,
        governedCostUsd: effectiveCost,
        status: applyCompaction ? "Compacted (-62% ctx)" : "Allowed",
        outcomeKind: applyCompaction ? ("compacted" as const) : ("allowed" as const),
      };
    });

    const unconstrainedCost = activeScenario.steps.reduce((s, x) => s + x.costUsd, 0);
    const governedCost = steps.reduce((s, x) => s + x.governedCostUsd, 0);
    const unconstrainedTokensTotal = activeScenario.steps.reduce(
      (s, x) => s + x.inputTokens + x.outputTokens,
      0,
    );
    const governedTokensTotal = steps.reduce((s, x) => s + x.governedTokens, 0);
    const savedCostPerRun = Math.max(0, unconstrainedCost - governedCost);
    const monthlyRunsScaled = Math.round(activeScenario.monthlyRuns * volumeScale);
    const monthlySavingsUsd = savedCostPerRun * monthlyRunsScaled;

    return {
      steps,
      unconstrainedCost,
      governedCost,
      savedCostPerRun,
      unconstrainedTokensTotal,
      governedTokensTotal,
      compactedSavingsTokens,
      peakUnconstrainedTokens,
      peakGovernedTokens,
      gatedToolCount,
      blockedLoopCount,
      monthlyRunsScaled,
      monthlySavingsUsd,
    };
  }, [
    activeScenario,
    maxSteps,
    runCostCeilingUsd,
    compactionTurn,
    enableLoopBreaker,
    gateSensitiveTools,
    volumeScale,
  ]);

  const activeStep =
    evaluatedSteps.steps.find((s) => s.stepNumber === selectedStepNumber) ??
    evaluatedSteps.steps[0];

  const handleResetDefaults = () => {
    setMaxSteps(6);
    setRunCostCeilingUsd(0.22);
    setCompactionTurn(3);
    setEnableLoopBreaker(true);
    setGateSensitiveTools(true);
  };

  const sdkSnippet = useMemo(() => {
    if (sdkTab === "langgraph") {
      return `import { withTokenOpsAgentGuard } from "@tokenops-atlas/langgraph";

export const governedGraph = withTokenOpsAgentGuard(workflow.compile(), {
  workspace: "${companyName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}",
  maxReasoningSteps: ${maxSteps},
  maxRunCostUsd: ${runCostCeilingUsd.toFixed(2)},
  compactToolOutputAfterTurn: ${compactionTurn},
  blockIdenticalToolLoops: ${enableLoopBreaker},
  requireHumanApprovalFor: ${gateSensitiveTools ? '["stripe-issue-refund", "snowflake-query-exec"]' : "[]"},
});`;
    }
    if (sdkTab === "openai-agents") {
      return `import { Agent, run } from "@openai/agents";
import { tokenOpsTraceGuard } from "@tokenops-atlas/openai-agents";

const result = await run(billingAgent, ticketPayload, {
  hooks: tokenOpsTraceGuard({
    maxTurns: ${maxSteps},
    hardBudgetUsd: ${runCostCeilingUsd.toFixed(2)},
    contextCompactionTurn: ${compactionTurn},
    loopHashBreaker: ${enableLoopBreaker},
    sensitiveToolGate: ${gateSensitiveTools},
  }),
});`;
    }
    return `# TokenOps MCP Governance Sidecar (mcp-policy.yaml)
mcpGateway:
  workspace: "${companyName}"
  circuitBreakers:
    maxStepsPerTrace: ${maxSteps}
    maxCostPerTraceUsd: ${runCostCeilingUsd.toFixed(2)}
    repeatToolCallHashLimit: ${enableLoopBreaker ? 1 : 99}
  contextCompaction:
    triggerTurn: ${compactionTurn}
    stripRawToolPayloadMetadata: true
  toolApprovals:
    mode: "${gateSensitiveTools ? "slack_interactive_gate" : "allow_all"}"
    protectedTools: ["mcp://stripe-issue-refund", "mcp://snowflake-query-exec"]`;
  }, [
    sdkTab,
    companyName,
    maxSteps,
    runCostCeilingUsd,
    compactionTurn,
    enableLoopBreaker,
    gateSensitiveTools,
  ]);

  const handleCopySdk = () => {
    navigator.clipboard?.writeText(sdkSnippet).catch(() => {});
    setCopiedSdk(true);
    setTimeout(() => setCopiedSdk(false), 2000);
  };

  const maxStepTokens = Math.max(
    1,
    ...activeScenario.steps.map((s) => s.inputTokens + s.outputTokens),
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500">
            {companyName} <span aria-hidden="true">·</span> Multi-Step Agent &amp; MCP Execution
            Control Plane
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            Agentic Trajectory &amp; MCP Governance
          </h1>
          <p className="mt-1 text-sm text-slate-600 max-w-2xl">
            Inspect multi-turn agent reasoning chains, compact runaway tool-output context bloat,
            stop infinite tool-call loops, and gate high-risk MCP actions before they touch
            production systems.
          </p>
        </div>

        <button
          type="button"
          onClick={handleResetDefaults}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset Recommended Policy
        </button>
      </div>

      {/* Scenario Selector Tabs */}
      <div
        role="tablist"
        aria-label="Agent trajectory scenarios"
        className="flex flex-wrap items-center gap-2"
      >
        {AGENT_SCENARIOS.map((sc) => {
          const isSelected = sc.id === activeScenario.id;
          return (
            <button
              key={sc.id}
              role="tab"
              aria-selected={isSelected}
              type="button"
              onClick={() => {
                setSelectedScenarioId(sc.id);
                setSelectedStepNumber(sc.steps[0].stepNumber);
              }}
              className={`rounded-lg border px-4 py-2 text-left text-xs transition-colors whitespace-nowrap shrink-0 ${
                isSelected
                  ? "border-slate-900 bg-slate-900 text-white"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <span className="font-semibold">{sc.name}</span>
              <span className={isSelected ? "text-slate-300" : "text-slate-400"}>
                {" "}
                · {sc.framework}
              </span>
            </button>
          );
        })}
      </div>

      {/* 4-Column KPI Impact Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Cost per Agent Run</p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-semibold text-teal-700 tabular-nums">
              ${evaluatedSteps.governedCost.toFixed(3)}
            </span>
            <span className="font-mono text-xs text-slate-400 line-through tabular-nums">
              ${evaluatedSteps.unconstrainedCost.toFixed(3)}
            </span>
          </div>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            -
            {evaluatedSteps.unconstrainedCost > 0
              ? ((evaluatedSteps.savedCostPerRun / evaluatedSteps.unconstrainedCost) * 100).toFixed(
                  0,
                )
              : 0}
            % per execution
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Projected Monthly Savings</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatCurrency(evaluatedSteps.monthlySavingsUsd)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            Across {formatCompactNumber(evaluatedSteps.monthlyRunsScaled)} runs / mo
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Peak Context Window</p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {formatCompactNumber(evaluatedSteps.peakGovernedTokens)}
            </span>
            <span className="font-mono text-xs text-slate-400 line-through tabular-nums">
              {formatCompactNumber(evaluatedSteps.peakUnconstrainedTokens)}
            </span>
          </div>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {formatCompactNumber(
              Math.max(
                0,
                evaluatedSteps.unconstrainedTokensTotal - evaluatedSteps.governedTokensTotal,
              ),
            )}{" "}
            tokens eliminated / run
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Guardrail Interventions</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {evaluatedSteps.blockedLoopCount + evaluatedSteps.gatedToolCount}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {evaluatedSteps.blockedLoopCount} loops stopped <span aria-hidden="true">·</span>{" "}
            {evaluatedSteps.gatedToolCount} MCP writes gated
          </p>
        </div>
      </div>

      {/* Live Guardrail Controls Bar */}
      <div className="rounded-lg border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Runtime Agent Guardrail Policies
            </h2>
            <p className="text-xs text-slate-500">
              Adjust thresholds to simulate real-time enforcement across{" "}
              {activeScenario.triggerSource}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setEnableLoopBreaker((v) => !v)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                enableLoopBreaker
                  ? "bg-teal-700 text-white"
                  : "border border-slate-200 bg-white text-slate-600"
              }`}
            >
              Loop Circuit-Breaker: {enableLoopBreaker ? "On" : "Off"}
            </button>
            <button
              type="button"
              onClick={() => setGateSensitiveTools((v) => !v)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                gateSensitiveTools
                  ? "bg-slate-900 text-white"
                  : "border border-slate-200 bg-white text-slate-600"
              }`}
            >
              MCP Write Approval Gate: {gateSensitiveTools ? "On" : "Off"}
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-6 md:grid-cols-3">
          <div>
            <div className="flex justify-between text-xs">
              <label htmlFor="agent-max-steps" className="font-medium text-slate-700">
                Max Reasoning Steps
              </label>
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                {maxSteps} turns
              </span>
            </div>
            <input
              id="agent-max-steps"
              type="range"
              min={2}
              max={10}
              step={1}
              value={maxSteps}
              onChange={(e) => setMaxSteps(Number(e.target.value))}
              className="mt-2 w-full accent-teal-700 cursor-pointer"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs">
              <label htmlFor="agent-cost-cap" className="font-medium text-slate-700">
                Per-Run Cost Ceiling
              </label>
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                ${runCostCeilingUsd.toFixed(2)}
              </span>
            </div>
            <input
              id="agent-cost-cap"
              type="range"
              min={0.05}
              max={0.6}
              step={0.01}
              value={runCostCeilingUsd}
              onChange={(e) => setRunCostCeilingUsd(Number(e.target.value))}
              className="mt-2 w-full accent-teal-700 cursor-pointer"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs">
              <label htmlFor="agent-compact-turn" className="font-medium text-slate-700">
                Auto-Compact Context At
              </label>
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                Turn {compactionTurn}+
              </span>
            </div>
            <input
              id="agent-compact-turn"
              type="range"
              min={2}
              max={8}
              step={1}
              value={compactionTurn}
              onChange={(e) => setCompactionTurn(Number(e.target.value))}
              className="mt-2 w-full accent-teal-700 cursor-pointer"
            />
          </div>
        </div>
      </div>

      {/* Trajectory Waterfall + Step Inspector & SDK Export */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Step-by-Step Waterfall */}
        <div className="rounded-lg border border-slate-200 bg-white lg:col-span-7">
          <div className="border-b border-slate-200 px-5 py-4">
            <h2 className="text-base font-semibold text-slate-900">
              Execution Trajectory Waterfall
            </h2>
            <p className="text-xs text-slate-500">
              Click any step to inspect context growth, tool payload, and policy action
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                  <th className="px-4 py-2.5 font-medium">Step</th>
                  <th className="px-3 py-2.5 font-medium">Actor / Tool</th>
                  <th className="px-3 py-2.5 font-medium">Context Bar</th>
                  <th className="px-3 py-2.5 text-right font-medium">Cost</th>
                  <th className="px-4 py-2.5 text-right font-medium">Policy Outcome</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {evaluatedSteps.steps.map((step) => {
                  const isSelected = activeStep?.stepNumber === step.stepNumber;
                  const barWidth = Math.max(
                    4,
                    Math.round(
                      ((step.governedTokens > 0 ? step.governedTokens : step.inputTokens) /
                        maxStepTokens) *
                        100,
                    ),
                  );
                  const barColor =
                    step.outcomeKind === "blocked"
                      ? "bg-red-300"
                      : step.outcomeKind === "gated"
                        ? "bg-amber-500"
                        : step.outcomeKind === "compacted"
                          ? "bg-teal-600"
                          : "bg-slate-700";

                  const statusColor =
                    step.outcomeKind === "blocked"
                      ? "text-red-700"
                      : step.outcomeKind === "gated"
                        ? "text-amber-700"
                        : step.outcomeKind === "compacted"
                          ? "text-teal-700"
                          : "text-slate-600";

                  return (
                    <tr
                      key={step.stepNumber}
                      onClick={() => setSelectedStepNumber(step.stepNumber)}
                      className={`cursor-pointer transition-colors ${
                        isSelected ? "bg-teal-50/60" : "hover:bg-slate-50"
                      }`}
                    >
                      <td className="px-4 py-3 font-mono font-semibold text-slate-900 tabular-nums">
                        #{step.stepNumber}
                      </td>
                      <td className="px-3 py-3">
                        <div className="font-mono text-slate-900">{step.actor}</div>
                        <div className="text-slate-500 truncate max-w-[200px]">
                          {step.kind} · {step.latencyMs}ms
                        </div>
                      </td>
                      <td className="px-3 py-3 min-w-[120px]">
                        <div className="h-2 w-full overflow-hidden rounded-sm bg-slate-100">
                          <div
                            className={`h-full rounded-sm ${barColor}`}
                            style={{ width: `${barWidth}%` }}
                          />
                        </div>
                        <div className="mt-1 font-mono text-[11px] text-slate-500 tabular-nums">
                          {step.governedTokens > 0
                            ? `${formatCompactNumber(step.governedTokens)} tok`
                            : "0 tok (stopped)"}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right font-mono font-medium text-slate-900 tabular-nums">
                        ${step.governedCostUsd.toFixed(3)}
                      </td>
                      <td className={`px-4 py-3 text-right font-medium ${statusColor}`}>
                        {step.status}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right Column: Step Payload Inspector + SDK Integration */}
        <div className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-5 flex flex-col justify-between space-y-5">
          {activeStep && (
            <div className="space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Step #{activeStep.stepNumber} Inspector
                  </h3>
                  <p className="text-xs text-slate-500">
                    {activeStep.kind} · {activeStep.actor}
                  </p>
                </div>
                {activeStep.isSensitiveTool && (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700">
                    <ShieldAlert className="h-3.5 w-3.5" />
                    Sensitive MCP Write
                  </span>
                )}
              </div>

              <p className="text-xs leading-relaxed text-slate-700">{activeStep.summary}</p>

              <div className="rounded-md bg-slate-50 p-3 font-mono text-[11px] text-slate-700 leading-relaxed">
                {activeStep.payloadPreview}
              </div>

              <div className="grid grid-cols-3 gap-3 border-t border-slate-100 pt-3 text-xs">
                <div>
                  <p className="text-slate-500">Raw Input</p>
                  <p className="mt-0.5 font-mono font-medium text-slate-900 tabular-nums">
                    {activeStep.inputTokens.toLocaleString()}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Governed</p>
                  <p className="mt-0.5 font-mono font-medium text-teal-700 tabular-nums">
                    {activeStep.governedTokens.toLocaleString()}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Decision</p>
                  <p className="mt-0.5 font-medium text-slate-900 truncate">{activeStep.status}</p>
                </div>
              </div>
            </div>
          )}

          {/* Drop-In SDK Middleware */}
          <div className="border-t border-slate-200 pt-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">Drop-In Agent Middleware</h3>
              <div className="flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 p-0.5">
                {(
                  [
                    { id: "langgraph", label: "LangGraph" },
                    { id: "openai-agents", label: "OpenAI SDK" },
                    { id: "mcp-gateway", label: "MCP YAML" },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSdkTab(t.id)}
                    className={`rounded px-2 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 ${
                      sdkTab === t.id
                        ? "bg-white text-slate-900 shadow-xs"
                        : "text-slate-500 hover:text-slate-900"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <pre className="overflow-x-auto rounded-md bg-slate-900 p-3.5 font-mono text-[11px] leading-relaxed text-slate-100">
              <code>{sdkSnippet}</code>
            </pre>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleCopySdk}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                {copiedSdk ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                    Copied Middleware
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy Integration Snippet
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
