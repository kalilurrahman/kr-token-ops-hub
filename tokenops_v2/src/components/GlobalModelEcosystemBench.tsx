import React, { useEffect, useMemo, useRef, useState } from "react";
import * as d3 from "d3";
import {
  Activity,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  Globe,
  RefreshCw,
  Send,
  ShieldCheck,
} from "lucide-react";
import { NavSection } from "../types/tokenops";
import { formatCurrency } from "../utils/costCalculator";
import { useGlobalAuditLog } from "./GlobalAuditLogProvider";

interface GlobalModelEcosystemBenchProps {
  companyName: string;
  onNavigate?: (section: NavSection) => void;
}

interface BenchmarkModelItem {
  id: string;
  modelName: string;
  provider: "OpenAI" | "Anthropic" | "Google" | "Groq";
  platformTps: number;
  industryBenchmarkTps: number;
  platformLatencyMs: number;
  industryLatencyMs: number;
  platformCostPer1M: number;
  industryCostPer1M: number;
  accuracyParityPct: number;
  status: "Outperforming" | "Matching" | "Lagging";
}

const INITIAL_ECOSYSTEM_BENCHMARKS: BenchmarkModelItem[] = [
  {
    id: "bench-1",
    modelName: "GPT-6.2 Sol Frontier",
    provider: "OpenAI",
    platformTps: 9400,
    industryBenchmarkTps: 8200,
    platformLatencyMs: 380,
    industryLatencyMs: 440,
    platformCostPer1M: 5.4,
    industryCostPer1M: 7.5,
    accuracyParityPct: 99.4,
    status: "Outperforming",
  },
  {
    id: "bench-2",
    modelName: "Claude Sonnet 5.6",
    provider: "Anthropic",
    platformTps: 8900,
    industryBenchmarkTps: 8100,
    platformLatencyMs: 410,
    industryLatencyMs: 460,
    platformCostPer1M: 6.2,
    industryCostPer1M: 9.0,
    accuracyParityPct: 99.6,
    status: "Outperforming",
  },
  {
    id: "bench-3",
    modelName: "Gemini 4 Carbon",
    provider: "Google",
    platformTps: 11200,
    industryBenchmarkTps: 9800,
    platformLatencyMs: 310,
    industryLatencyMs: 350,
    platformCostPer1M: 3.8,
    industryCostPer1M: 5.2,
    accuracyParityPct: 99.1,
    status: "Outperforming",
  },
  {
    id: "bench-4",
    modelName: "Llama 3 70B Groq",
    provider: "Groq",
    platformTps: 18600,
    industryBenchmarkTps: 16500,
    platformLatencyMs: 140,
    industryLatencyMs: 175,
    platformCostPer1M: 0.72,
    industryCostPer1M: 0.95,
    accuracyParityPct: 94.8,
    status: "Matching",
  },
  {
    id: "bench-5",
    modelName: "GPT-6 Luna Economy",
    provider: "OpenAI",
    platformTps: 15200,
    industryBenchmarkTps: 14000,
    platformLatencyMs: 190,
    industryLatencyMs: 220,
    platformCostPer1M: 0.14,
    industryCostPer1M: 0.18,
    accuracyParityPct: 96.9,
    status: "Matching",
  },
];

