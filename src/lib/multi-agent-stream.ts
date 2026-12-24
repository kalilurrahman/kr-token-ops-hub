import {
  evaluateCircuitBreakerRules,
  type CircuitBreakerRule,
  type CircuitEvaluationSummary,
} from "@/lib/circuit-breaker-rules";
import { clampDiscountPct } from "@/lib/workspace-context";

export type SwarmFaultPreset =
  "nominal" | "cache-bust" | "retry-storm" | "runaway-loop" | "context-cliff";

export interface SwarmFaultMeta {
  id: SwarmFaultPreset;
  label: string;
  summary: string;
}

export const SWARM_FAULT_PRESETS: readonly SwarmFaultMeta[] = [
  {
    id: "nominal",
    label: "Nominal Swarm",
    summary: "Healthy 4-agent DAG with stable 74% prefix cache hit rate and bounded 4-turn loops.",
  },
  {
    id: "cache-bust",
    label: "Cache Prefix Bust",
    summary: "Dynamic timestamp injected into system prompt collapses prefix cache reads to ~18%.",
  },
  {
    id: "retry-storm",
    label: "Tool Retry Storm",
    summary: "Upstream MCP timeout triggers exponential parallel retries across worker agents.",
  },
  {
    id: "runaway-loop",
    label: "Runaway Agent Loop",
    summary: "Planner and Reviewer ping-pong past 14 turns with compounding chat history.",
  },
  {
    id: "context-cliff",
    label: "Long-Context Cliff",
    summary: "Unpruned RAG dumps push input context past 125K tokens, triggering 2x cliff rates.",
  },
];

export interface SwarmSimulationConfig {
  orgName: string;
  modelName: string;
  inputPricePerMtok: number;
  cachedInputPricePerMtok: number | null;
  outputPricePerMtok: number;
  longContextThreshold: number | null;
  longContextInputPrice: number | null;
  longContextOutputPrice: number | null;
  enterpriseDiscountPct: number;
  concurrentWorkflows: number;
  faultPreset: SwarmFaultPreset;
}

export interface AgentRoleTelemetry {
  role: "Orchestrator" | "Retriever" | "Coder" | "Verifier";
  inputTokens: number;
  cachedTokens: number;
  outputTokens: number;
  costUsd: number;
  turns: number;
}

export interface SwarmTickRecord {
  tick: number;
  label: string;
  unguardedTokensPerMin: number;
  guardedTokensPerMin: number;
  unguardedCostPerMinUsd: number;
  guardedCostPerMinUsd: number;
  savedUsdThisTick: number;
  cacheHitPct: number;
  maxAgentLoopTurns: number;
  peakContextTokens: number;
  roles: AgentRoleTelemetry[];
  evaluation: CircuitEvaluationSummary;
}

/** Deterministic lightweight oscillation so ticks look organic without Math.random flakiness. */
function wave(tick: number, phase = 0): number {
  return Math.sin(tick * 0.72 + phase) * 0.08 + Math.cos(tick * 0.37 + phase) * 0.05;
}

