/**
 * Browser-safe Interactive Multi-Agent Workflow DAG Cost & Retry Modeler.
 * Models branching fan-out, per-node model tiers, cache hit rates, geometric retry
 * amplification, P50 vs P95 tail cost per completed task, and critical-path latency.
 */

export type DagNodeStage = "planner" | "retriever" | "worker" | "tool" | "verifier" | "summarizer";

export interface AgentDagNode {
  id: string;
  name: string;
  stage: DagNodeStage;
  stageOrder: number;
  modelName: string;
  inputPricePerMtok: number;
  outputPricePerMtok: number;
  cachedInputPricePerMtok: number;
  inputTokens: number;
  outputTokens: number;
  cacheHitPct: number;
  fanOut: number;
  retryRatePct: number;
  latencyMs: number;
}

export interface AgentDagPreset {
  id: string;
  name: string;
  description: string;
  monthlyRuns: number;
  nodes: AgentDagNode[];
}

export interface EvaluatedDagNode {
  id: string;
  name: string;
  stage: DagNodeStage;
  stageOrder: number;
  modelName: string;
  expectedCalls: number;
  singleCallCostUsd: number;
  expectedCostPerRunUsd: number;
  retryWastePerRunUsd: number;
  p95CostPerRunUsd: number;
  costSharePct: number;
  expectedLatencyMs: number;
}

export interface AgentDagEvaluation {
  expectedCostPerRunUsd: number;
  p95CostPerRunUsd: number;
  retryWastePerRunUsd: number;
  retryWasteSharePct: number;
  monthlyCostUsd: number;
  monthlyP95ExposureUsd: number;
  monthlyRetryWasteUsd: number;
  criticalPathLatencyMs: number;
  totalExpectedLlmCalls: number;
  optimizedMonthlyCostUsd: number;
  optimizedMonthlySavingsUsd: number;
  optimizedSavingsPct: number;
  nodes: EvaluatedDagNode[];
}

