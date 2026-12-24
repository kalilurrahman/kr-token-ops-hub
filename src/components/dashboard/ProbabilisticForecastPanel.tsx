import { useMemo, useState } from "react";
import { Briefcase, Check, TrendingUp } from "lucide-react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { useChartTheme } from "@/lib/chart-theme";
import { buildProbabilisticForecast } from "@/lib/probabilistic-forecast";

export function ProbabilisticForecastPanel({
  startingMonthlySpendUsd,
}: {
  startingMonthlySpendUsd: number;
}) {
  const { profile, formatMoney, addBusinessCaseItem } = useWorkspace();
  const chartTheme = useChartTheme();

  const [monthlyTrafficGrowthPct, setMonthlyTrafficGrowthPct] = useState(8);
  const [annualPriceDriftPct, setAnnualPriceDriftPct] = useState(-15);
  const [volatilityBandPct, setVolatilityBandPct] = useState(20);
  const [targetOptimizationPct, setTargetOptimizationPct] = useState(32);
  const [rampMonths, setRampMonths] = useState(4);
  const [addedToTray, setAddedToTray] = useState(false);

  const forecast = useMemo(
    () =>
      buildProbabilisticForecast({
        startingMonthlySpendUsd: Math.max(
          1_000,
          startingMonthlySpendUsd || profile.monthlyAiSpendUsd,
        ),
        monthlyBudgetUsd: profile.monthlyAiBudgetUsd,
        monthlyTrafficGrowthPct,
        annualPriceDriftPct,
        volatilityBandPct,
        targetOptimizationPct,
        rampMonths,
      }),
    [
      startingMonthlySpendUsd,
      profile.monthlyAiSpendUsd,
      profile.monthlyAiBudgetUsd,
      monthlyTrafficGrowthPct,
      annualPriceDriftPct,
      volatilityBandPct,
      targetOptimizationPct,
      rampMonths,
    ],
  );

  const handleAddToTray = () => {
    const monthlyAvgSavings = Math.round(forecast.annualSavingsVsUnoptimizedUsd / 12);
    if (monthlyAvgSavings <= 0) return;
    addBusinessCaseItem({
      id: "probabilistic-forecast-ramp",
      title: `12-Month Optimization Ramp (-${targetOptimizationPct}% over ${rampMonths}m)`,
      sourceTool: "P10–P90 Budget Forecaster",
      sourcePath: "/dashboard#budget-forecast-bands",
      monthlyImpactUsd: monthlyAvgSavings,
      implementationCostUsd: 8000,
      category: "savings",
      notes: `Annual P50 spend ${formatMoney(forecast.annualP50Usd)} (P10 ${formatMoney(forecast.annualP10Usd)} – P90 ${formatMoney(forecast.annualP90Usd)}).`,
    });
    setAddedToTray(true);
  };

  return (
    <section
      id="budget-forecast-bands"
      className="rounded-xl border border-border bg-card p-6"
      aria-labelledby="budget-forecast-bands-heading"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
        <div className="max-w-2xl">
          <div className="flex items-center gap-1.5 font-mono text-xs font-semibold tracking-wider text-primary uppercase">
            <TrendingUp size={13} aria-hidden="true" />
            <span>FP&amp;A Scenario Modeling · Confidence Bands</span>
          </div>
          <h2
            id="budget-forecast-bands-heading"
            className="mt-1 text-xl font-semibold text-foreground"
          >
            12-Month Budget Forecast (P10 to P90 Bands)
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Model compounding usage growth, token price deflation, demand uncertainty, and a phased
            optimization ramp against your{" "}
            <strong className="text-foreground">
              {formatMoney(profile.monthlyAiBudgetUsd)}/mo
            </strong>{" "}
            budget ceiling.
          </p>
        </div>

        <button
          type="button"
          onClick={handleAddToTray}
          disabled={forecast.annualSavingsVsUnoptimizedUsd <= 0}
          className="primary-action button-action text-xs disabled:opacity-50"
        >
          {addedToTray ? (
            <Check size={13} aria-hidden="true" />
          ) : (
            <Briefcase size={13} aria-hidden="true" />
          )}
          <span>{addedToTray ? "In Business Case" : "Add Ramp Savings to Tray"}</span>
        </button>
      </div>

      {/* Sliders */}
      <div className="mt-4 grid gap-4 rounded-lg border border-border bg-surface-1 p-4 sm:grid-cols-2 lg:grid-cols-5">
        <label className="grid gap-1.5 text-xs">
          <div className="flex justify-between">
            <span className="text-muted-foreground">Traffic Growth / mo</span>
            <span className="font-mono font-semibold text-foreground">
              +{monthlyTrafficGrowthPct}%
            </span>
          </div>
          <input
            type="range"
            min={-5}
            max={25}
            step={1}
            value={monthlyTrafficGrowthPct}
            onChange={(e) => {
              setMonthlyTrafficGrowthPct(Number(e.target.value));
              setAddedToTray(false);
            }}
            className="w-full"
          />
        </label>
        <label className="grid gap-1.5 text-xs">
          <div className="flex justify-between">
            <span className="text-muted-foreground">Annual Price Drift</span>
            <span
              className={`font-mono font-semibold ${
                annualPriceDriftPct <= 0 ? "text-saving" : "text-risk"
              }`}
            >
              {annualPriceDriftPct > 0 ? `+${annualPriceDriftPct}%` : `${annualPriceDriftPct}%`}
            </span>
          </div>
          <input
            type="range"
            min={-40}
            max={30}
            step={5}
            value={annualPriceDriftPct}
            onChange={(e) => {
              setAnnualPriceDriftPct(Number(e.target.value));
              setAddedToTray(false);
            }}
            className="w-full"
          />
        </label>
        <label className="grid gap-1.5 text-xs">
          <div className="flex justify-between">
            <span className="text-muted-foreground">Uncertainty Band (±)</span>
            <span className="font-mono font-semibold text-foreground">{volatilityBandPct}%</span>
          </div>
          <input
            type="range"
            min={5}
            max={40}
            step={5}
            value={volatilityBandPct}
            onChange={(e) => setVolatilityBandPct(Number(e.target.value))}
            className="w-full"
          />
        </label>
        <label className="grid gap-1.5 text-xs">
          <div className="flex justify-between">
            <span className="text-muted-foreground">Target Opt. Cut</span>
            <span className="font-mono font-semibold text-saving">-{targetOptimizationPct}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={65}
            step={2}
            value={targetOptimizationPct}
            onChange={(e) => {
              setTargetOptimizationPct(Number(e.target.value));
              setAddedToTray(false);
            }}
            className="w-full"
          />
        </label>
        <label className="grid gap-1.5 text-xs">
          <div className="flex justify-between">
            <span className="text-muted-foreground">Rollout Ramp</span>
            <span className="font-mono font-semibold text-foreground">{rampMonths} mo</span>
          </div>
          <input
            type="range"
            min={1}
            max={12}
            step={1}
            value={rampMonths}
            onChange={(e) => setRampMonths(Number(e.target.value))}
            className="w-full"
          />
        </label>
      </div>

      {/* KPI Cards */}
      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-border bg-surface-1 p-4">
          <div className="font-mono text-xs text-muted-foreground uppercase">
            12-Mo Expected (P50)
          </div>
          <div className="mt-1 font-mono text-2xl font-bold text-foreground">
            {formatMoney(forecast.annualP50Usd)}
          </div>
          <div className="mt-1 font-mono text-xs text-muted-foreground">
            P10: {formatMoney(forecast.annualP10Usd)}
          </div>
        </div>

        <div className="rounded-lg border border-risk/40 bg-risk/10 p-4">
          <div className="font-mono text-xs text-risk uppercase">12-Mo Surge Case (P90)</div>
          <div className="mt-1 font-mono text-2xl font-bold text-risk">
            {formatMoney(forecast.annualP90Usd)}
          </div>
          <div className="mt-1 font-mono text-xs text-muted-foreground">
            {forecast.p90BreachMonth
              ? `P90 breaches budget in ${forecast.p90BreachMonth}`
              : "Stays inside budget"}
          </div>
        </div>

        <div className="rounded-lg border border-saving/40 bg-saving/10 p-4">
          <div className="font-mono text-xs text-saving uppercase">Annual Savings vs Base</div>
          <div className="mt-1 font-mono text-2xl font-bold text-saving">
            {formatMoney(forecast.annualSavingsVsUnoptimizedUsd)}
          </div>
          <div className="mt-1 font-mono text-xs text-muted-foreground">
            vs {formatMoney(forecast.annualUnoptimizedP50Usd)} unoptimized
          </div>
        </div>

        <div className="rounded-lg border border-border bg-surface-1 p-4">
          <div className="font-mono text-xs text-muted-foreground uppercase">
            First P50 Budget Breach
          </div>
          <div
            className={`mt-1 font-mono text-2xl font-bold ${
              forecast.p50BreachMonth ? "text-money-text" : "text-saving"
            }`}
          >
            {forecast.p50BreachMonth ?? "None"}
          </div>
          <div className="mt-1 font-mono text-xs text-muted-foreground">
            Budget: {formatMoney(profile.monthlyAiBudgetUsd)}/mo
          </div>
        </div>
      </div>

      {/* Confidence Band Chart */}
      <div className="mt-5 rounded-lg border border-border bg-surface-1 p-4">
        <div className="mb-2 text-xs font-semibold text-foreground">
          12-Month Spend Trajectory: P10–P90 Confidence Band vs P50 Median &amp; Budget Ceiling
        </div>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={forecast.points}
              margin={{ top: 10, right: 16, left: 0, bottom: 4 }}
            >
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
                formatter={(value: number, name: string) => [formatMoney(value), name]}
              />
              <Legend wrapperStyle={{ fontFamily: chartTheme.mono, fontSize: 11 }} />
              {/* Transparent base + shaded spread stack forms the P10–P90 ribbon */}
              <Area
                type="monotone"
                dataKey="bandBaseUsd"
                stackId="band"
                stroke="none"
                fill="transparent"
                legendType="none"
                tooltipType="none"
              />
              <Area
                type="monotone"
                dataKey="bandSpreadUsd"
                name="P10–P90 Band"
                stackId="band"
                stroke="none"
                fill={chartTheme.savingFill}
              />
              <Line
                type="monotone"
                dataKey="unoptimizedP50Usd"
                name="Unoptimized P50"
                stroke={chartTheme.baseline}
                strokeDasharray="4 4"
                strokeWidth={2}
                dot={false}
              />
              <Line
                type="monotone"
                dataKey="p90Usd"
                name="P90 Surge Risk"
                stroke={chartTheme.risk}
                strokeWidth={1.75}
                dot={false}
              />
              <Line
                type="monotone"
                dataKey="p50Usd"
                name="P50 Forecast"
                stroke={chartTheme.saving}
                strokeWidth={2.5}
                dot={false}
              />
              <Line
                type="monotone"
                dataKey="budgetUsd"
                name="Monthly Budget"
                stroke={chartTheme.money}
                strokeDasharray="6 3"
                strokeWidth={2}
                dot={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>
    </section>
  );
}
