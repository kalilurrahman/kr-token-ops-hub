import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Briefcase,
  Check,
  RefreshCw,
  ShieldAlert,
  TrendingDown,
} from "lucide-react";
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
import { simulatePricingShock, type ProviderShockConfig } from "@/lib/pricing-shock-simulator";
import { TOKEN_TRACKER_CHANGED, listTokenRuns } from "@/lib/token-tracker-storage";
import { modelCatalogue } from "@/tokenops/data";
import type { TokenRun } from "@/types/token-tracker.types";

const SHOCK_SCENARIOS: { label: string; config: ProviderShockConfig }[] = [
  {
    label: "Promo Expiry Only",
    config: {
      openaiPct: 0,
      anthropicPct: 0,
      googlePct: 0,
      customPct: 0,
      applyKnownPromoExpiries: true,
    },
  },
  {
    label: "Frontier +30% Hike",
    config: {
      openaiPct: 30,
      anthropicPct: 30,
      googlePct: 10,
      customPct: 0,
      applyKnownPromoExpiries: true,
    },
  },
  {
    label: "Single-Vendor +50% Shock",
    config: {
      openaiPct: 0,
      anthropicPct: 50,
      googlePct: 0,
      customPct: 0,
      applyKnownPromoExpiries: true,
    },
  },
  {
    label: "Deflation (-25% All)",
    config: {
      openaiPct: -25,
      anthropicPct: -25,
      googlePct: -25,
      customPct: -10,
      applyKnownPromoExpiries: false,
    },
  },
];