export const AGENT_DAG_PRESETS: readonly AgentDagPreset[] = [
  {
    id: "rag-support-agent",
    name: "Enterprise RAG Support Agent",
    description:
      "Intent router → 3× parallel doc rerankers → frontier draft → compliance verifier → formatter.",
    monthlyRuns: 180_000,
    nodes: [
      {
        id: "rag-router",
        name: "Intent & Policy Router",
        stage: "planner",
        stageOrder: 1,
        modelName: "GPT-5.4 Mini",
        inputPricePerMtok: 0.75,
        outputPricePerMtok: 4.5,
        cachedInputPricePerMtok: 0.075,
        inputTokens: 2_800,
        outputTokens: 220,
        cacheHitPct: 70,
        fanOut: 1,
        retryRatePct: 2,
        latencyMs: 380,
      },
      {
        id: "rag-rerank",
        name: "Parallel Doc Reranker",
        stage: "retriever",
        stageOrder: 2,
        modelName: "Gemini 2.5 Flash",
        inputPricePerMtok: 0.3,
        outputPricePerMtok: 2.5,
        cachedInputPricePerMtok: 0.03,
        inputTokens: 6_500,
        outputTokens: 350,
        cacheHitPct: 45,
        fanOut: 3,
        retryRatePct: 5,
        latencyMs: 520,
      },
      {
        id: "rag-draft",
        name: "Answer Synthesis Worker",
        stage: "worker",
        stageOrder: 3,
        modelName: "Claude Sonnet 4.6",
        inputPricePerMtok: 3.0,
        outputPricePerMtok: 15.0,
        cachedInputPricePerMtok: 0.3,
        inputTokens: 14_000,
        outputTokens: 900,
        cacheHitPct: 40,
        fanOut: 1,
        retryRatePct: 12,
        latencyMs: 1_850,
      },
      {
        id: "rag-verifier",
        name: "Hallucination & Policy Judge",
        stage: "verifier",
        stageOrder: 4,
        modelName: "Claude Sonnet 4.6",
        inputPricePerMtok: 3.0,
        outputPricePerMtok: 15.0,
        cachedInputPricePerMtok: 0.3,
        inputTokens: 11_000,
        outputTokens: 320,
        cacheHitPct: 35,
        fanOut: 1,
        retryRatePct: 8,
        latencyMs: 920,
      },
    ],
  },
  {
    id: "coding-pr-agent",
    name: "Autonomous PR Coding Agent",
    description:
      "Repo planner → 4× parallel file analyzers → frontier patch coder → test-fix verifier → PR summary.",
    monthlyRuns: 45_000,
    nodes: [
      {
        id: "code-planner",
        name: "Task & Repo Planner",
        stage: "planner",
        stageOrder: 1,
        modelName: "Claude Sonnet 4.6",
        inputPricePerMtok: 3.0,
        outputPricePerMtok: 15.0,
        cachedInputPricePerMtok: 0.3,
        inputTokens: 18_000,
        outputTokens: 900,
        cacheHitPct: 50,
        fanOut: 1,
        retryRatePct: 5,
        latencyMs: 1_400,
      },
      {
        id: "code-search",
        name: "Parallel File & AST Reader",
        stage: "tool",
        stageOrder: 2,
        modelName: "GPT-5.4 Mini",
        inputPricePerMtok: 0.75,
        outputPricePerMtok: 4.5,
        cachedInputPricePerMtok: 0.075,
        inputTokens: 9_500,
        outputTokens: 450,
        cacheHitPct: 60,
        fanOut: 4,
        retryRatePct: 6,
        latencyMs: 680,
      },
      {
        id: "code-patch",
        name: "Patch Generation Worker",
        stage: "worker",
        stageOrder: 3,
        modelName: "Claude Opus 4.6",
        inputPricePerMtok: 5.0,
        outputPricePerMtok: 25.0,
        cachedInputPricePerMtok: 0.5,
        inputTokens: 32_000,
        outputTokens: 2_400,
        cacheHitPct: 45,
        fanOut: 1,
        retryRatePct: 24,
        latencyMs: 3_100,
      },
      {
        id: "code-verify",
        name: "CI Failure & Diff Verifier",
        stage: "verifier",
        stageOrder: 4,
        modelName: "Claude Sonnet 4.6",
        inputPricePerMtok: 3.0,
        outputPricePerMtok: 15.0,
        cachedInputPricePerMtok: 0.3,
        inputTokens: 22_000,
        outputTokens: 850,
        cacheHitPct: 55,
        fanOut: 1,
        retryRatePct: 18,
        latencyMs: 1_550,
      },
      {
        id: "code-summary",
        name: "PR Description Summarizer",
        stage: "summarizer",
        stageOrder: 5,
        modelName: "Claude Sonnet 4.6",
        inputPricePerMtok: 3.0,
        outputPricePerMtok: 15.0,
        cachedInputPricePerMtok: 0.3,
        inputTokens: 8_500,
        outputTokens: 550,
        cacheHitPct: 30,
        fanOut: 1,
        retryRatePct: 2,
        latencyMs: 750,
      },
    ],
  },
  {
    id: "research-swarm",
    name: "Deep Research Synthesis Swarm",
    description:
      "Query decomposer → 5× parallel source analysts → cross-check judge → executive brief writer.",
    monthlyRuns: 30_000,
    nodes: [
      {
        id: "res-decompose",
        name: "Query Decomposer",
        stage: "planner",
        stageOrder: 1,
        modelName: "GPT-5.4",
        inputPricePerMtok: 2.5,
        outputPricePerMtok: 15.0,
        cachedInputPricePerMtok: 0.25,
        inputTokens: 5_000,
        outputTokens: 600,
        cacheHitPct: 40,
        fanOut: 1,
        retryRatePct: 4,
        latencyMs: 950,
      },
      {
        id: "res-analysts",
        name: "Parallel Source Analysts",
        stage: "worker",
        stageOrder: 2,
        modelName: "Claude Sonnet 4.6",
        inputPricePerMtok: 3.0,
        outputPricePerMtok: 15.0,
        cachedInputPricePerMtok: 0.3,
        inputTokens: 16_000,
        outputTokens: 1_200,
        cacheHitPct: 25,
        fanOut: 5,
        retryRatePct: 10,
        latencyMs: 2_100,
      },
      {
        id: "res-judge",
        name: "Citation Cross-Check Judge",
        stage: "verifier",
        stageOrder: 3,
        modelName: "GPT-5.4",
        inputPricePerMtok: 2.5,
        outputPricePerMtok: 15.0,
        cachedInputPricePerMtok: 0.25,
        inputTokens: 24_000,
        outputTokens: 900,
        cacheHitPct: 35,
        fanOut: 1,
        retryRatePct: 14,
        latencyMs: 1_650,
      },
      {
        id: "res-writer",
        name: "Executive Brief Writer",
        stage: "summarizer",
        stageOrder: 4,
        modelName: "Claude Sonnet 4.6",
        inputPricePerMtok: 3.0,
        outputPricePerMtok: 15.0,
        cachedInputPricePerMtok: 0.3,
        inputTokens: 20_000,
        outputTokens: 2_200,
        cacheHitPct: 50,
        fanOut: 1,
        retryRatePct: 5,
        latencyMs: 2_300,
      },
    ],
  },
];

