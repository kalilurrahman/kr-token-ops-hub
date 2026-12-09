import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Database,
  Download,
  RefreshCw,
  Tag,
} from 'lucide-react';
import { FeaturePolicy } from '../types/tokenops';
import { computeFeatureCost, formatCurrency } from '../utils/costCalculator';

interface FinOpsChargebackHubProps {
  companyName: string;
  features: FeaturePolicy[];
}

interface CostCenterRow {
  id: string;
  department: string;
  glCode: string;
  owner: string;
  monthlyBudgetUsd: number;
  sharePct: number;
  untagged: boolean;
}

interface ConnectorItem {
  id: string;
  name: string;
  category: 'Billing' | 'Warehouse' | 'IaC / GitOps' | 'ERP / GL';
  status: 'Connected' | 'Ready to Connect';
  lastSync: string;
  description: string;
  snippet: string;
}

const INITIAL_COST_CENTERS: CostCenterRow[] = [
  {
    id: 'cc-support',
    department: 'Customer Support Operations',
    glCode: 'GL-6120',
    owner: 'VP Customer Success',
    monthlyBudgetUsd: 3200,
    sharePct: 0.42,
    untagged: false,
  },
  {
    id: 'cc-eng',
    department: 'Core Product Engineering',
    glCode: 'GL-6210',
    owner: 'VP Engineering',
    monthlyBudgetUsd: 2400,
    sharePct: 0.28,
    untagged: false,
  },
  {
    id: 'cc-legal',
    department: 'Legal, Risk & Compliance',
    glCode: 'GL-6450',
    owner: 'General Counsel',
    monthlyBudgetUsd: 1500,
    sharePct: 0.16,
    untagged: false,
  },
  {
    id: 'cc-sales',
    department: 'Revenue & Sales Enablement',
    glCode: 'GL-6305',
    owner: 'CRO',
    monthlyBudgetUsd: 900,
    sharePct: 0.08,
    untagged: false,
  },
  {
    id: 'cc-untagged',
    department: 'Untagged Shadow AI Traffic',
    glCode: 'UNASSIGNED',
    owner: 'Pending Attribution',
    monthlyBudgetUsd: 0,
    sharePct: 0.06,
    untagged: true,
  },
];

const INITIAL_CONNECTORS: ConnectorItem[] = [
  {
    id: 'conn-stripe',
    name: 'Stripe Metered AI Billing',
    category: 'Billing',
    status: 'Connected',
    lastSync: '4 mins ago',
    description:
      'Reports verified per-tenant token consumption to Stripe Billing Meters for usage-based AI monetization.',
    snippet: `// TokenOps -> Stripe Billing Meter Webhook Payload
{
  "event_name": "ai_tokens_consumed",
  "payload": {
    "stripe_customer_id": "cus_Q91xL02",
    "value": "482100",
    "cost_usd": "1.14"
  }
}`,
  },
  {
    id: 'conn-snowflake',
    name: 'Snowflake / BigQuery Warehouse Stream',
    category: 'Warehouse',
    status: 'Connected',
    lastSync: '12 mins ago',
    description:
      'Streams FOCUS 1.0 hourly Parquet batches directly into your BI warehouse for Looker, Tableau, or Power BI.',
    snippet: `-- Query TokenOps FOCUS 1.0 Ledger in Snowflake / BigQuery
SELECT CostCenter, GLAccount, ProviderName,
       ROUND(SUM(ListCost), 2) AS BaselineUsd,
       ROUND(SUM(EffectiveCost), 2) AS NetUsd,
       ROUND(SUM(ListCost - EffectiveCost), 2) AS SavingsUsd
FROM tokenops_focus_billing_v1
WHERE BillingPeriodStart >= DATE_TRUNC('month', CURRENT_DATE())
GROUP BY 1, 2, 3;`,
  },
  {
    id: 'conn-erp',
    name: 'NetSuite & QuickBooks GL Journal Export',
    category: 'ERP / GL',
    status: 'Ready to Connect',
    lastSync: 'Not synced',
    description:
      'Generates monthly department journal entries grouped by GL account code for automated close-of-books.',
    snippet: `POST https://api.tokenops.kalilurrahman.com/v1/finops/erp-journal
Authorization: Bearer tok_admin_...
{
  "period": "2026-12",
  "format": "netsuite_journal_csv",
  "enforce_cost_center_tags": true
}`,
  },
  {
    id: 'conn-terraform',
    name: 'Terraform Provider (FinOps-as-Code)',
    category: 'IaC / GitOps',
    status: 'Ready to Connect',
    lastSync: 'Not synced',
    description:
      'Provision workspaces, virtual keys, budget caps, and department GL mappings directly via Terraform.',
    snippet: `resource "tokenops_cost_center" "support_ops" {
  department_name    = "Customer Support Operations"
  gl_account_code    = "GL-6120"
  monthly_budget_usd = 3200
  strict_header_tag  = "x-tokenops-cost-center"
}`,
  },
];

