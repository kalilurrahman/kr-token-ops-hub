import React, { useEffect, useId, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatCompactNumber, formatCurrency } from '../utils/costCalculator';

interface DailySpendAreaChartProps {
  dailySpendUsd: number;
  dailyBaselineUsd: number;
  dailyThresholdUsd: number;
  dailyTokens: number;
  companyName: string;
}

type SeriesView = 'both' | 'net' | 'savings';

interface DailySpendPoint {
  dateLabel: string;
  fullDate: string;
  baselineUsd: number;
  optimizedUsd: number;
  savedUsd: number;
  tokens: number;
  isBreach: boolean;
}

interface StudioChartTokens {
  primary: string;
  saving: string;
  baseline: string;
  risk: string;
  grid: string;
  axis: string;
  surface: string;
  border: string;
  ink: string;
  inkMuted: string;
}

const readToken = (name: string, fallback: string) => {
  if (typeof window === 'undefined') return fallback;
  const val = getComputedStyle(document.documentElement)
    .getPropertyValue(name)
    .trim();
  return val || fallback;
};

function readStudioChartTokens(): StudioChartTokens {
  return {
    primary: readToken('--to-chart-1', '#e8b964'),
    saving: readToken('--to-saving', '#4dd8c4'),
    baseline: readToken('--to-chart-6', '#bab3a4'),
    risk: readToken('--to-risk', '#f1734f'),
    grid: readToken('--to-chart-grid', 'rgba(224, 204, 166, 0.18)'),
    axis: readToken('--to-chart-axis', '#bab3a4'),
    surface: readToken('--to-bg-1', '#0b0f17'),
    border: readToken('--to-line-2', 'rgba(224, 204, 166, 0.64)'),
    ink: readToken('--to-ink', '#f5f1e8'),
    inkMuted: readToken('--to-ink-2', '#d4cec1'),
  };
}

function useStudioChartTokens(): StudioChartTokens {
  const [tokens, setTokens] = useState<StudioChartTokens>(readStudioChartTokens);

  useEffect(() => {
    const sync = () => setTokens(readStudioChartTokens());
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme', 'data-palette', 'class'],
    });
    return () => observer.disconnect();
  }, []);

  return tokens;
}

