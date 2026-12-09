import React, { useMemo, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, ArrowUpRight, CheckCircle2, TrendingUp } from 'lucide-react';
import { NavSection } from '../types/tokenops';
import { formatCompactNumber, formatCurrency } from '../utils/costCalculator';

interface CostForecastingEngineProps {
  monthlyBaselineUsd: number;
  monthlyOptimizedUsd: number;
  monthlyTokens: number;
  onNavigate: (section: NavSection) => void;
}

type PaceScenario = 'actual' | 'surge' | 'optimized';

interface ForecastPoint {
  day: number;
  label: string;
  observedUsd: number | null;
  regressionUsd: number;
  projectedUsd: number | null;
  tokensCumM: number;
}

function fitLinearRegression(points: { x: number; y: number }[]) {
  const n = points.length;
  if (n === 0) {
    return { slope: 0, intercept: 0, rSquared: 1 };
  }
  const sumX = points.reduce((s, p) => s + p.x, 0);
  const sumY = points.reduce((s, p) => s + p.y, 0);
  const sumXY = points.reduce((s, p) => s + p.x * p.y, 0);
  const sumXX = points.reduce((s, p) => s + p.x * p.x, 0);

  const denom = n * sumXX - sumX * sumX;
  const slope = denom !== 0 ? (n * sumXY - sumX * sumY) / denom : 0;
  const intercept = (sumY - slope * sumX) / n;

  const meanY = sumY / n;
  const ssTot = points.reduce((s, p) => s + (p.y - meanY) ** 2, 0);
  const ssRes = points.reduce(
    (s, p) => s + (p.y - (slope * p.x + intercept)) ** 2,
    0
  );
  const rSquared = ssTot > 0 ? Math.max(0, Math.min(1, 1 - ssRes / ssTot)) : 1;

  return { slope, intercept, rSquared };
}

