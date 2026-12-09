import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import { ArrowUpRight, Pause, Play, Sparkles } from 'lucide-react';
import { MODEL_CATALOG } from '../data/mockData';
import { FeaturePolicy, NavSection } from '../types/tokenops';
import {
  computeFeatureCost,
  formatCompactNumber,
  formatCurrency,
  getModelById,
} from '../utils/costCalculator';

interface AiPerformanceInsightsProps {
  companyName: string;
  features: FeaturePolicy[];
  onUpdateFeature: (id: string, patch: Partial<FeaturePolicy>) => void;
  onNavigate: (section: NavSection) => void;
}

type ProviderFilter = 'All' | 'OpenAI' | 'Anthropic' | 'Google' | 'Groq';
type D3ChartMode = 'throughput' | 'efficiency';

interface LiveModelMetric {
  id: string;
  name: string;
  provider: 'OpenAI' | 'Anthropic' | 'Google' | 'Groq';
  tier: 'Frontier' | 'Balanced' | 'Economy';
  inputTokPerSec: number;
  outputTokPerSec: number;
  totalTokPerSec: number;
  p95LatencyMs: number;
  qualityParityPct: number;
  blendedCostPer1M: number;
  requestSharePct: number;
  efficiencyIndex: number;
  standoutLabel: string;
}

interface UnderutilizedWorkflow {
  feature: FeaturePolicy;
  utilizationPct: number;
  gapSummary: string;
  recoverableMonthlyUsd: number;
  recommendedPatch: Partial<FeaturePolicy>;
}

const BASE_THROUGHPUT_BY_MODEL: Record<string, { inTps: number; outTps: number; quality: number }> = {
  'llama-70b-groq': { inTps: 18_400, outTps: 4_850, quality: 94.2 },
  'gemini-flash': { inTps: 16_200, outTps: 3_620, quality: 97.6 },
  'gpt-4o-mini': { inTps: 14_100, outTps: 2_940, quality: 96.9 },
  'claude-haiku': { inTps: 12_400, outTps: 2_680, quality: 97.4 },
  'gemini-pro': { inTps: 9_800, outTps: 1_940, quality: 99.1 },
  'gpt-4o': { inTps: 9_150, outTps: 1_760, quality: 99.3 },
  'claude-sonnet': { inTps: 8_400, outTps: 1_620, quality: 99.6 },
};

