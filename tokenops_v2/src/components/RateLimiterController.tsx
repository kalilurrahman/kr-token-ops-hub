import React, { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Pause, Play, RefreshCw, ShieldAlert, Zap } from 'lucide-react';
import { MODEL_CATALOG } from '../data/mockData';
import { CustomerMarginRow } from '../types/tokenops';

interface RateLimiterControllerProps {
  customers: CustomerMarginRow[];
}

type BucketScope = 'model' | 'customer';

interface TokenBucketRule {
  id: string;
  label: string;
  sublabel: string;
  bucketCapacityTokens: number;
  refillTokensPerMin: number;
  maxRequestsPerMin: number;
  currentAvailableTokens: number;
  enforced: boolean;
}

interface TrafficTickPoint {
  timeLabel: string;
  accepted: number;
  rejected: number;
}

interface RejectionLogEntry {
  id: string;
  timestamp: string;
  scopeLabel: string;
  requestedTokens: number;
  bucketDeficit: number;
  retryAfterSec: number;
  statusCode: '429 Too Many Requests';
}

function buildInitialModelBuckets(): TokenBucketRule[] {
  return MODEL_CATALOG.slice(0, 5).map((m, idx) => {
    const capacity = m.tier === 'Frontier' ? 90_000 : 180_000;
    return {
      id: m.id,
      label: m.name,
      sublabel: `${m.provider} · ${m.tier}`,
      bucketCapacityTokens: capacity,
      refillTokensPerMin: m.tier === 'Frontier' ? 60_000 : 140_000,
      maxRequestsPerMin: m.tier === 'Frontier' ? 240 : 600,
      currentAvailableTokens: Math.round(capacity * (0.45 + idx * 0.1)),
      enforced: true,
    };
  });
}

function buildInitialCustomerBuckets(
  customers: CustomerMarginRow[]
): TokenBucketRule[] {
  return customers.map((c, idx) => {
    const capacity =
      c.planName.includes('Business')
        ? 160_000
        : c.planName.includes('Pro')
        ? 95_000
        : 45_000;
    return {
      id: c.id,
      label: c.companyName,
      sublabel: `${c.planName} · ${c.topFeature}`,
      bucketCapacityTokens: capacity,
      refillTokensPerMin: Math.round(capacity * 0.75),
      maxRequestsPerMin: c.planName.includes('Business')
        ? 450
        : c.planName.includes('Pro')
        ? 220
        : 90,
      currentAvailableTokens: Math.round(capacity * (idx === 1 ? 0.14 : 0.62)),
      enforced: true,
    };
  });
}

function formatUtcShort(): string {
  const d = new Date();
  return `${String(d.getUTCHours()).padStart(2, '0')}:${String(
    d.getUTCMinutes()
  ).padStart(2, '0')}:${String(d.getUTCSeconds()).padStart(2, '0')}`;
}

