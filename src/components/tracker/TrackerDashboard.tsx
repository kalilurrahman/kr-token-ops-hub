import { useMemo, useState } from "react";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useChartTheme } from "@/lib/chart-theme";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { evaluateRoiRealization } from "@/lib/roi-realization";
import { buildTokenRunTrend, summarizeTokenRuns } from "@/lib/token-tracker";
import type { TokenRun } from "@/types/token-tracker.types";

const money = (value: number) =>
  `$${value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const tokens = (value: number) => value.toLocaleString();

export function TrackerDashboard({ runs }: { runs: TokenRun[] }) {
  const { profile, formatMoney } = useWorkspace();
  const [metric, setMetric] = useState<"cost" | "tokens">("cost");
  const summary = useMemo(() => summarizeTokenRuns(runs), [runs]);
  const roi = useMemo(
    () => evaluateRoiRealization(profile.businessCaseItems, runs),
    [profile.businessCaseItems, runs],
  );
  const trend = useMemo(() => buildTokenRunTrend(runs), [runs]);
  const theme = useChartTheme();
  const axisTick = { fill: theme.axis, fontFamily: theme.mono, fontSize: 11 };
  const cards = [
    { label: "Logged runs", value: summary.runs.toLocaleString() },
    { label: "Actual tokens", value: tokens(summary.actualTokens) },
    { label: "Tokens avoided", value: tokens(summary.savedTokens) },
    { label: "Net cost savings", value: money(summary.savingsUsd) },
    {
      label: "Savings rate",
      value: summary.savingsPercent === null ? "—" : `${summary.savingsPercent.toFixed(1)}%`,
    },
  ];

  return (
    <section className="grid min-w-0 gap-5" aria-labelledby="savings-overview-title">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Measured outcomes</p>
          <h2 id="savings-overview-title" className="m-0">
            Savings overview
          </h2>
        </div>
        <div className="filter-tabs" aria-label="Chart metric">
          <button
            type="button"
            className={`filter-tab ${metric === "cost" ? "active" : ""}`}
            aria-pressed={metric === "cost"}
            onClick={() => setMetric("cost")}
          >
            Cost
          </button>
          <button
            type="button"
            className={`filter-tab ${metric === "tokens" ? "active" : ""}`}
            aria-pressed={metric === "tokens"}
            onClick={() => setMetric("tokens")}
          >
            Tokens
          </button>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {cards.map((card) => (
          <article className="dash-card min-w-0" key={card.label}>
            <span>{card.label}</span>
            <strong className="block break-words text-xl sm:text-2xl">{card.value}</strong>
          </article>
        ))}
      </div>
      {(roi.totalInitiatives > 0 || roi.orphanedRunsCount > 0) && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-surface-1 px-4 py-3 text-xs tabular-nums">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <div>
              <span className="text-muted-foreground">Case Tray projected/mo </span>
              <strong className="font-mono text-foreground">
                {formatMoney(roi.totalProjectedMonthlyUsd, { maximumFractionDigits: 2 })}
              </strong>
            </div>
            <div>
              <span className="text-muted-foreground">Realized (linked) </span>
              <strong
                className={`font-mono ${roi.totalRealizedSavingsUsd >= 0 ? "text-saving" : "text-risk"}`}
              >
                {formatMoney(roi.totalRealizedSavingsUsd, { maximumFractionDigits: 2 })}
              </strong>
            </div>
            <div>
              <span className="text-muted-foreground">Realization </span>
              <strong className="font-mono text-money-text">
                {roi.portfolioRealizationPct !== null
                  ? `${roi.portfolioRealizationPct.toFixed(1)}%`
                  : "—"}
              </strong>
            </div>
            <div className="text-muted-foreground">
              {roi.trackedInitiatives}/{roi.totalInitiatives} initiatives linked ·{" "}
              {roi.unlinkedRunsCount} unlinked runs
            </div>
          </div>
        </div>
      )}
      <article className="dash-panel min-w-0 overflow-hidden">
        <h3>
          {metric === "cost"
            ? "Baseline, actual cost and cumulative savings"
            : "Baseline, actual tokens and cumulative tokens avoided"}
        </h3>
        <p className="text-sm text-[var(--muted)]">
          Each point is a logged run, ordered by run date. Negative savings remain visible as
          regressions.
        </p>
        <div
          className="h-[320px] w-full min-w-0"
          role="img"
          aria-label={`Agent run ${metric} savings over time`}
        >
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={trend} margin={{ top: 12, right: 8, bottom: 42, left: 0 }}>
              <CartesianGrid stroke={theme.grid} vertical={false} />
              <XAxis
                dataKey="label"
                stroke={theme.axis}
                tick={axisTick}
                angle={-25}
                textAnchor="end"
                interval="preserveStartEnd"
              />
              <YAxis
                stroke={theme.axis}
                tick={axisTick}
                width={72}
                tickFormatter={(value: number) =>
                  metric === "cost" ? `$${value}` : `${Math.round(value / 1000)}k`
                }
              />
              <Tooltip
                contentStyle={theme.tooltip}
                formatter={(value) =>
                  typeof value === "number"
                    ? metric === "cost"
                      ? money(value)
                      : tokens(value)
                    : String(value)
                }
              />
              <Bar
                dataKey={metric === "cost" ? "baselineCostUsd" : "baselineTokens"}
                name="Baseline"
                fill={theme.baseline}
                radius={[4, 4, 0, 0]}
              />
              <Bar
                dataKey={metric === "cost" ? "actualCostUsd" : "actualTokens"}
                name="Actual"
                fill={theme.money}
                radius={[4, 4, 0, 0]}
              />
              <Line
                type="monotone"
                dataKey={metric === "cost" ? "cumulativeSavingsUsd" : "cumulativeSavedTokens"}
                name={metric === "cost" ? "Cumulative savings" : "Cumulative tokens avoided"}
                stroke={theme.saving}
                strokeWidth={3}
                dot={{ r: 3 }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </article>
    </section>
  );
}
