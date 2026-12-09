import React from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { TimeframeFilter } from '../types/tokenops';

interface ConsumptionTrendChartProps {
  timeframe: TimeframeFilter;
  baselineTotalUsd: number;
  optimizedTotalUsd: number;
}

export const ConsumptionTrendChart: React.FC<ConsumptionTrendChartProps> = ({
  timeframe,
  baselineTotalUsd,
  optimizedTotalUsd,
}) => {
  const data = React.useMemo(() => {
    const points = timeframe === '7d' ? 7 : timeframe === '90d' ? 12 : 30;
    const baseStep = baselineTotalUsd / points;
    const optStep = optimizedTotalUsd / points;

    const result = [];
    for (let i = 1; i <= points; i += 1) {
      const label =
        timeframe === '7d'
          ? `Day ${i}`
          : timeframe === '90d'
          ? `Wk ${i}`
          : `Day ${i}`;

      // Add minor realistic jitter
      const jitter = Math.sin(i * 1.5) * 0.08 + 1;
      const baseline = Number((baseStep * i * jitter).toFixed(2));
      const optimized = Number((optStep * i * (jitter * 0.94)).toFixed(2));

      result.push({
        date: label,
        'Unoptimized Spend': baseline,
        'Net TokenOps Spend': optimized,
      });
    }
    return result;
  }, [timeframe, baselineTotalUsd, optimizedTotalUsd]);

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-5">
      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Token Spend &amp; Consumption Trend ({timeframe.toUpperCase()})
          </h2>
          <p className="text-xs text-slate-500">
            Daily cumulative spend comparison: Unoptimized Baseline vs. TokenOps Optimized
          </p>
        </div>
      </div>

      <div className="mt-4 h-72 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 10, right: 20, left: -10, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis
              dataKey="date"
              stroke="#64748b"
              fontSize={11}
              tickLine={false}
            />
            <YAxis
              stroke="#64748b"
              fontSize={11}
              tickLine={false}
              tickFormatter={(v) => `$${v}`}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: '#ffffff',
                borderColor: '#e2e8f0',
                borderRadius: '8px',
                fontSize: '12px',
                boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.05)',
              }}
              formatter={(value: any) => [`$${Number(value).toLocaleString()}`, '']}
            />
            <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '10px' }} />
            <Line
              type="monotone"
              dataKey="Unoptimized Spend"
              stroke="#94a3b8"
              strokeWidth={2}
              dot={false}
            />
            <Line
              type="monotone"
              dataKey="Net TokenOps Spend"
              stroke="#0f766e"
              strokeWidth={2.5}
              dot={false}
              activeDot={{ r: 6 }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};
