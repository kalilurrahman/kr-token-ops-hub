import React, { useEffect, useMemo, useState } from "react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { FeaturePolicy, TimeframeFilter } from "../types/tokenops";
import {
  FeatureCostBreakdown,
  formatCompactNumber,
  formatCurrency,
  getModelById,
} from "../utils/costCalculator";

export interface SpendDistributionRow {
  feature: FeaturePolicy;
  cost: FeatureCostBreakdown;
}

interface SpendDistributionPieChartProps {
  rows: SpendDistributionRow[];
  timeframe: TimeframeFilter;
  multiplier: number;
}

type BreakdownMode = "both" | "provider" | "workflow";

interface SliceDatum {
  name: string;
  dimension: "Model Provider" | "Workflow Type";
  spendUsd: number;
  baselineUsd: number;
  savingsUsd: number;
  calls: number;
  sharePct: number;
}

interface PieThemeTokens {
  series: string[];
  surface: string;
  card: string;
  border: string;
  grid: string;
  ink: string;
  inkMuted: string;
  saving: string;
}

const readCssToken = (name: string, fallback: string) => {
  if (typeof window === "undefined") return fallback;
  const val = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return val || fallback;
};

function readPieThemeTokens(): PieThemeTokens {
  return {
    series: [
      readCssToken("--to-chart-1", "#e8b964"),
      readCssToken("--to-chart-2", "#4dd8c4"),
      readCssToken("--to-chart-3", "#7fb4ff"),
      readCssToken("--to-chart-4", "#b79cff"),
      readCssToken("--to-chart-5", "#f1734f"),
      readCssToken("--to-chart-6", "#bab3a4"),
    ],
    surface: readCssToken("--to-bg-1", "#0b0f17"),
    card: readCssToken("--to-surface", "#0e131d"),
    border: readCssToken("--to-line-2", "rgba(224, 204, 166, 0.64)"),
    grid: readCssToken("--to-chart-grid", "rgba(224, 204, 166, 0.18)"),
    ink: readCssToken("--to-ink", "#f5f1e8"),
    inkMuted: readCssToken("--to-ink-2", "#d4cec1"),
    saving: readCssToken("--to-saving", "#4dd8c4"),
  };
}

function usePieThemeTokens(): PieThemeTokens {
  const [tokens, setTokens] = useState<PieThemeTokens>(readPieThemeTokens);

  useEffect(() => {
    const sync = () => setTokens(readPieThemeTokens());
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme", "data-palette", "class"],
    });
    return () => observer.disconnect();
  }, []);

  return tokens;
}