export function evaluateAgentDag(
  nodes: readonly AgentDagNode[],
  monthlyRuns: number,
  enterpriseDiscountPct = 0,
): AgentDagEvaluation {
  const safeRuns = Math.max(1, monthlyRuns);
  const edpMult = 1 - Math.min(0.6, Math.max(0, enterpriseDiscountPct / 100));

  let expectedCostPerRunUsd = 0;
  let p95CostPerRunUsd = 0;
  let retryWastePerRunUsd = 0;
  let totalExpectedLlmCalls = 0;
  let optimizedCostPerRunUsd = 0;

  const stageLatencyMap = new Map<number, number>();

  const preliminary = nodes.map((node) => {
    const fanOut = Math.max(1, Math.min(20, node.fanOut));
    const retryRate = Math.min(0.75, Math.max(0, node.retryRatePct / 100));
    const cacheHit = Math.min(0.95, Math.max(0, node.cacheHitPct / 100));

    const cachedIn = node.inputTokens * cacheHit;
    const uncachedIn = Math.max(0, node.inputTokens - cachedIn);

    const singleCallCostUsd =
      ((uncachedIn / 1_000_000) * Math.max(0, node.inputPricePerMtok) +
        (cachedIn / 1_000_000) * Math.max(0, node.cachedInputPricePerMtok) +
        (Math.max(0, node.outputTokens) / 1_000_000) * Math.max(0, node.outputPricePerMtok)) *
      edpMult;

    // Geometric retry multiplier capped at 4x
    const retryMultiplier = Math.min(4, 1 / (1 - retryRate));
    const expectedCalls = fanOut * retryMultiplier;
    const expectedCost = singleCallCostUsd * expectedCalls;
    const retryWaste = singleCallCostUsd * fanOut * Math.max(0, retryMultiplier - 1);

    // P95 tail multiplier: models burst retries at the 95th percentile
    const p95Multiplier =
      retryRate > 0
        ? Math.min(4.5, 1 + Math.ceil(Math.log(0.05) / Math.log(retryRate) - 1) * 0.55)
        : 1;
    const p95Cost = singleCallCostUsd * fanOut * Math.max(retryMultiplier, p95Multiplier);

    // Expected stage latency: retries add sequential latency while fan-out runs concurrently
    const expectedLatencyMs = Math.round(node.latencyMs * retryMultiplier);
    const prevStageLat = stageLatencyMap.get(node.stageOrder) ?? 0;
    stageLatencyMap.set(node.stageOrder, Math.max(prevStageLat, expectedLatencyMs));

    // Optimized counterfactual: tier non-worker nodes to small model + boost cache to >=70% + cap retry waste by 40%
    const isLightEligible = node.stage !== "worker";
    const optInRate = isLightEligible
      ? Math.min(node.inputPricePerMtok, 0.75)
      : node.inputPricePerMtok;
    const optOutRate = isLightEligible
      ? Math.min(node.outputPricePerMtok, 4.5)
      : node.outputPricePerMtok;
    const optCachedRate = isLightEligible
      ? Math.min(node.cachedInputPricePerMtok, 0.075)
      : node.cachedInputPricePerMtok;
    const optCacheHit = Math.max(cacheHit, 0.7);
    const optRetryRate = retryRate * 0.6;
    const optRetryMult = Math.min(4, 1 / (1 - optRetryRate));
    const optSingleCost =
      (((node.inputTokens * (1 - optCacheHit)) / 1_000_000) * optInRate +
        ((node.inputTokens * optCacheHit) / 1_000_000) * optCachedRate +
        (Math.max(0, node.outputTokens) / 1_000_000) * optOutRate) *
      edpMult;

    optimizedCostPerRunUsd += optSingleCost * fanOut * optRetryMult;
    expectedCostPerRunUsd += expectedCost;
    p95CostPerRunUsd += p95Cost;
    retryWastePerRunUsd += retryWaste;
    totalExpectedLlmCalls += expectedCalls;

    return {
      id: node.id,
      name: node.name,
      stage: node.stage,
      stageOrder: node.stageOrder,
      modelName: node.modelName,
      expectedCalls,
      singleCallCostUsd,
      expectedCostPerRunUsd: expectedCost,
      retryWastePerRunUsd: retryWaste,
      p95CostPerRunUsd: p95Cost,
      expectedLatencyMs,
    };
  });

  const evaluatedNodes: EvaluatedDagNode[] = preliminary.map((item) => ({
    ...item,
    costSharePct:
      expectedCostPerRunUsd > 0 ? (item.expectedCostPerRunUsd / expectedCostPerRunUsd) * 100 : 0,
  }));

  const criticalPathLatencyMs = [...stageLatencyMap.values()].reduce((acc, ms) => acc + ms, 0);
  const monthlyCostUsd = expectedCostPerRunUsd * safeRuns;
  const monthlyP95ExposureUsd = p95CostPerRunUsd * safeRuns;
  const monthlyRetryWasteUsd = retryWastePerRunUsd * safeRuns;
  const optimizedMonthlyCostUsd = Math.min(monthlyCostUsd, optimizedCostPerRunUsd * safeRuns);
  const optimizedMonthlySavingsUsd = Math.max(0, monthlyCostUsd - optimizedMonthlyCostUsd);
  const optimizedSavingsPct =
    monthlyCostUsd > 0 ? (optimizedMonthlySavingsUsd / monthlyCostUsd) * 100 : 0;

  return {
    expectedCostPerRunUsd,
    p95CostPerRunUsd,
    retryWastePerRunUsd,
    retryWasteSharePct:
      expectedCostPerRunUsd > 0 ? (retryWastePerRunUsd / expectedCostPerRunUsd) * 100 : 0,
    monthlyCostUsd,
    monthlyP95ExposureUsd,
    monthlyRetryWasteUsd,
    criticalPathLatencyMs,
    totalExpectedLlmCalls,
    optimizedMonthlyCostUsd,
    optimizedMonthlySavingsUsd,
    optimizedSavingsPct,
    nodes: evaluatedNodes,
  };
}
