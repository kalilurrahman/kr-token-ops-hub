import { useMemo, useState } from "react";
import { Briefcase, Check, TrendingDown } from "lucide-react";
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
  DEFAULT_FINETUNE_CROSSOVER_INPUT,
  simulateFinetuneCrossover,
  type FinetuneCrossoverInput,
} from "@/lib/finetune-crossover";

export function FinetuneCrossoverCalculator() {
  const { formatMoney, addBusinessCaseItem } = useWorkspace();
  const t = useChartTheme();
  const [input, setInput] = useState<FinetuneCrossoverInput>({
    ...DEFAULT_FINETUNE_CROSSOVER_INPUT,
  });
  const [added, setAdded] = useState(false);

  const result = useMemo(() => simulateFinetuneCrossover(input), [input]);

  const updateNum = (key: keyof FinetuneCrossoverInput, value: string) => {
    const n = Number(value);
    if (!Number.isFinite(n)) return;
    setInput((prev) => ({ ...prev, [key]: n }));
  };

  const handleAddToTray = () => {
    const monthlyAvg = Math.round(result.netAdvantageVsCachedUsd / (input.horizonMonths ?? 18));
    if (monthlyAvg <= 0) return;
    addBusinessCaseItem({
      id: "finetune-vs-cache-crossover",
      title: "Migrate High-Volume Prefix Workload to Fine-Tuned Model",
      sourceTool: "Fine-Tune vs Cache Crossover",
      sourcePath: "/calculator#finetune-crossover",
      monthlyImpactUsd: monthlyAvg,
      implementationCostUsd:
        input.datasetPrepOneTimeUsd + input.initialTrainingOneTimeUsd + input.evalGatePerCycleUsd,
      category: "savings",
      notes: `Break-even vs caching in month ${result.crossoverVsCachedMonth ?? "N/A"} across ${input.horizonMonths ?? 18}m horizon.`,
    });
    setAdded(true);
    setTimeout(() => setAdded(false), 1800);
  };

  const winnerLabel =
    result.winningStrategy === "fine-tuning"
      ? "Fine-Tuning Wins"
      : result.winningStrategy === "prompt-caching"
        ? "Prompt Caching Wins"
        : "PayGo Wins";

  return (
    <section
      id="finetune-crossover"
      className="stack rounded-xl border border-border bg-card p-6"
      aria-labelledby="finetune-crossover-heading"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
        <div className="max-w-2xl">
          <div className="flex items-center gap-1.5 font-mono text-xs font-semibold tracking-wider text-primary uppercase">
            <TrendingDown size={13} aria-hidden="true" />
            <span>Calculator #33 · Build vs. Rent Cumulative TCO</span>
          </div>
          <h2
            id="finetune-crossover-heading"
            className="mt-1 text-xl font-semibold text-foreground"
          >
            Fine-Tuning vs. Prompt-Caching Cumulative Crossover Chart
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Compare 18-month cumulative spend across Frontier PayGo, Prompt-Cached Frontier, and a
            Fine-Tuned Small Model — including dataset prep, eval gates, dedicated hosting floor,
            and quarterly drift re-training.
          </p>
        </div>

        <button
          type="button"
          onClick={handleAddToTray}
          disabled={result.netAdvantageVsCachedUsd <= 0}
          className="secondary-action whitespace-nowrap text-xs"
        >
          {added ? (
            <Check size={13} className="text-saving" aria-hidden="true" />
          ) : (
            <Briefcase size={13} aria-hidden="true" />
          )}
          <span>{added ? "Added to Tray" : "Add Advantage to Tray"}</span>
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="grid gap-3 rounded-lg border border-border bg-surface-1 p-4 sm:grid-cols-2 lg:col-span-4">
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            Starting Requests / Month
            <input
              type="number"
              value={input.monthlyRequests}
              onChange={(e) => updateNum("monthlyRequests", e.target.value)}
              className="rounded-md border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            Monthly Volume Growth (%)
            <input
              type="number"
              value={input.monthlyVolumeGrowthPct}
              onChange={(e) => updateNum("monthlyVolumeGrowthPct", e.target.value)}
              className="rounded-md border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            Static Prefix Tokens
            <input
              type="number"
              value={input.staticPrefixTokens}
              onChange={(e) => updateNum("staticPrefixTokens", e.target.value)}
              className="rounded-md border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            Cache Hit Rate (%)
            <input
              type="number"
              min={0}
              max={100}
              value={input.cacheHitRatePct}
              onChange={(e) => updateNum("cacheHitRatePct", e.target.value)}
              className="rounded-md border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            Dataset Prep One-Time ($)
            <input
              type="number"
              value={input.datasetPrepOneTimeUsd}
              onChange={(e) => updateNum("datasetPrepOneTimeUsd", e.target.value)}
              className="rounded-md border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            Initial SFT/LoRA Training ($)
            <input
              type="number"
              value={input.initialTrainingOneTimeUsd}
              onChange={(e) => updateNum("initialTrainingOneTimeUsd", e.target.value)}
              className="rounded-md border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            Hosting Floor ($/mo)
            <input
              type="number"
              value={input.finetuneMonthlyHostingFloorUsd}
              onChange={(e) => updateNum("finetuneMonthlyHostingFloorUsd", e.target.value)}
              className="rounded-md border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            Retrain Cadence (months)
            <input
              type="number"
              min={0}
              max={24}
              value={input.retrainCadenceMonths}
              onChange={(e) => updateNum("retrainCadenceMonths", e.target.value)}
              className="rounded-md border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>
        </div>

        <div className="flex flex-col gap-4 lg:col-span-8">
          <div className="grid gap-3 sm:grid-cols-3 tabular-nums">
            <div className="rounded-lg border border-saving/40 bg-saving/10 p-3.5">
              <div className="text-xs text-saving">18-Month Winner</div>
              <div className="mt-1 font-mono text-lg font-semibold text-saving">{winnerLabel}</div>
              <div className="mt-0.5 text-xs text-muted-foreground">
                vs Cache:{" "}
                {result.netAdvantageVsCachedUsd >= 0
                  ? `${formatMoney(result.netAdvantageVsCachedUsd)} saved`
                  : `${formatMoney(Math.abs(result.netAdvantageVsCachedUsd))} extra`}
              </div>
            </div>
            <div className="rounded-lg border border-border bg-surface-1 p-3.5">
              <div className="text-xs text-muted-foreground">Crossover vs. PayGo</div>
              <div className="mt-1 font-mono text-xl font-semibold text-foreground">
                {result.crossoverVsPaygoMonth
                  ? `Month ${result.crossoverVsPaygoMonth}`
                  : "Never (>18m)"}
              </div>
              <div className="mt-0.5 text-xs text-muted-foreground">
                PayGo total: {formatMoney(result.finalPaygoUsd)}
              </div>
            </div>
            <div className="rounded-lg border border-border bg-surface-1 p-3.5">
              <div className="text-xs text-muted-foreground">Crossover vs. Prompt Cache</div>
              <div className="mt-1 font-mono text-xl font-semibold text-money-text">
                {result.crossoverVsCachedMonth
                  ? `Month ${result.crossoverVsCachedMonth}`
                  : "Never (>18m)"}
              </div>
              <div className="mt-0.5 text-xs text-muted-foreground">
                Cached: {formatMoney(result.finalCachedUsd)} · FT:{" "}
                {formatMoney(result.finalFinetuneUsd)}
              </div>
            </div>
          </div>

          <div className="h-[260px] rounded-lg border border-border bg-surface-1 p-3">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={result.points}>
                <CartesianGrid stroke={t.grid} vertical={false} />
                <XAxis dataKey="label" stroke={t.axis} tick={{ fill: t.axis, fontSize: 12 }} />
                <YAxis stroke={t.axis} tick={{ fill: t.axis, fontSize: 12 }} />
                <Tooltip contentStyle={t.tooltip} />
                <Legend />
                <Line
                  type="monotone"
                  dataKey="paygoCumulativeUsd"
                  name="Frontier PayGo ($)"
                  stroke={t.baseline}
                  strokeWidth={2}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="cachedCumulativeUsd"
                  name="Prompt-Cached Frontier ($)"
                  stroke={t.money}
                  strokeWidth={2.5}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="finetuneCumulativeUsd"
                  name="Fine-Tuned Small Model ($)"
                  stroke={t.saving}
                  strokeWidth={2.5}
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </section>
  );
}
