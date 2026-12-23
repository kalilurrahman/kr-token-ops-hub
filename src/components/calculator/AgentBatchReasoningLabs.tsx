import { useMemo, useState } from "react";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useWorkspace } from "@/components/WorkspaceProvider";
import {
  calculateBatchArbitrage,
  calculateReasoningEffortCurve,
  simulateMultiAgentLoop,
  type ReasoningComplexity,
} from "@/lib/agent-batch-reasoning";
import { useChartTheme } from "@/lib/chart-theme";
import { hostedModelOptions } from "@/tokenops/data";

export function MultiAgentLoopSimulator() {
  const { profile, formatMoney } = useWorkspace();
  const chart = useChartTheme();
  const [modelId, setModelId] = useState<string>(() => hostedModelOptions[0]?.id ?? "");
  const [agents, setAgents] = useState(3);
  const [maxTurns, setMaxTurns] = useState(14);
  const [toolSchemaTokens, setToolSchemaTokens] = useState(2400);
  const [contextGrowth, setContextGrowth] = useState(1800);
  const [monthlyRuns, setMonthlyRuns] = useState(5000);
  const [breakerTurns, setBreakerTurns] = useState(7);
  const [breakerCostUsd, setBreakerCostUsd] = useState(0.75);

  const model = hostedModelOptions.find((m) => m.id === modelId) ?? hostedModelOptions[0];

  const sim = useMemo(() => {
    if (!model) return null;
    return simulateMultiAgentLoop({
      agents,
      maxTurnsPerAgent: maxTurns,
      basePrefixTokens: 3500,
      toolSchemaTokens,
      contextGrowthPerTurnTokens: contextGrowth,
      outputTokensPerTurn: 650,
      inputPerMtok: model.inputPrice,
      outputPerMtok: model.outputPrice,
      cachedInputPerMtok: model.cachedInputPrice,
      cacheHitRatePct: profile.cacheHitRatePct,
      monthlyRuns,
      circuitBreakerMaxTurns: breakerTurns,
      circuitBreakerMaxCostPerRunUsd: breakerCostUsd,
      enterpriseDiscountPct: profile.enterpriseDiscountPct,
    });
  }, [
    agents,
    breakerCostUsd,
    breakerTurns,
    contextGrowth,
    maxTurns,
    model,
    monthlyRuns,
    profile.cacheHitRatePct,
    profile.enterpriseDiscountPct,
    toolSchemaTokens,
  ]);

  if (!model || !sim) return null;

  const chartData = sim.points.map((p) => ({
    label: p.label,
    Uncapped: Number(p.uncappedCumulativeUsd.toFixed(4)),
    "Circuit-breaker capped": Number(p.cappedCumulativeUsd.toFixed(4)),
  }));

  return (
    <article className="rounded-xl border border-border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
        <div>
          <p className="eyebrow mb-1">Agentic Cost Lab</p>
          <h2 className="text-xl font-semibold text-foreground">
            Multi-Agent Loop &amp; Circuit-Breaker Simulator
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Models context-inheritance growth and repeated MCP tool schemas across concurrent
            agents. Uses Workspace cache hit rate ({profile.cacheHitRatePct}%) and EDP discount.
          </p>
        </div>
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">
          Model
          <select
            value={model.id}
            onChange={(e) => setModelId(e.target.value)}
            className="rounded-lg border border-border bg-surface-1 px-3 py-2 text-xs text-foreground"
          >
            {hostedModelOptions.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} ({m.provider})
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-12">
        <div className="grid grid-cols-2 gap-3 text-xs lg:col-span-5">
          <label className="grid gap-1 text-muted-foreground">
            Concurrent agents
            <input
              type="number"
              min={1}
              max={12}
              value={agents}
              onChange={(e) => setAgents(Math.max(1, Math.min(12, Number(e.target.value) || 1)))}
              className="rounded-md border border-border bg-surface-1 px-2.5 py-2 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-muted-foreground">
            Unbounded turns/agent
            <input
              type="number"
              min={2}
              max={40}
              value={maxTurns}
              onChange={(e) => setMaxTurns(Math.max(2, Math.min(40, Number(e.target.value) || 2)))}
              className="rounded-md border border-border bg-surface-1 px-2.5 py-2 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-muted-foreground">
            MCP schema tokens
            <input
              type="number"
              min={0}
              step={200}
              value={toolSchemaTokens}
              onChange={(e) => setToolSchemaTokens(Math.max(0, Number(e.target.value) || 0))}
              className="rounded-md border border-border bg-surface-1 px-2.5 py-2 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-muted-foreground">
            Context growth/turn
            <input
              type="number"
              min={0}
              step={200}
              value={contextGrowth}
              onChange={(e) => setContextGrowth(Math.max(0, Number(e.target.value) || 0))}
              className="rounded-md border border-border bg-surface-1 px-2.5 py-2 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-muted-foreground">
            Breaker max turns
            <input
              type="number"
              min={1}
              max={40}
              value={breakerTurns}
              onChange={(e) =>
                setBreakerTurns(Math.max(1, Math.min(40, Number(e.target.value) || 1)))
              }
              className="rounded-md border border-border bg-surface-1 px-2.5 py-2 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-muted-foreground">
            Breaker max $/run
            <input
              type="number"
              min={0.05}
              step={0.05}
              value={breakerCostUsd}
              onChange={(e) => setBreakerCostUsd(Math.max(0.05, Number(e.target.value) || 0.05))}
              className="rounded-md border border-border bg-surface-1 px-2.5 py-2 font-mono text-sm text-foreground"
            />
          </label>
          <label className="col-span-2 grid gap-1 text-muted-foreground">
            Monthly runs
            <input
              type="number"
              min={100}
              step={500}
              value={monthlyRuns}
              onChange={(e) => setMonthlyRuns(Math.max(0, Number(e.target.value) || 0))}
              className="rounded-md border border-border bg-surface-1 px-2.5 py-2 font-mono text-sm text-foreground"
            />
          </label>
        </div>

        <div className="flex flex-col gap-3 lg:col-span-7">
          <div className="grid grid-cols-2 gap-3 tabular-nums sm:grid-cols-4">
            <div className="rounded-lg border border-border bg-surface-1 p-2.5">
              <div className="text-[11px] text-muted-foreground">Uncapped / mo</div>
              <div className="mt-0.5 font-mono text-sm font-semibold text-risk">
                {formatMoney(sim.uncappedMonthlyUsd)}
              </div>
            </div>
            <div className="rounded-lg border border-border bg-surface-1 p-2.5">
              <div className="text-[11px] text-muted-foreground">Capped / mo</div>
              <div className="mt-0.5 font-mono text-sm font-semibold text-saving">
                {formatMoney(sim.cappedMonthlyUsd)}
              </div>
            </div>
            <div className="rounded-lg border border-border bg-surface-1 p-2.5">
              <div className="text-[11px] text-muted-foreground">Monthly exposure cut</div>
              <div className="mt-0.5 font-mono text-sm font-semibold text-money-text">
                {formatMoney(sim.monthlySavingsUsd)}
              </div>
            </div>
            <div className="rounded-lg border border-border bg-surface-1 p-2.5">
              <div className="text-[11px] text-muted-foreground">Breaker trigger</div>
              <div className="mt-0.5 font-mono text-xs font-semibold text-foreground">
                {sim.triggeredTurn
                  ? `T${sim.triggeredTurn} (${sim.triggerReason})`
                  : "Not triggered"}
              </div>
            </div>
          </div>

          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 6, right: 12, left: 0, bottom: 2 }}>
                <CartesianGrid stroke={chart.grid} strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="label"
                  stroke={chart.axis}
                  tick={{ fill: chart.axis, fontSize: 11 }}
                />
                <YAxis
                  stroke={chart.axis}
                  tick={{ fill: chart.axis, fontSize: 11 }}
                  tickFormatter={(v: number) => `$${v.toFixed(2)}`}
                />
                <Tooltip
                  contentStyle={chart.tooltip}
                  formatter={(v: unknown, name: string) => [`$${Number(v).toFixed(4)} / run`, name]}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Line
                  type="monotone"
                  dataKey="Uncapped"
                  stroke={chart.risk}
                  strokeWidth={2}
                  strokeDasharray="5 4"
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="Circuit-breaker capped"
                  stroke={chart.saving}
                  strokeWidth={2.5}
                  dot={{ r: 2 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <p className="m-0 text-xs text-muted-foreground tabular-nums">
            MCP tool schema tax accounts for{" "}
            <strong className="text-foreground">{sim.schemaTaxPct.toFixed(1)}%</strong> of total
            input tokens across this multi-agent run.
          </p>
        </div>
      </div>
    </article>
  );
}