export function simulateSwarmTick(
  tick: number,
  config: SwarmSimulationConfig,
  rules: readonly CircuitBreakerRule[],
): SwarmTickRecord {
  const safeConcurrency = Math.max(1, Math.min(200, config.concurrentWorkflows));
  const discountFactor = 1 - clampDiscountPct(config.enterpriseDiscountPct) / 100;
  const jitter = 1 + wave(tick);

  let baseTurns = 4;
  let baseCachePct = 74;
  let retryMult = 1;
  let avgContextTokens = 28_000;

  if (config.faultPreset === "cache-bust") {
    baseCachePct = Math.max(12, 22 - (tick % 4) * 2);
    avgContextTokens = 44_000;
    baseTurns = 5;
  } else if (config.faultPreset === "retry-storm") {
    retryMult = 2.6 + Math.min(1.8, (tick % 8) * 0.25);
    baseCachePct = 52;
    baseTurns = 8;
    avgContextTokens = 46_000;
  } else if (config.faultPreset === "runaway-loop") {
    baseTurns = 9 + Math.min(11, tick % 12);
    retryMult = 1.45 + (baseTurns - 8) * 0.16;
    baseCachePct = 49;
    avgContextTokens = 62_000 + baseTurns * 4_500;
  } else if (config.faultPreset === "context-cliff") {
    avgContextTokens = 112_000 + (tick % 6) * 14_000;
    baseCachePct = 42;
    baseTurns = 6;
    retryMult = 1.3;
  }

  const peakContextTokens = Math.round(avgContextTokens * (1 + Math.max(0, wave(tick, 1.1))));
  const maxAgentLoopTurns = Math.max(1, Math.round(baseTurns));
  const cacheHitPct = Math.min(98, Math.max(5, baseCachePct + wave(tick, 2.3) * 18));
  const cacheFrac = cacheHitPct / 100;

  // Check if long-context cliff applies on unguarded model
  const cliffCrossed =
    config.longContextThreshold !== null && peakContextTokens > config.longContextThreshold;
  const effInRate =
    (cliffCrossed && config.longContextInputPrice !== null
      ? config.longContextInputPrice
      : config.inputPricePerMtok) * discountFactor;
  const effCachedRate =
    (config.cachedInputPricePerMtok !== null
      ? config.cachedInputPricePerMtok
      : config.inputPricePerMtok) *
    (cliffCrossed ? 1.5 : 1) *
    discountFactor;
  const effOutRate =
    (cliffCrossed && config.longContextOutputPrice !== null
      ? config.longContextOutputPrice
      : config.outputPricePerMtok) * discountFactor;

  const roleDefs: {
    role: AgentRoleTelemetry["role"];
    inWeight: number;
    outWeight: number;
    turnShare: number;
  }[] = [
    { role: "Orchestrator", inWeight: 0.22, outWeight: 0.18, turnShare: 0.25 },
    { role: "Retriever", inWeight: 0.31, outWeight: 0.14, turnShare: 0.2 },
    { role: "Coder", inWeight: 0.29, outWeight: 0.48, turnShare: 0.35 },
    { role: "Verifier", inWeight: 0.18, outWeight: 0.2, turnShare: 0.2 },
  ];

  const totalInput = Math.round(
    safeConcurrency * (avgContextTokens * 0.36) * retryMult * jitter * (baseTurns / 4),
  );
  const totalOutput = Math.round(safeConcurrency * 1_650 * retryMult * jitter * (baseTurns / 4));

  const roles: AgentRoleTelemetry[] = roleDefs.map((def) => {
    const inputTokens = Math.round(totalInput * def.inWeight);
    const cachedTokens = Math.round(inputTokens * cacheFrac);
    const uncachedTokens = Math.max(0, inputTokens - cachedTokens);
    const outputTokens = Math.round(totalOutput * def.outWeight);
    const costUsd =
      (uncachedTokens / 1_000_000) * effInRate +
      (cachedTokens / 1_000_000) * effCachedRate +
      (outputTokens / 1_000_000) * effOutRate;
    return {
      role: def.role,
      inputTokens,
      cachedTokens,
      outputTokens,
      costUsd,
      turns: Math.max(1, Math.round(maxAgentLoopTurns * def.turnShare)),
    };
  });

  const unguardedTokensPerMin = totalInput + totalOutput;
  const unguardedCostPerMinUsd = roles.reduce((sum, r) => sum + r.costUsd, 0);

  const evaluation = evaluateCircuitBreakerRules(rules, {
    orgName: config.orgName,
    modelName: config.modelName,
    scenarioLabel:
      SWARM_FAULT_PRESETS.find((p) => p.id === config.faultPreset)?.label ?? config.faultPreset,
    tickIndex: tick,
    tokensPerMin: unguardedTokensPerMin,
    costPerMinUsd: unguardedCostPerMinUsd,
    cacheHitPct,
    maxAgentLoopTurns,
    peakContextTokens,
  });

  // Compute guarded burn when circuit-breaker actions engage
  let guardedTokensPerMin = unguardedTokensPerMin;
  let guardedCostPerMinUsd = unguardedCostPerMinUsd;

  if (evaluation.circuitHalted) {
    // Hard circuit-break stops runaway loop after initial detection slice (~12% residual)
    guardedTokensPerMin = Math.round(unguardedTokensPerMin * 0.12);
    guardedCostPerMinUsd = unguardedCostPerMinUsd * 0.12;
  } else if (evaluation.fallbackActive) {
    // Utility model fallback + context compaction cuts unit cost ~72% and tokens ~30%
    guardedTokensPerMin = Math.round(unguardedTokensPerMin * 0.7 * evaluation.throttleFactor);
    guardedCostPerMinUsd = unguardedCostPerMinUsd * 0.28 * evaluation.throttleFactor;
  } else if (evaluation.throttleFactor < 1) {
    guardedTokensPerMin = Math.round(unguardedTokensPerMin * evaluation.throttleFactor);
    guardedCostPerMinUsd = unguardedCostPerMinUsd * evaluation.throttleFactor;
  }

  const savedUsdThisTick = Math.max(0, unguardedCostPerMinUsd - guardedCostPerMinUsd);

  return {
    tick,
    label: `T+${tick}m`,
    unguardedTokensPerMin,
    guardedTokensPerMin,
    unguardedCostPerMinUsd,
    guardedCostPerMinUsd,
    savedUsdThisTick,
    cacheHitPct,
    maxAgentLoopTurns,
    peakContextTokens,
    roles,
    evaluation,
  };
}

export function buildInitialSwarmTrace(
  count: number,
  config: SwarmSimulationConfig,
  rules: readonly CircuitBreakerRule[],
): SwarmTickRecord[] {
  const safeCount = Math.max(1, Math.min(40, count));
  const out: SwarmTickRecord[] = [];
  for (let i = 1; i <= safeCount; i += 1) {
    out.push(simulateSwarmTick(i, config, rules));
  }
  return out;
}
