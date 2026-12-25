import { useMemo } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { useChartTheme } from "@/lib/chart-theme";
import { useIsMobile } from "@/hooks/use-mobile";
import {
  evaluateRoiRealization,
  realizationStatusLabel,
  type RealizationStatus,
} from "@/lib/roi-realization";
import { convertFromUsd } from "@/lib/workspace-context";
import type { TokenRun } from "@/types/token-tracker.types";

function statusClassName(status: RealizationStatus): string {
  switch (status) {
    case "exceeded":
    case "on-track":
      return "text-saving";
    case "regression":
      return "text-risk";
    case "behind":
      return "text-money-text";
    case "untracked":
      return "text-muted-foreground";
  }
}

export function RoiRealizationPanel({ runs }: { runs: readonly TokenRun[] }) {
  const { profile, formatMoney } = useWorkspace();
  const t = useChartTheme();
  const isMobile = useIsMobile();
  const axisTick = { fill: t.axis, fontFamily: t.mono, fontSize: 11 };

  const fxScale = useMemo(
    () => convertFromUsd(1, profile.currency, profile.customFxRate),
    [profile.currency, profile.customFxRate],
  );

  const summary = useMemo(
    () => evaluateRoiRealization(profile.businessCaseItems, runs),
    [profile.businessCaseItems, runs],
  );

  const chartData = useMemo(
    () =>
      summary.initiatives.slice(0, 8).map((row) => ({
        name:
          row.initiative.title.length > 20
            ? `${row.initiative.title.slice(0, 19)}…`
            : row.initiative.title,
        projected: Number((row.projectedMonthlyUsd * fxScale).toFixed(2)),
        realized: Number((row.realizedSavingsUsd * fxScale).toFixed(2)),
      })),
    [summary.initiatives, fxScale],
  );

  return (
    <section
      id="roi-realization"
      className="dash-panel space-y-5"
      aria-labelledby="roi-realization-title"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="eyebrow mb-0.5">Closed-loop FinOps</p>
          <h2 id="roi-realization-title" className="m-0">
            Projected vs Realized ROI
          </h2>
          <p className="mt-1 m-0 text-sm text-muted-foreground">
            Compares Business Case Tray monthly projections against verified savings from linked
            Token Tracker runs stored on this device.
          </p>
        </div>
        <Link to="/token-tracker" className="secondary-action min-h-10 whitespace-nowrap text-xs">
          <span>Link runs in Tracker</span>
          <ArrowRight size={14} aria-hidden="true" />
        </Link>
      </div>

      {summary.totalInitiatives === 0 ? (
        <div className="rounded-xl border border-border bg-surface-1 p-5">
          <p className="m-0 text-sm text-muted-foreground">
            Your Business Case Tray is empty. Add savings initiatives from any calculator or Studio
            lab, then link actual runs in the Agent Run Tracker to close the ROI loop.
          </p>
          <div className="mt-4 flex flex-wrap gap-3 text-xs">
            <Link
              to="/calculator"
              className="font-semibold text-money-text underline-offset-4 hover:underline"
            >
              Open Calculators →
            </Link>
            <Link
              to="/studio"
              search={{ section: "overview" }}
              className="font-semibold text-money-text underline-offset-4 hover:underline"
            >
              Open Ops Studio →
            </Link>
          </div>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4 tabular-nums">
            <article className="rounded-xl border border-border bg-surface-1 p-3.5">
              <span className="block text-[11px] font-medium text-muted-foreground">
                Projected monthly impact
              </span>
              <strong className="mt-1 block font-mono text-lg font-semibold text-foreground sm:text-xl">
                {formatMoney(summary.totalProjectedMonthlyUsd, { maximumFractionDigits: 2 })}
              </strong>
              <span className="text-[11px] text-muted-foreground">
                {summary.totalInitiatives} initiatives
              </span>
            </article>
            <article className="rounded-xl border border-saving/40 bg-saving/10 p-3.5">
              <span className="block text-[11px] font-medium text-saving">
                Realized tracker savings
              </span>
              <strong
                className={`mt-1 block font-mono text-lg font-semibold sm:text-xl ${
                  summary.totalRealizedSavingsUsd >= 0 ? "text-saving" : "text-risk"
                }`}
              >
                {formatMoney(summary.totalRealizedSavingsUsd, { maximumFractionDigits: 2 })}
              </strong>
              <span className="text-[11px] text-saving">
                {summary.trackedInitiatives} / {summary.totalInitiatives} linked
              </span>
            </article>
            <article className="rounded-xl border border-border bg-surface-1 p-3.5">
              <span className="block text-[11px] font-medium text-muted-foreground">
                Realization rate
              </span>
              <strong className="mt-1 block font-mono text-lg font-semibold text-money-text sm:text-xl">
                {summary.portfolioRealizationPct !== null
                  ? `${summary.portfolioRealizationPct.toFixed(1)}%`
                  : "—"}
              </strong>
              <span className="text-[11px] text-muted-foreground">
                Variance{" "}
                {formatMoney(summary.totalVarianceUsd, {
                  maximumFractionDigits: 0,
                })}
              </span>
            </article>
            <article className="rounded-xl border border-border bg-surface-1 p-3.5">
              <span className="block text-[11px] font-medium text-muted-foreground">
                Unlinked runs pool
              </span>
              <strong className="mt-1 block font-mono text-lg font-semibold text-foreground sm:text-xl">
                {summary.unlinkedRunsCount}
              </strong>
              <span className="text-[11px] text-muted-foreground">
                {formatMoney(summary.unlinkedSavingsUsd, { maximumFractionDigits: 2 })} savings
              </span>
            </article>
          </div>

          <div
            className="h-[260px] w-full min-w-0"
            role="img"
            aria-label="Projected monthly savings versus realized tracker savings per initiative"
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                layout={isMobile ? "vertical" : "horizontal"}
                margin={{ top: 8, right: 12, bottom: isMobile ? 8 : 24, left: 0 }}
              >
                <CartesianGrid stroke={t.grid} vertical={isMobile} horizontal={!isMobile} />
                {isMobile ? (
                  <XAxis type="number" stroke={t.axis} tick={axisTick} />
                ) : (
                  <XAxis dataKey="name" stroke={t.axis} tick={axisTick} interval={0} />
                )}
                {isMobile ? (
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={126}
                    stroke={t.axis}
                    tick={axisTick}
                  />
                ) : (
                  <YAxis stroke={t.axis} tick={axisTick} />
                )}
                <Tooltip contentStyle={t.tooltip} />
                <Legend />
                <Bar
                  dataKey="projected"
                  name={`Projected (${profile.currency})`}
                  fill={t.baseline}
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="realized"
                  name={`Realized (${profile.currency})`}
                  fill={t.saving}
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] border-collapse text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-border text-muted-foreground">
                  <th className="py-2 pr-3 font-semibold">Initiative</th>
                  <th className="py-2 px-3 font-semibold">Projected / mo</th>
                  <th className="py-2 px-3 font-semibold">Realized</th>
                  <th className="py-2 px-3 font-semibold">Rate</th>
                  <th className="py-2 px-3 font-semibold">Runs</th>
                  <th className="py-2 pl-3 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody>
                {summary.initiatives.map((row) => (
                  <tr key={row.initiative.id} className="border-b border-border/60">
                    <td className="py-2.5 pr-3">
                      <div className="font-semibold text-foreground">{row.initiative.title}</div>
                      <div className="text-[11px] text-muted-foreground">
                        {row.initiative.sourceTool}
                        {row.latestRunDate ? ` · Last run ${row.latestRunDate}` : ""}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-foreground">
                      {formatMoney(row.projectedMonthlyUsd, { maximumFractionDigits: 2 })}
                    </td>
                    <td
                      className={`py-2.5 px-3 font-mono font-semibold ${
                        row.realizedSavingsUsd < 0
                          ? "text-risk"
                          : row.realizedSavingsUsd > 0
                            ? "text-saving"
                            : "text-muted-foreground"
                      }`}
                    >
                      {formatMoney(row.realizedSavingsUsd, { maximumFractionDigits: 2 })}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-foreground">
                      {row.realizationRatePct !== null
                        ? `${row.realizationRatePct.toFixed(0)}%`
                        : "—"}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-muted-foreground">
                      {row.linkedRunsCount}
                    </td>
                    <td className={`py-2.5 pl-3 font-semibold ${statusClassName(row.status)}`}>
                      {realizationStatusLabel(row.status)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {summary.orphanedRunsCount > 0 && (
            <p className="m-0 text-xs text-muted-foreground">
              {summary.orphanedRunsCount} run{summary.orphanedRunsCount === 1 ? "" : "s"} (
              {formatMoney(summary.orphanedSavingsUsd, { maximumFractionDigits: 2 })}) reference an
              initiative that was removed from the Case Tray. Re-link them in Token Tracker.
            </p>
          )}
        </>
      )}
    </section>
  );
}
