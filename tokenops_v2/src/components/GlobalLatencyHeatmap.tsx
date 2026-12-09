import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Pause,
  Play,
  RotateCcw,
  Zap,
} from 'lucide-react';
import { NavSection } from '../types/tokenops';
import { useGlobalAuditLog } from './GlobalAuditLogProvider';

interface GlobalLatencyHeatmapProps {
  companyName: string;
  onNavigate: (section: NavSection) => void;
}

type PercentileKey = 'p50' | 'p95' | 'p99';
type CongestionDrill = 'none' | 'eu_transit' | 'apac_throttling';

interface RegionNode {
  id: string;
  label: string;
  shortLabel: string;
}

interface EndpointNode {
  id: string;
  label: string;
  shortLabel: string;
  provider: string;
  baseInferenceMs: number;
}

interface HeatmapCell {
  origin: RegionNode;
  endpoint: EndpointNode;
  networkHopMs: number;
  inferenceMs: number;
  p50Ms: number;
  p95Ms: number;
  p99Ms: number;
  activeLatencyMs: number;
  errorRatePct: number;
  rerouted: boolean;
}

const ORIGIN_REGIONS: RegionNode[] = [
  { id: 'us-east', label: 'US-East (Virginia)', shortLabel: 'US-East' },
  { id: 'us-west', label: 'US-West (Oregon)', shortLabel: 'US-West' },
  { id: 'eu-central', label: 'EU-Central (Frankfurt)', shortLabel: 'EU-Central' },
  { id: 'eu-west', label: 'EU-West (London)', shortLabel: 'EU-West' },
  { id: 'ap-south', label: 'AP-Southeast (Singapore)', shortLabel: 'AP-SG' },
  { id: 'ap-east', label: 'AP-Northeast (Tokyo)', shortLabel: 'AP-Tokyo' },
];

const INFERENCE_ENDPOINTS: EndpointNode[] = [
  {
    id: 'openai-east',
    label: 'OpenAI (US-East)',
    shortLabel: 'OpenAI US-E',
    provider: 'OpenAI',
    baseInferenceMs: 260,
  },
  {
    id: 'anthropic-west',
    label: 'Anthropic (US-West)',
    shortLabel: 'Claude US-W',
    provider: 'Anthropic',
    baseInferenceMs: 310,
  },
  {
    id: 'vertex-eu',
    label: 'Vertex Gemini (EU-West4)',
    shortLabel: 'Vertex EU',
    provider: 'Google',
    baseInferenceMs: 205,
  },
  {
    id: 'vertex-us',
    label: 'Vertex Gemini (US-Central)',
    shortLabel: 'Vertex US',
    provider: 'Google',
    baseInferenceMs: 195,
  },
  {
    id: 'groq-east',
    label: 'Groq LPU (US-East)',
    shortLabel: 'Groq US-E',
    provider: 'Groq',
    baseInferenceMs: 115,
  },
  {
    id: 'bedrock-ap',
    label: 'Bedrock Claude (AP-NE1)',
    shortLabel: 'Bedrock Tokyo',
    provider: 'AWS Bedrock',
    baseInferenceMs: 295,
  },
];

// Deterministic base cross-region RTT matrix (ms) [originIndex][endpointIndex]
const BASE_RTT_MATRIX: number[][] = [
  [18, 76, 94, 42, 16, 178], // US-East
  [74, 21, 152, 54, 72, 118], // US-West
  [98, 156, 19, 128, 96, 238], // EU-Central
  [84, 144, 15, 114, 82, 224], // EU-West
  [218, 168, 164, 198, 214, 74], // AP-Southeast
  [172, 114, 226, 148, 170, 14], // AP-Northeast
];

