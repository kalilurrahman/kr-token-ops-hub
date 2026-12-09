import React, { useMemo, useState } from 'react';
import { AlertTriangle, Download, RotateCcw, Search, ShieldAlert } from 'lucide-react';
import { CustomerMarginRow } from '../types/tokenops';
import { formatCompactNumber, formatCurrency } from '../utils/costCalculator';

interface MarginGuardrailsProps {
  customers: CustomerMarginRow[];
  onToggleThrottle: (customerId: string) => void;
  onSimulateLoopBlocked: (savedUsd: number) => void;
}

interface LoopIncident {
  id: string;
  timestamp: string;
  customerName: string;
  workflow: string;
  turnsBlocked: number;
  savedUsd: number;
  reason: string;
}

type MarginFilter = 'all' | 'healthy' | 'at_risk' | 'negative';

export const MarginGuardrails: React.FC<MarginGuardrailsProps> = ({
  customers,
  onToggleThrottle,
  onSimulateLoopBlocked,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [marginFilter, setMarginFilter] = useState<MarginFilter>('all');

  // Guardrail Policy State
  const [orgMonthlyCapUsd, setOrgMonthlyCapUsd] = useState(8500);
  const [perCustomerCeilingPct, setPerCustomerCeilingPct] = useState(45);
  const [maxAgentTurns, setMaxAgentTurns] = useState(6);
  const [maxContextTokens, setMaxContextTokens] = useState(12000);

  const [incidents, setIncidents] = useState<LoopIncident[]>([
    {
      id: 'inc-1',
      timestamp: 'Today 09:14 UTC',
      customerName: 'Brightleaf Retail Group',
      workflow: 'Helpdesk Draft Copilot',
      turnsBlocked: 19,
      savedUsd: 46.8,
      reason: `Halted at turn ${maxAgentTurns}: identical tool_call signature repeated`,
    },
    {
      id: 'inc-2',
      timestamp: 'Yesterday 18:42 UTC',
      customerName: 'Kestrel Freight Tech',
      workflow: 'Billing Dispute Agent',
      turnsBlocked: 11,
      savedUsd: 29.0,
      reason: 'Customer AI COGS exceeded 80% of Starter ($99) MRR threshold',
    },
  ]);

  const enrichedCustomers = useMemo(() => {
    return customers.map((c) => {
      const marginUsd = c.mrrUsd - c.aiSpendUsd;
      const marginPct = c.mrrUsd > 0 ? (marginUsd / c.mrrUsd) * 100 : 0;
      const status: 'healthy' | 'at_risk' | 'negative' =
        marginPct < 0 ? 'negative' : marginPct < 55 ? 'at_risk' : 'healthy';
      return { ...c, marginUsd, marginPct, status };
    });
  }, [customers]);

  const filteredCustomers = useMemo(() => {
    return enrichedCustomers
      .filter((c) => marginFilter === 'all' || c.status === marginFilter)
      .filter((c) =>
        c.companyName.toLowerCase().includes(searchQuery.trim().toLowerCase())
      );
  }, [enrichedCustomers, marginFilter, searchQuery]);

  const handleTriggerLoopSimulation = () => {
    const targetCustomer =
      enrichedCustomers.find((c) => c.status !== 'healthy') ?? enrichedCustomers[0];
    const savedUsd = Number((maxAgentTurns * 6.4).toFixed(2));
    onSimulateLoopBlocked(savedUsd);

    setIncidents((prev) => [
      {
        id: `inc-${Date.now()}`,
        timestamp: 'Just now',
        customerName: targetCustomer?.companyName ?? 'Brightleaf Retail Group',
        workflow: 'Billing Dispute Agent',
        turnsBlocked: 24 - maxAgentTurns,
        savedUsd,
        reason: `Circuit-breaker tripped at turn ${maxAgentTurns} (Context cap: ${maxContextTokens.toLocaleString()} tok)`,
      },
      ...prev,
    ]);
  };

  const handleExportCsv = () => {
    const headers = [
      'Customer Name',
      'Plan Name',
      'MRR (USD)',
      'Monthly Calls',
      'AI Spend (USD)',
      'Gross Margin (%)',
      'Margin Status',
      'Throttled',
    ];

    const rows = enrichedCustomers.map((c) => [
      `"${c.companyName}"`,
      `"${c.planName}"`,
      c.mrrUsd,
      c.monthlyCalls,
      c.aiSpendUsd.toFixed(2),
      c.marginPct.toFixed(1),
      c.status,
      c.throttled ? 'Yes' : 'No',
    ]);

    const csvContent =
      [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'tokenops_customer_margin_ledger.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Scale Upsell Module <span aria-hidden="true">·</span> B2B SaaS AI COGS &amp; Loop Circuit Breakers
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            Customer Margins &amp; Runtime Guardrails
          </h1>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Export Ledger (.csv)
          </button>
          <button
            type="button"
            onClick={handleTriggerLoopSimulation}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <ShieldAlert className="h-3.5 w-3.5" />
            Simulate Runaway Loop
          </button>
        </div>
      </div>

      {/* Circuit Breaker Configuration + Live Incident Log */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-6">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="text-base font-semibold text-slate-900">
              Edge Circuit-Breaker Policies
            </h2>
            <button
              type="button"
              onClick={() => {
                setOrgMonthlyCapUsd(8500);
                setPerCustomerCeilingPct(45);
                setMaxAgentTurns(6);
                setMaxContextTokens(12000);
              }}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900"
            >
              <RotateCcw className="h-3 w-3" /> Reset Defaults
            </button>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <div className="flex justify-between text-xs">
                <label htmlFor="org-cap" className="font-medium text-slate-700">
                  Org Monthly Hard Cap
                </label>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {formatCurrency(orgMonthlyCapUsd)}
                </span>
              </div>
              <input
                id="org-cap"
                type="range"
                min={2000}
                max={25000}
                step={500}
                value={orgMonthlyCapUsd}
                onChange={(e) => setOrgMonthlyCapUsd(Number(e.target.value))}
                className="mt-2 w-full accent-teal-700"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs">
                <label htmlFor="tenant-ceiling" className="font-medium text-slate-700">
                  Max Tenant AI COGS (% of MRR)
                </label>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {perCustomerCeilingPct}%
                </span>
              </div>
              <input
                id="tenant-ceiling"
                type="range"
                min={15}
                max={90}
                step={5}
                value={perCustomerCeilingPct}
                onChange={(e) => setPerCustomerCeilingPct(Number(e.target.value))}
                className="mt-2 w-full accent-teal-700"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs">
                <label htmlFor="max-turns" className="font-medium text-slate-700">
                  Agent Loop Max Tool Turns
                </label>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {maxAgentTurns} turns
                </span>
              </div>
              <input
                id="max-turns"
                type="range"
                min={2}
                max={15}
                step={1}
                value={maxAgentTurns}
                onChange={(e) => setMaxAgentTurns(Number(e.target.value))}
                className="mt-2 w-full accent-teal-700"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs">
                <label htmlFor="max-context" className="font-medium text-slate-700">
                  RAG Context Token Ceiling
                </label>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {maxContextTokens.toLocaleString()} tok
                </span>
              </div>
              <input
                id="max-context"
                type="range"
                min={4000}
                max={32000}
                step={2000}
                value={maxContextTokens}
                onChange={(e) => setMaxContextTokens(Number(e.target.value))}
                className="mt-2 w-full accent-teal-700"
              />
            </div>
          </div>
        </div>

        {/* Blocked Loop Events */}
        <div className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-6">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="text-base font-semibold text-slate-900">
              Circuit-Breaker Intervention Log
            </h2>
            <p className="text-xs text-slate-500">
              Real-time interruptions preventing overnight API bill spikes
            </p>
          </div>

          <div className="mt-3 divide-y divide-slate-100">
            {incidents.slice(0, 4).map((inc) => (
              <div key={inc.id} className="py-2.5 first:pt-0 last:pb-0">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-slate-900">
                    {inc.customerName} <span aria-hidden="true">·</span> {inc.workflow}
                  </span>
                  <span className="font-mono font-semibold text-teal-700 tabular-nums">
                    Saved {formatCurrency(inc.savedUsd, 2)}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-600">{inc.reason}</p>
                <p className="mt-0.5 text-xs text-slate-400">
                  {inc.timestamp} <span aria-hidden="true">·</span> {inc.turnsBlocked} runaway turns prevented
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Per-Customer AI COGS vs MRR Table */}
      <div className="rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Per-Customer SaaS Gross Margin Ledger
            </h2>
            <p className="text-xs text-slate-500">
              Correlates Stripe subscription MRR against `x-tokenops-customer` AI spend
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search customer..."
                className="w-44 rounded-md border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-900 focus:border-teal-600 focus:bg-white focus:outline-none"
              />
            </label>

            <div className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 p-0.5">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'healthy', label: 'Healthy' },
                  { id: 'at_risk', label: 'At Risk' },
                  { id: 'negative', label: 'Negative' },
                ] as { id: MarginFilter; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setMarginFilter(tab.id)}
                  className={`rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 ${
                    marginFilter === tab.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                <th className="px-5 py-2.5 font-medium">Customer &amp; Plan</th>
                <th className="px-4 py-2.5 text-right font-medium">Calls</th>
                <th className="px-4 py-2.5 text-right font-medium">Plan MRR</th>
                <th className="px-4 py-2.5 text-right font-medium">AI COGS</th>
                <th className="px-4 py-2.5 text-right font-medium">Gross Margin</th>
                <th className="px-4 py-2.5 font-medium">Margin Health</th>
                <th className="px-5 py-2.5 text-right font-medium">Policy Control</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredCustomers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-slate-500">
                    No customers match the selected margin filter.
                  </td>
                </tr>
              ) : (
                filteredCustomers.map((c) => {
                  const exceedsPolicy =
                    (c.aiSpendUsd / Math.max(1, c.mrrUsd)) * 100 >
                    perCustomerCeilingPct;

                  return (
                    <tr key={c.id} className="hover:bg-slate-50">
                      <td className="px-5 py-3">
                        <div className="font-medium text-slate-900">{c.companyName}</div>
                        <div className="text-slate-500">
                          {c.planName} <span aria-hidden="true">·</span> {c.topFeature}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-slate-700 tabular-nums">
                        {formatCompactNumber(c.monthlyCalls)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-slate-700 tabular-nums">
                        {formatCurrency(c.mrrUsd)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-slate-900 tabular-nums">
                        {formatCurrency(c.aiSpendUsd, 2)}
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-mono font-semibold tabular-nums ${
                          c.status === 'negative'
                            ? 'text-red-600'
                            : c.status === 'at_risk'
                            ? 'text-amber-700'
                            : 'text-emerald-700'
                        }`}
                      >
                        {c.marginPct.toFixed(1)}%
                      </td>
                      <td className="px-4 py-3">
                        {c.status === 'negative' ? (
                          <span className="inline-flex items-center gap-1 font-medium text-red-600">
                            <AlertTriangle className="h-3.5 w-3.5" />
                            Negative Margin
                          </span>
                        ) : exceedsPolicy || c.status === 'at_risk' ? (
                          <span className="font-medium text-amber-700">
                            Exceeds {perCustomerCeilingPct}% COGS Ceiling
                          </span>
                        ) : (
                          <span className="font-medium text-emerald-700">Healthy</span>
                        )}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => onToggleThrottle(c.id)}
                          className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 ${
                            c.throttled
                              ? 'bg-amber-600 text-white'
                              : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          {c.throttled ? 'Economy Throttled' : 'Throttle to Economy'}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