export const SpendDistributionPieChart: React.FC<SpendDistributionPieChartProps> = ({
  rows,
  timeframe,
  multiplier,
}) => {
  const tokens = usePieThemeTokens();
  const [mode, setMode] = useState<BreakdownMode>("both");
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  const { providerSlices, workflowSlices, totalSpend } = useMemo(() => {
    const providerMap = new Map<
      string,
      { spendUsd: number; baselineUsd: number; savingsUsd: number; calls: number }
    >();
    const workflowMap = new Map<
      string,
      { spendUsd: number; baselineUsd: number; savingsUsd: number; calls: number }
    >();

    const addBucket = (
      map: Map<
        string,
        { spendUsd: number; baselineUsd: number; savingsUsd: number; calls: number }
      >,
      key: string,
      spendUsd: number,
      baselineUsd: number,
      savingsUsd: number,
      calls: number,
    ) => {
      const prev = map.get(key) ?? {
        spendUsd: 0,
        baselineUsd: 0,
        savingsUsd: 0,
        calls: 0,
      };
      prev.spendUsd += spendUsd;
      prev.baselineUsd += baselineUsd;
      prev.savingsUsd += savingsUsd;
      prev.calls += calls;
      map.set(key, prev);
    };

    let grandTotal = 0;

    for (const { feature, cost } of rows) {
      const calls = feature.monthlyCalls * multiplier;
      grandTotal += cost.optimizedUsd;

      const baselineModel = getModelById(feature.baselineModelId);
      const targetModel = getModelById(feature.targetModelId);

      // Attribute net spend faithfully across target (82%) and escalation (18%) providers when smart-routed
      if (
        feature.smartRoutingEnabled &&
        targetModel.id !== baselineModel.id &&
        targetModel.provider !== baselineModel.provider
      ) {
        addBucket(
          providerMap,
          targetModel.provider,
          cost.optimizedUsd * 0.82,
          cost.baselineUsd * 0.82,
          cost.totalSavingsUsd * 0.82,
          calls * 0.82,
        );
        addBucket(
          providerMap,
          baselineModel.provider,
          cost.optimizedUsd * 0.18,
          cost.baselineUsd * 0.18,
          cost.totalSavingsUsd * 0.18,
          calls * 0.18,
        );
      } else {
        const effectiveProvider = feature.smartRoutingEnabled
          ? targetModel.provider
          : baselineModel.provider;
        addBucket(
          providerMap,
          effectiveProvider,
          cost.optimizedUsd,
          cost.baselineUsd,
          cost.totalSavingsUsd,
          calls,
        );
      }

      addBucket(
        workflowMap,
        feature.workflowType,
        cost.optimizedUsd,
        cost.baselineUsd,
        cost.totalSavingsUsd,
        calls,
      );
    }

    const toSlices = (
      map: Map<
        string,
        { spendUsd: number; baselineUsd: number; savingsUsd: number; calls: number }
      >,
      dimension: "Model Provider" | "Workflow Type",
    ): SliceDatum[] =>
      Array.from(map.entries())
        .map(([name, val]) => ({
          name,
          dimension,
          spendUsd: Number(val.spendUsd.toFixed(2)),
          baselineUsd: Number(val.baselineUsd.toFixed(2)),
          savingsUsd: Number(val.savingsUsd.toFixed(2)),
          calls: Math.round(val.calls),
          sharePct: grandTotal > 0 ? (val.spendUsd / grandTotal) * 100 : 0,
        }))
        .sort((a, b) => b.spendUsd - a.spendUsd);

    return {
      providerSlices: toSlices(providerMap, "Model Provider"),
      workflowSlices: toSlices(workflowMap, "Workflow Type"),
      totalSpend: grandTotal,
    };
  }, [rows, multiplier]);

  const providerColor = (idx: number) => tokens.series[idx % tokens.series.length];
  const workflowColor = (idx: number) => tokens.series[(idx + 2) % tokens.series.length];

  const renderSliceTable = (
    title: string,
    slices: SliceDatum[],
    colorFn: (idx: number) => string,
    prefix: string,
  ) => (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs font-semibold text-slate-900">
        <span>{title}</span>
        <span className="font-mono text-slate-500 font-normal tabular-nums">
          {slices.length} {slices.length === 1 ? "segment" : "segments"}
        </span>
      </div>
      <div className="divide-y divide-slate-100 rounded-md border border-slate-200">
        {slices.map((slice, idx) => {
          const sliceKey = `${prefix}:${slice.name}`;
          const isActive = hoveredKey === sliceKey;
          return (
            <div
              key={sliceKey}
              onMouseEnter={() => setHoveredKey(sliceKey)}
              onMouseLeave={() => setHoveredKey(null)}
              className={`flex items-center justify-between gap-3 px-3 py-2 text-xs transition-colors ${
                isActive ? "bg-slate-50" : ""
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-sm"
                  style={{ backgroundColor: colorFn(idx) }}
                  aria-hidden="true"
                />
                <span className="truncate font-medium text-slate-900">{slice.name}</span>
              </div>
              <div className="flex items-center gap-3 shrink-0 font-mono tabular-nums">
                <span className="text-slate-500">{slice.sharePct.toFixed(1)}%</span>
                <span className="w-20 text-right font-semibold text-slate-900">
                  {formatCurrency(slice.spendUsd)}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-5">
      <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Token Spend Distribution by Provider &amp; Workflow ({timeframe.toUpperCase()})
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
            {mode === "both"
              ? "Dual-ring view: inner ring shows model providers, outer ring shows workflow types"
              : mode === "provider"
                ? "Net spend attributed across active routing and escalation model providers"
                : "Net spend segmented across AI product workflow categories"}
            <span aria-hidden="true"> · </span>
            Total:{" "}
            <strong className="font-mono text-slate-900">{formatCurrency(totalSpend)}</strong>
          </p>
        </div>

        <div
          role="group"
          aria-label="Spend distribution dimension"
          className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-1 self-start lg:self-auto"
        >
          {(
            [
              { id: "both", label: "Provider & Workflow" },
              { id: "provider", label: "Model Provider" },
              { id: "workflow", label: "Workflow Type" },
            ] as { id: BreakdownMode; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setMode(tab.id)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                mode === tab.id ? "bg-slate-900 text-white" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="py-12 text-center text-sm text-slate-500">
          No features match the current filter to calculate spend distribution.
        </div>
      ) : (
        <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-center">
          <div key={mode} className="ops-pie-entrance relative h-72 w-full lg:col-span-5">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload || payload.length === 0) return null;
                    const item = payload[0]?.payload as SliceDatum | undefined;
                    if (!item) return null;
                    return (
                      <div
                        style={{
                          backgroundColor: tokens.surface,
                          border: `1px solid ${tokens.border}`,
                          color: tokens.ink,
                          borderRadius: "10px",
                          padding: "10px 12px",
                          fontSize: "12px",
                          fontFamily: "IBM Plex Mono, ui-monospace, monospace",
                          minWidth: "205px",
                        }}
                      >
                        <div
                          style={{
                            borderBottom: `1px solid ${tokens.grid}`,
                            paddingBottom: "6px",
                            marginBottom: "6px",
                          }}
                        >
                          <div style={{ fontSize: "10px", color: tokens.inkMuted }}>
                            {item.dimension}
                          </div>
                          <div style={{ fontWeight: 600, marginTop: "2px" }}>{item.name}</div>
                        </div>
                        <div style={{ display: "grid", gap: "4px" }}>
                          <div
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              gap: "14px",
                            }}
                          >
                            <span style={{ color: tokens.inkMuted }}>Net Spend</span>
                            <strong>{formatCurrency(item.spendUsd)}</strong>
                          </div>
                          <div
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              gap: "14px",
                            }}
                          >
                            <span style={{ color: tokens.inkMuted }}>Share</span>
                            <span>{item.sharePct.toFixed(1)}%</span>
                          </div>
                          <div
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              gap: "14px",
                            }}
                          >
                            <span style={{ color: tokens.inkMuted }}>Saved</span>
                            <span style={{ color: tokens.saving }}>
                              {formatCurrency(item.savingsUsd)}
                            </span>
                          </div>
                          <div
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              gap: "14px",
                            }}
                          >
                            <span style={{ color: tokens.inkMuted }}>Calls</span>
                            <span>{formatCompactNumber(item.calls)}</span>
                          </div>
                        </div>
                      </div>
                    );
                  }}
                />

                {(mode === "both" || mode === "provider") && (
                  <Pie
                    data={providerSlices}
                    dataKey="spendUsd"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={mode === "both" ? 44 : 62}
                    outerRadius={mode === "both" ? 74 : 108}
                    paddingAngle={2}
                    stroke={tokens.card}
                    strokeWidth={2}
                    isAnimationActive
                    animationBegin={60}
                    animationDuration={520}
                    animationEasing="ease-out"
                    onMouseEnter={(entry) => setHoveredKey(`provider:${entry.name}`)}
                    onMouseLeave={() => setHoveredKey(null)}
                  >
                    {providerSlices.map((entry, idx) => {
                      const key = `provider:${entry.name}`;
                      const dimmed = hoveredKey !== null && hoveredKey !== key;
                      return (
                        <Cell key={key} fill={providerColor(idx)} fillOpacity={dimmed ? 0.45 : 1} />
                      );
                    })}
                  </Pie>
                )}

                {(mode === "both" || mode === "workflow") && (
                  <Pie
                    data={workflowSlices}
                    dataKey="spendUsd"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={mode === "both" ? 84 : 62}
                    outerRadius={mode === "both" ? 114 : 108}
                    paddingAngle={2}
                    stroke={tokens.card}
                    strokeWidth={2}
                    isAnimationActive
                    animationBegin={120}
                    animationDuration={560}
                    animationEasing="ease-out"
                    onMouseEnter={(entry) => setHoveredKey(`workflow:${entry.name}`)}
                    onMouseLeave={() => setHoveredKey(null)}
                  >
                    {workflowSlices.map((entry, idx) => {
                      const key = `workflow:${entry.name}`;
                      const dimmed = hoveredKey !== null && hoveredKey !== key;
                      return (
                        <Cell key={key} fill={workflowColor(idx)} fillOpacity={dimmed ? 0.45 : 1} />
                      );
                    })}
                  </Pie>
                )}
              </PieChart>
            </ResponsiveContainer>
          </div>

          <div
            className={`lg:col-span-7 grid grid-cols-1 gap-4 ${
              mode === "both" ? "md:grid-cols-2" : ""
            }`}
          >
            {(mode === "both" || mode === "provider") &&
              renderSliceTable(
                "Model Providers (Inner Ring)",
                providerSlices,
                providerColor,
                "provider",
              )}
            {(mode === "both" || mode === "workflow") &&
              renderSliceTable(
                mode === "both" ? "Workflow Types (Outer Ring)" : "Workflow Types",
                workflowSlices,
                workflowColor,
                "workflow",
              )}
          </div>
        </div>
      )}
    </div>
  );
};
