import React, { useMemo, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Database,
  Download,
  Key,
  RefreshCw,
  Send,
  SlidersHorizontal,
} from 'lucide-react';
import { CustomerMarginRow, NavSection } from '../types/tokenops';
import { formatCurrency } from '../utils/costCalculator';
import { useGlobalAuditLog } from './GlobalAuditLogProvider';

interface FinOpsChargebackApiViewProps {
  companyName: string;
  customers: CustomerMarginRow[];
  onNavigate: (section: NavSection) => void;
}

type ErpSystem = 'NetSuite' | 'Workday' | 'SAP S/4HANA' | 'QuickBooks Online';

interface ApiLogEntry {
  id: string;
  timestamp: string;
  method: string;
  endpoint: string;
  erpSystem: ErpSystem;
  status: string;
  recordsReturned: number;
}

export const FinOpsChargebackApiView: React.FC<FinOpsChargebackApiViewProps> = ({
  companyName,
  customers,
  onNavigate,
}) => {
  const { recordAuditEvent } = useGlobalAuditLog();

  const [selectedErp, setSelectedErp] = useState<ErpSystem>('NetSuite');
  const [apiKey, setApiKey] = useState('tok_chg_live_9a818f21901bce44a');
  const [copiedKey, setCopiedKey] = useState(false);
  const [copiedCurl, setCopiedCurl] = useState(false);
  const [tenantSearch, setTenantSearch] = useState('');
  const [successNotice, setSuccessNotice] = useState<string | null>(null);

  const [apiLogs, setApiLogs] = useState<ApiLogEntry[]>([
    {
      id: 'log-1',
      timestamp: 'Today 04:12 UTC',
      method: 'GET',
      endpoint: '/v1/finops/chargeback/tenants?period=2026-12',
      erpSystem: 'NetSuite',
      status: '200 OK',
      recordsReturned: 5,
    },
    {
      id: 'log-2',
      timestamp: 'Yesterday 23:00 UTC',
      method: 'POST',
      endpoint: '/v1/finops/chargeback/sync-erp',
      erpSystem: 'Workday',
      status: '202 Accepted',
      recordsReturned: 5,
    },
  ]);

  const notify = (msg: string) => {
    setSuccessNotice(msg);
    window.setTimeout(() => setSuccessNotice(null), 3200);
  };

  const filteredCustomers = useMemo(() => {
    const q = tenantSearch.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.companyName.toLowerCase().includes(q) ||
        c.topFeature.toLowerCase().includes(q)
    );
  }, [customers, tenantSearch]);

  const totals = useMemo(() => {
    return customers.reduce(
      (acc, c) => {
        acc.mrr += c.mrrUsd;
        acc.calls += c.monthlyCalls;
        acc.aiSpend += c.aiSpendUsd;
        acc.blocked += c.blockedLoopSpendUsd;
        return acc;
      },
      { mrr: 0, calls: 0, aiSpend: 0, blocked: 0 }
    );
  }, [customers]);

  const apiEndpointUrl = 'https://api.tokenops.kalilurrahman.com/v1/finops/chargeback/tenants';

  const curlSnippet = useMemo(() => {
    return `curl -X GET "${apiEndpointUrl}?period=2026-12&format=json" \\
  -H "Authorization: Bearer ${apiKey}" \\
  -H "X-ERP-Target: ${selectedErp}"`;
  }, [apiEndpointUrl, apiKey, selectedErp]);

  const handleCopyKey = () => {
    navigator.clipboard?.writeText(apiKey);
    setCopiedKey(true);
    setTimeout(() => setCopiedKey(false), 1800);
  };

  const handleCopyCurl = () => {
    navigator.clipboard?.writeText(curlSnippet);
    setCopiedCurl(true);
    setTimeout(() => setCopiedCurl(false), 1800);
  };

  const handleRotateKey = () => {
    const nextKey = `tok_chg_live_${Math.random().toString(36).substring(2, 15)}`;
    setApiKey(nextKey);
    recordAuditEvent({
      category: 'Configuration Change',
      severity: 'Warning',
      sourceModule: 'FinOps Chargeback API',
      action: 'Rotated API Key',
      resource: nextKey,
      details: `Rotated downstream ERP chargeback API credentials.`,
    });
    notify('Successfully rotated FinOps Chargeback API key.');
  };

  const handleTriggerErpSync = () => {
    const now = new Date();
    const hh = String(now.getUTCHours()).padStart(2, '0');
    const mm = String(now.getUTCMinutes()).padStart(2, '0');
    const ts = `Today ${hh}:${mm} UTC`;

    setApiLogs((prev) => [
      {
        id: `log-${Date.now()}`,
        timestamp: ts,
        method: 'POST',
        endpoint: '/v1/finops/chargeback/sync-erp',
        erpSystem: selectedErp,
        status: '202 Accepted',
        recordsReturned: customers.length,
      },
      ...prev,
    ]);

    recordAuditEvent({
      category: 'API Key Usage',
      severity: 'Info',
      sourceModule: 'FinOps Chargeback API',
      action: `Triggered Synchronous Chargeback Push to ${selectedErp}`,
      resource: `${customers.length} tenants · period 2026-12`,
      details: `Successfully exported per-tenant AI COGS, token consumption, and margin allocation to ${selectedErp} journal entries.`,
    });

    notify(
      `Dispatched per-tenant chargeback telemetry to ${selectedErp} successfully.`
    );
  };

  const handleExportCsv = () => {
    const headers = [
      'Period',
      'Workspace',
      'TenantCompanyName',
      'PlanName',
      'MRRUsd',
      'MonthlyCalls',
      'AISpendUsd',
      'BlockedLoopSpendUsd',
      'NetMarginPct',
    ];
    const rows = customers.map((c) => {
      const netMargin = c.mrrUsd > 0 ? ((c.mrrUsd - c.aiSpendUsd) / c.mrrUsd) * 100 : 0;
      return [
        '2026-12',
        `"${companyName}"`,
        `"${c.companyName}"`,
        `"${c.planName}"`,
        c.mrrUsd.toFixed(2),
        c.monthlyCalls,
        c.aiSpendUsd.toFixed(2),
        c.blockedLoopSpendUsd.toFixed(2),
        netMargin.toFixed(1),
      ];
    });
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `tokenops_tenant_chargeback_${selectedErp.toLowerCase().replace(/[^a-z0-9]/g, '_')}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500">
            {companyName} <span aria-hidden="true">·</span> Enterprise ERP Integration &amp; Chargeback
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            FinOps Chargeback API
          </h1>
          <p className="mt-1 text-sm text-slate-600 max-w-2xl">
            Exposes authenticated REST endpoints and webhooks for downstream ERP systems (NetSuite, Workday, SAP, QuickBooks) to pull per-tenant token consumption and AI COGS data for accurate close-of-books.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleTriggerErpSync}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-teal-800 whitespace-nowrap shrink-0"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Sync to {selectedErp}
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Export Chargeback (.csv)
          </button>
        </div>
      </div>

      {successNotice && (
        <div className="rounded-md border border-teal-200 bg-teal-50 px-4 py-2.5 text-xs font-medium text-teal-900">
          {successNotice}
        </div>
      )}

      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Active Tenants Tracked</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {customers.length}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            Across Starter, Pro, and Business plans
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Total Tenant AI COGS</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatCurrency(totals.aiSpend)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {totals.calls.toLocaleString()} total tokens consumed
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Blocked Loop Waste</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-teal-700 tabular-nums">
            {formatCurrency(totals.blocked)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            Protected against tenant gross margin erosion
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">ERP Integration Status</p>
          <p className="mt-2 text-base font-semibold text-emerald-700">
            Connected ({selectedErp})
          </p>
          <p className="mt-1.5 font-mono text-xs text-slate-500">
            TLS 1.3 · HMAC-SHA256 Signed
          </p>
        </div>
      </div>

      {/* API Credential & Endpoint Sandbox */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4 lg:col-span-6">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Key className="h-4 w-4 text-teal-700" />
              <h2 className="text-base font-semibold text-slate-900">
                API Credentials &amp; ERP Target
              </h2>
            </div>
            <button
              type="button"
              onClick={handleRotateKey}
              className="text-xs font-medium text-teal-700 hover:text-teal-800"
            >
              Rotate Key
            </button>
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <label htmlFor="erp-target" className="block font-medium text-slate-600">
                Target ERP System
              </label>
              <select
                id="erp-target"
                value={selectedErp}
                onChange={(e) => setSelectedErp(e.target.value as ErpSystem)}
                className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 focus:border-teal-600 focus:outline-none"
              >
                <option value="NetSuite">Oracle NetSuite ERP</option>
                <option value="Workday">Workday Financial Management</option>
                <option value="SAP S/4HANA">SAP S/4HANA Finance</option>
                <option value="QuickBooks Online">QuickBooks Online Advanced</option>
              </select>
            </div>

            <div>
              <label htmlFor="api-key-input" className="block font-medium text-slate-600">
                Bearer Token (`chargeback:read`)
              </label>
              <div className="mt-1 flex items-center gap-2">
                <input
                  id="api-key-input"
                  type="text"
                  readOnly
                  value={apiKey}
                  className="w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 font-mono text-xs text-slate-800 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleCopyKey}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  {copiedKey ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                  {copiedKey ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>

            <div className="rounded-md bg-slate-50 p-3 space-y-1 text-slate-600">
              <div className="font-semibold text-slate-900">Endpoint Specification</div>
              <div className="font-mono text-[11px] text-slate-700">
                GET {apiEndpointUrl}
              </div>
              <p className="text-[11px] text-slate-500">
                Returns JSON array of verified tenant usage records, AI COGS, and MRR profitability ratios for automated journal entry posting.
              </p>
            </div>
          </div>
        </div>

        {/* cURL Example Snippet */}
        <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-3 lg:col-span-6">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Code2 className="h-4 w-4 text-teal-700" />
              <h2 className="text-base font-semibold text-slate-900">
                API Request Snippet (cURL)
              </h2>
            </div>
            <button
              type="button"
              onClick={handleCopyCurl}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              {copiedCurl ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
              {copiedCurl ? 'Copied cURL' : 'Copy cURL'}
            </button>
          </div>

          <pre className="max-h-52 overflow-auto rounded-md border border-slate-200 bg-slate-950 p-3.5 font-mono text-xs leading-relaxed text-slate-100">
            <code>{curlSnippet}</code>
          </pre>

          <button
            type="button"
            onClick={handleTriggerErpSync}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
          >
            <Send className="h-3.5 w-3.5" />
            Test API Call &amp; Log Request
          </button>
        </div>
      </div>

      {/* Per-Tenant Consumption & Cost Data Table */}
      <div className="rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Per-Tenant Token Consumption &amp; Cost Ledger (ERP Export)
            </h2>
            <p className="text-xs text-slate-500">
              Granular tenant breakdown exposed by the Chargeback API for {selectedErp} reconciliation
            </p>
          </div>

          <div className="flex items-center gap-2">
            <label className="relative">
              <SlidersHorizontal className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={tenantSearch}
                onChange={(e) => setTenantSearch(e.target.value)}
                placeholder="Filter tenants..."
                className="w-48 rounded-md border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none"
              />
            </label>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                <th className="px-5 py-2.5 font-medium">Tenant &amp; Plan</th>
                <th className="px-3 py-2.5 font-medium">Top Feature Workflow</th>
                <th className="px-3 py-2.5 text-right font-medium">MRR (USD)</th>
                <th className="px-3 py-2.5 text-right font-medium">Token Calls</th>
                <th className="px-3 py-2.5 text-right font-medium">AI COGS (Spend)</th>
                <th className="px-3 py-2.5 text-right font-medium">Blocked Waste</th>
                <th className="px-5 py-2.5 text-right font-medium">Gross Margin</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredCustomers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-slate-500">
                    No tenants match your search filter.
                  </td>
                </tr>
              ) : (
                filteredCustomers.map((c) => {
                  const netProfit = c.mrrUsd - c.aiSpendUsd;
                  const marginPct =
                    c.mrrUsd > 0 ? (netProfit / c.mrrUsd) * 100 : 0;
                  return (
                    <tr key={c.id} className="hover:bg-slate-50">
                      <td className="px-5 py-3">
                        <div className="font-medium text-slate-900">
                          {c.companyName}
                        </div>
                        <div className="text-slate-500">{c.planName}</div>
                      </td>
                      <td className="px-3 py-3 text-slate-700">{c.topFeature}</td>
                      <td className="px-3 py-3 text-right font-mono text-slate-700 tabular-nums">
                        {formatCurrency(c.mrrUsd)}
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-slate-700 tabular-nums">
                        {c.monthlyCalls.toLocaleString()}
                      </td>
                      <td className="px-3 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                        {formatCurrency(c.aiSpendUsd)}
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-teal-700 tabular-nums">
                        {formatCurrency(c.blockedLoopSpendUsd)}
                      </td>
                      <td
                        className={`px-5 py-3 text-right font-mono font-semibold tabular-nums ${
                          marginPct < 60 ? 'text-amber-700' : 'text-emerald-700'
                        }`}
                      >
                        {marginPct.toFixed(1)}%
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* API Request Log */}
      <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
          <Database className="h-4 w-4 text-teal-700" />
          <h2 className="text-sm font-semibold text-slate-900">
            Downstream ERP API &amp; Webhook Audit Log
          </h2>
        </div>

        <div className="divide-y divide-slate-100">
          {apiLogs.map((log) => (
            <div
              key={log.id}
              className="flex flex-col gap-1 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <span className="font-mono font-semibold text-teal-700">
                  {log.method}
                </span>{' '}
                <span className="font-mono text-slate-800">{log.endpoint}</span>{' '}
                <span className="text-slate-500">({log.erpSystem})</span>
              </div>
              <div className="flex items-center gap-4 font-mono text-slate-600 tabular-nums shrink-0">
                <span className="text-emerald-700 font-semibold">{log.status}</span>
                <span>{log.recordsReturned} records</span>
                <span className="text-slate-400">{log.timestamp}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