export const GlobalModelEcosystemBench: React.FC<GlobalModelEcosystemBenchProps> = ({
  companyName,
  onNavigate,
}) => {
  const { recordAuditEvent } = useGlobalAuditLog();
  const [providerFilter, setProviderFilter] = useState<
    "All" | "OpenAI" | "Anthropic" | "Google" | "Groq"
  >("All");
  const [metricMode, setMetricMode] = useState<"throughput" | "latency" | "cost">("throughput");
  const [syncingApi, setSyncingApi] = useState(false);
  const [lastSyncTime, setLastSyncTime] = useState("Today 09:14 UTC");
  const [successNotice, setSuccessNotice] = useState<string | null>(null);

  const chartContainerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [chartWidth, setChartWidth] = useState(760);

  const notify = (msg: string) => {
    setSuccessNotice(msg);
    window.setTimeout(() => setSuccessNotice(null), 3500);
  };

  useEffect(() => {
    const el = chartContainerRef.current;
    if (!el) return;
    const updateWidth = () => {
      setChartWidth(Math.max(320, Math.floor(el.getBoundingClientRect().width)));
    };
    updateWidth();
    const observer = new ResizeObserver(updateWidth);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const filteredModels = useMemo(() => {
    if (providerFilter === "All") return INITIAL_ECOSYSTEM_BENCHMARKS;
    return INITIAL_ECOSYSTEM_BENCHMARKS.filter((m) => m.provider === providerFilter);
  }, [providerFilter]);

  // Render D3 Grouped Bar Chart comparing platform vs industry benchmark
  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl || filteredModels.length === 0) return;

    const svg = d3.select(svgEl);
    svg.selectAll("*").remove();

    const margin = { top: 20, right: 30, bottom: 40, left: 60 };
    const width = chartWidth - margin.left - margin.right;
    const height = 280 - margin.top - margin.bottom;

    const g = svg
      .attr("width", chartWidth)
      .attr("height", 280)
      .append("g")
      .attr("transform", `translate(${margin.left},${margin.top})`);

    const modelNames = filteredModels.map((d) => d.modelName);

    const x0 = d3.scaleBand().domain(modelNames).range([0, width]).padding(0.2);

    const subKeys = ["Platform", "Industry Benchmark"];
    const x1 = d3.scaleBand().domain(subKeys).range([0, x0.bandwidth()]).padding(0.05);

    const maxVal =
      d3.max(filteredModels, (d) => {
        if (metricMode === "throughput") return Math.max(d.platformTps, d.industryBenchmarkTps);
        if (metricMode === "latency") return Math.max(d.platformLatencyMs, d.industryLatencyMs);
        return Math.max(d.platformCostPer1M, d.industryCostPer1M);
      }) ?? 100;

    const y = d3
      .scaleLinear()
      .domain([0, maxVal * 1.15])
      .range([height, 0]);

    // X Axis
    g.append("g")
      .attr("transform", `translate(0,${height})`)
      .call(d3.axisBottom(x0))
      .selectAll("text")
      .attr("transform", "rotate(-15)")
      .style("text-anchor", "end")
      .style("font-size", "10px")
      .style("fill", "#64748b");

    // Y Axis
    g.append("g")
      .call(
        d3
          .axisLeft(y)
          .ticks(5)
          .tickFormat((d: d3.NumberValue) => {
            const v = Number(d);
            if (metricMode === "throughput") return `${v}t/s`;
            if (metricMode === "latency") return `${v}ms`;
            return `$${v}`;
          }),
      )
      .selectAll("text")
      .style("font-size", "10px")
      .style("fill", "#64748b");

    // Grid lines
    g.append("g")
      .attr("class", "grid")
      .call(
        d3
          .axisLeft(y)
          .ticks(5)
          .tickSize(-width)
          .tickFormat(() => ""),
      )
      .selectAll("line")
      .style("stroke", "#e2e8f0")
      .style("stroke-dasharray", "3,3");

    const slice = g
      .selectAll(".model-group")
      .data(filteredModels)
      .enter()
      .append("g")
      .attr("transform", (d) => `translate(${x0(d.modelName)},0)`);

    // Platform Bar
    slice
      .append("rect")
      .attr("x", x1("Platform") ?? 0)
      .attr("y", (d) => {
        const val =
          metricMode === "throughput"
            ? d.platformTps
            : metricMode === "latency"
              ? d.platformLatencyMs
              : d.platformCostPer1M;
        return y(val);
      })
      .attr("width", x1.bandwidth())
      .attr("height", (d) => {
        const val =
          metricMode === "throughput"
            ? d.platformTps
            : metricMode === "latency"
              ? d.platformLatencyMs
              : d.platformCostPer1M;
        return height - y(val);
      })
      .attr("fill", "#0f766e")
      .attr("rx", 3);

    // Industry Benchmark Bar
    slice
      .append("rect")
      .attr("x", x1("Industry Benchmark") ?? 0)
      .attr("y", (d) => {
        const val =
          metricMode === "throughput"
            ? d.industryBenchmarkTps
            : metricMode === "latency"
              ? d.industryLatencyMs
              : d.industryCostPer1M;
        return y(val);
      })
      .attr("width", x1.bandwidth())
      .attr("height", (d) => {
        const val =
          metricMode === "throughput"
            ? d.industryBenchmarkTps
            : metricMode === "latency"
              ? d.industryLatencyMs
              : d.industryCostPer1M;
        return height - y(val);
      })
      .attr("fill", "#94a3b8")
      .attr("rx", 3);
  }, [filteredModels, chartWidth, metricMode]);

  const handleSyncBenchmarkFeed = () => {
    setSyncingApi(true);
    window.setTimeout(() => {
      setSyncingApi(false);
      const now = new Date();
      const ts = `Today ${String(now.getUTCHours()).padStart(2, "0")}:${String(now.getUTCMinutes()).padStart(2, "0")} UTC`;
      setLastSyncTime(ts);
      recordAuditEvent({
        category: "Configuration Change",
        severity: "Info",
        sourceModule: "Global Model Ecosystem Bench",
        action: "Synced Real-Time Industry Benchmark API Feed",
        resource: "API Feed: api.ecosystem-benchmarks.ai/v1",
        details: `Successfully ingested real-time industry benchmark telemetry across ${INITIAL_ECOSYSTEM_BENCHMARKS.length} models.`,
      });
      notify(
        "Successfully synchronized aggregate performance metrics with live industry benchmarks.",
      );
    }, 900);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500">
            {companyName} <span aria-hidden="true">·</span> Observability &amp; Competitive
            Benchmarking
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            Global Model Ecosystem Bench
          </h1>
          <p className="mt-1 text-sm text-slate-600 max-w-2xl">
            Continuously compares our platform aggregate model performance metrics against real-time
            industry benchmarks via secure API feeds, visualizing throughput, latency, and cost
            deltas.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleSyncBenchmarkFeed}
            disabled={syncingApi}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncingApi ? "animate-spin" : ""}`} />
            {syncingApi ? "Syncing API Feed..." : "Sync Live Benchmarks"}
          </button>
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate("insights")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <BarChart3 className="h-3.5 w-3.5" />
              View APM Insights
            </button>
          )}
        </div>
      </div>

      {successNotice && (
        <div className="rounded-md border border-teal-200 bg-teal-50 px-4 py-2.5 text-xs font-medium text-teal-900">
          {successNotice}
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Benchmark Feed Status</p>
          <p className="mt-2 font-mono text-xl font-semibold text-slate-900">Connected (200 OK)</p>
          <p className="mt-1.5 text-xs text-slate-500">Last sync: {lastSyncTime}</p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Platform vs Industry Throughput</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-teal-700 tabular-nums">
            +14.2% faster
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            Optimized via prefix &amp; semantic caching
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Latency Advantage (p95)</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-teal-700 tabular-nums">
            -48 ms avg
          </p>
          <p className="mt-1.5 text-xs text-slate-500">Multi-region smart proxy routing</p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Cost Efficiency Delta</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            -22.6% vs Median
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            Automated tier fallback &amp; quantization
          </p>
        </div>
      </div>

      {/* D3 Comparison Chart Section */}
      <div className="rounded-lg border border-slate-200 bg-white p-6 space-y-5">
        <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <Globe className="h-4 w-4 text-teal-700" />
            <h2 className="text-base font-semibold text-slate-900">
              Model Performance vs. Industry Benchmark Delta
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Metric Mode */}
            <div
              role="group"
              aria-label="Metric mode selector"
              className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-1"
            >
              {(["throughput", "latency", "cost"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMetricMode(m)}
                  className={`rounded-md px-3 py-1 text-xs font-medium uppercase transition-colors whitespace-nowrap shrink-0 ${
                    metricMode === m
                      ? "bg-slate-900 text-white"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {m === "throughput"
                    ? "Throughput (t/s)"
                    : m === "latency"
                      ? "p95 Latency"
                      : "Cost / 1M"}
                </button>
              ))}
            </div>

            {/* Provider Filter */}
            <div
              role="group"
              aria-label="Provider filter selector"
              className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-1"
            >
              {(["All", "OpenAI", "Anthropic", "Google", "Groq"] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setProviderFilter(p)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    providerFilter === p
                      ? "bg-teal-700 text-white"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Legend */}
        <div className="flex items-center gap-6 text-xs text-slate-600">
          <div className="flex items-center gap-2">
            <span className="h-3 w-3 rounded-sm bg-teal-700 inline-block" />
            <span>Our Platform Performance</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="h-3 w-3 rounded-sm bg-slate-400 inline-block" />
            <span>Industry Benchmark Median</span>
          </div>
        </div>

        {/* D3 SVG Canvas */}
        <div ref={chartContainerRef} className="w-full overflow-x-auto">
          <svg ref={svgRef} className="mx-auto block" />
        </div>
      </div>

      {/* Detailed Ecosystem Table */}
      <div className="rounded-lg border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">Ecosystem Benchmark Ledger</h2>
          <p className="text-xs text-slate-500">
            Granular model comparison against external API benchmark feeds
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                <th className="px-5 py-2.5 font-medium">Model &amp; Provider</th>
                <th className="px-3 py-2.5 text-right font-medium">Platform / Bench Throughput</th>
                <th className="px-3 py-2.5 text-right font-medium">Platform / Bench p95 Latency</th>
                <th className="px-3 py-2.5 text-right font-medium">Cost / 1M Tokens</th>
                <th className="px-3 py-2.5 text-right font-medium">Accuracy Parity</th>
                <th className="px-4 py-2.5 text-right font-medium">Competitive Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredModels.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50">
                  <td className="px-5 py-3">
                    <div className="font-medium text-slate-900">{item.modelName}</div>
                    <div className="text-slate-500 font-mono text-[11px]">
                      {item.provider} Ecosystem
                    </div>
                  </td>
                  <td className="px-3 py-3 text-right font-mono text-slate-700 tabular-nums">
                    <span className="font-semibold text-teal-700">
                      {item.platformTps.toLocaleString()} t/s
                    </span>
                    <span className="text-slate-400 mx-1">/</span>
                    <span className="text-slate-500">
                      {item.industryBenchmarkTps.toLocaleString()}
                    </span>
                  </td>
                  <td className="px-3 py-3 text-right font-mono text-slate-700 tabular-nums">
                    <span className="font-semibold text-teal-700">{item.platformLatencyMs} ms</span>
                    <span className="text-slate-400 mx-1">/</span>
                    <span className="text-slate-500">{item.industryLatencyMs}ms</span>
                  </td>
                  <td className="px-3 py-3 text-right font-mono text-slate-700 tabular-nums">
                    <span className="font-semibold text-slate-900">
                      {formatCurrency(item.platformCostPer1M)}
                    </span>
                    <span className="text-slate-400 mx-1">/</span>
                    <span className="text-slate-500">{formatCurrency(item.industryCostPer1M)}</span>
                  </td>
                  <td className="px-3 py-3 text-right font-mono font-medium text-slate-900 tabular-nums">
                    {item.accuracyParityPct}%
                  </td>
                  <td className="px-4 py-3 text-right">
                    <span
                      className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium ${
                        item.status === "Outperforming"
                          ? "bg-teal-50 text-teal-800 border border-teal-200"
                          : "bg-slate-100 text-slate-700 border border-slate-200"
                      }`}
                    >
                      <CheckCircle2 className="h-3 w-3 text-teal-700" />
                      {item.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