export const GlobalLatencyHeatmap: React.FC<GlobalLatencyHeatmapProps> = ({
  companyName,
  onNavigate,
}) => {
  const { recordAuditEvent } = useGlobalAuditLog();

  const [percentile, setPercentile] = useState<PercentileKey>('p95');
  const [slaCeilingMs, setSlaCeilingMs] = useState<number>(520);
  const [congestionDrill, setCongestionDrill] = useState<CongestionDrill>('none');
  const [isStreaming, setIsStreaming] = useState<boolean>(true);
  const [tick, setTick] = useState<number>(0);
  const [reroutedKeys, setReroutedKeys] = useState<Record<string, boolean>>({});
  const [hoveredCell, setHoveredCell] = useState<HeatmapCell | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [containerWidth, setContainerWidth] = useState<number>(820);

  // Real-time pulse for live observability jitter
  useEffect(() => {
    if (!isStreaming) return;
    const timer = window.setInterval(() => {
      setTick((t) => t + 1);
    }, 2400);
    return () => window.clearInterval(timer);
  }, [isStreaming]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      setContainerWidth(Math.max(460, Math.floor(el.getBoundingClientRect().width)));
    };
    update();
    const obs = new ResizeObserver(update);
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const cells = useMemo<HeatmapCell[]>(() => {
    const list: HeatmapCell[] = [];

    ORIGIN_REGIONS.forEach((origin, rIdx) => {
      INFERENCE_ENDPOINTS.forEach((endpoint, cIdx) => {
        const key = `${origin.id}__${endpoint.id}`;
        const rerouted = Boolean(reroutedKeys[key]);

        let networkHopMs = BASE_RTT_MATRIX[rIdx][cIdx];
        let inferenceMs = endpoint.baseInferenceMs;

        // Live micro-jitter
        const wave = 1 + 0.06 * Math.sin(tick * 0.8 + rIdx * 1.4 + cIdx * 0.9);
        networkHopMs = Math.round(networkHopMs * wave);
        inferenceMs = Math.round(
          inferenceMs * (1 + 0.05 * Math.cos(tick * 0.6 + cIdx * 1.3))
        );

        // Simulated infrastructure congestion drills
        if (
          congestionDrill === 'eu_transit' &&
          (origin.id === 'eu-central' || origin.id === 'eu-west') &&
          endpoint.id !== 'vertex-eu'
        ) {
          networkHopMs += 265;
        }
        if (
          congestionDrill === 'apac_throttling' &&
          (origin.id === 'ap-south' || origin.id === 'ap-east') &&
          (endpoint.id === 'openai-east' || endpoint.id === 'anthropic-west')
        ) {
          inferenceMs += 310;
        }

        // If user clicked "Reroute to Nearest Edge", pin local regional proxy hop
        if (rerouted) {
          networkHopMs = Math.min(networkHopMs, 26);
          inferenceMs = Math.min(inferenceMs, 220);
        }

        const p50Ms = networkHopMs + inferenceMs;
        const p95Ms = Math.round(p50Ms * 1.28 + (networkHopMs > 150 ? 55 : 14));
        const p99Ms = Math.round(p50Ms * 1.54 + (networkHopMs > 150 ? 110 : 32));

        const activeLatencyMs =
          percentile === 'p50' ? p50Ms : percentile === 'p95' ? p95Ms : p99Ms;
        const errorRatePct =
          activeLatencyMs > slaCeilingMs * 1.2
            ? Number((0.45 + (activeLatencyMs - slaCeilingMs) / 900).toFixed(2))
            : 0.02;

        list.push({
          origin,
          endpoint,
          networkHopMs,
          inferenceMs,
          p50Ms,
          p95Ms,
          p99Ms,
          activeLatencyMs,
          errorRatePct,
          rerouted,
        });
      });
    });

    return list;
  }, [percentile, tick, congestionDrill, reroutedKeys, slaCeilingMs]);

  const kpis = useMemo(() => {
    const avgMs = Math.round(
      cells.reduce((s, c) => s + c.activeLatencyMs, 0) / Math.max(1, cells.length)
    );
    const sorted = [...cells].sort((a, b) => a.activeLatencyMs - b.activeLatencyMs);
    const fastest = sorted[0];
    const slowest = sorted[sorted.length - 1];
    const breaches = cells.filter((c) => c.activeLatencyMs > slaCeilingMs);

    return {
      avgMs,
      fastest,
      slowest,
      breachCount: breaches.length,
      topBottlenecks: [...breaches]
        .sort((a, b) => b.activeLatencyMs - a.activeLatencyMs)
        .slice(0, 5),
    };
  }, [cells, slaCeilingMs]);

  // D3 Heatmap Renderer
  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl || cells.length === 0) return;

    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();

    const margin = { top: 44, right: 24, bottom: 28, left: 158 };
    const height = 370;
    const innerWidth = Math.max(260, containerWidth - margin.left - margin.right);
    const innerHeight = height - margin.top - margin.bottom;

    svg
      .attr('width', containerWidth)
      .attr('height', height)
      .attr('viewBox', `0 0 ${containerWidth} ${height}`);

    const g = svg
      .append('g')
      .attr('transform', `translate(${margin.left},${margin.top})`);

    const x = d3
      .scaleBand()
      .domain(INFERENCE_ENDPOINTS.map((e) => e.shortLabel))
      .range([0, innerWidth])
      .padding(0.08);

    const y = d3
      .scaleBand()
      .domain(ORIGIN_REGIONS.map((o) => o.label))
      .range([0, innerHeight])
      .padding(0.08);

    // Clinical latency color scale relative to SLA ceiling
    const colorScale = d3
      .scaleLinear<string>()
      .domain([160, slaCeilingMs * 0.72, slaCeilingMs, slaCeilingMs * 1.45])
      .range(['#ecfdf5', '#99f6e4', '#fef3c7', '#fecaca'])
      .clamp(true);

    // Top X Axis (Inference Endpoints)
    g.append('g')
      .call(d3.axisTop(x).tickSize(0))
      .call((sel) => sel.select('.domain').remove())
      .call((sel) =>
        sel
          .selectAll('text')
          .attr('dy', '-0.6em')
          .attr('fill', '#334155')
          .attr('font-size', '11px')
          .attr('font-weight', '600')
          .attr('font-family', 'DM Sans, sans-serif')
      );

    // Left Y Axis (Edge Client Regions)
    g.append('g')
      .call(d3.axisLeft(y).tickSize(0))
      .call((sel) => sel.select('.domain').remove())
      .call((sel) =>
        sel
          .selectAll('text')
          .attr('dx', '-0.5em')
          .attr('fill', '#334155')
          .attr('font-size', '11px')
          .attr('font-weight', '500')
          .attr('font-family', 'DM Sans, sans-serif')
      );

    // Draw cells
    const cellGroups = g
      .selectAll('g.heat-cell')
      .data(cells)
      .join('g')
      .attr('class', 'heat-cell')
      .attr(
        'transform',
        (d) =>
          `translate(${x(d.endpoint.shortLabel) ?? 0},${y(d.origin.label) ?? 0})`
      )
      .style('cursor', 'pointer')
      .on('mouseenter', (_event, d) => setHoveredCell(d))
      .on('mouseleave', () => setHoveredCell(null));

    cellGroups
      .append('rect')
      .attr('width', x.bandwidth())
      .attr('height', y.bandwidth())
      .attr('rx', 5)
      .attr('fill', (d) => colorScale(d.activeLatencyMs))
      .attr('stroke', (d) =>
        d.activeLatencyMs > slaCeilingMs
          ? '#ef4444'
          : d.rerouted
          ? '#0f766e'
          : '#e2e8f0'
      )
      .attr('stroke-width', (d) =>
        d.activeLatencyMs > slaCeilingMs || d.rerouted ? 1.5 : 1
      );

    cellGroups
      .append('text')
      .attr('x', x.bandwidth() / 2)
      .attr('y', y.bandwidth() / 2 + 4)
      .attr('text-anchor', 'middle')
      .attr('font-family', 'JetBrains Mono, monospace')
      .attr('font-size', '11px')
      .attr('font-weight', '600')
      .attr('fill', (d) =>
        d.activeLatencyMs > slaCeilingMs ? '#991b1b' : '#0f172a'
      )
      .text((d) => `${d.activeLatencyMs}ms`);
  }, [cells, containerWidth, slaCeilingMs]);

  const handleRerouteCorridor = (cell: HeatmapCell) => {
    const key = `${cell.origin.id}__${cell.endpoint.id}`;
    setReroutedKeys((prev) => ({ ...prev, [key]: true }));
    recordAuditEvent({
      category: 'Configuration Change',
      severity: 'Info',
      sourceModule: 'Global Latency Heatmap',
      action: 'Pinned Edge Regional Failover',
      resource: `${cell.origin.shortLabel} → ${cell.endpoint.shortLabel}`,
      details: `Rerouted corridor from ${cell.activeLatencyMs}ms onto nearest local regional proxy (<250ms target).`,
    });
  };

  const handleReset = () => {
    setCongestionDrill('none');
    setReroutedKeys({});
    setSlaCeilingMs(520);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500">
            {companyName} <span aria-hidden="true">·</span> Multi-Region Edge &amp; Inference Network Telemetry
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            Global Latency Heatmap
          </h1>
          <p className="mt-1 text-sm text-slate-600 max-w-2xl">
            D3 cross-region response matrix mapping client edge PoPs against global inference clusters to isolate network transit bottlenecks and pin faster regional failovers.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setIsStreaming((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium whitespace-nowrap shrink-0 ${
              isStreaming
                ? 'bg-teal-700 text-white hover:bg-teal-800'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {isStreaming ? (
              <>
                <Pause className="h-3.5 w-3.5" />
                Live Probes: On
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" />
                Resume Probes
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Topology
          </button>
        </div>
      </div>

      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">
            Global Mean ({percentile.toUpperCase()})
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {kpis.avgMs} ms
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            Across 36 cross-region corridors
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Fastest Corridor</p>
          <p className="mt-2 text-base font-semibold text-teal-700 truncate">
            {kpis.fastest?.origin.shortLabel} → {kpis.fastest?.endpoint.shortLabel}
          </p>
          <p className="mt-1.5 font-mono text-xs text-slate-600 tabular-nums">
            {kpis.fastest?.activeLatencyMs} ms ({kpis.fastest?.networkHopMs}ms hop)
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Worst Bottleneck</p>
          <p className="mt-2 text-base font-semibold text-slate-900 truncate">
            {kpis.slowest?.origin.shortLabel} → {kpis.slowest?.endpoint.shortLabel}
          </p>
          <p
            className={`mt-1.5 font-mono text-xs tabular-nums ${
              (kpis.slowest?.activeLatencyMs ?? 0) > slaCeilingMs
                ? 'font-semibold text-red-700'
                : 'text-slate-600'
            }`}
          >
            {kpis.slowest?.activeLatencyMs} ms (hop {kpis.slowest?.networkHopMs}ms)
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Corridors Breaching SLA</p>
          <p
            className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${
              kpis.breachCount > 0 ? 'text-red-700' : 'text-emerald-700'
            }`}
          >
            {kpis.breachCount}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            Threshold: &gt; {slaCeilingMs} ms {percentile.toUpperCase()}
          </p>
        </div>
      </div>

      {/* D3 Heatmap Canvas + Controls */}
      <div className="rounded-lg border border-slate-200 bg-white p-6 space-y-5">
        <div className="flex flex-col gap-4 border-b border-slate-100 pb-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <div
              role="group"
              aria-label="Latency percentile"
              className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-1"
            >
              {(['p50', 'p95', 'p99'] as PercentileKey[]).map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => setPercentile(pct)}
                  className={`rounded-md px-3 py-1 text-xs font-medium uppercase whitespace-nowrap shrink-0 ${
                    percentile === pct
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {pct}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-3 text-xs">
              <label htmlFor="sla-ceiling" className="font-medium text-slate-600 whitespace-nowrap">
                SLA Ceiling:
              </label>
              <input
                id="sla-ceiling"
                type="range"
                min={300}
                max={900}
                step={20}
                value={slaCeilingMs}
                onChange={(e) => setSlaCeilingMs(Number(e.target.value))}
                className="w-28 accent-teal-700 cursor-pointer"
              />
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                {slaCeilingMs}ms
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                setCongestionDrill((prev) =>
                  prev === 'eu_transit' ? 'none' : 'eu_transit'
                )
              }
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                congestionDrill === 'eu_transit'
                  ? 'bg-red-700 text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Zap className="h-3.5 w-3.5" />
              Simulate EU Transit Spike
            </button>
            <button
              type="button"
              onClick={() =>
                setCongestionDrill((prev) =>
                  prev === 'apac_throttling' ? 'none' : 'apac_throttling'
                )
              }
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                congestionDrill === 'apac_throttling'
                  ? 'bg-red-700 text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Zap className="h-3.5 w-3.5" />
              Simulate APAC Bottleneck
            </button>
          </div>
        </div>

        {/* Hovered Cell Telemetry Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-slate-50 px-4 py-2.5 text-xs">
          {hoveredCell ? (
            <>
              <div className="font-medium text-slate-900">
                {hoveredCell.origin.label} → {hoveredCell.endpoint.label}
              </div>
              <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums text-slate-700">
                <span>Network Hop: {hoveredCell.networkHopMs}ms</span>
                <span>Inference TTFT+Gen: {hoveredCell.inferenceMs}ms</span>
                <span>P50: {hoveredCell.p50Ms}ms</span>
                <span>P95: {hoveredCell.p95Ms}ms</span>
                <span>P99: {hoveredCell.p99Ms}ms</span>
                <span className="text-slate-500">Err: {hoveredCell.errorRatePct}%</span>
              </div>
            </>
          ) : (
            <div className="flex w-full flex-wrap items-center justify-between gap-2 text-slate-500">
              <span>
                Hover any D3 cell to inspect network transit vs. model inference latency breakdown.
              </span>
              <span className="font-mono text-[11px]">
                Mint = Nominal · Amber = Elevated · Red Border = SLA Breach (&gt;{slaCeilingMs}ms)
              </span>
            </div>
          )}
        </div>

        <div ref={containerRef} className="w-full overflow-x-auto">
          <svg
            ref={svgRef}
            role="img"
            aria-label="D3 global cross-region latency heatmap"
            className="block w-full"
          />
        </div>
      </div>

      {/* Bottleneck Remediation Table */}
      <div className="rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Regional Bottlenecks &amp; Edge Failover Actions
            </h2>
            <p className="text-xs text-slate-500">
              Corridors exceeding your {slaCeilingMs}ms {percentile.toUpperCase()} SLA target
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('failover')}
            className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-800 whitespace-nowrap shrink-0"
          >
            Open Failover &amp; Chaos Lab
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {kpis.topBottlenecks.length === 0 ? (
          <div className="flex items-center justify-center gap-2 px-5 py-8 text-xs text-emerald-700 font-medium">
            <CheckCircle2 className="h-4 w-4" />
            All 36 global corridors are operating within your {slaCeilingMs}ms {percentile.toUpperCase()} latency SLA.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                  <th className="px-5 py-2.5 font-medium">Origin → Inference Cluster</th>
                  <th className="px-3 py-2.5 text-right font-medium">Network Hop</th>
                  <th className="px-3 py-2.5 text-right font-medium">Inference</th>
                  <th className="px-3 py-2.5 text-right font-medium">
                    Observed ({percentile.toUpperCase()})
                  </th>
                  <th className="px-3 py-2.5 text-right font-medium">Over SLA</th>
                  <th className="px-5 py-2.5 text-right font-medium">Remediation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {kpis.topBottlenecks.map((cell) => (
                  <tr
                    key={`${cell.origin.id}-${cell.endpoint.id}`}
                    className="hover:bg-slate-50"
                  >
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-1.5 font-medium text-slate-900">
                        <AlertTriangle className="h-3.5 w-3.5 text-red-600 shrink-0" />
                        <span>
                          {cell.origin.label} → {cell.endpoint.label}
                        </span>
                      </div>
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-slate-700 tabular-nums">
                      {cell.networkHopMs} ms
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-slate-700 tabular-nums">
                      {cell.inferenceMs} ms
                    </td>
                    <td className="px-3 py-3 text-right font-mono font-semibold text-red-700 tabular-nums">
                      {cell.activeLatencyMs} ms
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-red-700 tabular-nums">
                      +{cell.activeLatencyMs - slaCeilingMs} ms
                    </td>
                    <td className="px-5 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleRerouteCorridor(cell)}
                        className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
                      >
                        Pin Local Edge Failover
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
