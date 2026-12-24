import { useMemo, useState } from "react";
import { BarChart3, Check, Copy, Download, RefreshCw } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { useChartTheme } from "@/lib/chart-theme";
import {
  buildVarianceBridge,
  buildVarianceBridgeMarkdown,
  type VarianceBridgeInput,
} from "@/lib/variance-bridge";

export function VarianceBridgeWaterfallPanel({
  actualSpendHintUsd,
}: {
  actualSpendHintUsd?: number;
}) {
  const { profile, formatMoney } = useWorkspace();
  const chartTheme = useChartTheme();

  const [input, setInput] = useState<VarianceBridgeInput>(() => {
    const plan = Math.max(10_000, profile.monthlyAiBudgetUsd);
    const actual = Math.max(10_000, Math.round(actualSpendHintUsd ?? profile.monthlyAiSpendUsd));
    return {
      periodLabel: "Q4 2026",
      plannedBudgetUsd: plan,
      actualSpendUsd: actual,
      volumeGrowthDeltaUsd: Math.round(plan * 0.24),
      modelMixDeltaUsd: Math.round(plan * 0.08),
      cliffAndReasoningDeltaUsd: Math.round(plan * 0.05),
      retryLoopWasteUsd: Math.round(plan * 0.04),
      promptCacheSavingsUsd: Math.round(plan * 0.2),
      batchAndRoutingSavingsUsd: Math.round(plan * 0.14),
    };
  });
  const [copied, setCopied] = useState(false);

  const result = useMemo(() => buildVarianceBridge(input), [input]);

  const syncFromWorkspace = () => {
    const plan = Math.max(10_000, profile.monthlyAiBudgetUsd);
    const actual = Math.max(10_000, Math.round(actualSpendHintUsd ?? profile.monthlyAiSpendUsd));
    const cacheShare = Math.min(0.45, (profile.cacheHitRatePct / 100) * 0.35);
    setInput((prev) => ({
      ...prev,
      plannedBudgetUsd: plan,
      actualSpendUsd: actual,
      promptCacheSavingsUsd: Math.round(plan * cacheShare),
    }));
  };

  const handleCopyMarkdown = async () => {
    const md = buildVarianceBridgeMarkdown({
      orgName: profile.orgName,
      periodLabel: input.periodLabel,
      input,
      result,
      formatMoney,
    });
    try {
      await navigator.clipboard.writeText(md);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked
    }
  };

  const handleExportCsv = () => {
    const headers = ["Step", "Kind", "DeltaUsd", "CumulativeUsd"];
    const rows = result.steps.map((s) => [
      s.label,
      s.kind,
      Math.round(s.deltaUsd),
      s.cumulativeUsd,
    ]);
    const csv = [headers, ...rows].map((r) => r.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `variance-bridge-${input.periodLabel.toLowerCase().replace(/\s+/g, "-")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const updateNum = (key: keyof VarianceBridgeInput, value: string) => {
    const parsed = Number(value);
    setInput((prev) => ({ ...prev, [key]: Number.isFinite(parsed) ? parsed : 0 }));
  };

  return (
    <section
      id="variance-bridge"
      className="rounded-xl border border-border bg-card p-6"
      aria-labelledby="variance-bridge-heading"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
        <div className="max-w-2xl">
          <div className="flex items-center gap-1.5 font-mono text-xs font-semibold tracking-wider text-primary uppercase">
            <BarChart3 size={13} aria-hidden="true" />
            <span>CFO QBR Artifact · Price / Volume / Mix Bridge</span>
          </div>
          <h2 id="variance-bridge-heading" className="mt-1 text-xl font-semibold text-foreground">
            Cost Variance Bridge Waterfall Chart
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Decompose exact variance between Planned Budget and Actual Spend across volume growth,
            model mix, long-context cliffs, retry loops, caching, and tiered routing.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={syncFromWorkspace} className="secondary-action text-xs">
            <RefreshCw size={13} aria-hidden="true" />
            <span>Sync Workspace</span>
          </button>
          <button
            type="button"
            onClick={() => void handleCopyMarkdown()}
            className="secondary-action text-xs"
          >
            {copied ? (
              <Check size={13} aria-hidden="true" />
            ) : (
              <Copy size={13} aria-hidden="true" />
            )}
            <span>{copied ? "Copied Narrative" : "Copy (.md)"}</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="primary-action button-action text-xs"
          >
            <Download size={13} aria-hidden="true" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Inputs */}
      <div className="mt-4 grid gap-3 rounded-lg border border-border bg-surface-1 p-4 sm:grid-cols-3 lg:grid-cols-5">
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">
          Period Label
          <input
            type="text"
            value={input.periodLabel}
            onChange={(e) => setInput((prev) => ({ ...prev, periodLabel: e.target.value }))}
            className="rounded-lg border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
          />
        </label>
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">
          Planned Budget ($)
          <input
            type="number"
            value={input.plannedBudgetUsd}
            onChange={(e) => updateNum("plannedBudgetUsd", e.target.value)}
            className="rounded-lg border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
          />
        </label>
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">
          Actual Spend ($)
          <input
            type="number"
            value={input.actualSpendUsd}
            onChange={(e) => updateNum("actualSpendUsd", e.target.value)}
            className="rounded-lg border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
          />
        </label>
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">
          Volume Growth (+)
          <input
            type="number"
            value={input.volumeGrowthDeltaUsd}
            onChange={(e) => updateNum("volumeGrowthDeltaUsd", e.target.value)}
            className="rounded-lg border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
          />
        </label>
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">
          Model Mix (+ / -)
          <input
            type="number"
            value={input.modelMixDeltaUsd}
            onChange={(e) => updateNum("modelMixDeltaUsd", e.target.value)}
            className="rounded-lg border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
          />
        </label>
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">
          Cliffs / Thinking (+)
          <input
            type="number"
            value={input.cliffAndReasoningDeltaUsd}
            onChange={(e) => updateNum("cliffAndReasoningDeltaUsd", e.target.value)}
            className="rounded-lg border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
          />
        </label>
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">
          Retry / Loop Waste (+)
          <input
            type="number"
            value={input.retryLoopWasteUsd}
            onChange={(e) => updateNum("retryLoopWasteUsd", e.target.value)}
            className="rounded-lg border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
          />
        </label>
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">
          Cache Hit Savings (-)
          <input
            type="number"
            min={0}
            value={input.promptCacheSavingsUsd}
            onChange={(e) => updateNum("promptCacheSavingsUsd", e.target.value)}
            className="rounded-lg border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
          />
        </label>
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">
          Batch &amp; Routing (-)
          <input
            type="number"
            min={0}
            value={input.batchAndRoutingSavingsUsd}
            onChange={(e) => updateNum("batchAndRoutingSavingsUsd", e.target.value)}
            className="rounded-lg border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
          />
        </label>
        <div className="flex flex-col justify-center rounded-lg border border-border bg-card px-3 py-1.5 font-mono text-xs">
          <span className="text-muted-foreground">Total Variance</span>
          <span
            className={`text-sm font-bold ${
              result.totalVarianceUsd > 0 ? "text-risk" : "text-saving"
            }`}
          >
            {result.totalVarianceUsd >= 0 ? "+" : ""}
            {formatMoney(result.totalVarianceUsd)} ({result.totalVariancePct >= 0 ? "+" : ""}
            {result.totalVariancePct.toFixed(1)}%)
          </span>
        </div>
      </div>

      {/* Floating Waterfall Chart */}
      <div className="mt-5 rounded-lg border border-border bg-surface-1 p-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-foreground">
            Variance Bridge: {input.periodLabel} ({formatMoney(input.plannedBudgetUsd)} →{" "}
            {formatMoney(input.actualSpendUsd)})
          </span>
          <div className="flex items-center gap-3 font-mono text-muted-foreground">
            <span className="text-money-text">■ Anchor</span>
            <span className="text-risk">■ Cost Increase</span>
            <span className="text-saving">■ Savings Lever</span>
          </div>
        </div>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={result.steps} margin={{ top: 10, right: 16, left: 0, bottom: 4 }}>
              <CartesianGrid stroke={chartTheme.grid} vertical={false} />
              <XAxis
                dataKey="label"
                stroke={chartTheme.axis}
                tick={{ fontFamily: chartTheme.mono, fontSize: 11 }}
              />
              <YAxis
                stroke={chartTheme.axis}
                tick={{ fontFamily: chartTheme.mono, fontSize: 11 }}
                tickFormatter={(v: number) => `$${v >= 1000 ? `${(v / 1000).toFixed(0)}k` : v}`}
              />
              <Tooltip
                contentStyle={chartTheme.tooltip}
                formatter={(value: number, name: string, item) => {
                  if (name === "baseUsd") return null;
                  const payload = item?.payload as { kind?: string; deltaUsd?: number } | undefined;
                  if (payload?.kind === "anchor")
                    return [formatMoney(payload.deltaUsd ?? value), "Total"];
                  const delta = payload?.deltaUsd ?? value;
                  return [`${delta >= 0 ? "+" : ""}${formatMoney(delta)}`, "Impact"];
                }}
              />
              <Bar dataKey="baseUsd" stackId="wf" fill="transparent" isAnimationActive={false} />
              <Bar dataKey="heightUsd" stackId="wf" radius={[4, 4, 0, 0]}>
                {result.steps.map((step) => (
                  <Cell
                    key={step.id}
                    fill={
                      step.kind === "anchor"
                        ? chartTheme.money
                        : step.kind === "increase"
                          ? chartTheme.risk
                          : chartTheme.saving
                    }
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </section>
  );
}