export const FinOpsChargebackHub: React.FC<FinOpsChargebackHubProps> = ({
  companyName,
  features,
}) => {
  const [strictTagging, setStrictTagging] = useState(false);
  const [connectors, setConnectors] = useState<ConnectorItem[]>(INITIAL_CONNECTORS);
  const [activeConnectorId, setActiveConnectorId] = useState<string>(
    INITIAL_CONNECTORS[0].id
  );
  const [copiedSnippet, setCopiedSnippet] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  const totalTotals = useMemo(() => {
    return features.reduce(
      (acc, f) => {
        const c = computeFeatureCost(f);
        acc.baseline += c.baselineUsd;
        acc.optimized += c.optimizedUsd;
        acc.savings += c.totalSavingsUsd;
        return acc;
      },
      { baseline: 0, optimized: 0, savings: 0 }
    );
  }, [features]);

  const allocatedRows = useMemo(() => {
    return INITIAL_COST_CENTERS.map((cc) => {
      // When strict header attribution is enforced, untagged 6% shadow AI is reallocated to Engineering
      let effectiveShare = cc.sharePct;
      if (strictTagging) {
        if (cc.untagged) effectiveShare = 0;
        if (cc.id === 'cc-eng') effectiveShare = cc.sharePct + 0.06;
      }

      const baselineSpend = totalTotals.baseline * effectiveShare;
      const netSpend = totalTotals.optimized * effectiveShare;
      const savingsUsd = baselineSpend - netSpend;
      const varianceUsd = cc.monthlyBudgetUsd - netSpend;

      return {
        ...cc,
        effectiveShare,
        baselineSpend,
        netSpend,
        savingsUsd,
        varianceUsd,
      };
    });
  }, [totalTotals, strictTagging]);

  const tagCoveragePct = strictTagging ? 100.0 : 94.0;
  const activeConnector =
    connectors.find((c) => c.id === activeConnectorId) ?? connectors[0];

  const handleExportFocusCsv = () => {
    const headers = [
      'BillingPeriodStart',
      'WorkspaceName',
      'CostCenter',
      'GLAccount',
      'Owner',
      'ListCostUsd',
      'EffectiveCostUsd',
      'TokenOpsSavingsUsd',
      'MonthlyBudgetUsd',
      'BudgetVarianceUsd',
    ];
    const rows = allocatedRows
      .filter((r) => r.netSpend > 0 || !r.untagged)
      .map((r) => [
        '2026-12-01',
        `"${companyName}"`,
        `"${r.department}"`,
        r.glCode,
        `"${r.owner}"`,
        r.baselineSpend.toFixed(2),
        r.netSpend.toFixed(2),
        r.savingsUsd.toFixed(2),
        r.monthlyBudgetUsd.toFixed(2),
        r.varianceUsd.toFixed(2),
      ]);

    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'tokenops_focus_v1_chargeback.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleToggleConnector = (id: string) => {
    setConnectors((prev) =>
      prev.map((c) =>
        c.id === id
          ? {
              ...c,
              status: c.status === 'Connected' ? 'Ready to Connect' : 'Connected',
              lastSync: c.status === 'Connected' ? 'Disconnected' : 'Just now',
            }
          : c
      )
    );
    const target = connectors.find((c) => c.id === id);
    if (target) {
      setSyncNotice(
        target.status === 'Connected'
          ? `Paused ${target.name} sync.`
          : `Connected ${target.name} and verified test payload delivery.`
      );
      setTimeout(() => setSyncNotice(null), 3000);
    }
  };

  const handleCopySnippet = () => {
    navigator.clipboard?.writeText(activeConnector.snippet);
    setCopiedSnippet(true);
    setTimeout(() => setCopiedSnippet(false), 1800);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Enterprise FinOps &amp; ERP Readiness <span aria-hidden="true">·</span> FOCUS 1.0 Standard &amp; GL Allocation
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            FinOps Chargeback &amp; Enterprise Connectors
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setStrictTagging((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium whitespace-nowrap shrink-0 ${
              strictTagging
                ? 'bg-teal-700 text-white hover:bg-teal-800'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Tag className="h-3.5 w-3.5" />
            {strictTagging
              ? 'Strict Cost-Center Tags Enforced'
              : 'Enforce Strict Tag Attribution'}
          </button>

          <button
            type="button"
            onClick={handleExportFocusCsv}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Export FOCUS 1.0 (.csv)
          </button>
        </div>
      </div>

      {syncNotice && (
        <div className="rounded-lg border border-teal-200 bg-teal-50 px-4 py-3 text-xs font-medium text-teal-900">
          {syncNotice}
        </div>
      )}

      {/* 4-Column FinOps Governance KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Cost-Center Tag Coverage</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {tagCoveragePct.toFixed(1)}%
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            {strictTagging ? 'Zero untagged shadow AI spend' : '6.0% unallocated shadow traffic'}
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Allocated Net AI Spend</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatCurrency(totalTotals.optimized)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            Across 4 GL cost centers
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Chargeback Savings Credited</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-teal-700 tabular-nums">
            {formatCurrency(totalTotals.savings)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            Reconciled to FinOps FOCUS 1.0
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Active Data Connectors</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {connectors.filter((c) => c.status === 'Connected').length} / {connectors.length}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            Stripe, Warehouse, ERP &amp; IaC
          </p>
        </div>
      </div>

      {/* Department / GL Cost-Center Chargeback Table */}
      <div className="rounded-lg border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">
            Department &amp; GL Account Chargeback Ledger
          </h2>
          <p className="text-xs text-slate-500">
            Automatically groups gateway requests via `x-tokenops-cost-center` for monthly finance close
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                <th className="px-5 py-2.5 font-medium">Cost Center &amp; Owner</th>
                <th className="px-4 py-2.5 font-medium">GL Code</th>
                <th className="px-4 py-2.5 text-right font-medium">Monthly Budget</th>
                <th className="px-4 py-2.5 text-right font-medium">Net Allocated</th>
                <th className="px-4 py-2.5 text-right font-medium">Savings Credited</th>
                <th className="px-5 py-2.5 text-right font-medium">Budget Variance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {allocatedRows.map((row) => {
                const isOver = !row.untagged && row.varianceUsd < 0;
                const isUntaggedAlert = row.untagged && row.netSpend > 0;

                return (
                  <tr key={row.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3">
                      <div className="font-medium text-slate-900">{row.department}</div>
                      <div className="text-slate-500">{row.owner}</div>
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-700">{row.glCode}</td>
                    <td className="px-4 py-3 text-right font-mono text-slate-600 tabular-nums">
                      {row.untagged ? '—' : formatCurrency(row.monthlyBudgetUsd)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-medium text-slate-900 tabular-nums">
                      {formatCurrency(row.netSpend)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-medium text-teal-700 tabular-nums">
                      {formatCurrency(row.savingsUsd)}
                    </td>
                    <td className="px-5 py-3 text-right font-mono font-semibold tabular-nums">
                      {isUntaggedAlert ? (
                        <span className="text-amber-700">Needs Attribution</span>
                      ) : row.untagged ? (
                        <span className="text-emerald-700">Resolved ($0)</span>
                      ) : isOver ? (
                        <span className="text-red-600">
                          {formatCurrency(row.varianceUsd)} Over
                        </span>
                      ) : (
                        <span className="text-emerald-700">
                          +{formatCurrency(row.varianceUsd)} Under
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Plug-and-Play Enterprise Connector Hub */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-6">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <Database className="h-4 w-4 text-teal-700" />
            <h2 className="text-base font-semibold text-slate-900">
              Enterprise FinOps &amp; GitOps Connectors
            </h2>
          </div>

          <div className="mt-3 divide-y divide-slate-100">
            {connectors.map((conn) => {
              const isSelected = conn.id === activeConnector.id;
              return (
                <div
                  key={conn.id}
                  onClick={() => setActiveConnectorId(conn.id)}
                  className={`flex cursor-pointer flex-col gap-2 py-3.5 transition-colors sm:flex-row sm:items-center sm:justify-between ${
                    isSelected ? 'bg-teal-50/40 -mx-2 px-2 rounded-md' : ''
                  }`}
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{conn.name}</p>
                    <p className="text-xs text-slate-500">
                      {conn.category} <span aria-hidden="true">·</span>{' '}
                      <span
                        className={
                          conn.status === 'Connected'
                            ? 'font-medium text-emerald-700'
                            : 'text-slate-500'
                        }
                      >
                        {conn.status}
                      </span>{' '}
                      <span aria-hidden="true">·</span> {conn.lastSync}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleToggleConnector(conn.id);
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                      conn.status === 'Connected'
                        ? 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        : 'bg-slate-900 text-white hover:bg-slate-800'
                    }`}
                  >
                    <RefreshCw className="h-3 w-3" />
                    {conn.status === 'Connected' ? 'Pause Sync' : 'Connect'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Selected Connector Ready-to-Use Integration Code */}
        <div className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-6">
          <div className="border-b border-slate-100 pb-3">
            <p className="text-xs font-medium text-teal-700">
              {activeConnector.category} Integration Blueprint
            </p>
            <h2 className="mt-0.5 text-base font-semibold text-slate-900">
              {activeConnector.name}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {activeConnector.description}
            </p>
          </div>

          <pre className="mt-3 max-h-64 overflow-auto rounded-md border border-slate-200 bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100">
            <code>{activeConnector.snippet}</code>
          </pre>

          <button
            type="button"
            onClick={handleCopySnippet}
            className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            {copiedSnippet ? (
              <Check className="h-3.5 w-3.5 text-emerald-600" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            {copiedSnippet ? 'Copied Integration Blueprint' : 'Copy Integration Code'}
          </button>
        </div>
      </div>
    </div>
  );
};
