import { useMemo, useState } from "react";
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
import { calculateCacheTtlCurves } from "@/lib/cache-ttl-economics";
import { useChartTheme } from "@/lib/chart-theme";
import { hostedModelOptions } from "@/tokenops/data";

function formatBreakEven(rph: number | null): string {
  if (rph === null) return "—";
  if (rph === 0) return "Immediate";
  return `${rph < 1 ? rph.toFixed(2) : rph.toFixed(1)} req/hr`;
}

export function CacheTtlBreakEvenCard() {
  const { profile, formatRate, formatMoney } = useWorkspace();
  const chart = useChartTheme();

  const cacheModels = useMemo(
    () =>
      hostedModelOptions.filter(
        (m) =>
          m.cachedInputPrice !== null &&
          (m.cacheWriteShortPrice !== null || m.cacheWriteLongPrice !== null),
      ),
    [],
  );

  const options = cacheModels.length > 0 ? cacheModels : hostedModelOptions;
  const [selectedId, setSelectedId] = useState<string>(() => options[0]?.id ?? "");
  const [prefixTokens, setPrefixTokens] = useState<number>(25_000);

  const model = options.find((m) => m.id === selectedId) ?? options[0];

  const analysis = useMemo(() => {
    if (!model) return null;
    return calculateCacheTtlCurves({
      baseInputPerMtok: model.inputPrice,
      cachedReadPerMtok: model.cachedInputPrice ?? model.inputPrice * 0.1,
      cacheWriteShortPerMtok: model.cacheWriteShortPrice ?? model.inputPrice * 1.25,
      cacheWriteLongPerMtok: model.cacheWriteLongPrice ?? model.inputPrice * 2,
      prefixTokens,
      enterpriseDiscountPct: profile.enterpriseDiscountPct,
    });
  }, [model, prefixTokens, profile.enterpriseDiscountPct]);

  if (!model || !analysis) return null;

  const chartData = analysis.points.map((p) => ({
    label: p.label,
    "No cache": Number(p.noCachePerMtok.toFixed(3)),
    "5-min TTL": Number(p.shortTtlPerMtok.toFixed(3)),
    "1-hr TTL": Number(p.longTtlPerMtok.toFixed(3)),
    recommended: p.recommended,
  }));

  return (
    <section
      aria-labelledby="cache-ttl-heading"
      className="mt-12 rounded-xl border border-border bg-card p-6"
    >
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-4">
        <div>
          <p className="eyebrow mb-1">Interactive break-even lab</p>
          <h2 id="cache-ttl-heading" className="text-2xl font-semibold text-foreground">
            5-min vs 1-hr Cache TTL Break-Even
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Compare effective input rate across request frequency under fixed TTL renewal cycles.
            Live from <code className="font-mono text-xs">data/pricing.json</code>
            {profile.enterpriseDiscountPct > 0
              ? ` with ${profile.enterpriseDiscountPct}% EDP applied.`
              : "."}
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            Model
            <select
              value={model.id}
              onChange={(e) => setSelectedId(e.target.value)}
              className="rounded-lg border border-border bg-surface-1 px-3 py-2 text-sm text-foreground"
            >
              {options.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.provider})
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            Cached prefix (tokens)
            <input
              type="number"
              min={1024}
              max={500000}
              step={1000}
              value={prefixTokens}
              onChange={(e) =>
                setPrefixTokens(Math.min(500000, Math.max(1024, Number(e.target.value) || 1024)))
              }
              className="w-36 rounded-lg border border-border bg-surface-1 px-3 py-2 font-mono text-sm tabular-nums text-foreground"
            />
          </label>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-4 tabular-nums sm:grid-cols-4">
        <div className="rounded-lg border border-border bg-surface-1 p-3">
          <div className="text-xs text-muted-foreground">5-min beats uncached</div>
          <div className="mt-1 font-mono text-base font-semibold text-foreground">
            {formatBreakEven(analysis.shortVsUncachedBreakEvenRph)}
          </div>
        </div>
        <div className="rounded-lg border border-border bg-surface-1 p-3">
          <div className="text-xs text-muted-foreground">1-hr beats uncached</div>
          <div className="mt-1 font-mono text-base font-semibold text-saving">
            {formatBreakEven(analysis.longVsUncachedBreakEvenRph)}
          </div>
        </div>
        <div className="rounded-lg border border-border bg-surface-1 p-3">
          <div className="text-xs text-muted-foreground">1-hr beats 5-min</div>
          <div className="mt-1 font-mono text-base font-semibold text-money-text">
            {formatBreakEven(analysis.longVsShortBreakEvenRph)}
          </div>
        </div>
        <div className="rounded-lg border border-border bg-surface-1 p-3">
          <div className="text-xs text-muted-foreground">Write surcharges (USD/M)</div>
          <div className="mt-1 font-mono text-xs font-semibold text-foreground">
            5m {formatRate(model.cacheWriteShortPrice ?? model.inputPrice * 1.25, true)} · 1h{" "}
            {formatRate(model.cacheWriteLongPrice ?? model.inputPrice * 2, true)}
          </div>
        </div>
      </div>

      <div className="mt-6 h-72 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={chartData} margin={{ top: 8, right: 16, left: 4, bottom: 4 }}>
            <CartesianGrid stroke={chart.grid} strokeDasharray="3 3" vertical={false} />
            <XAxis
              dataKey="label"
              stroke={chart.axis}
              tick={{ fill: chart.axis, fontSize: 12 }}
              tickLine={false}
            />
            <YAxis
              stroke={chart.axis}
              tick={{ fill: chart.axis, fontSize: 12 }}
              tickLine={false}
              tickFormatter={(v: number) => `$${v.toFixed(2)}`}
            />
            <Tooltip
              contentStyle={chart.tooltip}
              formatter={(value: unknown, name: string) => [
                `$${Number(value).toFixed(3)} / Mtok`,
                name,
              ]}
            />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            <Line
              type="monotone"
              dataKey="No cache"
              stroke={chart.risk}
              strokeWidth={2}
              strokeDasharray="5 4"
              dot={{ r: 3 }}
            />
            <Line
              type="monotone"
              dataKey="5-min TTL"
              stroke={chart.money}
              strokeWidth={2.5}
              dot={{ r: 3 }}
            />
            <Line
              type="monotone"
              dataKey="1-hr TTL"
              stroke={chart.saving}
              strokeWidth={2.5}
              dot={{ r: 3 }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>

      <div className="mt-4 overflow-x-auto rounded-lg border border-border">
        <table className="w-full min-w-[640px] text-left text-xs tabular-nums">
          <thead className="bg-surface-2 text-muted-foreground">
            <tr>
              <th className="p-2.5 font-medium">Traffic rate</th>
              <th className="p-2.5 font-medium">No cache / mo</th>
              <th className="p-2.5 font-medium">5-min TTL / mo</th>
              <th className="p-2.5 font-medium">1-hr TTL / mo</th>
              <th className="p-2.5 font-medium">Best TTL</th>
            </tr>
          </thead>
          <tbody>
            {analysis.points.map((p) => (
              <tr key={p.requestsPerHour} className="border-t border-border">
                <td className="p-2.5 font-mono text-foreground">{p.label}</td>
                <td className="p-2.5 font-mono text-muted-foreground">
                  {formatMoney(p.noCacheMonthlyUsd)}
                </td>
                <td className="p-2.5 font-mono text-foreground">
                  {formatMoney(p.shortTtlMonthlyUsd)}
                </td>
                <td className="p-2.5 font-mono text-foreground">
                  {formatMoney(p.longTtlMonthlyUsd)}
                </td>
                <td
                  className={`p-2.5 font-semibold ${
                    p.recommended === "1-hr TTL"
                      ? "text-saving"
                      : p.recommended === "5-min TTL"
                        ? "text-money-text"
                        : "text-muted-foreground"
                  }`}
                >
                  {p.recommended}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
