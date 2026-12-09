import React, { useMemo, useState } from 'react';
import { Check, Copy, Download, FileText, Search, ShieldCheck } from 'lucide-react';
import {
  AuditCategory,
  AuditSeverity,
  GlobalAuditEvent,
  useGlobalAuditLog,
} from './GlobalAuditLogProvider';

interface GlobalAuditLogViewProps {
  companyName: string;
}

type FrameworkFilter = 'All' | 'SOC2' | 'ISO 27001';

export const GlobalAuditLogView: React.FC<GlobalAuditLogViewProps> = ({
  companyName,
}) => {
  const { events } = useGlobalAuditLog();

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | AuditCategory>('All');
  const [severityFilter, setSeverityFilter] = useState<'All' | AuditSeverity>('All');
  const [frameworkFilter, setFrameworkFilter] = useState<FrameworkFilter>('All');
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return events.filter((ev) => {
      if (categoryFilter !== 'All' && ev.category !== categoryFilter) return false;
      if (severityFilter !== 'All' && ev.severity !== severityFilter) return false;
      if (frameworkFilter === 'SOC2' && !ev.controlRef.includes('SOC2')) return false;
      if (frameworkFilter === 'ISO 27001' && !ev.controlRef.includes('ISO')) return false;
      if (!q) return true;
      return (
        ev.id.toLowerCase().includes(q) ||
        ev.actor.toLowerCase().includes(q) ||
        ev.action.toLowerCase().includes(q) ||
        ev.resource.toLowerCase().includes(q) ||
        ev.sourceModule.toLowerCase().includes(q) ||
        ev.controlRef.toLowerCase().includes(q) ||
        ev.sourceIp.toLowerCase().includes(q) ||
        ev.details.toLowerCase().includes(q)
      );
    });
  }, [events, searchQuery, categoryFilter, severityFilter, frameworkFilter]);

  const counts = useMemo(() => {
    return {
      total: events.length,
      config: events.filter((e) => e.category === 'Configuration Change').length,
      keys: events.filter((e) => e.category === 'API Key Usage').length,
      alerts: events.filter((e) => e.category === 'System Alert').length,
      critical: events.filter((e) => e.severity === 'Critical').length,
    };
  }, [events]);

  const selectedEvent: GlobalAuditEvent | null = useMemo(
    () =>
      filteredEvents.find((e) => e.id === selectedEventId) ??
      filteredEvents[0] ??
      null,
    [filteredEvents, selectedEventId]
  );

  const handleExportCsv = () => {
    const headers = [
      'Event ID',
      'Timestamp (UTC)',
      'Category',
      'Severity',
      'Control Mapping',
      'Actor',
      'Source Module',
      'Action',
      'Target Resource',
      'Source IP',
      'Integrity Checksum',
      'Details',
    ];
    const rows = filteredEvents.map((ev) => [
      ev.id,
      ev.timestampIso,
      `"${ev.category}"`,
      ev.severity,
      `"${ev.controlRef}"`,
      `"${ev.actor.replace(/"/g, '""')}"`,
      `"${ev.sourceModule}"`,
      `"${ev.action.replace(/"/g, '""')}"`,
      `"${ev.resource.replace(/"/g, '""')}"`,
      ev.sourceIp,
      ev.checksumSha,
      `"${ev.details.replace(/"/g, '""')}"`,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tokenops-soc2-iso-audit-log.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleExportJsonl = () => {
    const bundle = filteredEvents
      .map((ev) =>
        JSON.stringify({
          workspace: companyName,
          compliance_frameworks: ['SOC2 Type II', 'ISO/IEC 27001:2022'],
          ...ev,
        })
      )
      .join('\n');
    const blob = new Blob([bundle], {
      type: 'application/x-ndjson;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tokenops-soc2-iso-evidence-bundle.jsonl`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleCopyEvidence = (ev: GlobalAuditEvent) => {
    const json = JSON.stringify({ workspace: companyName, ...ev }, null, 2);
    navigator.clipboard?.writeText(json).catch(() => {});
    setCopiedId(ev.id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500">
            {companyName} <span aria-hidden="true">·</span> Immutable SOC2 Type II &amp; ISO 27001 Evidence Ledger
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            Global Audit Log
          </h1>
          <p className="mt-1 text-sm text-slate-600 max-w-2xl">
            Aggregates configuration changes, virtual API key operations, identity governance, and system alerts across TokenOps Atlas into a searchable, SHA-256 checksummed compliance log.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportJsonl}
            disabled={filteredEvents.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <FileText className="h-3.5 w-3.5" />
            Export Evidence (.jsonl)
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredEvents.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Export SOC2 / ISO (.csv)
          </button>
        </div>
      </div>

      {/* 4-Column Compliance KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Aggregated Audit Events</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {counts.total.toLocaleString()}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            SHA-256 signed · Real-time sync
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Configuration Changes</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {counts.config}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            SOC2 CC8.1 <span aria-hidden="true">·</span> ISO A.12.1.2
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">API Key Lifecycle &amp; Usage</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-teal-700 tabular-nums">
            {counts.keys}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            SOC2 CC6.1 <span aria-hidden="true">·</span> ISO A.9.4.3
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">System &amp; Security Alerts</p>
          <p
            className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${
              counts.critical > 0 ? 'text-red-700' : 'text-slate-900'
            }`}
          >
            {counts.alerts}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {counts.critical} critical <span aria-hidden="true">·</span> SOC2 CC7.2
          </p>
        </div>
      </div>

      {/* Search & Multi-Facet Filter Bar */}
      <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <label className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search actor, resource, IP, control (e.g. CC6.1), or action..."
              className="w-full rounded-md border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none"
            />
          </label>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by severity"
              value={severityFilter}
              onChange={(e) =>
                setSeverityFilter(e.target.value as 'All' | AuditSeverity)
              }
              className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-teal-600 focus:outline-none"
            >
              <option value="All">All Severities</option>
              <option value="Info">Info</option>
              <option value="Warning">Warning</option>
              <option value="Critical">Critical</option>
            </select>

            <div
              role="group"
              aria-label="Compliance standard filter"
              className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 p-0.5"
            >
              {(['All', 'SOC2', 'ISO 27001'] as FrameworkFilter[]).map((fw) => (
                <button
                  key={fw}
                  type="button"
                  onClick={() => setFrameworkFilter(fw)}
                  className={`rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 ${
                    frameworkFilter === fw
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {fw}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-3">
          {(
            [
              'All',
              'Configuration Change',
              'API Key Usage',
              'System Alert',
              'Access & Identity',
            ] as const
          ).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                categoryFilter === cat
                  ? 'bg-slate-900 text-white'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Main Split: Audit Event Ledger + Selected Evidence Inspector */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-lg border border-slate-200 bg-white lg:col-span-8">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
            <h2 className="text-sm font-semibold text-slate-900">
              Platform Audit Stream ({filteredEvents.length} matching records)
            </h2>
            <span className="text-xs text-slate-500">
              Click any row to inspect signed JSON evidence
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                  <th className="px-4 py-2.5 font-medium">Timestamp / ID</th>
                  <th className="px-3 py-2.5 font-medium">Action &amp; Resource</th>
                  <th className="px-3 py-2.5 font-medium">Actor</th>
                  <th className="px-3 py-2.5 font-medium">Control Ref</th>
                  <th className="px-4 py-2.5 text-right font-medium">Severity</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredEvents.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-5 py-10 text-center text-slate-500">
                      No audit events match the active search or compliance filters.
                    </td>
                  </tr>
                ) : (
                  filteredEvents.map((ev) => {
                    const isSelected = selectedEvent?.id === ev.id;
                    const sevColor =
                      ev.severity === 'Critical'
                        ? 'text-red-700 font-semibold'
                        : ev.severity === 'Warning'
                        ? 'text-amber-700 font-medium'
                        : 'text-slate-600';

                    return (
                      <tr
                        key={ev.id}
                        onClick={() => setSelectedEventId(ev.id)}
                        className={`cursor-pointer transition-colors ${
                          isSelected ? 'bg-teal-50/60' : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="px-4 py-3 whitespace-nowrap">
                          <div className="font-mono font-medium text-slate-900">
                            {ev.id}
                          </div>
                          <div className="font-mono text-[11px] text-slate-500 tabular-nums">
                            {ev.timestampIso}
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          <div className="font-medium text-slate-900">{ev.action}</div>
                          <div className="text-slate-500 truncate max-w-[240px]">
                            {ev.sourceModule} · {ev.resource}
                          </div>
                        </td>
                        <td className="px-3 py-3 font-mono text-[11px] text-slate-700">
                          <div className="truncate max-w-[160px]">{ev.actor}</div>
                          <div className="text-slate-400">IP: {ev.sourceIp}</div>
                        </td>
                        <td className="px-3 py-3 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                          {ev.controlRef}
                        </td>
                        <td className={`px-4 py-3 text-right whitespace-nowrap ${sevColor}`}>
                          {ev.severity}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Selected Compliance Evidence Inspector */}
        <div className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-4 flex flex-col justify-between space-y-4">
          {selectedEvent ? (
            <>
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
                  <div>
                    <div className="flex items-center gap-1.5 text-xs font-medium text-teal-700">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      <span>{selectedEvent.controlRef}</span>
                    </div>
                    <h3 className="mt-1 text-sm font-semibold text-slate-900">
                      {selectedEvent.action}
                    </h3>
                  </div>
                  <span className="font-mono text-xs text-slate-500">
                    {selectedEvent.id}
                  </span>
                </div>

                <div className="space-y-2 text-xs">
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Category</span>
                    <span className="font-medium text-slate-900">
                      {selectedEvent.category}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Source Module</span>
                    <span className="font-medium text-slate-900">
                      {selectedEvent.sourceModule}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Actor / Key</span>
                    <span className="font-mono text-slate-800 truncate max-w-[190px]">
                      {selectedEvent.actor}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Origin IP</span>
                    <span className="font-mono text-slate-800">
                      {selectedEvent.sourceIp}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Integrity Digest</span>
                    <span className="font-mono text-slate-700">
                      {selectedEvent.checksumSha}
                    </span>
                  </div>
                </div>

                <div className="rounded-md bg-slate-50 p-3 text-xs leading-relaxed text-slate-700">
                  {selectedEvent.details}
                </div>

                <pre className="overflow-x-auto rounded-md bg-slate-900 p-3 font-mono text-[11px] leading-relaxed text-slate-100">
                  <code>
                    {JSON.stringify(
                      {
                        id: selectedEvent.id,
                        timestamp: selectedEvent.timestampIso,
                        control: selectedEvent.controlRef,
                        actor: selectedEvent.actor,
                        resource: selectedEvent.resource,
                        checksum: selectedEvent.checksumSha,
                      },
                      null,
                      2
                    )}
                  </code>
                </pre>
              </div>

              <button
                type="button"
                onClick={() => handleCopyEvidence(selectedEvent)}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                {copiedId === selectedEvent.id ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                    Copied Signed Evidence
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy Compliance Record JSON
                  </>
                )}
              </button>
            </>
          ) : (
            <div className="py-12 text-center text-xs text-slate-500">
              Select an event row to inspect its compliance metadata and SHA-256 digest.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