export function PricingShockPanel() {
  const { profile, allPricedModels, formatMoney, formatRate, addBusinessCaseItem } = useWorkspace();
  const chartTheme = useChartTheme();

  const [runs, setRuns] = useState<TokenRun[]>([]);
  const [shock, setShock] = useState<ProviderShockConfig>(SHOCK_SCENARIOS[1].config);
  const [addedToTray, setAddedToTray] = useState(false);

  useEffect(() => {
    let active = true;
    const load = () => {
      listTokenRuns()
        .then((loaded) => {
          if (active) setRuns(loaded);
        })
        .catch(() => {
          if (active) setRuns([]);
        });
    };
    load();
    window.addEventListener(TOKEN_TRACKER_CHANGED, load);
    return () => {
      active = false;
      window.removeEventListener(TOKEN_TRACKER_CHANGED, load);
    };
  }, []);

  // Combine verified catalogue with workspace custom SKUs
  const combinedCatalogue = useMemo(
    () => [...allPricedModels.filter((m) => m.isCustomSku), ...modelCatalogue],
    [allPricedModels],
  );

  const summary = useMemo(
    () =>
      simulatePricingShock({
        catalogue: combinedCatalogue,
        runs,
        fallbackMonthlySpendUsd: profile.monthlyAiSpendUsd,
        shock,
      }),
    [combinedCatalogue, runs, profile.monthlyAiSpendUsd, shock],
  );

  const chartData = useMemo(
    () =>
      summary.rows.map((row) => ({
        name: row.modelName.length > 18 ? `${row.modelName.slice(0, 17)}…` : row.modelName,
        Baseline: Math.round(row.baselineMonthlyUsd),
        PostShock: Math.round(row.postShockMonthlyUsd),
        SwapMitigated: Math.round(row.swapMonthlyUsd ?? row.postShockMonthlyUsd),
      })),
    [summary.rows],
  );

  const handleAddMitigationToTray = () => {
    if (summary.totalSwapMitigationMonthlyUsd <= 0) return;
    addBusinessCaseItem({
      id: "pricing-shock-swap-mitigation",
      title: "Provider Pricing Shock & Promo-Expiry Swap Hedge",
      sourceTool: "Pricing Shock Simulator",
      sourcePath: "/models?tab=shock",
      monthlyImpactUsd: Math.round(summary.totalSwapMitigationMonthlyUsd),
      implementationCostUsd: 4000,
      category: "risk-avoidance",
      notes: `Mitigates ${formatMoney(summary.netMonthlyShockUsd)}/mo projected rate shock across ${summary.rows.length} active model buckets.`,
    });
    setAddedToTray(true);
  };

  return (
    <section
      id="pricing-shock"
      className="rounded-xl border border-border bg-card p-6"
      aria-labelledby="pricing-shock-heading"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
        <div className="max-w-2xl">
          <div className="font-mono text-xs font-semibold tracking-wider text-primary uppercase">
            Stress Testing · Promo-Expiry Watchlist
          </div>
          <h2 id="pricing-shock-heading" className="mt-1 text-xl font-semibold text-foreground">
            Pricing Shock &amp; Promo-Expiry Impact Simulator
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Stress-test your{" "}
            <strong className="text-foreground">
              {summary.sourceMode === "tracker"
                ? `live Token Tracker mix (${runs.length} runs)`
                : `Workspace portfolio (${formatMoney(profile.monthlyAiSpendUsd)}/mo)`}
            </strong>{" "}
            against vendor rate hikes, introductory promo expirations from{" "}
            <code className="font-mono text-xs">data/pricing.json</code>, and cross-provider swap
            hedges.
          </p>
        </div>

        <button
          type="button"
          onClick={handleAddMitigationToTray}
          disabled={summary.totalSwapMitigationMonthlyUsd <= 0}
          className="primary-action button-action text-xs disabled:opacity-50"
        >
          {addedToTray ? (
            <Check size={13} aria-hidden="true" />
          ) : (
            <Briefcase size={13} aria-hidden="true" />
          )}
          <span>{addedToTray ? "Hedge in Business Case" : "Add Swap Hedge to Business Case"}</span>
        </button>
      </div>

      {/* Promo Expiry Watchlist Banner */}
      {summary.promoWatchlist.length > 0 && (
        <div className="mt-4 rounded-lg border border-money/40 bg-money-fill p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-mono text-xs font-semibold text-money-text uppercase">
              <AlertTriangle size={14} aria-hidden="true" />
              <span>
                Active Promo-Expiry Watchlist ({summary.promoWatchlist.length} SKU
                {summary.promoWatchlist.length === 1 ? "" : "s"} in pricing.json)
              </span>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-foreground">
              <input
                type="checkbox"
                checked={shock.applyKnownPromoExpiries}
                onChange={(e) => {
                  setShock((prev) => ({ ...prev, applyKnownPromoExpiries: e.target.checked }));
                  setAddedToTray(false);
                }}
                className="h-4 w-4"
              />
              <span>Apply promo expiry repricing in simulation</span>
            </label>
          </div>
          <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {summary.promoWatchlist.map((item) => (
              <div
                key={item.modelId}
                className="rounded-lg border border-border bg-card p-3 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-foreground">{item.modelName}</span>
                  <span className="rounded border border-risk/40 bg-risk/10 px-1.5 py-0.5 font-mono text-risk">
                    +{item.expectedShockPct}% est.
                  </span>
                </div>
                <div className="mt-1 font-mono text-muted-foreground">
                  {item.provider} · Expires {item.promoExpires}
                </div>
                <div className="mt-1 font-mono text-muted-foreground">
                  Now {formatRate(item.currentInputPrice, false)} in /{" "}
                  {formatRate(item.currentOutputPrice, false)} out
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Scenario Presets + Provider Sliders */}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {SHOCK_SCENARIOS.map((preset) => (
          <button
            key={preset.label}
            type="button"
            onClick={() => {
              setShock(preset.config);
              setAddedToTray(false);
            }}
            className="rounded-lg border border-border bg-surface-1 px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground"
          >
            {preset.label}
          </button>
        ))}
        <button
          type="button"
          onClick={() => {
            setShock({
              openaiPct: 0,
              anthropicPct: 0,
              googlePct: 0,
              customPct: 0,
              applyKnownPromoExpiries: false,
            });
            setAddedToTray(false);
          }}
          className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-xs text-muted-foreground hover:text-foreground"
        >
          <RefreshCw size={12} aria-hidden="true" />
          <span>Zero all</span>
        </button>
      </div>

      <div className="mt-4 grid gap-4 rounded-lg border border-border bg-surface-1 p-4 sm:grid-cols-2 lg:grid-cols-4">
        {(
          [
            { key: "openaiPct", label: "OpenAI Rate Shock" },
            { key: "anthropicPct", label: "Anthropic Rate Shock" },
            { key: "googlePct", label: "Google Gemini Shock" },
            { key: "customPct", label: "Other / Custom Shock" },
          ] as const
        ).map((slider) => {
          const val = shock[slider.key];
          return (
            <label key={slider.key} className="grid gap-1.5 text-xs">
              <div className="flex items-center justify-between font-medium">
                <span className="text-muted-foreground">{slider.label}</span>
                <span
                  className={`font-mono font-semibold ${
                    val > 0 ? "text-risk" : val < 0 ? "text-saving" : "text-foreground"
                  }`}
                >
                  {val > 0 ? `+${val}%` : `${val}%`}
                </span>
              </div>
              <input
                type="range"
                min={-50}
                max={150}
                step={5}
                value={val}
                onChange={(e) => {
                  setShock((prev) => ({ ...prev, [slider.key]: Number(e.target.value) }));
                  setAddedToTray(false);
                }}
                className="w-full"
              />
            </label>
          );
        })}
      </div>

      {/* KPI Strip */}
      <div className="mt-5 grid gap-3 sm:grid-cols-3">
        <div className="rounded-lg border border-border bg-surface-1 p-4">
          <div className="font-mono text-xs text-muted-foreground uppercase">
            Baseline vs Post-Shock
          </div>
          <div className="mt-1 font-mono text-2xl font-bold text-foreground">
            {formatMoney(summary.postShockMonthlyUsd)}/mo
          </div>
          <div className="mt-1 font-mono text-xs text-muted-foreground">
            From {formatMoney(summary.baselineMonthlyUsd)}/mo baseline
          </div>
        </div>

        <div
          className={`rounded-lg border p-4 ${
            summary.netMonthlyShockUsd > 0
              ? "border-risk/40 bg-risk/10"
              : "border-saving/40 bg-saving/10"
          }`}
        >
          <div className="flex items-center gap-1.5 font-mono text-xs uppercase">
            <ShieldAlert size={13} aria-hidden="true" />
            <span className={summary.netMonthlyShockUsd > 0 ? "text-risk" : "text-saving"}>
              Net Monthly Variance
            </span>
          </div>
          <div
            className={`mt-1 font-mono text-2xl font-bold ${
              summary.netMonthlyShockUsd > 0 ? "text-risk" : "text-saving"
            }`}
          >
            {summary.netMonthlyShockUsd >= 0 ? "+" : ""}
            {formatMoney(summary.netMonthlyShockUsd)}/mo
          </div>
          <div className="mt-1 font-mono text-xs text-muted-foreground">
            {summary.netShockPct >= 0 ? "+" : ""}
            {summary.netShockPct.toFixed(1)}% ({formatMoney(summary.netAnnualShockUsd)}/yr)
          </div>
        </div>

        <div className="rounded-lg border border-saving/40 bg-saving/10 p-4">
          <div className="flex items-center gap-1.5 font-mono text-xs text-saving uppercase">
            <TrendingDown size={13} aria-hidden="true" />
            Swap Mitigation Potential
          </div>
          <div className="mt-1 font-mono text-2xl font-bold text-saving">
            {formatMoney(summary.totalSwapMitigationMonthlyUsd)}/mo
          </div>
          <div className="mt-1 font-mono text-xs text-muted-foreground">
            {formatMoney(summary.totalSwapMitigationMonthlyUsd * 12)}/yr by routing to fallback SKUs
          </div>
        </div>
      </div>

      {/* Bar Chart: Baseline vs Post-Shock vs Swap Mitigated */}
      <div className="mt-5 rounded-lg border border-border bg-surface-1 p-4">
        <div className="mb-2 text-xs font-semibold text-foreground">
          Monthly Exposure by Model: Baseline vs Post-Shock vs Swap-Mitigated Spend
        </div>
        <div className="h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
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
              <Bar dataKey="Baseline" fill={chartTheme.baseline} radius={[4, 4, 0, 0]} />
              <Bar
                dataKey="PostShock"
                name="Post-Shock"
                fill={chartTheme.risk}
                radius={[4, 4, 0, 0]}
              />
              <Bar
                dataKey="SwapMitigated"
                name="Swap Mitigated"
                fill={chartTheme.saving}
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Exposure Table */}
      <div className="mt-5 overflow-x-auto rounded-lg border border-border">
        <table className="w-full border-collapse text-left text-xs">
          <thead className="border-b border-border bg-surface-1 font-mono text-muted-foreground uppercase">
            <tr>
              <th className="px-3 py-2.5">Active Model</th>
              <th className="px-3 py-2.5">Provider</th>
              <th className="px-3 py-2.5 text-right">Baseline / mo</th>
              <th className="px-3 py-2.5 text-right">Post-Shock / mo</th>
              <th className="px-3 py-2.5 text-right">Delta</th>
              <th className="px-3 py-2.5">Recommended Swap</th>
              <th className="px-3 py-2.5 text-right">Swap Savings</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border bg-card">
            {summary.rows.map((row) => (
              <tr key={`${row.provider}-${row.modelName}`} className="hover:bg-surface-1/60">
                <td className="px-3 py-2.5 font-semibold text-foreground">{row.modelName}</td>
                <td className="px-3 py-2.5 font-mono text-muted-foreground">{row.provider}</td>
                <td className="px-3 py-2.5 text-right font-mono text-foreground">
                  {formatMoney(row.baselineMonthlyUsd)}
                </td>
                <td className="px-3 py-2.5 text-right font-mono font-semibold text-foreground">
                  {formatMoney(row.postShockMonthlyUsd)}
                </td>
                <td
                  className={`px-3 py-2.5 text-right font-mono font-semibold ${
                    row.deltaMonthlyUsd > 0
                      ? "text-risk"
                      : row.deltaMonthlyUsd < 0
                        ? "text-saving"
                        : "text-muted-foreground"
                  }`}
                >
                  {row.deltaMonthlyUsd >= 0 ? "+" : ""}
                  {formatMoney(row.deltaMonthlyUsd)} ({row.deltaPct >= 0 ? "+" : ""}
                  {row.deltaPct.toFixed(0)}%)
                </td>
                <td className="px-3 py-2.5 font-mono text-foreground">
                  {row.swapCandidateName ?? (
                    <span className="text-muted-foreground">Keep current</span>
                  )}
                </td>
                <td className="px-3 py-2.5 text-right font-mono font-semibold text-saving">
                  {row.swapSavingsVsShockUsd > 0 ? formatMoney(row.swapSavingsVsShockUsd) : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