export const DailySpendAreaChart: React.FC<DailySpendAreaChartProps> = ({
  dailySpendUsd,
  dailyBaselineUsd,
  dailyThresholdUsd,
  dailyTokens,
  companyName,
}) => {
  const tokens = useStudioChartTokens();
  const [seriesView, setSeriesView] = useState<SeriesView>('both');
  const [showThreshold, setShowThreshold] = useState(true);
  const gradScope = useId().replace(/:/g, '');

  const data = useMemo<DailySpendPoint[]>(() => {
    const now = new Date();
    const shortFmt = new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
    });
    const fullFmt = new Intl.DateTimeFormat('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    });

    // Deterministic company seed so each scenario has a distinct yet stable 30-day curve
    const seed = Array.from(companyName).reduce(
      (acc, ch, idx) => acc + ch.charCodeAt(0) * (idx + 1),
      0
    );

    const points: DailySpendPoint[] = [];
    for (let offset = 29; offset >= 0; offset -= 1) {
      const dayDate = new Date(now);
      dayDate.setDate(now.getDate() - offset);
      const dayIndex = 29 - offset;
      const dow = dayDate.getDay();
      const isWeekend = dow === 0 || dow === 6;

      // Realistic traffic pattern: softer weekends, gradual growth, late-window spike on days 24–29
      const weekendFactor = isWeekend ? 0.8 : 1.05;
      const growthFactor = 0.88 + (dayIndex / 29) * 0.24;
      const wave = Math.sin((dayIndex + (seed % 7)) * 0.72) * 0.08;
      const recentSpike = dayIndex >= 25 ? 0.14 * ((dayIndex - 24) / 5) : 0;
      const factor = Math.max(0.55, weekendFactor * growthFactor + wave + recentSpike);

      const optimizedUsd = Number((dailySpendUsd * factor).toFixed(2));
      const baselineUsd = Number(
        Math.max(optimizedUsd, dailyBaselineUsd * (factor * 1.02)).toFixed(2)
      );
      const savedUsd = Number(Math.max(0, baselineUsd - optimizedUsd).toFixed(2));
      const dayTokens = Math.round(dailyTokens * factor);

      points.push({
        dateLabel: shortFmt.format(dayDate),
        fullDate: fullFmt.format(dayDate),
        baselineUsd,
        optimizedUsd,
        savedUsd,
        tokens: dayTokens,
        isBreach: dailyThresholdUsd > 0 && optimizedUsd > dailyThresholdUsd,
      });
    }

    return points;
  }, [dailySpendUsd, dailyBaselineUsd, dailyThresholdUsd, dailyTokens, companyName]);

  const summary = useMemo(() => {
    if (data.length === 0) {
      return { avgDailyUsd: 0, peakDay: null as DailySpendPoint | null, breachDays: 0 };
    }
    const total = data.reduce((sum, p) => sum + p.optimizedUsd, 0);
    const peakDay = data.reduce((max, p) =>
      p.optimizedUsd > max.optimizedUsd ? p : max
    );
    const breachDays = data.filter((p) => p.isBreach).length;
    return {
      avgDailyUsd: total / data.length,
      peakDay,
      breachDays,
    };
  }, [data]);

  const yDomainMax = useMemo(() => {
    const peakData = data.reduce((max, p) => {
      const candidate =
        seriesView === 'savings'
          ? p.savedUsd
          : seriesView === 'net'
          ? p.optimizedUsd
          : Math.max(p.baselineUsd, p.optimizedUsd);
      return Math.max(max, candidate);
    }, 1);
    const withThreshold =
      showThreshold && seriesView !== 'savings'
        ? Math.max(peakData, dailyThresholdUsd * 1.08)
        : peakData;
    return Math.ceil((withThreshold * 1.1) / 10) * 10;
  }, [data, seriesView, showThreshold, dailyThresholdUsd]);

  const baselineGradId = `daily-baseline-${gradScope}`;
  const optimizedGradId = `daily-optimized-${gradScope}`;
  const savingsGradId = `daily-savings-${gradScope}`;

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-5">
      <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Daily Token Spend Trend (Last 30 Days)
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
            30-day avg:{' '}
            <strong className="font-mono text-slate-900">
              {formatCurrency(summary.avgDailyUsd)}/day
            </strong>
            {summary.peakDay && (
              <>
                <span aria-hidden="true"> · </span>
                Peak:{' '}
                <strong className="font-mono text-slate-900">
                  {formatCurrency(summary.peakDay.optimizedUsd)}
                </strong>{' '}
                ({summary.peakDay.dateLabel})
              </>
            )}
            <span aria-hidden="true"> · </span>
            Days over limit:{' '}
            <strong
              className={`font-mono ${
                summary.breachDays > 0 ? 'text-red-800' : 'text-emerald-700'
              }`}
            >
              {summary.breachDays} / 30
            </strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Daily spend chart series"
            className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-1"
          >
            {(
              [
                { id: 'both', label: 'Baseline vs. Net' },
                { id: 'net', label: 'Net Spend' },
                { id: 'savings', label: 'Daily Savings' },
              ] as { id: SeriesView; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSeriesView(opt.id)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  seriesView === opt.id
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {seriesView !== 'savings' && (
            <button
              type="button"
              onClick={() => setShowThreshold((v) => !v)}
              className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                showThreshold
                  ? 'border-red-200 bg-red-50 text-red-800'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {showThreshold ? 'Limit Line: On' : 'Limit Line: Off'}
            </button>
          )}
        </div>
      </div>

      <div className="mt-4 h-72 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart
            data={data}
            margin={{ top: 14, right: 16, left: 0, bottom: 2 }}
          >
            <defs>
              <linearGradient id={baselineGradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={tokens.baseline} stopOpacity={0.28} />
                <stop offset="95%" stopColor={tokens.baseline} stopOpacity={0.02} />
              </linearGradient>
              <linearGradient id={optimizedGradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={tokens.primary} stopOpacity={0.44} />
                <stop offset="95%" stopColor={tokens.primary} stopOpacity={0.03} />
              </linearGradient>
              <linearGradient id={savingsGradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={tokens.saving} stopOpacity={0.44} />
                <stop offset="95%" stopColor={tokens.saving} stopOpacity={0.03} />
              </linearGradient>
            </defs>

            <CartesianGrid
              stroke={tokens.grid}
              strokeDasharray="3 3"
              vertical={false}
            />
            <XAxis
              dataKey="dateLabel"
              stroke={tokens.axis}
              tick={{
                fill: tokens.axis,
                fontSize: 11,
                fontFamily: 'IBM Plex Mono, ui-monospace, monospace',
              }}
              tickLine={false}
              axisLine={false}
              minTickGap={22}
            />
            <YAxis
              domain={[0, yDomainMax]}
              stroke={tokens.axis}
              tick={{
                fill: tokens.axis,
                fontSize: 11,
                fontFamily: 'IBM Plex Mono, ui-monospace, monospace',
              }}
              tickLine={false}
              axisLine={false}
              width={64}
              tickFormatter={(v) =>
                v >= 1000 ? `$${(Number(v) / 1000).toFixed(1)}k` : `$${v}`
              }
            />

            <Tooltip
              cursor={{
                stroke: tokens.axis,
                strokeWidth: 1,
                strokeDasharray: '3 3',
              }}
              content={({ active, payload }) => {
                if (!active || !payload || payload.length === 0) return null;
                const pt = payload[0]?.payload as DailySpendPoint | undefined;
                if (!pt) return null;
                const delta = pt.optimizedUsd - dailyThresholdUsd;

                return (
                  <div
                    style={{
                      backgroundColor: tokens.surface,
                      border: `1px solid ${tokens.border}`,
                      color: tokens.ink,
                      borderRadius: '10px',
                      padding: '10px 12px',
                      fontSize: '12px',
                      fontFamily: 'IBM Plex Mono, ui-monospace, monospace',
                      minWidth: '210px',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '12px',
                        marginBottom: '6px',
                        paddingBottom: '6px',
                        borderBottom: `1px solid ${tokens.grid}`,
                      }}
                    >
                      <span style={{ fontWeight: 600 }}>{pt.fullDate}</span>
                      <span
                        style={{
                          color: pt.isBreach ? tokens.risk : tokens.saving,
                          fontWeight: 600,
                          fontSize: '11px',
                        }}
                      >
                        {pt.isBreach ? 'Over Limit' : 'Within Limit'}
                      </span>
                    </div>
                    <div style={{ display: 'grid', gap: '4px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '14px' }}>
                        <span style={{ color: tokens.inkMuted }}>Net Spend</span>
                        <strong style={{ color: tokens.primary }}>
                          {formatCurrency(pt.optimizedUsd)}
                        </strong>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '14px' }}>
                        <span style={{ color: tokens.inkMuted }}>Baseline</span>
                        <span>{formatCurrency(pt.baselineUsd)}</span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '14px' }}>
                        <span style={{ color: tokens.inkMuted }}>Saved</span>
                        <span style={{ color: tokens.saving }}>
                          {formatCurrency(pt.savedUsd)}
                        </span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '14px' }}>
                        <span style={{ color: tokens.inkMuted }}>Tokens</span>
                        <span>{formatCompactNumber(pt.tokens)}</span>
                      </div>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          gap: '14px',
                          marginTop: '3px',
                          paddingTop: '4px',
                          borderTop: `1px solid ${tokens.grid}`,
                        }}
                      >
                        <span style={{ color: tokens.inkMuted }}>vs. Daily Cap</span>
                        <span style={{ color: delta > 0 ? tokens.risk : tokens.saving }}>
                          {delta > 0
                            ? `+${formatCurrency(delta)}`
                            : `-${formatCurrency(Math.abs(delta))}`}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              }}
            />

            {showThreshold && seriesView !== 'savings' && dailyThresholdUsd > 0 && (
              <ReferenceLine
                y={dailyThresholdUsd}
                stroke={tokens.risk}
                strokeWidth={1.75}
                strokeDasharray="6 4"
                label={{
                  value: `Daily Limit (${formatCurrency(dailyThresholdUsd)})`,
                  position: 'insideTopRight',
                  fill: tokens.risk,
                  fontSize: 11,
                  fontFamily: 'IBM Plex Mono, ui-monospace, monospace',
                }}
              />
            )}

            {seriesView === 'both' && (
              <Area
                type="monotone"
                dataKey="baselineUsd"
                name="Unoptimized Baseline"
                stroke={tokens.baseline}
                strokeWidth={1.75}
                fill={`url(#${baselineGradId})`}
                dot={false}
                activeDot={{ r: 4, fill: tokens.baseline, stroke: tokens.surface, strokeWidth: 2 }}
              />
            )}

            {(seriesView === 'both' || seriesView === 'net') && (
              <Area
                type="monotone"
                dataKey="optimizedUsd"
                name="Net TokenOps Spend"
                stroke={tokens.primary}
                strokeWidth={2.4}
                fill={`url(#${optimizedGradId})`}
                dot={false}
                activeDot={{ r: 5, fill: tokens.primary, stroke: tokens.surface, strokeWidth: 2 }}
              />
            )}

            {seriesView === 'savings' && (
              <Area
                type="monotone"
                dataKey="savedUsd"
                name="Daily Optimization Savings"
                stroke={tokens.saving}
                strokeWidth={2.4}
                fill={`url(#${savingsGradId})`}
                dot={false}
                activeDot={{ r: 5, fill: tokens.saving, stroke: tokens.surface, strokeWidth: 2 }}
              />
            )}
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};
