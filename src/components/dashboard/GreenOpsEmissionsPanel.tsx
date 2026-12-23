import { useMemo, useState } from "react";
import { Leaf } from "lucide-react";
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
  GREENOPS_REGIONS,
  estimateGreenOpsEmissions,
  type GreenOpsModelTier,
  type GreenOpsRegionId,
} from "@/lib/greenops-emissions";

interface GreenOpsEmissionsPanelProps {
  liveMonthlyTokens?: number;
  liveCacheHitRatePct?: number;
  isLiveTelemetry?: boolean;
}

export function GreenOpsEmissionsPanel({
  liveMonthlyTokens,
  liveCacheHitRatePct,
  isLiveTelemetry,
}: GreenOpsEmissionsPanelProps) {
  const { profile } = useWorkspace();
  const chart = useChartTheme();
  const [customTokensM, setCustomTokensM] = useState(850);
  const [region, setRegion] = useState<GreenOpsRegionId>("us-east-grid");
  const [modelTier, setModelTier] = useState<GreenOpsModelTier>("balanced");
  const [batchSharePct, setBatchSharePct] = useState(20);

  const hasLiveTokens = Boolean(liveMonthlyTokens && liveMonthlyTokens > 0);
  const monthlyTokens = hasLiveTokens ? (liveMonthlyTokens as number) : customTokensM * 1_000_000;
  const effectiveCachePct =
    isLiveTelemetry && liveCacheHitRatePct !== undefined
      ? liveCacheHitRatePct
      : profile.cacheHitRatePct;

  const estimate = useMemo(
    () =>
      estimateGreenOpsEmissions({
        monthlyTokens,
        outputSharePct: 22,
        region,
        modelTier,
        cacheHitRatePct: effectiveCachePct,
        batchSharePct,
      }),
    [batchSharePct, effectiveCachePct, modelTier, monthlyTokens, region],
  );

  const chartData = estimate.regionComparison.map((r) => ({
    regionId: r.regionId,
    label: r.label.split(" (")[0],
    kgCo2e: Number(r.kgCo2ePerMonth.toFixed(1)),
  }));

  return (
    <section
      id="greenops-emissions"
      aria-labelledby="greenops-heading"
      className="rounded-xl border border-border bg-card p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
        <div>
          <p className="eyebrow mb-1 inline-flex items-center gap-1.5">
            <Leaf size={13} className="text-saving" aria-hidden="true" />
            GreenOps &amp; FOCUS Dual-Reporting{" "}
            {hasLiveTokens ? "· Live Tracker Telemetry" : "· Scenario Estimate"}
          </p>
          <h2 id="greenops-heading" className="text-xl font-semibold text-foreground">
            Carbon &amp; Energy Emissions Estimator
          </h2>
          <p className="mt-1 text-xs text-muted-foreground tabular-nums">
            {hasLiveTokens
              ? `Measured ${(monthlyTokens / 1_000_000).toFixed(2)}M logged tokens and ${effectiveCachePct.toFixed(0)}% observed cache hit rate.`
              : `Indicative electricity (kWh) and CO₂e footprint using Workspace cache hit rate (${effectiveCachePct.toFixed(0)}%), off-peak batch shift, and regional grid factors.`}
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-3 text-xs">
          {!(liveMonthlyTokens && liveMonthlyTokens > 0) && (
            <label className="grid gap-1 text-muted-foreground">
              Monthly tokens (M)
              <input
                type="number"
                min={1}
                step={50}
                value={customTokensM}
                onChange={(e) => setCustomTokensM(Math.max(1, Number(e.target.value) || 1))}
                className="w-28 rounded-md border border-border bg-surface-1 px-2.5 py-1.5 font-mono text-sm text-foreground"
              />
            </label>
          )}
          <label className="grid gap-1 text-muted-foreground">
            Model tier
            <select
              value={modelTier}
              onChange={(e) => setModelTier(e.target.value as GreenOpsModelTier)}
              className="rounded-md border border-border bg-surface-1 px-2.5 py-1.5 text-xs text-foreground"
            >
              <option value="nano">Nano / Small</option>
              <option value="balanced">Balanced</option>
              <option value="frontier">Frontier</option>
              <option value="reasoning">Reasoning</option>
            </select>
          </label>
          <label className="grid gap-1 text-muted-foreground">
            Region grid
            <select
              value={region}
              onChange={(e) => setRegion(e.target.value as GreenOpsRegionId)}
              className="rounded-md border border-border bg-surface-1 px-2.5 py-1.5 text-xs text-foreground"
            >
              {GREENOPS_REGIONS.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label} ({r.gCo2PerKwh} g/kWh)
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-muted-foreground">
            Batch share (%)
            <input
              type="number"
              min={0}
              max={100}
              value={batchSharePct}
              onChange={(e) =>
                setBatchSharePct(Math.max(0, Math.min(100, Number(e.target.value) || 0)))
              }
              className="w-20 rounded-md border border-border bg-surface-1 px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-12">
        <div className="grid grid-cols-2 gap-3 tabular-nums lg:col-span-5">
          <div className="rounded-lg border border-border bg-surface-1 p-3">
            <div className="text-xs text-muted-foreground">Energy / mo</div>
            <div className="mt-1 font-mono text-lg font-semibold text-foreground">
              {estimate.kwhPerMonth.toFixed(1)} kWh
            </div>
          </div>
          <div className="rounded-lg border border-border bg-surface-1 p-3">
            <div className="text-xs text-muted-foreground">Emissions / mo</div>
            <div className="mt-1 font-mono text-lg font-semibold text-money-text">
              {estimate.kgCo2ePerMonth.toFixed(1)} kg CO₂e
            </div>
          </div>
          <div className="rounded-lg border border-border bg-surface-1 p-3">
            <div className="text-xs text-muted-foreground">Annualized (~car km)</div>
            <div className="mt-1 font-mono text-sm font-semibold text-foreground">
              {estimate.annualTonnesCo2e.toFixed(2)} tCO₂e
            </div>
            <div className="text-[11px] text-muted-foreground">
              ~{Math.round(estimate.equivalentKmDriven).toLocaleString()} km/mo driven
            </div>
          </div>
          <div className="rounded-lg border border-border bg-surface-1 p-3">
            <div className="text-xs text-muted-foreground">GreenOps reduction potential</div>
            <div className="mt-1 font-mono text-lg font-semibold text-saving">
              -{estimate.potentialReductionPct.toFixed(0)}%
            </div>
            <div className="text-[11px] text-muted-foreground">
              To {estimate.optimizedKgCo2e.toFixed(1)} kg/mo via tiering &amp; batch
            </div>
          </div>
        </div>

        <div className="h-48 w-full lg:col-span-7">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 6, right: 12, left: 0, bottom: 2 }}>
              <CartesianGrid stroke={chart.grid} strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="label"
                stroke={chart.axis}
                tick={{ fill: chart.axis, fontSize: 11 }}
              />
              <YAxis
                stroke={chart.axis}
                tick={{ fill: chart.axis, fontSize: 11 }}
                tickFormatter={(v: number) => `${v} kg`}
              />
              <Tooltip
                contentStyle={chart.tooltip}
                formatter={(v: unknown) => [`${Number(v).toFixed(1)} kg CO₂e / mo`, "Emissions"]}
              />
              <Bar dataKey="kgCo2e" radius={[4, 4, 0, 0]}>
                {chartData.map((entry) => (
                  <Cell
                    key={entry.regionId}
                    fill={entry.regionId === region ? chart.money : chart.saving}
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