export const RateLimiterController: React.FC<RateLimiterControllerProps> = ({
  customers,
}) => {
  const [scope, setScope] = useState<BucketScope>('model');
  const [isStreaming, setIsStreaming] = useState<boolean>(true);
  const [burstLoadMultiplier, setBurstLoadMultiplier] = useState<number>(1.0);

  const [modelBuckets, setModelBuckets] = useState<TokenBucketRule[]>(() =>
    buildInitialModelBuckets()
  );
  const [customerBuckets, setCustomerBuckets] = useState<TokenBucketRule[]>(() =>
    buildInitialCustomerBuckets(customers)
  );

  // Sync customer list when workspace scenario preset changes
  useEffect(() => {
    setCustomerBuckets(buildInitialCustomerBuckets(customers));
  }, [customers]);

  const [trafficSeries, setTrafficSeries] = useState<TrafficTickPoint[]>(() => [
    { timeLabel: '-10s', accepted: 38, rejected: 2 },
    { timeLabel: '-8s', accepted: 42, rejected: 3 },
    { timeLabel: '-6s', accepted: 35, rejected: 1 },
    { timeLabel: '-4s', accepted: 44, rejected: 4 },
    { timeLabel: '-2s', accepted: 40, rejected: 2 },
    { timeLabel: 'Now', accepted: 41, rejected: 3 },
  ]);

  const [rejectionLog, setRejectionLog] = useState<RejectionLogEntry[]>([
    {
      id: 'rl-802',
      timestamp: formatUtcShort(),
      scopeLabel: 'Claude 3.7 Sonnet',
      requestedTokens: 14_200,
      bucketDeficit: 4_850,
      retryAfterSec: 4,
      statusCode: '429 Too Many Requests',
    },
    {
      id: 'rl-801',
      timestamp: formatUtcShort(),
      scopeLabel: customers[1]?.companyName ?? 'Brightleaf Retail Group',
      requestedTokens: 11_600,
      bucketDeficit: 3_120,
      retryAfterSec: 3,
      statusCode: '429 Too Many Requests',
    },
  ]);

  const activeBuckets = scope === 'model' ? modelBuckets : customerBuckets;
  const setActiveBuckets =
    scope === 'model' ? setModelBuckets : setCustomerBuckets;

  const updateBucket = (id: string, patch: Partial<TokenBucketRule>) => {
    setActiveBuckets((prev) =>
      prev.map((b) => (b.id === id ? { ...b, ...patch } : b))
    );
  };

  // Real-time token bucket drain/refill & 429 rejection simulator
  useEffect(() => {
    if (!isStreaming) return;

    const timer = window.setInterval(() => {
      let acceptedTick = 0;
      let rejectedTick = 0;
      const newRejections: RejectionLogEntry[] = [];

      const stepBuckets = (prev: TokenBucketRule[], isActiveScope: boolean) =>
        prev.map((bucket) => {
          // Refill every 1.6s
          const refillAmount = Math.round((bucket.refillTokensPerMin / 60) * 1.6);
          let available = Math.min(
            bucket.bucketCapacityTokens,
            bucket.currentAvailableTokens + refillAmount
          );

          // Simulate 6–10 incoming calls in this window
          const incomingCalls = Math.round(
            (Math.floor(Math.random() * 5) + 5) * burstLoadMultiplier
          );

          for (let i = 0; i < incomingCalls; i += 1) {
            const reqTokens = Math.floor(Math.random() * 4_500) + 1_600;
            if (!bucket.enforced || available >= reqTokens) {
              available = Math.max(0, available - reqTokens);
              if (isActiveScope) acceptedTick += 1;
            } else {
              if (isActiveScope) {
                rejectedTick += 1;
                if (newRejections.length < 2) {
                  const deficit = reqTokens - available;
                  const retryAfterSec = Math.max(
                    1,
                    Math.ceil((deficit / Math.max(1000, bucket.refillTokensPerMin)) * 60)
                  );
                  newRejections.push({
                    id: `rl-${Math.floor(Math.random() * 8999 + 1000)}`,
                    timestamp: formatUtcShort(),
                    scopeLabel: bucket.label,
                    requestedTokens: reqTokens,
                    bucketDeficit: deficit,
                    retryAfterSec,
                    statusCode: '429 Too Many Requests',
                  });
                }
              }
            }
          }

          return { ...bucket, currentAvailableTokens: available };
        });

      setModelBuckets((prev) => stepBuckets(prev, scope === 'model'));
      setCustomerBuckets((prev) => stepBuckets(prev, scope === 'customer'));

      setTrafficSeries((prev) => [
        ...prev.slice(1),
        {
          timeLabel: formatUtcShort(),
          accepted: acceptedTick,
          rejected: rejectedTick,
        },
      ]);

      if (newRejections.length > 0) {
        setRejectionLog((prev) => [...newRejections, ...prev].slice(0, 10));
      }
    }, 1600);

    return () => window.clearInterval(timer);
  }, [isStreaming, scope, burstLoadMultiplier]);

  const handleInjectSpike = () => {
    setBurstLoadMultiplier(3.2);
    // Drain active buckets partially so user immediately sees 429 rejections spike
    setActiveBuckets((prev) =>
      prev.map((b, idx) =>
        idx === 0 || idx === 1
          ? {
              ...b,
              currentAvailableTokens: Math.round(b.bucketCapacityTokens * 0.04),
            }
          : b
      )
    );
    window.setTimeout(() => {
      setBurstLoadMultiplier(1.0);
    }, 4800);
  };

  const handleRefillAll = () => {
    setActiveBuckets((prev) =>
      prev.map((b) => ({
        ...b,
        currentAvailableTokens: b.bucketCapacityTokens,
      }))
    );
  };

  const totals = useMemo(() => {
    const accepted = trafficSeries.reduce((s, p) => s + p.accepted, 0);
    const rejected = trafficSeries.reduce((s, p) => s + p.rejected, 0);
    const total = accepted + rejected;
    const rejectPct = total > 0 ? (rejected / total) * 100 : 0;
    const enforcedCount = activeBuckets.filter((b) => b.enforced).length;
    return { accepted, rejected, rejectPct, enforcedCount };
  }, [trafficSeries, activeBuckets]);

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-slate-100 pb-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Rate Limiter Controller (Distributed Token Bucket)
          </h2>
          <p className="text-xs text-slate-500">
            Configure per-model and per-customer token bucket limits and monitor real-time HTTP 429 load shedding
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Rate limit scope"
            className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-1"
          >
            <button
              type="button"
              onClick={() => setScope('model')}
              className={`rounded-md px-3 py-1 text-xs font-medium whitespace-nowrap shrink-0 ${
                scope === 'model'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Per-Model Limits
            </button>
            <button
              type="button"
              onClick={() => setScope('customer')}
              className={`rounded-md px-3 py-1 text-xs font-medium whitespace-nowrap shrink-0 ${
                scope === 'customer'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Per-Customer Limits
            </button>
          </div>

          <button
            type="button"
            onClick={handleInjectSpike}
            className="inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 whitespace-nowrap shrink-0"
          >
            <Zap className="h-3.5 w-3.5" />
            Inject 3x Burst
          </button>

          <button
            type="button"
            onClick={handleRefillAll}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refill Buckets
          </button>

          <button
            type="button"
            onClick={() => setIsStreaming((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
              isStreaming
                ? 'bg-teal-700 text-white hover:bg-teal-800'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {isStreaming ? (
              <>
                <Pause className="h-3.5 w-3.5" />
                Live
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" />
                Paused
              </>
            )}
          </button>
        </div>
      </div>

      {/* Real-Time Accepted vs Rejected Chart + Live 429 Stream */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-medium text-slate-700">
              Real-Time Gateway Requests: Accepted vs. Rejected (429)
            </span>
            <span className="font-mono text-slate-600 tabular-nums">
              {totals.accepted} passed ·{' '}
              <span className={totals.rejected > 0 ? 'text-red-700 font-semibold' : ''}>
                {totals.rejected} rejected ({totals.rejectPct.toFixed(1)}%)
              </span>
            </span>
          </div>

          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={trafficSeries}
                margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="timeLabel"
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={{ stroke: '#e2e8f0' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: '8px',
                    borderColor: '#e2e8f0',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar
                  dataKey="accepted"
                  name="Accepted (200 OK)"
                  stackId="req"
                  fill="#0f766e"
                  radius={[0, 0, 0, 0]}
                  isAnimationActive={false}
                />
                <Bar
                  dataKey="rejected"
                  name="Rejected (429 Shed)"
                  stackId="req"
                  fill="#dc2626"
                  radius={[3, 3, 0, 0]}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Live 429 Rejection Feed */}
        <div className="lg:col-span-5 flex flex-col rounded-md border border-slate-200 bg-slate-50/50 p-4">
          <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
              <ShieldAlert className="h-3.5 w-3.5 text-red-600" />
              Live Rejected Request Stream
            </div>
            <span className="font-mono text-[11px] text-slate-500 tabular-nums">
              {totals.enforcedCount}/{activeBuckets.length} buckets active
            </span>
          </div>

          <div className="mt-2.5 flex-1 divide-y divide-slate-200/70 overflow-y-auto max-h-48">
            {rejectionLog.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500">
                No requests throttled yet.
              </div>
            ) : (
              rejectionLog.slice(0, 6).map((entry) => (
                <div
                  key={entry.id}
                  className="flex items-center justify-between gap-2 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-slate-900 truncate">
                      {entry.scopeLabel}
                    </div>
                    <div className="font-mono text-[11px] text-slate-500 tabular-nums">
                      {entry.timestamp} · req {entry.requestedTokens.toLocaleString()} tok (-
                      {entry.bucketDeficit.toLocaleString()})
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="font-mono text-[11px] font-semibold text-red-700">
                      429
                    </span>
                    <div className="font-mono text-[10px] text-slate-500 tabular-nums">
                      Retry-After: {entry.retryAfterSec}s
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Token Bucket Configuration Table */}
      <div className="overflow-x-auto rounded-md border border-slate-200">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
              <th className="px-4 py-2.5 font-medium">
                {scope === 'model' ? 'Target Model' : 'Customer Tenant'}
              </th>
              <th className="px-3 py-2.5 font-medium">Live Bucket Fill</th>
              <th className="px-3 py-2.5 font-medium">Bucket Capacity (Tokens)</th>
              <th className="px-3 py-2.5 font-medium">Refill Rate (TPM)</th>
              <th className="px-3 py-2.5 text-right font-medium">RPM Cap</th>
              <th className="px-4 py-2.5 text-right font-medium">Enforcement</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {activeBuckets.map((bucket) => {
              const fillPct = Math.min(
                100,
                Math.round(
                  (bucket.currentAvailableTokens /
                    Math.max(1, bucket.bucketCapacityTokens)) *
                    100
                )
              );
              const barColor =
                fillPct < 15
                  ? 'bg-red-600'
                  : fillPct < 40
                  ? 'bg-amber-500'
                  : 'bg-teal-600';

              return (
                <tr key={bucket.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-900">{bucket.label}</div>
                    <div className="text-slate-500">{bucket.sublabel}</div>
                  </td>

                  <td className="px-3 py-3 min-w-[150px]">
                    <div className="h-2 w-full overflow-hidden rounded-sm bg-slate-100">
                      <div
                        className={`h-full rounded-sm transition-all duration-200 ${barColor}`}
                        style={{ width: `${fillPct}%` }}
                      />
                    </div>
                    <div className="mt-1 font-mono text-[11px] text-slate-600 tabular-nums">
                      {bucket.currentAvailableTokens.toLocaleString()} /{' '}
                      {bucket.bucketCapacityTokens.toLocaleString()} ({fillPct}%)
                    </div>
                  </td>

                  <td className="px-3 py-3">
                    <input
                      type="number"
                      min={10000}
                      max={1000000}
                      step={10000}
                      aria-label={`Bucket capacity for ${bucket.label}`}
                      value={bucket.bucketCapacityTokens}
                      onChange={(e) => {
                        const cap = Math.max(10000, Number(e.target.value));
                        updateBucket(bucket.id, {
                          bucketCapacityTokens: cap,
                          currentAvailableTokens: Math.min(
                            bucket.currentAvailableTokens,
                            cap
                          ),
                        });
                      }}
                      className="w-28 rounded-md border border-slate-200 bg-white px-2.5 py-1 font-mono text-xs text-slate-900 tabular-nums focus:border-teal-600 focus:outline-none"
                    />
                  </td>

                  <td className="px-3 py-3">
                    <input
                      type="number"
                      min={10000}
                      max={1000000}
                      step={10000}
                      aria-label={`Refill TPM for ${bucket.label}`}
                      value={bucket.refillTokensPerMin}
                      onChange={(e) =>
                        updateBucket(bucket.id, {
                          refillTokensPerMin: Math.max(10000, Number(e.target.value)),
                        })
                      }
                      className="w-28 rounded-md border border-slate-200 bg-white px-2.5 py-1 font-mono text-xs text-slate-900 tabular-nums focus:border-teal-600 focus:outline-none"
                    />
                  </td>

                  <td className="px-3 py-3 text-right font-mono text-slate-700 tabular-nums">
                    {bucket.maxRequestsPerMin} rpm
                  </td>

                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() =>
                        updateBucket(bucket.id, { enforced: !bucket.enforced })
                      }
                      className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 ${
                        bucket.enforced
                          ? 'bg-slate-900 text-white'
                          : 'border border-slate-200 bg-white text-slate-600'
                      }`}
                    >
                      {bucket.enforced ? 'Enforced' : 'Shadow'}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
