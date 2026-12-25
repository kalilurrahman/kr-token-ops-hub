import { useState, useMemo } from "react";
import { Cpu, Zap, CheckCircle2, Sliders, Database, TrendingDown, Layers } from "lucide-react";
import { useWorkspace } from "@/components/WorkspaceProvider";

export function AgentMemoryBloatVisualizerPanel() {
  const { formatMoney, addBusinessCaseItem } = useWorkspace();
  const [activeSessionsDaily, setActiveSessionsDaily] = useState(2500);
  const [turnsPerSession, setTurnsPerSession] = useState(14);
  const [avgTokensPerTurn, setAvgTokensPerTurn] = useState(1200);
  const [compactionRatioPct, setCompactionRatioPct] = useState(65);
  const [addedItem, setAddedItem] = useState(false);

  // Without compaction: full chat history passed every turn O(N^2)
  const rawTokensPerSession = useMemo(() => {
    let sum = 0;
    for (let t = 1; t <= turnsPerSession; t++) {
      sum += t * avgTokensPerTurn;
    }
    return sum;
  }, [turnsPerSession, avgTokensPerTurn]);

  // With compaction: sliding window + summarized memory state
  const compactedTokensPerSession = useMemo(() => {
    const savedFactor = 1 - compactionRatioPct / 100;
    let sum = 0;
    for (let t = 1; t <= turnsPerSession; t++) {
      const tokensThisTurn =
        t > 4
          ? 4 * avgTokensPerTurn + (t - 4) * avgTokensPerTurn * savedFactor
          : t * avgTokensPerTurn;
      sum += tokensThisTurn;
    }
    return sum;
  }, [turnsPerSession, avgTokensPerTurn, compactionRatioPct]);

  const dailyRawTotalTokens = activeSessionsDaily * rawTokensPerSession;
  const dailyCompactedTotalTokens = activeSessionsDaily * compactedTokensPerSession;
  const dailySavedTokens = Math.max(0, dailyRawTotalTokens - dailyCompactedTotalTokens);
  const monthlySavingsUsd = ((dailySavedTokens * 30) / 1_000_000) * 3.5; // assuming $3.50 per M blended tokens

  const handlePushToTray = () => {
    addBusinessCaseItem({
      id: `agent-memory-compaction-${Date.now()}`,
      title: `Agentic Memory Compaction & KV Cache Optimization (${compactionRatioPct}% Reduction)`,
      sourceTool: "Ops Studio Agent Memory Visualizer",
      sourcePath: "/studio?section=agents",
      monthlyImpactUsd: Math.round(monthlySavingsUsd),
      implementationCostUsd: 3200,
      category: "savings",
      notes: `Compacted ${activeSessionsDaily.toLocaleString()} daily agent sessions across ${turnsPerSession} average turns. Saved ${(dailySavedTokens / 1_000_000).toFixed(1)}M daily tokens, saving $${Math.round(monthlySavingsUsd).toLocaleString()}/mo.`,
    });
    setAddedItem(true);
    setTimeout(() => setAddedItem(false), 2000);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-2xl border border-border/80 bg-card p-6 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-medium bg-primary/10 text-primary mb-2">
              <Cpu className="w-3.5 h-3.5" /> Studio Agent Labs & Memory Compaction
            </div>
            <h2 className="text-xl font-bold tracking-tight text-foreground">
              Agentic Multi-Turn Memory Compaction & Token Bloat Visualizer
            </h2>
            <p className="text-sm text-muted-foreground mt-1 max-w-2xl">
              Visualize quadratic context bloat in multi-turn agent loops and simulate sliding
              window summaries, KV cache retention, and semantic memory pruning.
            </p>
          </div>
          <button
            onClick={handlePushToTray}
            disabled={addedItem}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-primary-foreground font-medium text-sm shadow hover:bg-primary/90 transition disabled:opacity-50"
          >
            {addedItem ? <CheckCircle2 className="w-4 h-4" /> : <Zap className="w-4 h-4" />}
            {addedItem ? "Pushed to Case Tray!" : "Push to Business Case Tray"}
          </button>
        </div>
      </div>

      {/* Sliders Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-xl border border-border bg-card p-4">
          <label className="text-xs font-medium text-muted-foreground block mb-1">
            Daily Active Sessions:{" "}
            <span className="text-foreground font-semibold tabular-nums">
              {activeSessionsDaily.toLocaleString()}
            </span>
          </label>
          <input
            type="range"
            min="500"
            max="20000"
            step="500"
            value={activeSessionsDaily}
            onChange={(e) => setActiveSessionsDaily(Number(e.target.value))}
            className="w-full accent-primary cursor-pointer"
          />
        </div>

        <div className="rounded-xl border border-border bg-card p-4">
          <label className="text-xs font-medium text-muted-foreground block mb-1">
            Average Turns per Session:{" "}
            <span className="text-foreground font-semibold tabular-nums">
              {turnsPerSession} turns
            </span>
          </label>
          <input
            type="range"
            min="4"
            max="40"
            step="2"
            value={turnsPerSession}
            onChange={(e) => setTurnsPerSession(Number(e.target.value))}
            className="w-full accent-primary cursor-pointer"
          />
        </div>

        <div className="rounded-xl border border-border bg-card p-4">
          <label className="text-xs font-medium text-muted-foreground block mb-1">
            Memory Compaction Ratio:{" "}
            <span className="text-foreground font-semibold tabular-nums">
              {compactionRatioPct}%
            </span>
          </label>
          <input
            type="range"
            min="20"
            max="90"
            step="5"
            value={compactionRatioPct}
            onChange={(e) => setCompactionRatioPct(Number(e.target.value))}
            className="w-full accent-primary cursor-pointer"
          />
        </div>
      </div>

      {/* Comparison Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="rounded-2xl border border-border bg-card p-6 space-y-2">
          <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
            Raw Quadratic Tokens
          </div>
          <div className="text-2xl font-bold text-foreground tabular-nums">
            {(dailyRawTotalTokens / 1_000_000).toFixed(1)}M{" "}
            <span className="text-xs font-normal text-muted-foreground">tokens/day</span>
          </div>
          <p className="text-xs text-muted-foreground">
            Without compaction, full context replay causes severe latency spike and token cost
            bloat.
          </p>
        </div>

        <div className="rounded-2xl border border-primary/40 bg-primary/5 p-6 space-y-2">
          <div className="text-xs font-semibold text-primary uppercase tracking-wider">
            Estimated Monthly Savings
          </div>
          <div className="text-3xl font-black text-foreground tabular-nums">
            ${Math.round(monthlySavingsUsd).toLocaleString()}/mo
          </div>
          <p className="text-xs text-muted-foreground">
            Saved {(dailySavedTokens / 1_000_000).toFixed(1)}M daily tokens through smart
            compaction.
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-card p-6 space-y-2">
          <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
            Compacted Tokens
          </div>
          <div className="text-2xl font-bold text-saving tabular-nums">
            {(dailyCompactedTotalTokens / 1_000_000).toFixed(1)}M{" "}
            <span className="text-xs font-normal text-muted-foreground">tokens/day</span>
          </div>
          <p className="text-xs text-muted-foreground">
            Maintains semantic continuity while pruning redundant message history.
          </p>
        </div>
      </div>
    </div>
  );
}
