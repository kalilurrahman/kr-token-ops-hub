import { useMemo, useState } from "react";
import { Flame } from "lucide-react";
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
  DEFAULT_CACHE_WARMUP_INPUT,
  simulateCacheWarmup,
  type CacheWarmupInput,
} from "@/lib/cache-warmup-sim";

export function CacheWarmupSimulator() {
  const { formatMoney } = useWorkspace();
  const t = useChartTheme();
  const [input, setInput] = useState<CacheWarmupInput>({ ...DEFAULT_CACHE_WARMUP_INPUT });

  const result = useMemo(() => simulateCacheWarmup(input), [input]);

  const chartData = useMemo(
    () =>
      result.strategies.map((s) => ({
        strategy: s.label.replace(" (Natural Traffic)", "").replace(" (Extended Write)", ""),
        Reads: Math.round(s.monthlyReadUsd),
        Writes: Math.round(s.monthlyWriteUsd),
        KeepAlive: Math.round(s.monthlyPingUsd),
        Uncached: s.id === "uncached" ? Math.round(s.monthlyTotalUsd) : 0,
      })),
    [result.strategies],
  );

  const updateNum = (key: keyof CacheWarmupInput, value: string) => {
    const n = Number(value);
    if (!Number.isFinite(n)) return;
    setInput((prev) => ({ ...prev, [key]: Math.max(0, n) }));
  };

  return (
    <section
      id="cache-warmup-sim"
      className="stack rounded-xl border border-border bg-card p-6"
      aria-labelledby="cache-warmup-sim-heading"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
        <div className="max-w-2xl">
          <div className="flex items-center gap-1.5 font-mono text-xs font-semibold tracking-wider text-primary uppercase">
            <Flame size={13} aria-hidden="true" />
            <span>Calculator #36 · Diurnal Prompt Cache Economics</span>
          </div>
          <h2 id="cache-warmup-sim-heading" className="mt-1 text-xl font-semibold text-foreground">
            Cache TTL Arrival-Pattern &amp; Keep-Alive Ping ROI Simulator
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Model peak vs. quiet-hour arrival gaps across independent cache shards to see whether
            5-min TTL, 1-hr TTL, or synthetic keep-alive pings deliver the lowest effective bill.
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="grid gap-3 rounded-lg border border-border bg-surface-1 p-4 sm:grid-cols-2 lg:col-span-5">
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            Static Prefix Tokens
            <input
              type="number"
              value={input.prefixTokens}
              onChange={(e) => updateNum("prefixTokens", e.target.value)}
              className="rounded-md border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            Base Input Rate ($/1M)
            <input
              type="number"
              step={0.1}
              value={input.baseInputPricePerMtok}
              onChange={(e) => updateNum("baseInputPricePerMtok", e.target.value)}
              className="rounded-md border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            Peak Hours / Day
            <input
              type="number"
              min={0}
              max={24}
              value={input.peakHoursPerDay}
              onChange={(e) => updateNum("peakHoursPerDay", e.target.value)}
              className="rounded-md border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            Cache Shards / Tenants
            <input
              type="number"
              min={1}
              max={100}
              value={input.cacheShards}
              onChange={(e) => updateNum("cacheShards", e.target.value)}
              className="rounded-md border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            Peak Req / Hour
            <input
              type="number"
              value={input.peakRequestsPerHour}
              onChange={(e) => updateNum("peakRequestsPerHour", e.target.value)}
              className="rounded-md border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            Off-Peak Req / Hour
            <input
              type="number"
              value={input.offPeakRequestsPerHour}
              onChange={(e) => updateNum("offPeakRequestsPerHour", e.target.value)}
              className="rounded-md border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>
        </div>

        <div className="flex flex-col gap-4 lg:col-span-7">
          <div className="grid gap-3 sm:grid-cols-2 tabular-nums">
            <div className="rounded-lg border border-saving/40 bg-saving/10 p-3.5">
              <div className="text-xs text-saving">Optimal Caching Strategy</div>
              <div className="mt-1 font-mono text-lg font-semibold text-saving">
                {result.winner.label}
              </div>
              <div className="mt-0.5 text-xs text-muted-foreground">
                {formatMoney(result.winner.monthlyTotalUsd)}/mo (-
                {result.winner.savingsVsUncachedPct.toFixed(1)}% vs uncached)
              </div>
            </div>
            <div className="rounded-lg border border-border bg-surface-1 p-3.5">
              <div className="text-xs text-muted-foreground">Keep-Alive Ping Verdict</div>
              <div
                className={`mt-1 font-mono text-lg font-semibold ${
                  result.keepAliveWorthIt ? "text-saving" : "text-money-text"
                }`}
              >
                {result.keepAliveWorthIt ? "Worth Enabling Off-Peak" : "Skip (Wastes Reads)"}
              </div>
              <div className="mt-0.5 text-xs text-muted-foreground">
                Saves {formatMoney(result.monthlySavingsOverNaive5mUsd)}/mo over naive 5-min TTL
              </div>
            </div>
          </div>

          <div className="h-[235px] rounded-lg border border-border bg-surface-1 p-3">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid stroke={t.grid} vertical={false} />
                <XAxis dataKey="strategy" stroke={t.axis} tick={{ fill: t.axis, fontSize: 11 }} />
                <YAxis stroke={t.axis} tick={{ fill: t.axis, fontSize: 11 }} />
                <Tooltip contentStyle={t.tooltip} />
                <Legend />
                <Bar dataKey="Uncached" name="Uncached ($)" stackId="a" fill={t.baseline} />
                <Bar dataKey="Writes" name="Cache Writes ($)" stackId="a" fill={t.money} />
                <Bar dataKey="Reads" name="Cache Reads ($)" stackId="a" fill={t.saving} />
                <Bar
                  dataKey="KeepAlive"
                  name="Keep-Alive Pings ($)"
                  stackId="a"
                  fill={t.series[0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </section>
  );
}
