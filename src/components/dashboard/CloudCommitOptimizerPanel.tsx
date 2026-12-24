import { useMemo, useState } from "react";
import { Briefcase, Check, Cloud, Download, RotateCcw, Sparkles } from "lucide-react";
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
import {
  DEFAULT_CLOUD_CHANNELS,
  optimizeCloudCommitPortfolio,
  type CloudChannelInput,
} from "@/lib/cloud-commit-optimizer";

export function CloudCommitOptimizerPanel({
  fallbackMonthlySpendUsd,
}: {
  fallbackMonthlySpendUsd: number;
}) {
  const { profile, formatMoney, addBusinessCaseItem } = useWorkspace();
  const chartTheme = useChartTheme();

  const [monthlySpendUsd, setMonthlySpendUsd] = useState(() =>
    Math.max(10_000, Math.round(fallbackMonthlySpendUsd || profile.monthlyAiSpendUsd)),
  );
  const [commitCoveragePct, setCommitCoveragePct] = useState(70);
  const [demandVolatilityPct, setDemandVolatilityPct] = useState(22);
  const [channels, setChannels] = useState<CloudChannelInput[]>(() =>
    DEFAULT_CLOUD_CHANNELS.map((c) => ({ ...c })),
  );
  const [addedToTray, setAddedToTray] = useState(false);

  const result = useMemo(
    () =>
      optimizeCloudCommitPortfolio({
        monthlyAiSpendUsd: monthlySpendUsd,
        commitCoveragePct,
        demandVolatilityPct,
        channels,
      }),
    [monthlySpendUsd, commitCoveragePct, demandVolatilityPct, channels],
  );

  const chartData = useMemo(
    () =>
      result.channels.map((ch) => ({
        name: ch.label,
        ListSpend: Math.round(ch.monthlyListSpendUsd),
        EffectiveNet: Math.round(ch.effectiveMonthlyNetCostUsd),
        CommitDiscount: Math.round(ch.monthlyDiscountUsd),
        BurndownCredit: Math.round(ch.monthlyBurndownCreditUsd),
      })),
    [result.channels],
  );

  const updateChannel = (id: CloudChannelInput["id"], patch: Partial<CloudChannelInput>) => {
    setChannels((prev) => prev.map((ch) => (ch.id === id ? { ...ch, ...patch } : ch)));
    setAddedToTray(false);
  };

  const applyRecommendedSplit = () => {
    setChannels((prev) =>
      prev.map((ch) => ({ ...ch, sharePct: result.recommendedAllocation[ch.id] ?? ch.sharePct })),
    );
    setAddedToTray(false);
  };

  const handleExportCsv = () => {
    const headers = [
      "Channel",
      "Program",
      "SharePct",
      "ListSpendUsd",
      "CommitDiscountUsd",
      "BurndownCreditUsd",
      "MarkupUsd",
      "BreakageRiskP10Usd",
      "EffectiveNetCostUsd",
    ];
    const rows = result.channels.map((c) => [
      c.label,
      c.programName,
      c.sharePct.toFixed(1),
      c.monthlyListSpendUsd.toFixed(2),
      c.monthlyDiscountUsd.toFixed(2),
      c.monthlyBurndownCreditUsd.toFixed(2),
      c.monthlyMarkupUsd.toFixed(2),
      c.monthlyBreakageRiskUsd.toFixed(2),
      c.effectiveMonthlyNetCostUsd.toFixed(2),
    ]);
    const csv = [headers, ...rows].map((r) => r.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `cloud-commit-optimizer-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleAddToTray = () => {
    if (result.monthlyTotalSavingsUsd <= 0) return;
    addBusinessCaseItem({
      id: "cloud-commit-portfolio-opt",
      title: `Multi-Cloud EDP / MACC / CUD Commit Allocation (${commitCoveragePct}% covered)`,
      sourceTool: "Cloud Commit Optimizer",
      sourcePath: "/dashboard#cloud-commit-optimizer",
      monthlyImpactUsd: Math.round(result.monthlyTotalSavingsUsd),
      implementationCostUsd: 5000,
      category: "savings",
      notes: `Retires ${formatMoney(result.annualBurndownRetiringUsd)}/yr in cloud commit shortfall; P10 breakage risk ${formatMoney(result.monthlyBreakageRiskP10Usd)}/mo.`,
    });
    setAddedToTray(true);
  };

  return (
    <section
      id="cloud-commit-optimizer"
      className="rounded-xl border border-border bg-card p-6"
      aria-labelledby="cloud-commit-optimizer-heading"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
        <div className="max-w-2xl">
          <div className="flex items-center gap-1.5 font-mono text-xs font-semibold tracking-wider text-primary uppercase">
            <Cloud size={13} aria-hidden="true" />
            <span>Procurement &amp; FinOps · AWS EDP · Azure MACC · GCP CUD</span>
          </div>
          <h2
            id="cloud-commit-optimizer-heading"
            className="mt-1 text-xl font-semibold text-foreground"
          >
            Multi-Cloud EDP, MACC &amp; CUD Commit Optimizer
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Balance AI traffic across Direct APIs, AWS Bedrock, Azure AI Foundry, and GCP Vertex AI
            to maximize committed-use discounts and retire existing cloud shortfalls while pricing
            P10 demand breakage risk.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={applyRecommendedSplit}
            className="secondary-action text-xs"
          >
            <Sparkles size={13} aria-hidden="true" />
            <span>Apply Optimal Split</span>
          </button>
          <button type="button" onClick={handleExportCsv} className="secondary-action text-xs">
            <Download size={13} aria-hidden="true" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setChannels(DEFAULT_CLOUD_CHANNELS.map((c) => ({ ...c })));
              setAddedToTray(false);
            }}
            className="secondary-action text-xs"
          >
            <RotateCcw size={13} aria-hidden="true" />
            <span>Reset</span>
          </button>
          <button
            type="button"
            onClick={handleAddToTray}
            disabled={result.monthlyTotalSavingsUsd <= 0}
            className="primary-action button-action text-xs disabled:opacity-50"
          >
            {addedToTray ? (
              <Check size={13} aria-hidden="true" />
            ) : (
              <Briefcase size={13} aria-hidden="true" />
            )}
            <span>{addedToTray ? "In Business Case" : "Add to Business Case"}</span>
          </button>
        </div>
      </div>

      {/* Global Commit Controls */}
      <div className="mt-4 grid gap-4 rounded-lg border border-border bg-surface-1 p-4 sm:grid-cols-3">
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">
          Monthly AI Spend (USD)
          <input
            type="number"
            min={1000}
            step={5000}
            value={monthlySpendUsd}
            onChange={(e) => {
              setMonthlySpendUsd(Math.max(1000, Number(e.target.value)));
              setAddedToTray(false);
            }}
            className="rounded-lg border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
          />
        </label>
        <label className="grid gap-1.5 text-xs">
          <div className="flex items-center justify-between font-medium">
            <span className="text-muted-foreground">Commit Coverage Target</span>
            <span className="font-mono font-semibold text-foreground">{commitCoveragePct}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={commitCoveragePct}
            onChange={(e) => {
              setCommitCoveragePct(Number(e.target.value));
              setAddedToTray(false);
            }}
            className="w-full"
          />
        </label>
        <label className="grid gap-1.5 text-xs">
          <div className="flex items-center justify-between font-medium">
            <span className="text-muted-foreground">Annual Demand Volatility (±)</span>
            <span className="font-mono font-semibold text-foreground">{demandVolatilityPct}%</span>
          </div>
          <input
            type="range"
            min={5}
            max={50}
            step={5}
            value={demandVolatilityPct}
            onChange={(e) => {
              setDemandVolatilityPct(Number(e.target.value));
              setAddedToTray(false);
            }}
            className="w-full"
          />
        </label>
      </div>

      {/* KPI Strip */}
      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-saving/40 bg-saving/10 p-4">
          <div className="font-mono text-xs text-saving uppercase">Net Monthly Savings</div>
          <div className="mt-1 font-mono text-2xl font-bold text-saving">
            {formatMoney(result.monthlyTotalSavingsUsd)}/mo
          </div>
          <div className="mt-1 font-mono text-xs text-muted-foreground">
            {formatMoney(result.annualTotalSavingsUsd)}/yr risk-adjusted
          </div>
        </div>

        <div className="rounded-lg border border-border bg-surface-1 p-4">
          <div className="font-mono text-xs text-muted-foreground uppercase">
            Effective Monthly Net Cost
          </div>
          <div className="mt-1 font-mono text-2xl font-bold text-foreground">
            {formatMoney(result.effectiveMonthlyNetCostUsd)}
          </div>
          <div className="mt-1 font-mono text-xs text-muted-foreground">
            vs {formatMoney(result.monthlyBaselineDirectUsd)} PayGo list
          </div>
        </div>

        <div className="rounded-lg border border-money/40 bg-money-fill p-4">
          <div className="font-mono text-xs text-money-text uppercase">Cloud Shortfall Retired</div>
          <div className="mt-1 font-mono text-2xl font-bold text-money-text">
            {formatMoney(result.annualBurndownRetiringUsd)}/yr
          </div>
          <div className="mt-1 font-mono text-xs text-muted-foreground">
            EDP / MACC / CUD burn-down
          </div>
        </div>

        <div className="rounded-lg border border-risk/40 bg-risk/10 p-4">
          <div className="font-mono text-xs text-risk uppercase">P10 Breakage Risk</div>
          <div className="mt-1 font-mono text-2xl font-bold text-risk">
            {formatMoney(result.monthlyBreakageRiskP10Usd)}/mo
          </div>
          <div className="mt-1 font-mono text-xs text-muted-foreground">
            Unused commit downside tail
          </div>
        </div>
      </div>

      {/* Chart */}
      <div className="mt-5 rounded-lg border border-border bg-surface-1 p-4">
        <div className="mb-2 text-xs font-semibold text-foreground">
          Monthly List Spend vs Effective Risk-Adjusted Cost by Cloud Channel
        </div>
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 8, right: 16, left: 0, bottom: 4 }}>
              <CartesianGrid stroke={chartTheme.grid} vertical={false} />
              <XAxis
                dataKey="name"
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
                formatter={(value: number) => formatMoney(value)}
              />
              <Legend wrapperStyle={{ fontFamily: chartTheme.mono, fontSize: 11 }} />
              <Bar
                dataKey="ListSpend"
                name="List Spend"
                fill={chartTheme.baseline}
                radius={[4, 4, 0, 0]}
              />
              <Bar
                dataKey="EffectiveNet"
                name="Effective Net"
                fill={chartTheme.saving}
                radius={[4, 4, 0, 0]}
              />
              <Bar
                dataKey="BurndownCredit"
                name="Burndown Value"
                fill={chartTheme.money}
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Editable Allocation Table */}
      <div className="mt-5 overflow-x-auto rounded-lg border border-border">
        <table className="w-full border-collapse text-left text-xs">
          <thead className="border-b border-border bg-surface-1 font-mono text-muted-foreground uppercase">
            <tr>
              <th className="px-3 py-2.5">Channel / Program</th>
              <th className="px-3 py-2.5 text-right">Share (%)</th>
              <th className="px-3 py-2.5 text-right">Rec. (%)</th>
              <th className="px-3 py-2.5 text-right">Commit Disc. %</th>
              <th className="px-3 py-2.5 text-right">Burndown %</th>
              <th className="px-3 py-2.5 text-right">Shortfall ($/yr)</th>
              <th className="px-3 py-2.5 text-right">Markup %</th>
              <th className="px-3 py-2.5 text-right">Net Cost / mo</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border bg-card">
            {channels.map((ch) => {
              const res = result.channels.find((r) => r.id === ch.id);
              return (
                <tr key={ch.id} className="hover:bg-surface-1/60">
                  <td className="px-3 py-2.5">
                    <div className="font-semibold text-foreground">{ch.label}</div>
                    <div className="font-mono text-muted-foreground">{ch.programName}</div>
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={ch.sharePct}
                      aria-label={`${ch.label} share percent`}
                      onChange={(e) =>
                        updateChannel(ch.id, { sharePct: Math.max(0, Number(e.target.value)) })
                      }
                      className="w-16 rounded border border-border bg-surface-1 px-2 py-1 text-right font-mono text-foreground"
                    />
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono font-semibold text-primary">
                    {result.recommendedAllocation[ch.id] ?? 0}%
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <input
                      type="number"
                      min={0}
                      max={40}
                      value={ch.commitDiscountPct}
                      aria-label={`${ch.label} commit discount`}
                      onChange={(e) =>
                        updateChannel(ch.id, {
                          commitDiscountPct: Math.min(40, Math.max(0, Number(e.target.value))),
                        })
                      }
                      className="w-16 rounded border border-border bg-surface-1 px-2 py-1 text-right font-mono text-foreground"
                    />
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={ch.commitBurndownCreditPct}
                      aria-label={`${ch.label} burndown credit percent`}
                      onChange={(e) =>
                        updateChannel(ch.id, {
                          commitBurndownCreditPct: Math.min(
                            100,
                            Math.max(0, Number(e.target.value)),
                          ),
                        })
                      }
                      className="w-16 rounded border border-border bg-surface-1 px-2 py-1 text-right font-mono text-foreground"
                    />
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <input
                      type="number"
                      min={0}
                      step={20000}
                      value={ch.annualShortfallUsd}
                      aria-label={`${ch.label} annual shortfall`}
                      onChange={(e) =>
                        updateChannel(ch.id, {
                          annualShortfallUsd: Math.max(0, Number(e.target.value)),
                        })
                      }
                      className="w-24 rounded border border-border bg-surface-1 px-2 py-1 text-right font-mono text-foreground"
                    />
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <input
                      type="number"
                      min={0}
                      max={15}
                      step={0.5}
                      value={ch.markupPct}
                      aria-label={`${ch.label} markup percent`}
                      onChange={(e) =>
                        updateChannel(ch.id, {
                          markupPct: Math.min(15, Math.max(0, Number(e.target.value))),
                        })
                      }
                      className="w-16 rounded border border-border bg-surface-1 px-2 py-1 text-right font-mono text-foreground"
                    />
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono font-semibold text-foreground">
                    {formatMoney(res?.effectiveMonthlyNetCostUsd ?? 0)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