export const CostForecastingEngine: React.FC<CostForecastingEngineProps> = ({
  monthlyBaselineUsd,
  monthlyOptimizedUsd,
  monthlyTokens,
  onNavigate,
}) => {
  const defaultBudget = useMemo(
    () => Math.max(1000, Math.round((monthlyOptimizedUsd * 1.02) / 250) * 250),
    [monthlyOptimizedUsd]
  );

  const [observedDays, setObservedDays] = useState<number>(18);
  const [budgetCapUsd, setBudgetCapUsd] = useState<number>(defaultBudget);
  const [paceScenario, setPaceScenario] = useState<PaceScenario>('surge');

  // Keep budget proportional if user switches company scenario drastically
  const effectiveBudget = budgetCapUsd;

  const forecast = useMemo(() => {
    const daysInMonth = 30;
    const dailyOptBase = Math.max(15, monthlyOptimizedUsd / daysInMonth);
    const dailyTokBaseM = Math.max(0.5, monthlyTokens / 1_000_000 / daysInMonth);

    // Build historical daily actuals for days 1..observedDays
    const paceFactor =
      paceScenario === 'surge' ? 1.024 : paceScenario === 'optimized' ? 0.985 : 1.008;

    const observedPairs: { x: number; y: number }[] = [];
    const dailyCosts: number[] = [];
    let cumCost = 0;

    for (let d = 1; d <= observedDays; d += 1) {
      // Realistic weekday/weekend cyclicality + scenario trend
      const cycle = 1 + 0.09 * Math.sin(d * 0.9);
      const growth = Math.pow(paceFactor, d - 1);
      const dayCost = dailyOptBase * cycle * growth;
      cumCost += dayCost;
      dailyCosts.push(dayCost);
      observedPairs.push({ x: d, y: cumCost });
    }

    const { slope, intercept, rSquared } = fitLinearRegression(observedPairs);

    const chartData: ForecastPoint[] = [];
    let breachDay: number | null = null;

    for (let d = 1; d <= daysInMonth; d += 1) {
      const regVal = Math.max(0, slope * d + intercept);
      const isObserved = d <= observedDays;
      const obsVal = isObserved ? Number(observedPairs[d - 1].y.toFixed(2)) : null;

      // Projected line connects seamlessly at observedDays and projects through day 30
      const projVal =
        d >= observedDays
          ? Number(
              (d === observedDays
                ? observedPairs[observedDays - 1].y
                : Math.max(0, slope * d + intercept)
              ).toFixed(2)
            )
          : null;

      const evalCost = obsVal ?? projVal ?? regVal;
      if (breachDay === null && evalCost > effectiveBudget) {
        breachDay = d;
      }

      chartData.push({
        day: d,
        label: `Day ${d}`,
        observedUsd: obsVal,
        regressionUsd: Number(regVal.toFixed(2)),
        projectedUsd: projVal,
        tokensCumM: Number((dailyTokBaseM * d * (paceScenario === 'surge' ? 1.12 : 1)).toFixed(1)),
      });
    }

    const mtdSpendUsd = observedPairs[observedPairs.length - 1]?.y ?? 0;
    const projectedEomUsd = Math.max(mtdSpendUsd, slope * daysInMonth + intercept);
    const projectedEomTokens = Math.round(
      monthlyTokens * (projectedEomUsd / Math.max(1, monthlyOptimizedUsd))
    );
    const overageUsd = projectedEomUsd - effectiveBudget;
    const isOverBudget = overageUsd > 0;
    const dailyBurnRate = slope;

    return {
      chartData,
      mtdSpendUsd,
      projectedEomUsd,
      projectedEomTokens,
      overageUsd,
      isOverBudget,
      breachDay,
      dailyBurnRate,
      rSquared,
      baselineSavingsVsEom: Math.max(0, monthlyBaselineUsd - projectedEomUsd),
    };
  }, [
    monthlyOptimizedUsd,
    monthlyBaselineUsd,
    monthlyTokens,
    observedDays,
    effectiveBudget,
    paceScenario,
  ]);

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-6 space-y-5">
      {/* Header & Controls */}
      <div className="flex flex-col gap-4 border-b border-slate-100 pb-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-teal-700" />
            <h2 className="text-base font-semibold text-slate-900">
              Cost Forecasting Engine (OLS Linear Regression)
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            Fits ordinary least squares regression over {observedDays}-day observed spend to project end-of-month run rate and flag budget overages
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div
            role="group"
            aria-label="Consumption trend scenario"
            className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-1"
          >
            {(
              [
                { id: 'actual', label: 'Steady Pace' },
                { id: 'surge', label: '+15% Traffic Surge' },
                { id: 'optimized', label: 'Post-Tuning Dip' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPaceScenario(opt.id)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  paceScenario === opt.id
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Overage Alert Banner */}
      {forecast.isOverBudget ? (
        <div className="flex flex-col gap-3 rounded-md border border-red-200 bg-red-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
            <div className="text-xs text-red-900">
              <span className="font-semibold">
                Projected Budget Overage: +{formatCurrency(forecast.overageUsd)} above monthly cap
              </span>{' '}
              · Linear trend ({formatCurrency(forecast.dailyBurnRate)}/day) crosses your{' '}
              <span className="font-mono font-semibold tabular-nums">
                {formatCurrency(effectiveBudget)}
              </span>{' '}
              cap on{' '}
              <span className="font-mono font-semibold tabular-nums">
                Day {forecast.breachDay ?? 30}
              </span>
              .
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('router')}
            className="inline-flex items-center gap-1 rounded-md bg-red-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-800 whitespace-nowrap shrink-0"
          >
            Tighten Rate &amp; Router Limits
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2 text-xs text-emerald-900">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
            <span>
              <span className="font-semibold">Within Monthly Budget:</span> Projected EOM spend is{' '}
              <span className="font-mono font-semibold tabular-nums">
                {formatCurrency(Math.abs(forecast.overageUsd))}
              </span>{' '}
              under your {formatCurrency(effectiveBudget)} target.
            </span>
          </div>
          <span className="font-mono text-xs text-emerald-800 tabular-nums">
            Regression R² = {forecast.rSquared.toFixed(4)}
          </span>
        </div>
      )}

      {/* Regression Metrics & Interactive Sliders */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-md border border-slate-200 bg-slate-50/60 p-3.5">
          <p className="text-xs text-slate-500">Observed Spend (Day {observedDays})</p>
          <p className="mt-1 font-mono text-lg font-semibold text-slate-900 tabular-nums">
            {formatCurrency(forecast.mtdSpendUsd)}
          </p>
          <p className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
            Burn slope: {formatCurrency(forecast.dailyBurnRate)}/day
          </p>
        </div>

        <div className="rounded-md border border-slate-200 bg-slate-50/60 p-3.5">
          <p className="text-xs text-slate-500">Projected End-of-Month</p>
          <p
            className={`mt-1 font-mono text-lg font-semibold tabular-nums ${
              forecast.isOverBudget ? 'text-red-700' : 'text-teal-700'
            }`}
          >
            {formatCurrency(forecast.projectedEomUsd)}
          </p>
          <p className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
            ~{formatCompactNumber(forecast.projectedEomTokens)} projected tokens
          </p>
        </div>

        <div className="rounded-md border border-slate-200 bg-slate-50/60 p-3.5">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="forecast-budget" className="text-slate-500">
              Monthly Budget Cap
            </label>
            <span className="font-mono font-semibold text-slate-900 tabular-nums">
              {formatCurrency(effectiveBudget)}
            </span>
          </div>
          <input
            id="forecast-budget"
            type="range"
            min={Math.max(500, Math.round(monthlyOptimizedUsd * 0.6))}
            max={Math.max(4000, Math.round(monthlyBaselineUsd * 1.15))}
            step={250}
            value={effectiveBudget}
            onChange={(e) => setBudgetCapUsd(Number(e.target.value))}
            className="mt-3 w-full accent-teal-700 cursor-pointer"
          />
        </div>

        <div className="rounded-md border border-slate-200 bg-slate-50/60 p-3.5">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="forecast-day" className="text-slate-500">
              Observed Window
            </label>
            <span className="font-mono font-semibold text-slate-900 tabular-nums">
              Days 1–{observedDays} (R² {forecast.rSquared.toFixed(3)})
            </span>
          </div>
          <input
            id="forecast-day"
            type="range"
            min={7}
            max={26}
            step={1}
            value={observedDays}
            onChange={(e) => setObservedDays(Number(e.target.value))}
            className="mt-3 w-full accent-teal-700 cursor-pointer"
          />
        </div>
      </div>

      {/* Linear Regression Projection Chart */}
      <div className="h-72 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={forecast.chartData}
            margin={{ top: 12, right: 20, left: 0, bottom: 0 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
            <XAxis
              dataKey="label"
              tick={{ fontSize: 11, fill: '#64748b' }}
              axisLine={{ stroke: '#e2e8f0' }}
              tickLine={false}
              interval={4}
            />
            <YAxis
              tick={{ fontSize: 11, fill: '#64748b' }}
              axisLine={false}
              tickLine={false}
              tickFormatter={(v: number) => `$${Math.round(v).toLocaleString()}`}
            />
            <Tooltip
              contentStyle={{
                borderRadius: '8px',
                borderColor: '#e2e8f0',
                fontSize: '12px',
              }}
              formatter={(value: unknown, name: unknown) => [
                formatCurrency(Number(value)),
                String(name),
              ]}
            />
            <ReferenceLine
              y={effectiveBudget}
              stroke="#dc2626"
              strokeDasharray="4 4"
              strokeWidth={1.5}
              label={{
                value: `Budget Cap (${formatCurrency(effectiveBudget)})`,
                position: 'insideTopLeft',
                fill: '#dc2626',
                fontSize: 11,
              }}
            />
            <Line
              type="monotone"
              dataKey="observedUsd"
              name="Observed Cumulative Spend"
              stroke="#0f172a"
              strokeWidth={2.5}
              dot={false}
              connectNulls={false}
              isAnimationActive={false}
            />
            <Line
              type="monotone"
              dataKey="projectedUsd"
              name="Linear Regression Forecast"
              stroke="#0f766e"
              strokeWidth={2.25}
              strokeDasharray="6 4"
              dot={false}
              connectNulls
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};