export function BatchArbitrageCalculator() {
  const { profile, formatMoney } = useWorkspace();
  const [modelId, setModelId] = useState<string>(() => hostedModelOptions[0]?.id ?? "");
  const [monthlyJobs, setMonthlyJobs] = useState(500_000);
  const [avgInput, setAvgInput] = useState(1800);
  const [avgOutput, setAvgOutput] = useState(450);
  const [retryRatePct, setRetryRatePct] = useState(5);
  const [deadlineMissPct, setDeadlineMissPct] = useState(4);
  const [queueInfraUsd, setQueueInfraUsd] = useState(350);

  const model = hostedModelOptions.find((m) => m.id === modelId) ?? hostedModelOptions[0];

  const result = useMemo(() => {
    if (!model) return null;
    return calculateBatchArbitrage({
      monthlyJobs,
      avgInputTokens: avgInput,
      avgOutputTokens: avgOutput,
      syncInputPerMtok: model.inputPrice,
      syncOutputPerMtok: model.outputPrice,
      batchDiscountPct: 50,
      retryRatePct,
      deadlineMissRatePct: deadlineMissPct,
      queueInfraMonthlyUsd: queueInfraUsd,
      enterpriseDiscountPct: profile.enterpriseDiscountPct,
    });
  }, [
    avgInput,
    avgOutput,
    deadlineMissPct,
    model,
    monthlyJobs,
    profile.enterpriseDiscountPct,
    queueInfraUsd,
    retryRatePct,
  ]);

  if (!model || !result) return null;

  return (
    <article className="rounded-xl border border-border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
        <div>
          <p className="eyebrow mb-1">Async Queue Economics</p>
          <h2 className="text-xl font-semibold text-foreground">
            Batch API 50% Arbitrage &amp; SLA Calculator
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Models net savings after 24h SLA deadline misses (sync fallback), batch retries, and
            fixed queue/orchestration infrastructure.
          </p>
        </div>
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">
          Model
          <select
            value={model.id}
            onChange={(e) => setModelId(e.target.value)}
            className="rounded-lg border border-border bg-surface-1 px-3 py-2 text-xs text-foreground"
          >
            {hostedModelOptions.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} ({m.provider})
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-12">
        <div className="grid grid-cols-2 gap-3 text-xs lg:col-span-6">
          <label className="grid gap-1 text-muted-foreground">
            Monthly jobs
            <input
              type="number"
              min={0}
              step={25_000}
              value={monthlyJobs}
              onChange={(e) => setMonthlyJobs(Math.max(0, Number(e.target.value) || 0))}
              className="rounded-md border border-border bg-surface-1 px-2.5 py-2 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-muted-foreground">
            Queue infra ($/mo)
            <input
              type="number"
              min={0}
              step={50}
              value={queueInfraUsd}
              onChange={(e) => setQueueInfraUsd(Math.max(0, Number(e.target.value) || 0))}
              className="rounded-md border border-border bg-surface-1 px-2.5 py-2 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-muted-foreground">
            Avg input tokens
            <input
              type="number"
              min={50}
              step={100}
              value={avgInput}
              onChange={(e) => setAvgInput(Math.max(0, Number(e.target.value) || 0))}
              className="rounded-md border border-border bg-surface-1 px-2.5 py-2 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-muted-foreground">
            Avg output tokens
            <input
              type="number"
              min={10}
              step={50}
              value={avgOutput}
              onChange={(e) => setAvgOutput(Math.max(0, Number(e.target.value) || 0))}
              className="rounded-md border border-border bg-surface-1 px-2.5 py-2 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-muted-foreground">
            Batch retry rate (%)
            <input
              type="number"
              min={0}
              max={50}
              value={retryRatePct}
              onChange={(e) =>
                setRetryRatePct(Math.max(0, Math.min(50, Number(e.target.value) || 0)))
              }
              className="rounded-md border border-border bg-surface-1 px-2.5 py-2 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-muted-foreground">
            24h SLA miss → sync (%)
            <input
              type="number"
              min={0}
              max={100}
              value={deadlineMissPct}
              onChange={(e) =>
                setDeadlineMissPct(Math.max(0, Math.min(100, Number(e.target.value) || 0)))
              }
              className="rounded-md border border-border bg-surface-1 px-2.5 py-2 font-mono text-sm text-foreground"
            />
          </label>
        </div>

        <div className="grid grid-cols-2 gap-3 tabular-nums lg:col-span-6">
          <div className="rounded-lg border border-border bg-surface-1 p-3">
            <div className="text-xs text-muted-foreground">Sync API / mo</div>
            <div className="mt-1 font-mono text-lg font-semibold text-foreground">
              {formatMoney(result.syncMonthlyUsd)}
            </div>
          </div>
          <div className="rounded-lg border border-border bg-surface-1 p-3">
            <div className="text-xs text-muted-foreground">Net Batch + SLA / mo</div>
            <div className="mt-1 font-mono text-lg font-semibold text-saving">
              {formatMoney(result.batchNetMonthlyUsd)}
            </div>
          </div>
          <div className="rounded-lg border border-border bg-surface-1 p-3">
            <div className="text-xs text-muted-foreground">Realized net savings</div>
            <div
              className={`mt-1 font-mono text-lg font-semibold ${
                result.monthlySavingsUsd >= 0 ? "text-saving" : "text-risk"
              }`}
            >
              {formatMoney(result.monthlySavingsUsd)} ({result.effectiveDiscountPct.toFixed(1)}%)
            </div>
          </div>
          <div className="rounded-lg border border-border bg-surface-1 p-3">
            <div className="text-xs text-muted-foreground">Break-even / Shards</div>
            <div className="mt-1 font-mono text-sm font-semibold text-money-text">
              {result.breakEvenJobs !== null
                ? `${result.breakEvenJobs.toLocaleString()} jobs`
                : "—"}
            </div>
            <div className="text-[11px] text-muted-foreground">
              Suggest {result.recommendedShards} queue shard
              {result.recommendedShards === 1 ? "" : "s"}
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}

export function ReasoningEffortTuner() {
  const { profile, formatMoney } = useWorkspace();
  const chart = useChartTheme();
  const [modelId, setModelId] = useState<string>(() => hostedModelOptions[0]?.id ?? "");
  const [complexity, setComplexity] = useState<ReasoningComplexity>("moderate");
  const [monthlyTasks, setMonthlyTasks] = useState(100_000);
  const [promptTokens, setPromptTokens] = useState(1400);

  const model = hostedModelOptions.find((m) => m.id === modelId) ?? hostedModelOptions[0];

  const curve = useMemo(() => {
    if (!model) return [];
    return calculateReasoningEffortCurve({
      monthlyTasks,
      promptTokens,
      visibleOutputTokens: 320,
      inputPerMtok: model.inputPrice,
      outputPerMtok: model.outputPrice,
      complexity,
      enterpriseDiscountPct: profile.enterpriseDiscountPct,
    });
  }, [complexity, model, monthlyTasks, profile.enterpriseDiscountPct, promptTokens]);

  if (!model) return null;

  const optimal = curve.find((p) => p.isOptimal);

  const chartData = curve.map((p) => ({
    label: p.label,
    "Monthly Cost ($)": Number(p.monthlyCostUsd.toFixed(2)),
    "Accuracy (%)": p.accuracyPct,
  }));

  return (
    <article className="rounded-xl border border-border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
        <div>
          <p className="eyebrow mb-1">Quality-Adjusted Thinking Economics</p>
          <h2 className="text-xl font-semibold text-foreground">
            Reasoning-Effort vs Accuracy Cost Curve
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Thinking tokens bill at the output rate. Compare monthly spend against accuracy to find
            the lowest cost per <em>solved</em> task.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {(["simple", "moderate", "complex"] as const).map((level) => (
            <button
              key={level}
              type="button"
              onClick={() => setComplexity(level)}
              className={`filter-tab capitalize ${complexity === level ? "active" : ""}`}
            >
              {level}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-12">
        <div className="flex flex-col gap-3 text-xs lg:col-span-4">
          <label className="grid gap-1 text-muted-foreground">
            Model
            <select
              value={model.id}
              onChange={(e) => setModelId(e.target.value)}
              className="rounded-md border border-border bg-surface-1 px-2.5 py-2 text-xs text-foreground"
            >
              {hostedModelOptions.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.provider})
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-muted-foreground">
            Monthly tasks
            <input
              type="number"
              min={1000}
              step={10_000}
              value={monthlyTasks}
              onChange={(e) => setMonthlyTasks(Math.max(1000, Number(e.target.value) || 1000))}
              className="rounded-md border border-border bg-surface-1 px-2.5 py-2 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-muted-foreground">
            Prompt tokens / task
            <input
              type="number"
              min={100}
              step={200}
              value={promptTokens}
              onChange={(e) => setPromptTokens(Math.max(100, Number(e.target.value) || 100))}
              className="rounded-md border border-border bg-surface-1 px-2.5 py-2 font-mono text-sm text-foreground"
            />
          </label>
          {optimal && (
            <div className="rounded-lg border border-saving/50 bg-saving-fill p-3 tabular-nums">
              <div className="text-[11px] font-medium text-muted-foreground">
                Optimal effort ({complexity})
              </div>
              <div className="mt-0.5 text-sm font-semibold text-saving">{optimal.label}</div>
              <div className="mt-1 text-xs text-foreground">
                {optimal.accuracyPct.toFixed(1)}% accuracy · {formatMoney(optimal.monthlyCostUsd)}
                /mo
              </div>
            </div>
          )}
        </div>

        <div className="h-60 w-full lg:col-span-8">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartData} margin={{ top: 8, right: 16, left: 0, bottom: 4 }}>
              <CartesianGrid stroke={chart.grid} strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="label"
                stroke={chart.axis}
                tick={{ fill: chart.axis, fontSize: 11 }}
              />
              <YAxis
                yAxisId="left"
                stroke={chart.axis}
                tick={{ fill: chart.axis, fontSize: 11 }}
                tickFormatter={(v: number) => `$${v}`}
              />
              <YAxis
                yAxisId="right"
                orientation="right"
                domain={[0, 100]}
                stroke={chart.axis}
                tick={{ fill: chart.axis, fontSize: 11 }}
                tickFormatter={(v: number) => `${v}%`}
              />
              <Tooltip contentStyle={chart.tooltip} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar
                yAxisId="left"
                dataKey="Monthly Cost ($)"
                fill={chart.money}
                radius={[4, 4, 0, 0]}
              />
              <Line
                yAxisId="right"
                type="monotone"
                dataKey="Accuracy (%)"
                stroke={chart.saving}
                strokeWidth={2.5}
                dot={{ r: 3 }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>
    </article>
  );
}
