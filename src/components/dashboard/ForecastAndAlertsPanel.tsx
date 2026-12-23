import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { AlertTriangle, ArrowRight, CheckCircle2 } from "lucide-react";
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
import { convertFromUsd } from "@/lib/workspace-context";
import { buildTwelveMonthForecast, evaluateAnomalyAlerts } from "@/lib/spend-forecast";
import { cn } from "@/lib/utils";

export function ForecastAndAlertsPanel({
  liveMonthlySpendUsd,
  longContextBreachCount,
  liveCacheHitRatePct,
  isLiveTelemetry,
}: {
  liveMonthlySpendUsd?: number;
  longContextBreachCount?: number;
  liveCacheHitRatePct?: number;
  isLiveTelemetry?: boolean;
}) {
  const { profile, formatMoney } = useWorkspace();
  const t = useChartTheme();

  const initialSpend =
    liveMonthlySpendUsd && liveMonthlySpendUsd > 0
      ? Math.round(liveMonthlySpendUsd)
      : Math.round(profile.monthlyAiSpendUsd);

  const [monthlyGrowthPct, setMonthlyGrowthPct] = useState(6);
  const [cacheSavingsPct, setCacheSavingsPct] = useState(18);
  const [routingSavingsPct, setRoutingSavingsPct] = useState(25);
  const [spikeThresholdPct, setSpikeThresholdPct] = useState(10);
  const [minCacheFloorPct, setMinCacheFloorPct] = useState(60);
  const [maxContextBreaches, setMaxContextBreaches] = useState(3);

  const forecast = useMemo(
    () =>
      buildTwelveMonthForecast({
        baselineMonthlyUsd: initialSpend,
        monthlyGrowthPct,
        cacheSavingsPct,
        routingSavingsPct,
        monthlyBudgetUsd: profile.monthlyAiBudgetUsd,
      }),
    [
      initialSpend,
      monthlyGrowthPct,
      cacheSavingsPct,
      routingSavingsPct,
      profile.monthlyAiBudgetUsd,
    ],
  );

  const effectiveCacheHitPct =
    isLiveTelemetry && liveCacheHitRatePct !== undefined
      ? liveCacheHitRatePct
      : profile.cacheHitRatePct;

  const alerts = useMemo(
    () =>
      evaluateAnomalyAlerts({
        monthlySpendUsd: initialSpend,
        monthlyBudgetUsd: profile.monthlyAiBudgetUsd,
        spikeThresholdPct,
        cacheHitRatePct: effectiveCacheHitPct,
        minCacheHitFloorPct: minCacheFloorPct,
        longContextBreachCount: longContextBreachCount ?? 0,
        maxContextBreaches,
      }),
    [
      initialSpend,
      profile.monthlyAiBudgetUsd,
      spikeThresholdPct,
      effectiveCacheHitPct,
      minCacheFloorPct,
      longContextBreachCount,
      maxContextBreaches,
    ],
  );

  const chartData = useMemo(
    () =>
      forecast.points.map((pt) => ({
        label: pt.label,
        baseline: Math.round(
          convertFromUsd(pt.baselineUsd, profile.currency, profile.customFxRate),
        ),
        optimized: Math.round(
          convertFromUsd(pt.optimizedUsd, profile.currency, profile.customFxRate),
        ),
        budget: Math.round(convertFromUsd(pt.budgetUsd, profile.currency, profile.customFxRate)),
      })),
    [forecast.points, profile.currency, profile.customFxRate],
  );

  const triggeredCount = alerts.filter((a) => a.triggered).length;

  return (
    <section className="stack" aria-labelledby="forecast-alerts-heading">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow mb-1">Local Forecasting &amp; Rules</p>
          <h2 id="forecast-alerts-heading" className="m-0 text-2xl font-semibold">
            12-month AI spend forecast &amp; anomaly alerts
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {isLiveTelemetry
              ? `100% browser-local projection seeded from live Tracker telemetry (${effectiveCacheHitPct.toFixed(1)}% observed cache hit rate).`
              : "100% browser-local projection seeded from your Workspace run-rate and budget ceiling."}
          </p>
        </div>
        <div className="flex flex-wrap gap-4 text-xs font-medium">
          <Link
            to="/models"
            className="inline-flex items-center gap-1 text-primary underline-offset-4 hover:underline"
          >
            Migration &amp; EDP/PTU <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <Link
            to="/governance"
            className="inline-flex items-center gap-1 text-primary underline-offset-4 hover:underline"
          >
            Executive QBR Deck <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <article className="rounded-xl border border-border bg-card p-5 lg:col-span-2">
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block text-xs font-medium text-muted-foreground tabular-nums">
              Monthly traffic growth ({monthlyGrowthPct}%)
              <input
                type="range"
                min={0}
                max={25}
                value={monthlyGrowthPct}
                onChange={(e) => setMonthlyGrowthPct(Number(e.target.value))}
                className="mt-1.5 w-full accent-primary"
              />
            </label>
            <label className="block text-xs font-medium text-muted-foreground tabular-nums">
              Cache savings ramp ({cacheSavingsPct}%)
              <input
                type="range"
                min={0}
                max={45}
                value={cacheSavingsPct}
                onChange={(e) => setCacheSavingsPct(Number(e.target.value))}
                className="mt-1.5 w-full accent-primary"
              />
            </label>
            <label className="block text-xs font-medium text-muted-foreground tabular-nums">
              Routing + batch ramp ({routingSavingsPct}%)
              <input
                type="range"
                min={0}
                max={55}
                value={routingSavingsPct}
                onChange={(e) => setRoutingSavingsPct(Number(e.target.value))}
                className="mt-1.5 w-full accent-primary"
              />
            </label>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 rounded-lg border border-border bg-surface-1 p-3.5 text-xs tabular-nums sm:grid-cols-4">
            <div>
              <span className="text-muted-foreground">12-mo baseline</span>
              <div className="text-base font-bold">
                {formatMoney(forecast.annualBaselineUsd, { applyDiscount: false })}
              </div>
            </div>
            <div>
              <span className="text-muted-foreground">12-mo optimized</span>
              <div className="text-base font-bold">
                {formatMoney(forecast.annualOptimizedUsd, { applyDiscount: false })}
              </div>
            </div>
            <div>
              <span className="text-muted-foreground">Cumulative savings</span>
              <div className="text-base font-bold text-saving">
                {formatMoney(forecast.annualSavingsUsd, { applyDiscount: false })}
              </div>
            </div>
            <div>
              <span className="text-muted-foreground">Over-budget months</span>
              <div className="text-base font-bold">
                {forecast.optimizedOverBudgetMonths} / 12{" "}
                <span className="font-normal text-muted-foreground">
                  (vs {forecast.baselineOverBudgetMonths})
                </span>
              </div>
            </div>
          </div>

          <div className="mt-4 h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData}>
                <CartesianGrid stroke={t.grid} vertical={false} />
                <XAxis dataKey="label" stroke={t.axis} tick={{ fill: t.axis, fontSize: 12 }} />
                <YAxis stroke={t.axis} tick={{ fill: t.axis, fontSize: 12 }} />
                <Tooltip contentStyle={t.tooltip} />
                <Legend />
                <Area
                  type="monotone"
                  dataKey="baseline"
                  name={`Baseline (${profile.currency})`}
                  stroke={t.series[1]}
                  fill={t.series[1]}
                  fillOpacity={0.14}
                />
                <Line
                  type="monotone"
                  dataKey="optimized"
                  name={`Optimized (${profile.currency})`}
                  stroke={t.series[0]}
                  strokeWidth={2.5}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="budget"
                  name={`Budget (${profile.currency})`}
                  stroke={t.series[2]}
                  strokeDasharray="5 5"
                  dot={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </article>

        <article className="rounded-xl border border-border bg-card p-5">
          <div className="flex items-baseline justify-between gap-2 border-b border-border pb-3">
            <h3 className="m-0 text-base font-semibold">Anomaly alert rules</h3>
            <span
              className={cn(
                "text-xs font-semibold tabular-nums",
                triggeredCount > 0 ? "text-risk" : "text-saving",
              )}
            >
              {triggeredCount} triggered
            </span>
          </div>

          <div className="mt-4 space-y-3">
            {alerts.map((alert) => (
              <div
                key={alert.id}
                className={cn(
                  "rounded-lg border p-3 text-xs",
                  alert.triggered ? "border-risk/40 bg-card" : "border-border bg-surface-1",
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-foreground">{alert.rule}</span>
                  {alert.triggered ? (
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-risk" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-saving" />
                  )}
                </div>
                <p className="mt-1 m-0 text-muted-foreground tabular-nums">
                  {alert.observed} · rule {alert.threshold}
                </p>
                {alert.triggered && (
                  <Link
                    to={alert.remediationHref}
                    className="mt-1.5 inline-flex items-center gap-1 font-medium text-primary underline-offset-4 hover:underline"
                  >
                    {alert.remediationLabel} <ArrowRight className="h-3 w-3" />
                  </Link>
                )}
              </div>
            ))}
          </div>

          <div className="mt-4 space-y-2.5 border-t border-border pt-3 text-xs">
            <label className="flex items-center justify-between gap-2 text-muted-foreground">
              <span>Budget spike threshold (%)</span>
              <input
                type="number"
                min={0}
                max={100}
                value={spikeThresholdPct}
                onChange={(e) => setSpikeThresholdPct(Number(e.target.value) || 0)}
                className="h-8 w-20 rounded-md border border-border bg-surface-1 px-2 text-right tabular-nums text-foreground"
              />
            </label>
            <label className="flex items-center justify-between gap-2 text-muted-foreground">
              <span>Min cache hit floor (%)</span>
              <input
                type="number"
                min={0}
                max={100}
                value={minCacheFloorPct}
                onChange={(e) => setMinCacheFloorPct(Number(e.target.value) || 0)}
                className="h-8 w-20 rounded-md border border-border bg-surface-1 px-2 text-right tabular-nums text-foreground"
              />
            </label>
            <label className="flex items-center justify-between gap-2 text-muted-foreground">
              <span>Max cliff breaches</span>
              <input
                type="number"
                min={0}
                max={100}
                value={maxContextBreaches}
                onChange={(e) => setMaxContextBreaches(Number(e.target.value) || 0)}
                className="h-8 w-20 rounded-md border border-border bg-surface-1 px-2 text-right tabular-nums text-foreground"
              />
            </label>
          </div>
        </article>
      </div>
    </section>
  );
}
