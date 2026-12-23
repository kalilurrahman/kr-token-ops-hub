import React, { useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Download,
  Pause,
  Play,
  Radio,
  RefreshCw,
  Server,
  Zap,
} from "lucide-react";
import { formatCurrency } from "../utils/costCalculator";
import { ObservabilityProviderName, useGlobalTelemetry } from "./GlobalTelemetryProvider";

const RuntimeExceptionProbe: React.FC<{ shouldThrow: boolean }> = ({ shouldThrow }) => {
  if (shouldThrow) {
    throw new Error("Simulated UI render exception triggered from Observability diagnostics");
  }
  return null;
};

interface LiveTelemetryStreamProps {
  companyName: string;
}

interface LiveTraceEvent {
  id: string;
  timestamp: string;
  provider: string;
  model: string;
  feature: string;
  latencyMs: number;
  tokens: string;
  costUsd: number;
  status:
    | "200 OK (Cached)"
    | "200 OK (Routed)"
    | "200 OK (Frontier)"
    | "429 Rate Limited"
    | "200 OK (Batch)";
}

export const LiveTelemetryStream: React.FC<LiveTelemetryStreamProps> = ({ companyName }) => {
  const {
    provider: globalProvider,
    setProvider: setGlobalProvider,
    endpointUrl,
    events: globalTelemetryEvents,
    exceptionCount,
    bottleneckCount,
    reportBottleneck,
    clearEvents,
  } = useGlobalTelemetry();
  const [triggerCrash, setTriggerCrash] = useState(false);
  const [isStreaming, setIsStreaming] = useState(true);
  const [events, setEvents] = useState<LiveTraceEvent[]>([
    {
      id: "trace-1094",
      timestamp: "Just now",
      provider: "Google",
      model: "Gemini 2.5 Flash",
      feature: "Inbound Ticket Triage",
      latencyMs: 142,
      tokens: "1,420 in / 110 out",
      costUsd: 0.00028,
      status: "200 OK (Routed)",
    },
    {
      id: "trace-1093",
      timestamp: "1s ago",
      provider: "Redis Cache",
      model: "Semantic Vector (0.96)",
      feature: "Helpdesk Draft Copilot",
      latencyMs: 28,
      tokens: "3,200 (Cached)",
      costUsd: 0.0,
      status: "200 OK (Cached)",
    },
    {
      id: "trace-1092",
      timestamp: "3s ago",
      provider: "Anthropic",
      model: "Claude 3.7 Sonnet",
      feature: "Billing Dispute Agent",
      latencyMs: 910,
      tokens: "6,400 in / 820 out",
      costUsd: 0.0315,
      status: "200 OK (Frontier)",
    },
    {
      id: "trace-1091",
      timestamp: "5s ago",
      provider: "OpenAI",
      model: "GPT-4o Mini",
      feature: "Account Health Digest",
      latencyMs: 310,
      tokens: "4,100 in / 450 out",
      costUsd: 0.00088,
      status: "200 OK (Routed)",
    },
  ]);

  const [connectedExporter, setConnectedExporter] = useState<
    "Datadog" | "OpenTelemetry OTLP" | "New Relic" | "CloudWatch"
  >("OpenTelemetry OTLP");
  const [exportStatus, setExportStatus] = useState<"Connected & Streaming" | "Syncing">(
    "Connected & Streaming",
  );

  useEffect(() => {
    if (!isStreaming) return;
    const interval = setInterval(() => {
      const providers = ["OpenAI", "Anthropic", "Google", "Groq", "Redis Cache"];
      const models = [
        "GPT-4o Mini",
        "Claude 3.5 Haiku",
        "Gemini 2.5 Flash",
        "Llama 3.3 70B",
        "Exact Vector Cache",
      ];
      const features = [
        "Inbound Ticket Triage",
        "Helpdesk Draft Copilot",
        "Account Health Digest",
        "Billing Dispute Agent",
      ];
      const statuses: LiveTraceEvent["status"][] = [
        "200 OK (Routed)",
        "200 OK (Cached)",
        "200 OK (Frontier)",
        "200 OK (Batch)",
      ];

      const p = providers[Math.floor(Math.random() * providers.length)];
      const m = models[Math.floor(Math.random() * models.length)];
      const f = features[Math.floor(Math.random() * features.length)];
      const s = statuses[Math.floor(Math.random() * statuses.length)];
      const cost = p === "Redis Cache" ? 0.0 : Number((Math.random() * 0.008 + 0.0002).toFixed(5));
      const lat =
        p === "Redis Cache"
          ? Math.floor(Math.random() * 25 + 15)
          : Math.floor(Math.random() * 700 + 180);

      const newEvt: LiveTraceEvent = {
        id: `trace-${Math.floor(Math.random() * 8999 + 1000)}`,
        timestamp: "Just now",
        provider: p,
        model: m,
        feature: f,
        latencyMs: lat,
        tokens:
          p === "Redis Cache"
            ? "2,400 (Cached)"
            : `${Math.floor(Math.random() * 3000 + 800)} in / ${Math.floor(Math.random() * 300 + 80)} out`,
        costUsd: cost,
        status: s,
      };

      setEvents((prev) => [newEvt, ...prev.slice(0, 11)]);
    }, 2800);

    return () => clearInterval(interval);
  }, [isStreaming]);

  const handleExportTracesCsv = () => {
    const headers = [
      "Trace ID",
      "Timestamp",
      "Provider",
      "Model",
      "Feature",
      "Latency (ms)",
      "Tokens",
      "Cost (USD)",
      "Status",
    ];
    const rows = events.map((e) => [
      e.id,
      `"${e.timestamp}"`,
      `"${e.provider}"`,
      `"${e.model}"`,
      `"${e.feature}"`,
      e.latencyMs,
      `"${e.tokens}"`,
      e.costUsd.toFixed(5),
      `"${e.status}"`,
    ]);
    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", "tokenops_live_telemetry_stream.csv");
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
            Enterprise Observability <span aria-hidden="true">·</span> Real-Time OTLP Telemetry
            Stream &amp; APM Bridges
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            Live Gateway Tracing &amp; Observability Hub
          </h1>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleExportTracesCsv}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Export Traces (.csv)
          </button>
          <button
            type="button"
            onClick={() => setIsStreaming((v) => !v)}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-medium whitespace-nowrap shrink-0 ${
              isStreaming
                ? "bg-emerald-700 text-white hover:bg-emerald-800"
                : "bg-slate-900 text-white hover:bg-slate-800"
            }`}
          >
            {isStreaming ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {isStreaming ? "Pause Live Stream" : "Resume Live Stream"}
          </button>
        </div>
      </div>

      {/* APM Exporter Integration Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Active APM Exporter</p>
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
              <Radio className="h-3 w-3 animate-pulse" /> Live
            </span>
          </div>
          <select
            aria-label="Select APM exporter"
            value={connectedExporter}
            onChange={(e) => setConnectedExporter(e.target.value as any)}
            className="mt-2 w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-900 focus:border-teal-600 focus:outline-none"
          >
            <option value="OpenTelemetry OTLP">OpenTelemetry OTLP</option>
            <option value="Datadog">Datadog APM Agent</option>
            <option value="New Relic">New Relic Telemetry</option>
            <option value="CloudWatch">AWS CloudWatch Insights</option>
          </select>
          <p className="mt-1.5 text-xs text-slate-500">Streaming spans &amp; token attributes</p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Gateway Proxy Throughput</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            1,420 req/min
          </p>
          <p className="mt-1.5 text-xs text-slate-500">p95 proxy overhead: 6.4 ms</p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Live Cache Hit Rate</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-teal-700 tabular-nums">34.2%</p>
          <p className="mt-1.5 text-xs text-slate-500">Semantic vector + exact prefix</p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Workspace Status</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
            Nominal
          </p>
          <p className="mt-1.5 text-xs text-slate-500">{companyName} gateway active</p>
        </div>
      </div>

      {/* Live OTLP Spans Stream Table */}
      <div className="rounded-lg border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2">
            <Server className="h-4 w-4 text-teal-700" />
            <h2 className="text-base font-semibold text-slate-900">
              Live OTLP Spans &amp; Request Stream ({connectedExporter})
            </h2>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
            <CheckCircle2 className="h-3.5 w-3.5" /> {exportStatus}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                <th className="px-5 py-2.5 font-medium">Trace ID</th>
                <th className="px-3 py-2.5 font-medium">Time</th>
                <th className="px-4 py-2.5 font-medium">Feature</th>
                <th className="px-4 py-2.5 font-medium">Provider &amp; Model</th>
                <th className="px-3 py-2.5 text-right font-medium">Latency</th>
                <th className="px-4 py-2.5 font-medium">Token Footprint</th>
                <th className="px-4 py-2.5 text-right font-medium">Cost</th>
                <th className="px-5 py-2.5 font-medium">Route Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {events.map((e) => {
                const statusColor = e.status.includes("Cached")
                  ? "text-teal-700 bg-teal-50 border border-teal-200"
                  : e.status.includes("Frontier")
                    ? "text-amber-700 bg-amber-50 border border-amber-200"
                    : "text-slate-700 bg-slate-100";

                return (
                  <tr key={e.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3 font-mono font-medium text-slate-900">{e.id}</td>
                    <td className="px-3 py-3 font-mono text-slate-500 tabular-nums">
                      {e.timestamp}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900">{e.feature}</td>
                    <td className="px-4 py-3 text-slate-700">
                      {e.provider} <span aria-hidden="true">·</span> {e.model}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-slate-800 tabular-nums">
                      {e.latencyMs} ms
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-600 tabular-nums">{e.tokens}</td>
                    <td className="px-4 py-3 text-right font-mono font-medium text-slate-900 tabular-nums">
                      {formatCurrency(e.costUsd, 5)}
                    </td>
                    <td className="px-5 py-3">
                      <span
                        className={`inline-block rounded px-2 py-0.5 text-[11px] font-medium ${statusColor}`}
                      >
                        {e.status}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Global Telemetry Wrapper & Error Boundary Diagnostics */}
      <RuntimeExceptionProbe shouldThrow={triggerCrash} />
      <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Global App Telemetry &amp; Error Boundary Monitor
            </h2>
            <p className="text-xs text-slate-500">
              Client-side wrapper monitoring runtime exceptions, promise rejections, and main-thread
              performance bottlenecks
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                reportBottleneck("Simulated main-thread render bottleneck", 186, "diagnostic_probe")
              }
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Zap className="h-3.5 w-3.5 text-amber-600" />
              Simulate Bottleneck (186ms)
            </button>
            <button
              type="button"
              onClick={() => setTriggerCrash(true)}
              className="inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 whitespace-nowrap shrink-0"
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              Test Error Boundary
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                "OpenTelemetry OTLP",
                "Datadog RUM",
                "Sentry",
                "New Relic",
              ] as ObservabilityProviderName[]
            ).map((prov) => (
              <button
                key={prov}
                type="button"
                onClick={() => setGlobalProvider(prov)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  globalProvider === prov
                    ? "bg-slate-900 text-white"
                    : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                {prov}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-4 font-mono text-[11px] text-slate-500 tabular-nums">
            <span>Exceptions: {exceptionCount}</span>
            <span>Bottlenecks: {bottleneckCount}</span>
            <span className="truncate max-w-xs">{endpointUrl}</span>
            {globalTelemetryEvents.length > 0 && (
              <button
                type="button"
                onClick={clearEvents}
                className="font-sans text-xs font-medium text-slate-600 hover:text-slate-900"
              >
                Clear Log
              </button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto rounded-md border border-slate-200">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                <th className="px-4 py-2 font-medium">Event ID</th>
                <th className="px-3 py-2 font-medium">Time</th>
                <th className="px-3 py-2 font-medium">Provider</th>
                <th className="px-3 py-2 font-medium">Category</th>
                <th className="px-4 py-2 font-medium">Diagnostic Message</th>
                <th className="px-4 py-2 text-right font-medium">Duration</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {globalTelemetryEvents.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                    Telemetry log cleared. Navigate between modules or simulate a bottleneck to
                    capture new spans.
                  </td>
                </tr>
              ) : (
                globalTelemetryEvents.slice(0, 8).map((ev) => (
                  <tr key={ev.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-mono text-slate-900">{ev.id}</td>
                    <td className="px-3 py-2.5 font-mono text-slate-500 tabular-nums">
                      {ev.timestamp}
                    </td>
                    <td className="px-3 py-2.5 text-slate-700">{ev.provider}</td>
                    <td
                      className={`px-3 py-2.5 font-medium capitalize ${
                        ev.category === "exception"
                          ? "text-red-700"
                          : ev.category === "bottleneck"
                            ? "text-amber-700"
                            : "text-slate-600"
                      }`}
                    >
                      {ev.category}
                    </td>
                    <td className="px-4 py-2.5 text-slate-800">{ev.message}</td>
                    <td className="px-4 py-2.5 text-right font-mono text-slate-600 tabular-nums">
                      {ev.durationMs !== undefined ? `${ev.durationMs}ms` : "—"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