export const AiPerformanceInsights: React.FC<AiPerformanceInsightsProps> = ({
  companyName,
  features,
  onUpdateFeature,
  onNavigate,
}) => {
  const [liveStreaming, setLiveStreaming] = useState(true);
  const [tick, setTick] = useState(0);
  const [providerFilter, setProviderFilter] = useState<ProviderFilter>('All');
  const [chartMode, setChartMode] = useState<D3ChartMode>('throughput');
  const [hoveredModel, setHoveredModel] = useState<LiveModelMetric | null>(null);
  const [appliedFeatureIds, setAppliedFeatureIds] = useState<Record<string, boolean>>({});

  const chartContainerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [chartWidth, setChartWidth] = useState(760);

  // Real-time telemetry pulse
  useEffect(() => {
    if (!liveStreaming) return;
    const timer = window.setInterval(() => {
      setTick((t) => t + 1);
    }, 2200);
    return () => window.clearInterval(timer);
  }, [liveStreaming]);

  // Responsive ResizeObserver for the D3 SVG canvas
  useEffect(() => {
    const el = chartContainerRef.current;
    if (!el) return;
    const updateWidth = () => {
      const next = Math.max(320, Math.floor(el.getBoundingClientRect().width));
      setChartWidth(next);
    };
    updateWidth();
    const observer = new ResizeObserver(updateWidth);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Real-time cross-model throughput & efficiency metrics scaled to active scenario
  const modelMetrics = useMemo<LiveModelMetric[]>(() => {
    const totalCalls = Math.max(
      1,
      features.reduce((s, f) => s + f.monthlyCalls, 0)
    );
    const scaleFactor = Math.max(0.75, Math.min(1.85, totalCalls / 750_000));

    const callsByModel: Record<string, number> = {};
    features.forEach((f) => {
      const activeId = f.smartRoutingEnabled ? f.targetModelId : f.baselineModelId;
      callsByModel[activeId] = (callsByModel[activeId] ?? 0) + f.monthlyCalls;
    });

    const raw = MODEL_CATALOG.map((m, idx) => {
      const base = BASE_THROUGHPUT_BY_MODEL[m.id] ?? {
        inTps: 9_000,
        outTps: 1_800,
        quality: 96.5,
      };
      // Deterministic smooth real-time micro-jitter per tick
      const waveA = 1 + 0.065 * Math.sin(tick * 0.9 + idx * 1.3);
      const waveB = 1 + 0.055 * Math.cos(tick * 0.7 + idx * 1.9);

      const inputTokPerSec = Math.round(base.inTps * scaleFactor * waveA);
      const outputTokPerSec = Math.round(base.outTps * scaleFactor * waveB);
      const totalTokPerSec = inputTokPerSec + outputTokPerSec;
      const p95LatencyMs = Math.round(
        m.avgLatencyMs * (1 + 0.07 * Math.sin(tick * 0.8 + idx * 2.1))
      );
      const blendedCostPer1M = Number((m.inputPer1M * 0.75 + m.outputPer1M * 0.25).toFixed(2));
      const share = ((callsByModel[m.id] ?? totalCalls * 0.04) / totalCalls) * 100;

      // Composite efficiency index: throughput * quality / (latency * cost)
      const efficiencyIndex = Number(
        (
          (totalTokPerSec / 1000) *
          (base.quality / 100) /
          Math.max(0.35, Math.log2(blendedCostPer1M + 1.5) * (p95LatencyMs / 450))
        ).toFixed(1)
      );

      let standoutLabel = 'Balanced';
      if (m.id === 'llama-70b-groq') standoutLabel = 'Peak Throughput';
      else if (m.id === 'gemini-flash') standoutLabel = 'Best Efficiency';
      else if (m.id === 'claude-sonnet') standoutLabel = 'Top Quality';
      else if (m.id === 'gpt-4o-mini') standoutLabel = 'Low-Cost Workhorse';

      return {
        id: m.id,
        name: m.name,
        provider: m.provider,
        tier: m.tier,
        inputTokPerSec,
        outputTokPerSec,
        totalTokPerSec,
        p95LatencyMs,
        qualityParityPct: base.quality,
        blendedCostPer1M,
        requestSharePct: Number(Math.min(100, share).toFixed(1)),
        efficiencyIndex,
        standoutLabel,
      };
    });

    return raw.sort((a, b) => b.efficiencyIndex - a.efficiencyIndex);
  }, [features, tick]);

  const filteredModels = useMemo(
    () =>
      providerFilter === 'All'
        ? modelMetrics
        : modelMetrics.filter((m) => m.provider === providerFilter),
    [modelMetrics, providerFilter]
  );

  // Surface underutilized workflows across the platform
  const underutilizedWorkflows = useMemo<UnderutilizedWorkflow[]>(() => {
    return features
      .map((f) => {
        const enabledLevers =
          (f.smartRoutingEnabled ? 1 : 0) +
          (f.semanticCacheEnabled ? 1 : 0) +
          (f.prefixCacheEnabled ? 1 : 0) +
          (f.batchOffloadEnabled ? 1 : 0);
        const utilizationPct = Math.round((enabledLevers / 4) * 100);

        const currentCost = computeFeatureCost(f, 1).optimizedUsd;
        const recommendedPatch: Partial<FeaturePolicy> = {};
        const gaps: string[] = [];

        if (!f.smartRoutingEnabled && f.workflowType !== 'Agent Reasoning') {
          recommendedPatch.smartRoutingEnabled = true;
          recommendedPatch.targetModelId =
            f.workflowType === 'Classification' ? 'gemini-flash' : 'gpt-4o-mini';
          gaps.push('Smart Routing Off');
        }
        if (!f.semanticCacheEnabled && f.workflowType !== 'Agent Reasoning') {
          recommendedPatch.semanticCacheEnabled = true;
          gaps.push('Semantic Cache Idle');
        }
        if (!f.prefixCacheEnabled) {
          recommendedPatch.prefixCacheEnabled = true;
          gaps.push('Prefix Cache Off');
        }
        if (
          !f.batchOffloadEnabled &&
          (f.workflowType === 'Summarization' || f.workflowType === 'Extraction')
        ) {
          recommendedPatch.batchOffloadEnabled = true;
          gaps.push('Batch API Unused');
        }

        const projectedFeature: FeaturePolicy = { ...f, ...recommendedPatch };
        const projectedCost = computeFeatureCost(projectedFeature, 1).optimizedUsd;
        const recoverableMonthlyUsd = Math.max(0, currentCost - projectedCost);

        return {
          feature: f,
          utilizationPct,
          gapSummary:
            gaps.length > 0 ? gaps.join(' · ') : 'Fully Optimized Policy Stack',
          recoverableMonthlyUsd,
          recommendedPatch,
        };
      })
      .sort((a, b) => b.recoverableMonthlyUsd - a.recoverableMonthlyUsd);
  }, [features]);

  const kpis = useMemo(() => {
    const aggregateTps = filteredModels.reduce((s, m) => s + m.totalTokPerSec, 0);
    const topModel = filteredModels[0] ?? modelMetrics[0];
    const underutilizedCount = underutilizedWorkflows.filter(
      (w) => w.recoverableMonthlyUsd > 25
    ).length;
    const totalRecoverable = underutilizedWorkflows.reduce(
      (s, w) => s + w.recoverableMonthlyUsd,
      0
    );
    const avgP95 = Math.round(
      filteredModels.reduce((s, m) => s + m.p95LatencyMs, 0) /
        Math.max(1, filteredModels.length)
    );
    return {
      aggregateTps,
      topModel,
      underutilizedCount,
      totalRecoverable,
      avgP95,
    };
  }, [filteredModels, modelMetrics, underutilizedWorkflows]);

  // D3 Visualization Effect (Cross-Model Throughput Grouped Bars or Efficiency Scatter)
  useEffect(() => {
    const svgNode = svgRef.current;
    if (!svgNode || filteredModels.length === 0) return;

    const svg = d3.select(svgNode);
    svg.selectAll('*').remove();

    const height = 310;
    const margin = { top: 20, right: 24, bottom: 52, left: 60 };
    const innerWidth = Math.max(200, chartWidth - margin.left - margin.right);
    const innerHeight = height - margin.top - margin.bottom;

    svg
      .attr('width', chartWidth)
      .attr('height', height)
      .attr('viewBox', `0 0 ${chartWidth} ${height}`);

    const g = svg
      .append('g')
      .attr('transform', `translate(${margin.left},${margin.top})`);

    if (chartMode === 'throughput') {
      const sortedByTps = [...filteredModels].sort(
        (a, b) => b.totalTokPerSec - a.totalTokPerSec
      );

      const x0 = d3
        .scaleBand()
        .domain(sortedByTps.map((d) => d.name))
        .range([0, innerWidth])
        .paddingInner(0.26)
        .paddingOuter(0.1);

      const x1 = d3
        .scaleBand()
        .domain(['inputTokPerSec', 'outputTokPerSec'])
        .range([0, x0.bandwidth()])
        .padding(0.12);

      const maxVal =
        d3.max(sortedByTps, (d) => Math.max(d.inputTokPerSec, d.outputTokPerSec)) ??
        20_000;

      const y = d3
        .scaleLinear()
        .domain([0, maxVal * 1.15])
        .nice()
        .range([innerHeight, 0]);

      // Horizontal gridlines
      g.append('g')
        .attr('class', 'grid')
        .call(
          d3
            .axisLeft(y)
            .ticks(5)
            .tickSize(-innerWidth)
            .tickFormat(() => '')
        )
        .call((sel) => sel.select('.domain').remove())
        .call((sel) =>
          sel
            .selectAll('line')
            .attr('stroke', '#e2e8f0')
            .attr('stroke-dasharray', '3,3')
        );

      // Axes
      g.append('g')
        .attr('transform', `translate(0,${innerHeight})`)
        .call(d3.axisBottom(x0).tickSizeOuter(0))
        .call((sel) => sel.select('.domain').attr('stroke', '#cbd5e1'))
        .call((sel) =>
          sel
            .selectAll('text')
            .attr('fill', '#475569')
            .attr('font-size', '11px')
            .attr('font-family', 'DM Sans, sans-serif')
            .attr('transform', innerWidth < 540 ? 'rotate(-18)' : null)
            .style('text-anchor', innerWidth < 540 ? 'end' : 'middle')
        );

      g.append('g')
        .call(
          d3
            .axisLeft(y)
            .ticks(5)
            .tickFormat((d) => `${Math.round(Number(d) / 1000)}k`)
        )
        .call((sel) => sel.select('.domain').remove())
        .call((sel) => sel.selectAll('line').remove())
        .call((sel) =>
          sel
            .selectAll('text')
            .attr('fill', '#64748b')
            .attr('font-size', '11px')
            .attr('font-family', 'JetBrains Mono, monospace')
        );

      // Y-axis label
      g.append('text')
        .attr('transform', 'rotate(-90)')
        .attr('y', -46)
        .attr('x', -innerHeight / 2)
        .attr('text-anchor', 'middle')
        .attr('fill', '#64748b')
        .attr('font-size', '11px')
        .text('Throughput (tok/s)');

      // Grouped bars
      const modelGroups = g
        .selectAll('g.model-group')
        .data(sortedByTps)
        .join('g')
        .attr('class', 'model-group')
        .attr('transform', (d) => `translate(${x0(d.name) ?? 0},0)`)
        .style('cursor', 'pointer')
        .on('mouseenter', (_event, d) => setHoveredModel(d))
        .on('mouseleave', () => setHoveredModel(null));

      // Input throughput bar (teal)
      modelGroups
        .append('rect')
        .attr('x', x1('inputTokPerSec') ?? 0)
        .attr('y', (d) => y(d.inputTokPerSec))
        .attr('width', x1.bandwidth())
        .attr('height', (d) => Math.max(0, innerHeight - y(d.inputTokPerSec)))
        .attr('rx', 3)
        .attr('fill', '#0f766e');

      // Output throughput bar (slate)
      modelGroups
        .append('rect')
        .attr('x', x1('outputTokPerSec') ?? 0)
        .attr('y', (d) => y(d.outputTokPerSec))
        .attr('width', x1.bandwidth())
        .attr('height', (d) => Math.max(0, innerHeight - y(d.outputTokPerSec)))
        .attr('rx', 3)
        .attr('fill', '#334155');

      // Value labels above primary bar
      modelGroups
        .append('text')
        .attr('x', (x1('inputTokPerSec') ?? 0) + x1.bandwidth() / 2)
        .attr('y', (d) => y(d.inputTokPerSec) - 6)
        .attr('text-anchor', 'middle')
        .attr('fill', '#0f172a')
        .attr('font-size', '10px')
        .attr('font-family', 'JetBrains Mono, monospace')
        .text((d) => `${(d.totalTokPerSec / 1000).toFixed(1)}k`);
    } else {
      // D3 Efficiency Scatter: X = P95 Latency (ms), Y = Output Throughput (tok/s), Radius = Request Share
      const maxLat = d3.max(filteredModels, (d) => d.p95LatencyMs) ?? 1200;
      const maxOut = d3.max(filteredModels, (d) => d.outputTokPerSec) ?? 5000;

      const x = d3
        .scaleLinear()
        .domain([0, maxLat * 1.15])
        .nice()
        .range([0, innerWidth]);

      const y = d3
        .scaleLinear()
        .domain([0, maxOut * 1.2])
        .nice()
        .range([innerHeight, 0]);

      const r = d3.scaleSqrt().domain([0, 60]).range([7, 22]);

      const tierColor: Record<LiveModelMetric['tier'], string> = {
        Economy: '#0f766e',
        Balanced: '#0284c7',
        Frontier: '#334155',
      };

      // Grid
      g.append('g')
        .call(
          d3
            .axisLeft(y)
            .ticks(5)
            .tickSize(-innerWidth)
            .tickFormat(() => '')
        )
        .call((sel) => sel.select('.domain').remove())
        .call((sel) =>
          sel
            .selectAll('line')
            .attr('stroke', '#e2e8f0')
            .attr('stroke-dasharray', '3,3')
        );

      g.append('g')
        .attr('transform', `translate(0,${innerHeight})`)
        .call(
          d3
            .axisBottom(x)
            .ticks(6)
            .tickFormat((d) => `${d}ms`)
        )
        .call((sel) => sel.select('.domain').attr('stroke', '#cbd5e1'))
        .call((sel) =>
          sel
            .selectAll('text')
            .attr('fill', '#64748b')
            .attr('font-size', '11px')
            .attr('font-family', 'JetBrains Mono, monospace')
        );

      g.append('g')
        .call(
          d3
            .axisLeft(y)
            .ticks(5)
            .tickFormat((d) => `${(Number(d) / 1000).toFixed(1)}k`)
        )
        .call((sel) => sel.select('.domain').remove())
        .call((sel) => sel.selectAll('line').remove())
        .call((sel) =>
          sel
            .selectAll('text')
            .attr('fill', '#64748b')
            .attr('font-size', '11px')
            .attr('font-family', 'JetBrains Mono, monospace')
        );

      g.append('text')
        .attr('x', innerWidth / 2)
        .attr('y', innerHeight + 38)
        .attr('text-anchor', 'middle')
        .attr('fill', '#64748b')
        .attr('font-size', '11px')
        .text('P95 Latency (ms) — lower is faster');

      g.append('text')
        .attr('transform', 'rotate(-90)')
        .attr('y', -46)
        .attr('x', -innerHeight / 2)
        .attr('text-anchor', 'middle')
        .attr('fill', '#64748b')
        .attr('font-size', '11px')
        .text('Output Throughput (tok/s)');

      // Optimal frontier annotation
      g.append('text')
        .attr('x', 8)
        .attr('y', 14)
        .attr('fill', '#0f766e')
        .attr('font-size', '11px')
        .attr('font-weight', '600')
        .text('Optimal Zone: High Throughput · Low Latency');

      const nodes = g
        .selectAll('g.scatter-node')
        .data(filteredModels)
        .join('g')
        .attr('class', 'scatter-node')
        .attr('transform', (d) => `translate(${x(d.p95LatencyMs)},${y(d.outputTokPerSec)})`)
        .style('cursor', 'pointer')
        .on('mouseenter', (_event, d) => setHoveredModel(d))
        .on('mouseleave', () => setHoveredModel(null));

      nodes
        .append('circle')
        .attr('r', (d) => r(Math.max(6, d.requestSharePct)))
        .attr('fill', (d) => tierColor[d.tier])
        .attr('fill-opacity', 0.22)
        .attr('stroke', (d) => tierColor[d.tier])
        .attr('stroke-width', 2);

      nodes
        .append('text')
        .attr('y', (d) => -r(Math.max(6, d.requestSharePct)) - 5)
        .attr('text-anchor', 'middle')
        .attr('fill', '#0f172a')
        .attr('font-size', '10px')
        .attr('font-weight', '600')
        .text((d) => d.name);
    }
  }, [filteredModels, chartWidth, chartMode]);

  const handleApplyWorkflowOptimization = (item: UnderutilizedWorkflow) => {
    if (Object.keys(item.recommendedPatch).length === 0) return;
    onUpdateFeature(item.feature.id, item.recommendedPatch);
    setAppliedFeatureIds((prev) => ({ ...prev, [item.feature.id]: true }));
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500">
            {companyName} <span aria-hidden="true">·</span> Real-Time Cross-Model Telemetry &amp; Workflow Efficiency
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            AI Performance Insights
          </h1>
          <p className="mt-1 text-sm text-slate-600 max-w-2xl">
            Monitor live cross-model token throughput via D3 analytics, identify top-performing model tiers by speed and unit economics, and remediate underutilized platform workflows.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setLiveStreaming((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium whitespace-nowrap shrink-0 ${
              liveStreaming
                ? 'bg-teal-700 text-white hover:bg-teal-800'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {liveStreaming ? (
              <>
                <Pause className="h-3.5 w-3.5" />
                Live Telemetry: Active
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" />
                Resume Live Telemetry
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => onNavigate('router')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            Configure Router
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Platform Throughput</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatCompactNumber(kpis.aggregateTps)} tok/s
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            Across {filteredModels.length} active models <span aria-hidden="true">·</span> {kpis.avgP95}ms avg p95
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Top-Performing Model</p>
          <p className="mt-2 text-xl font-semibold text-teal-700 truncate">
            {kpis.topModel?.name}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 font-mono tabular-nums">
            Index {kpis.topModel?.efficiencyIndex} <span aria-hidden="true">·</span>{' '}
            {formatCompactNumber(kpis.topModel?.totalTokPerSec ?? 0)} tok/s
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Underutilized Workflows</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {kpis.underutilizedCount} of {features.length}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            Missing routing, semantic cache, or batch offload
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Recoverable Workflow Spend</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-teal-700 tabular-nums">
            {formatCurrency(kpis.totalRecoverable)}/mo
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {formatCurrency(kpis.totalRecoverable * 12)}/yr via 1-click policy lift
          </p>
        </div>
      </div>

      {/* D3 Cross-Model Throughput Visualization Card */}
      <div className="rounded-lg border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Cross-Model Throughput Analytics (D3)
            </h2>
            <p className="text-xs text-slate-500">
              {chartMode === 'throughput'
                ? 'Live Input (Teal) vs. Output (Slate) tokens/sec across active providers — hover any model for full telemetry'
                : 'Output throughput vs. P95 latency bubble frontier (bubble size reflects active request share)'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Provider filter"
              className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-1"
            >
              {(['All', 'OpenAI', 'Anthropic', 'Google', 'Groq'] as ProviderFilter[]).map(
                (prov) => (
                  <button
                    key={prov}
                    type="button"
                    onClick={() => setProviderFilter(prov)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      providerFilter === prov
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {prov}
                  </button>
                )
              )}
            </div>

            <div
              role="group"
              aria-label="D3 chart mode"
              className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-1"
            >
              <button
                type="button"
                onClick={() => setChartMode('throughput')}
                className={`rounded-md px-3 py-1 text-xs font-medium whitespace-nowrap shrink-0 ${
                  chartMode === 'throughput'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Throughput Bars
              </button>
              <button
                type="button"
                onClick={() => setChartMode('efficiency')}
                className={`rounded-md px-3 py-1 text-xs font-medium whitespace-nowrap shrink-0 ${
                  chartMode === 'efficiency'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Latency vs. Speed
              </button>
            </div>
          </div>
        </div>

        {/* Live Inspector Ribbon for Hovered D3 Node */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-slate-50 px-4 py-2.5 text-xs">
          {hoveredModel ? (
            <>
              <div className="font-medium text-slate-900">
                {hoveredModel.name}{' '}
                <span className="text-slate-500">
                  · {hoveredModel.provider} · {hoveredModel.tier}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums text-slate-700">
                <span>In: {hoveredModel.inputTokPerSec.toLocaleString()} tok/s</span>
                <span>Out: {hoveredModel.outputTokPerSec.toLocaleString()} tok/s</span>
                <span>P95: {hoveredModel.p95LatencyMs}ms</span>
                <span>Quality: {hoveredModel.qualityParityPct.toFixed(1)}%</span>
                <span className="text-teal-700 font-semibold">
                  ${hoveredModel.blendedCostPer1M.toFixed(2)}/1M
                </span>
              </div>
            </>
          ) : (
            <div className="flex w-full flex-wrap items-center justify-between gap-2 text-slate-500">
              <span>Hover any bar or bubble in the D3 chart to inspect real-time model telemetry.</span>
              <span className="font-mono text-[11px] tabular-nums">
                {chartMode === 'throughput'
                  ? 'Teal = Input tok/s · Slate = Output tok/s'
                  : 'Teal = Economy · Blue = Balanced · Slate = Frontier'}
              </span>
            </div>
          )}
        </div>

        <div ref={chartContainerRef} className="w-full overflow-x-auto">
          <svg
            ref={svgRef}
            role="img"
            aria-label="D3 cross-model throughput visualization"
            className="block w-full"
          />
        </div>
      </div>

      {/* Bottom Split: Top-Performing Models Leaderboard + Underutilized Workflows */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Top-Performing Models */}
        <div className="rounded-lg border border-slate-200 bg-white lg:col-span-7">
          <div className="border-b border-slate-200 px-5 py-4">
            <h2 className="text-base font-semibold text-slate-900">
              Top-Performing Models Leaderboard
            </h2>
            <p className="text-xs text-slate-500">
              Ranked live by composite throughput, latency, quality parity, and blended token cost
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                  <th className="px-5 py-2.5 font-medium">Model</th>
                  <th className="px-3 py-2.5 text-right font-medium">Throughput</th>
                  <th className="px-3 py-2.5 text-right font-medium">P95 Latency</th>
                  <th className="px-3 py-2.5 text-right font-medium">Quality</th>
                  <th className="px-3 py-2.5 text-right font-medium">Blended / 1M</th>
                  <th className="px-4 py-2.5 text-right font-medium">Efficiency</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredModels.map((m, rank) => (
                  <tr
                    key={m.id}
                    onMouseEnter={() => setHoveredModel(m)}
                    onMouseLeave={() => setHoveredModel(null)}
                    className="hover:bg-slate-50"
                  >
                    <td className="px-5 py-3">
                      <div className="font-medium text-slate-900">
                        {rank + 1}. {m.name}
                      </div>
                      <div className="text-slate-500">
                        {m.provider} <span aria-hidden="true">·</span> {m.standoutLabel}
                      </div>
                    </td>
                    <td className="px-3 py-3 text-right font-mono font-medium text-slate-900 tabular-nums">
                      {formatCompactNumber(m.totalTokPerSec)}/s
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-slate-700 tabular-nums">
                      {m.p95LatencyMs}ms
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-slate-800 tabular-nums">
                      {m.qualityParityPct.toFixed(1)}%
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-slate-700 tabular-nums">
                      ${m.blendedCostPer1M.toFixed(2)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-teal-700 tabular-nums">
                      {m.efficiencyIndex.toFixed(1)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Underutilized Workflows */}
        <div className="rounded-lg border border-slate-200 bg-white lg:col-span-5 flex flex-col">
          <div className="border-b border-slate-200 px-5 py-4">
            <h2 className="text-base font-semibold text-slate-900">
              Underutilized Platform Workflows
            </h2>
            <p className="text-xs text-slate-500">
              Workloads with idle caching, routing, or batch levers in {companyName}
            </p>
          </div>

          <div className="divide-y divide-slate-100 flex-1">
            {underutilizedWorkflows.map((item) => {
              const activeModel = getModelById(
                item.feature.smartRoutingEnabled
                  ? item.feature.targetModelId
                  : item.feature.baselineModelId
              );
              const hasAction = Object.keys(item.recommendedPatch).length > 0;
              const wasApplied = Boolean(appliedFeatureIds[item.feature.id]);

              return (
                <div key={item.feature.id} className="px-5 py-3.5 space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 truncate">
                        {item.feature.featureName}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {item.feature.workflowType} · {activeModel.name} ·{' '}
                        <span className="font-mono tabular-nums">
                          {item.utilizationPct}% lever adoption
                        </span>
                      </p>
                    </div>
                    <span className="font-mono text-xs font-semibold text-teal-700 tabular-nums shrink-0">
                      {item.recoverableMonthlyUsd > 0
                        ? `+${formatCurrency(item.recoverableMonthlyUsd)}/mo`
                        : 'Optimal'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[11px] text-slate-600 truncate">
                      {item.gapSummary}
                    </span>
                    {hasAction ? (
                      <button
                        type="button"
                        onClick={() => handleApplyWorkflowOptimization(item)}
                        className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
                      >
                        <Sparkles className="h-3 w-3" />
                        Optimize
                      </button>
                    ) : (
                      <span className="text-[11px] font-medium text-emerald-700 whitespace-nowrap shrink-0">
                        {wasApplied ? 'Optimized' : 'All Levers Active'}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
