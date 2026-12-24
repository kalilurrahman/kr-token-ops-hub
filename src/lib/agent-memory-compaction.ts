/**
 * Browser-safe Agent Memory Compaction Curve engine (5 to 60 turns).
 * Compares Full History (quadratic token growth), Sliding Window,
 * Hierarchical Summary Compaction, and RAG Episodic Memory.
 */

export interface MemoryCompactionInput {
  maxTurns: number;
  systemPromptTokens: number;
  userTurnTokens: number;
  assistantTurnTokens: number;
  slidingWindowTurns: number;
  compactEveryNTurns: number;
  summaryTargetTokens: number;
  ragChunksPerTurn: number;
  ragChunkTokens: number;
  inputPricePerMtok: number;
  outputPricePerMtok: number;
  monthlySessions: number;
}

export interface MemoryTurnPoint {
  turn: number;
  label: string;
  fullHistoryTokens: number;
  slidingWindowTokens: number;
  hierarchicalTokens: number;
  ragEpisodicTokens: number;
}

export interface MemoryStrategySummary {
  id: "full-history" | "sliding-window" | "hierarchical" | "rag-episodic";
  label: string;
  totalTokensPerSession: number;
  monthlyCostUsd: number;
  savingsVsFullPct: number;
  estimatedRecallPct: number;
}

export interface MemoryCompactionResult {
  curve: MemoryTurnPoint[];
  strategies: MemoryStrategySummary[];
  bestStrategy: MemoryStrategySummary;
}

export const DEFAULT_MEMORY_COMPACTION_INPUT: MemoryCompactionInput = {
  maxTurns: 40,
  systemPromptTokens: 2_200,
  userTurnTokens: 320,
  assistantTurnTokens: 480,
  slidingWindowTurns: 6,
  compactEveryNTurns: 8,
  summaryTargetTokens: 650,
  ragChunksPerTurn: 4,
  ragChunkTokens: 280,
  inputPricePerMtok: 3,
  outputPricePerMtok: 15,
  monthlySessions: 50_000,
};

export function simulateMemoryCompaction(input: MemoryCompactionInput): MemoryCompactionResult {
  const maxTurns = Math.min(60, Math.max(5, Math.round(input.maxTurns)));
  const sys = Math.max(0, input.systemPromptTokens);
  const perTurnDelta = Math.max(10, input.userTurnTokens + input.assistantTurnTokens);
  const windowK = Math.max(2, Math.round(input.slidingWindowTurns));
  const compactEvery = Math.max(3, Math.round(input.compactEveryNTurns));
  const summaryTok = Math.max(100, input.summaryTargetTokens);
  const ragTok = Math.max(0, input.ragChunksPerTurn * input.ragChunkTokens);

  let fullSum = 0;
  let slidingSum = 0;
  let hierSum = 0;
  let hierOverheadOut = 0;
  let ragSum = 0;
  let summaryCarry = 0;

  const curve: MemoryTurnPoint[] = [];

  for (let t = 1; t <= maxTurns; t += 1) {
    const fullTurnIn = sys + t * perTurnDelta;
    const slidingTurnIn = sys + Math.min(t, windowK) * perTurnDelta;

    const turnsSinceCompact = (t - 1) % compactEvery;
    if (t > 1 && turnsSinceCompact === 0) {
      summaryCarry = Math.min(summaryTok * 1.4, summaryCarry + summaryTok * 0.55);
      hierOverheadOut += summaryTok;
    }
    const hierTurnIn = sys + Math.round(summaryCarry) + (turnsSinceCompact + 1) * perTurnDelta;
    const ragTurnIn = sys + ragTok + Math.min(t, 2) * perTurnDelta;

    fullSum += fullTurnIn;
    slidingSum += slidingTurnIn;
    hierSum += hierTurnIn;
    ragSum += ragTurnIn;

    if (t === 1 || t % 5 === 0 || t === maxTurns) {
      curve.push({
        turn: t,
        label: `T${t}`,
        fullHistoryTokens: fullTurnIn,
        slidingWindowTokens: slidingTurnIn,
        hierarchicalTokens: hierTurnIn,
        ragEpisodicTokens: ragTurnIn,
      });
    }
  }

  const outTokensPerSession = maxTurns * Math.max(0, input.assistantTurnTokens);
  const sessions = Math.max(1, input.monthlySessions);
  const cost = (inTok: number, extraOutTok = 0) =>
    ((inTok / 1_000_000) * input.inputPricePerMtok +
      ((outTokensPerSession + extraOutTok) / 1_000_000) * input.outputPricePerMtok) *
    sessions;

  const fullCost = cost(fullSum);
  const savingsPct = (c: number) =>
    fullCost > 0 ? Math.max(0, ((fullCost - c) / fullCost) * 100) : 0;

  const strategies: MemoryStrategySummary[] = [
    {
      id: "full-history",
      label: "Full Uncompacted History",
      totalTokensPerSession: fullSum,
      monthlyCostUsd: fullCost,
      savingsVsFullPct: 0,
      estimatedRecallPct: 98,
    },
    {
      id: "sliding-window",
      label: `Sliding Window (Last ${windowK} turns)`,
      totalTokensPerSession: slidingSum,
      monthlyCostUsd: cost(slidingSum),
      savingsVsFullPct: savingsPct(cost(slidingSum)),
      estimatedRecallPct: Math.min(92, Math.round(45 + (windowK / maxTurns) * 55)),
    },
    {
      id: "hierarchical",
      label: `Hierarchical Summary (Every ${compactEvery} turns)`,
      totalTokensPerSession: hierSum + hierOverheadOut,
      monthlyCostUsd: cost(hierSum, hierOverheadOut),
      savingsVsFullPct: savingsPct(cost(hierSum, hierOverheadOut)),
      estimatedRecallPct: 89,
    },
    {
      id: "rag-episodic",
      label: `RAG Episodic Memory (Top ${input.ragChunksPerTurn} chunks)`,
      totalTokensPerSession: ragSum,
      monthlyCostUsd: cost(ragSum),
      savingsVsFullPct: savingsPct(cost(ragSum)),
      estimatedRecallPct: 86,
    },
  ];

  const bestStrategy = [...strategies].sort((a, b) => a.monthlyCostUsd - b.monthlyCostUsd)[0];

  return { curve, strategies, bestStrategy };
}
