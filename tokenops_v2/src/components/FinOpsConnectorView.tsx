import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  CheckCircle2,
  Cloud,
  CreditCard,
  Download,
  RefreshCw,
  SlidersHorizontal,
} from 'lucide-react';
import { FeaturePolicy, NavSection } from '../types/tokenops';
import { formatCurrency } from '../utils/costCalculator';
import {
  BillingSourceId,
  useFinOpsConnector,
} from './FinOpsConnectorProvider';

interface FinOpsConnectorViewProps {
  companyName: string;
  features: FeaturePolicy[];
  onNavigate: (section: NavSection) => void;
}

export const FinOpsConnectorView: React.FC<FinOpsConnectorViewProps> = ({
  companyName,
  features,
  onNavigate,
}) => {
  const {
    connectors,
    syncHistory,
    toggleConnection,
    updateConnectorConfig,
    triggerSync,
    computeReconciliation,
  } = useFinOpsConnector();

  const [sourceFilter, setSourceFilter] = useState<'all' | BillingSourceId>('all');
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'Reconciled' | 'Minor Variance' | 'Requires Review'
  >('all');

  const reconciliation = useMemo(
    () => computeReconciliation(features, 1),
    [computeReconciliation, features]
  );

  const filteredRecords = useMemo(() => {
    return reconciliation.records.filter((r) => {
      if (sourceFilter !== 'all' && r.source !== sourceFilter) return false;
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      return true;
    });
  }, [reconciliation.records, sourceFilter, statusFilter]);

  const handleExportReconciledCsv = () => {
    const headers = [
      'Workspace',
      'BillingSource',
      'InvoiceOrBatchId',
      'FeatureName',
      'Environment',
      'EstimatedGatewayUsd',
      'ActualBilledUsd',
      'VarianceUsd',
      'VariancePct',
      'Status',
    ];
    const rows = filteredRecords.map((r) => [
      `"${companyName}"`,
      `"${r.sourceLabel}"`,
      r.invoiceOrBatchId,
      `"${r.featureName}"`,
      r.environment,
      r.estimatedUsd.toFixed(2),
      r.actualBilledUsd.toFixed(2),
      r.varianceUsd.toFixed(2),
      r.variancePct.toFixed(2),
      `"${r.status}"`,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'tokenops_actual_vs_estimated_reconciliation.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const connectorList = [connectors.stripe, connectors.aws];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500">
            {companyName} <span aria-hidden="true">·</span> Billing Ingestion &amp; Ledger Reconciliation
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            FinOps Connector (Stripe &amp; AWS Billing)
          </h1>
          <p className="mt-1 text-sm text-slate-600 max-w-2xl">
            Ingest settled invoices from Stripe Billing and hourly Cost &amp; Usage Reports (CUR) from AWS Billing to reconcile actual vs. estimated AI spend inside the Margin Ledger.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => triggerSync('all', features)}
            disabled={!reconciliation.totals.anyConnected}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-teal-800 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Sync All Connected Sources
          </button>

          <button
            type="button"
            onClick={() => onNavigate('overview')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            View in Margin Ledger
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={handleExportReconciledCsv}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Export Reconciliation (.csv)
          </button>
        </div>
      </div>

      {/* 4-Column Reconciliation KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">
            Estimated Gateway Spend (30d)
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatCurrency(reconciliation.totals.estimatedUsd)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            Token-level proxy telemetry
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">
            Actual Billed Spend (Synced)
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold text-teal-700 tabular-nums">
            {reconciliation.totals.anyConnected
              ? formatCurrency(reconciliation.totals.actualUsd)
              : '—'}
          </p>
          <p className="mt-1.5 font-mono text-xs text-slate-500 tabular-nums">
            Stripe {formatCurrency(reconciliation.totals.stripeActualUsd)} · AWS{' '}
            {formatCurrency(reconciliation.totals.awsActualUsd)}
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">
            Net Billing Variance
          </p>
          <p
            className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${
              Math.abs(reconciliation.totals.variancePct) > 3.5
                ? 'text-amber-700'
                : 'text-slate-900'
            }`}
          >
            {reconciliation.totals.varianceUsd >= 0 ? '+' : ''}
            {formatCurrency(reconciliation.totals.varianceUsd)}
          </p>
          <p className="mt-1.5 font-mono text-xs text-slate-500 tabular-nums">
            {reconciliation.totals.variancePct >= 0 ? '+' : ''}
            {reconciliation.totals.variancePct.toFixed(2)}% vs. gateway estimate
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">
            Synced Invoice &amp; CUR Lines
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {(
              connectors.stripe.recordsSynced + connectors.aws.recordsSynced
            ).toLocaleString()}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            {
              [connectors.stripe, connectors.aws].filter((c) => c.connected)
                .length
            }{' '}
            / 2 billing pipelines active
          </p>
        </div>
      </div>

      {/* Stripe & AWS Billing Connector Cards */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {connectorList.map((conn) => {
          const isStripe = conn.id === 'stripe';
          return (
            <div
              key={conn.id}
              className="rounded-lg border border-slate-200 bg-white p-5 space-y-4"
            >
              <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 rounded-lg border border-slate-200 bg-slate-50 p-2 text-teal-700">
                    {isStripe ? (
                      <CreditCard className="h-4 w-4" />
                    ) : (
                      <Cloud className="h-4 w-4" />
                    )}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-base font-semibold text-slate-900">
                        {conn.providerName}
                      </h2>
                      <span
                        className={`text-xs font-medium ${
                          conn.connected ? 'text-emerald-700' : 'text-slate-500'
                        }`}
                      >
                        · {conn.connected ? 'Connected' : 'Paused'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500">
                      {conn.integrationLabel}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => toggleConnection(conn.id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                    conn.connected
                      ? 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      : 'bg-slate-900 text-white hover:bg-slate-800'
                  }`}
                >
                  {conn.connected ? 'Pause Sync' : 'Connect Source'}
                </button>
              </div>

              <p className="text-xs leading-relaxed text-slate-600">
                {conn.notes}
              </p>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
                <div>
                  <label
                    htmlFor={`acct-${conn.id}`}
                    className="block font-medium text-slate-500"
                  >
                    {isStripe ? 'Stripe Account ID' : 'AWS Account & Region'}
                  </label>
                  <input
                    id={`acct-${conn.id}`}
                    type="text"
                    value={conn.accountIdentifier}
                    onChange={(e) =>
                      updateConnectorConfig(conn.id, {
                        accountIdentifier: e.target.value,
                      })
                    }
                    className="mt-1 w-full rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-xs text-slate-800 focus:border-teal-600 focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor={`cadence-${conn.id}`}
                    className="block font-medium text-slate-500"
                  >
                    Ingestion Schedule
                  </label>
                  <select
                    id={`cadence-${conn.id}`}
                    value={conn.syncFrequency}
                    onChange={(e) =>
                      updateConnectorConfig(conn.id, {
                        syncFrequency: e.target.value as
                          | 'Every 15m'
                          | 'Hourly'
                          | 'Daily',
                      })
                    }
                    className="mt-1 w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-teal-600 focus:outline-none"
                  >
                    <option value="Every 15m">Every 15m (Near Real-Time)</option>
                    <option value="Hourly">Hourly Batch</option>
                    <option value="Daily">Daily Finance Close</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-slate-50 px-3 py-2.5 text-xs">
                <div className="space-y-0.5">
                  <div className="font-mono text-[11px] text-slate-600">
                    Credential: {conn.credentialRef}
                  </div>
                  <div className="text-[11px] text-slate-500 tabular-nums">
                    Last sync: <span className="font-medium text-slate-700">{conn.lastSyncAt}</span>{' '}
                    · {conn.recordsSynced.toLocaleString()} records
                  </div>
                </div>

                <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={conn.includeCreditsAndDiscounts}
                    onChange={(e) =>
                      updateConnectorConfig(conn.id, {
                        includeCreditsAndDiscounts: e.target.checked,
                      })
                    }
                    className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                  />
                  <span>
                    {isStripe ? 'Include invoice credits' : 'Apply AWS EDP discounts'}
                  </span>
                </label>
              </div>

              <div className="flex items-center justify-between pt-1">
                <span className="font-mono text-xs text-slate-700 tabular-nums">
                  30d Reconciled Total:{' '}
                  <strong className="text-slate-900">
                    {conn.connected
                      ? formatCurrency(
                          isStripe
                            ? reconciliation.totals.stripeActualUsd
                            : reconciliation.totals.awsActualUsd
                        )
                      : 'Paused'}
                  </strong>
                </span>

                <button
                  type="button"
                  disabled={!conn.connected || conn.isSyncing}
                  onClick={() => triggerSync(conn.id, features)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${conn.isSyncing ? 'animate-spin' : ''}`}
                  />
                  {conn.isSyncing
                    ? 'Syncing...'
                    : `Sync ${isStripe ? 'Stripe' : 'AWS Billing'} Now`}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Actual vs Estimated Reconciliation Ledger Table */}
      <div className="rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Synced Billing Line Items (Actual vs. Estimated)
            </h2>
            <p className="text-xs text-slate-500">
              Maps Stripe invoices and AWS CUR partitions directly onto TokenOps feature cost centers
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-600">
              <SlidersHorizontal className="h-3.5 w-3.5 text-slate-400" />
              <select
                aria-label="Filter by billing source"
                value={sourceFilter}
                onChange={(e) =>
                  setSourceFilter(e.target.value as 'all' | BillingSourceId)
                }
                className="bg-transparent text-xs font-medium text-slate-700 focus:outline-none"
              >
                <option value="all">Source: All</option>
                <option value="stripe">Stripe Billing</option>
                <option value="aws">AWS Billing (CUR)</option>
              </select>
            </div>

            <select
              aria-label="Filter by reconciliation status"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(
                  e.target.value as
                    | 'all'
                    | 'Reconciled'
                    | 'Minor Variance'
                    | 'Requires Review'
                )
              }
              className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:outline-none"
            >
              <option value="all">Status: All</option>
              <option value="Reconciled">Reconciled</option>
              <option value="Minor Variance">Minor Variance</option>
              <option value="Requires Review">Requires Review</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                <th className="px-5 py-2.5 font-medium">Source</th>
                <th className="px-3 py-2.5 font-medium">Invoice / CUR Batch</th>
                <th className="px-3 py-2.5 font-medium">Feature / Env</th>
                <th className="px-3 py-2.5 text-right font-medium">Estimated</th>
                <th className="px-3 py-2.5 text-right font-medium">Actual Billed</th>
                <th className="px-3 py-2.5 text-right font-medium">Variance</th>
                <th className="px-5 py-2.5 text-right font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-slate-500">
                    No billing line items match the active connectors or filters.
                  </td>
                </tr>
              ) : (
                filteredRecords.map((rec) => (
                  <tr key={rec.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3 font-medium text-slate-900">
                      {rec.sourceLabel}
                    </td>
                    <td className="px-3 py-3 font-mono text-slate-600">
                      {rec.invoiceOrBatchId}
                    </td>
                    <td className="px-3 py-3">
                      <span className="font-medium text-slate-800">
                        {rec.featureName}
                      </span>{' '}
                      <span className="text-slate-400">· {rec.environment}</span>
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-slate-600 tabular-nums">
                      {formatCurrency(rec.estimatedUsd)}
                    </td>
                    <td className="px-3 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                      {formatCurrency(rec.actualBilledUsd)}
                    </td>
                    <td
                      className={`px-3 py-3 text-right font-mono tabular-nums ${
                        rec.varianceUsd > 0 ? 'text-amber-700' : 'text-teal-700'
                      }`}
                    >
                      {rec.varianceUsd >= 0 ? '+' : ''}
                      {formatCurrency(rec.varianceUsd)} ({rec.variancePct >= 0 ? '+' : ''}
                      {rec.variancePct.toFixed(1)}%)
                    </td>
                    <td className="px-5 py-3 text-right font-medium">
                      <span
                        className={
                          rec.status === 'Reconciled'
                            ? 'text-emerald-700'
                            : rec.status === 'Minor Variance'
                            ? 'text-amber-700'
                            : 'text-red-700'
                        }
                      >
                        {rec.status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Sync Run History */}
      <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
          <CheckCircle2 className="h-4 w-4 text-teal-700" />
          <h2 className="text-sm font-semibold text-slate-900">
            Recent Billing Ingestion Runs
          </h2>
        </div>

        <div className="divide-y divide-slate-100">
          {syncHistory.slice(0, 6).map((item) => (
            <div
              key={item.id}
              className="flex flex-col gap-1 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <span className="font-semibold text-slate-900">
                  {item.sourceLabel}
                </span>{' '}
                <span className="text-slate-500">· {item.summary}</span>
              </div>
              <div className="flex items-center gap-4 font-mono text-slate-600 tabular-nums shrink-0">
                <span>{item.recordsProcessed} rows</span>
                <span className="font-semibold text-slate-900">
                  {formatCurrency(item.totalBilledUsd)}
                </span>
                <span className="text-emerald-700">{item.timestamp}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
