import { useMemo, useState } from "react";
import { Briefcase, Check, Layers } from "lucide-react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { useChartTheme } from "@/lib/chart-theme";
import {
  DEFAULT_MEMORY_COMPACTION_INPUT,
  simulateMemoryCompaction,
  type MemoryCompactionInput,
} from "@/lib/agent-memory-compaction";

export function AgentMemoryCompactionLab() {
  const { formatMoney, addBusinessCaseItem } = useWorkspace();
  const t = useChartTheme();
  const [input, setInput] = useState<MemoryCompactionInput>({
    ...DEFAULT_MEMORY_COMPACTION_INPUT,
  });
  const [added, setAdded] = useState(false);

  const result = useMemo(() => simulateMemoryCompaction(input), [input]);
  const full = result.strategies.find((s) => s.id === "full-history")!;
  const hier = result.strategies.find((s) => s.id === "hierarchical")!;
  const monthlySavings = Math.max(0, full.monthlyCostUsd - hier.monthlyCostUsd);

  const updateNum = (key: keyof MemoryCompactionInput, value: string) => {
    const n = Number(value);
    if (!Number.isFinite(n)) return;
    setInput((prev) => ({ ...prev, [key]: Math.max(0, n) }));
  };

  const handleAddToTray = () => {
    if (monthlySavings <= 0) return;
    addBusinessCaseItem({
      id: "agent-memory-compaction",
      title: `Adopt Hierarchical Memory Compaction (Every ${input.compactEveryNTurns} Turns)`,
      sourceTool: "Agent Memory Compaction Lab",
      sourcePath: "/optimize#memory-compaction",
      monthlyImpactUsd: Math.round(monthlySavings),
      implementationCostUsd: 3_500,
      category: "savings",
      notes: `Cuts ${input.maxTurns}-turn agent session cost by ${hier.savingsVsFullPct.toFixed(0)}% while retaining ~${hier.estimatedRecallPct}% recall.`,
    });
    setAdded(true);
    setTimeout(() => setAdded(false), 1800);
  };

  return (
    <section
      id="memory-compaction"
      className="mt-12 stack rounded-xl border border-border bg-card p-6"
      aria-labelledby="memory-compaction-heading"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
        <div className="max-w-2xl">
          <div className="flex items-center gap-1.5 font-mono text-xs font-semibold tracking-wider text-primary uppercase">
            <Layers size={13} aria-hidden="true" />
            <span>Optimize Lab · Multi-Turn Context Scaling</span>
          </div>
          <h2 id="memory-compaction-heading" className="mt-1 text-xl font-semibold text-foreground">
            Agent Memory Compaction Curve (5–60 Turns)
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Visualize quadratic input-token growth in long-running agents and compare Sliding
            Window, Hierarchical Summarization (including summary generation cost), and RAG Episodic
            Memory.
          </p>
        </div>

        <button
          type="button"
          disabled={monthlySavings <= 0}
          onClick={handleAddToTray}
          className="secondary-action whitespace-nowrap text-xs"
        >
          {added ? (
            <Check size={13} className="text-saving" aria-hidden="true" />
          ) : (
            <Briefcase size={13} aria-hidden="true" />
          )}
          <span>{added ? "Added to Tray" : "Add Compaction to Tray"}</span>
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="grid gap-3 rounded-lg border border-border bg-surface-1 p-4 sm:grid-cols-2 lg:col-span-4">
          <label className="grid gap-1 text-xs font-medium text-muted-foreground sm:col-span-2">
            Conversation Turns ({input.maxTurns})
            <input
              type="range"
              min={5}
              max={60}
              value={input.maxTurns}
              onChange={(e) => updateNum("maxTurns", e.target.value)}
              className="accent-primary"
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            Monthly Sessions
            <input
              type="number"
              value={input.monthlySessions}
              onChange={(e) => updateNum("monthlySessions", e.target.value)}
              className="rounded-md border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            Compact Every (N turns)
            <input
              type="number"
              min={3}
              max={30}
              value={input.compactEveryNTurns}
              onChange={(e) => updateNum("compactEveryNTurns", e.target.value)}
              className="rounded-md border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            Sliding Window (K turns)
            <input
              type="number"
              min={2}
              max={20}
              value={input.slidingWindowTurns}
              onChange={(e) => updateNum("slidingWindowTurns", e.target.value)}
              className="rounded-md border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            Summary Size (tokens)
            <input
              type="number"
              min={100}
              value={input.summaryTargetTokens}
              onChange={(e) => updateNum("summaryTargetTokens", e.target.value)}
              className="rounded-md border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            User Tokens / Turn
            <input
              type="number"
              value={input.userTurnTokens}
              onChange={(e) => updateNum("userTurnTokens", e.target.value)}
              className="rounded-md border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            RAG Chunks / Turn
            <input
              type="number"
              min={0}
              value={input.ragChunksPerTurn}
              onChange={(e) => updateNum("ragChunksPerTurn", e.target.value)}
              className="rounded-md border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>
        </div>

        <div className="flex flex-col gap-4 lg:col-span-8">
          <div className="h-[250px] rounded-lg border border-border bg-surface-1 p-3">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={result.curve}>
                <CartesianGrid stroke={t.grid} vertical={false} />
                <XAxis dataKey="label" stroke={t.axis} tick={{ fill: t.axis, fontSize: 12 }} />
                <YAxis stroke={t.axis} tick={{ fill: t.axis, fontSize: 12 }} />
                <Tooltip contentStyle={t.tooltip} />
                <Legend />
                <Line
                  type="monotone"
                  dataKey="fullHistoryTokens"
                  name="Full History (tok/turn)"
                  stroke={t.baseline}
                  strokeWidth={2}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="hierarchicalTokens"
                  name="Hierarchical Summary"
                  stroke={t.money}
                  strokeWidth={2.5}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="ragEpisodicTokens"
                  name="RAG Episodic Memory"
                  stroke={t.saving}
                  strokeWidth={2.5}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="slidingWindowTokens"
                  name="Sliding Window"
                  stroke={t.series[0]}
                  strokeWidth={2}
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>

          <div className="overflow-x-auto rounded-lg border border-border bg-surface-1">
            <table className="w-full min-w-[540px] border-collapse text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-border bg-card text-muted-foreground">
                  <th className="p-2.5 font-semibold text-foreground">Memory Strategy</th>
                  <th className="p-2.5 font-semibold text-foreground">Tokens / Session</th>
                  <th className="p-2.5 font-semibold text-foreground">Monthly Cost</th>
                  <th className="p-2.5 font-semibold text-foreground">Savings vs Full</th>
                  <th className="p-2.5 font-semibold text-foreground">Est. Recall</th>
                </tr>
              </thead>
              <tbody>
                {result.strategies.map((s) => (
                  <tr key={s.id} className="border-b border-border last:border-b-0">
                    <td className="p-2.5 font-medium text-foreground">{s.label}</td>
                    <td className="p-2.5 font-mono text-muted-foreground">
                      {s.totalTokensPerSession.toLocaleString()}
                    </td>
                    <td className="p-2.5 font-mono font-semibold text-foreground">
                      {formatMoney(s.monthlyCostUsd)}
                    </td>
                    <td className="p-2.5 font-mono text-saving">
                      {s.savingsVsFullPct > 0 ? `-${s.savingsVsFullPct.toFixed(1)}%` : "Baseline"}
                    </td>
                    <td className="p-2.5 font-mono text-money-text">{s.estimatedRecallPct}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  );
}
