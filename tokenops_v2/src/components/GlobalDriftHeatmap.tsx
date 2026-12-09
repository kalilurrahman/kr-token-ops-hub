import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { FeaturePolicy, NavSection } from '../types/tokenops';
import { useGlobalAuditLog } from './GlobalAuditLogProvider';

interface GlobalDriftHeatmapProps {
  companyName: string;
  features: FeaturePolicy[];
  onNavigate?: (section: NavSection) => void;
}

type ModelFamilyFilter = 'all' | 'gpt-4o' | 'claude-3.5-sonnet' | 'gemini-2.5';
type DriftMetricMode = 'sigma' | 'schemaFailPct' | 'embeddingShift';

interface DriftCell {
  region: string;
  cluster: string;
  sigma: number;
  schemaFailPct: number;
  embeddingShift: number;
  activeModel: string;
  sampleVolume: number;
  recalibrated: boolean;
}

const REGIONS = [
  'US-East (Virginia)',
  'US-West (Oregon)',
  'EU-Central (Frankfurt)',
  'EU-West (Dublin)',
  'AP-Southeast (Singapore)',
  'AP-Northeast (Tokyo)',
];

const CLUSTERS = [
  'prod-core-k8s-01',
  'prod-agent-mcp-02',
  'ptu-reserved-03',
  'canary-shadow-04',
  'async-batch-05',
  'hipaa-enclave-06',
];

const BASE_DRIFT_SEED: {
  regionIdx: number;
  clusterIdx: number;
  sigma: number;
  model: string;
}[] = [
  { regionIdx: 0, clusterIdx: 1, sigma: 2.84, model: 'gpt-4o' },
  { regionIdx: 2, clusterIdx: 0, sigma: 2.41, model: 'claude-3.5-sonnet' },
  { regionIdx: 4, clusterIdx: 3, sigma: 2.65, model: 'gpt-4o' },
  { regionIdx: 1, clusterIdx: 3, sigma: 1.92, model: 'gemini-2.5' },
  { regionIdx: 5, clusterIdx: 1, sigma: 2.18, model: 'claude-3.5-sonnet' },
  { regionIdx: 3, clusterIdx: 4, sigma: 1.74, model: 'gemini-2.5' },
];

function buildInitialCells(): DriftCell[] {
  const list: DriftCell[] = [];
  const models = ['gpt-4o', 'claude-3.5-sonnet', 'gemini-2.5'];

  REGIONS.forEach((region, rIdx) => {
    CLUSTERS.forEach((cluster, cIdx) => {
      const override = BASE_DRIFT_SEED.find(
        (s) => s.regionIdx === rIdx && s.clusterIdx === cIdx
      );
      const deterministic = ((rIdx * 17 + cIdx * 29) % 19) / 22;
      const sigma = override
        ? override.sigma
        : Number((0.42 + deterministic).toFixed(2));
      const activeModel = override
        ? override.model
        : models[(rIdx + cIdx) % models.length];

      const schemaFailPct = Number(
        Math.min(9.8, Math.max(0.1, sigma * 1.15 - 0.25)).toFixed(2)
      );
      const embeddingShift = Number((sigma * 0.084).toFixed(3));
      const sampleVolume = 14000 + ((rIdx * 7 + cIdx * 11) % 15) * 4200;

      list.push({
        region,
        cluster,
        sigma,
        schemaFailPct,
        embeddingShift,
        activeModel,
        sampleVolume,
        recalibrated: false,
      });
    });
  });

  return list;
}

export const GlobalDriftHeatmap: React.FC<GlobalDriftHeatmapProps> = ({
  companyName,
  features,
  onNavigate,
}) => {
  const { recordAuditEvent } = useGlobalAuditLog();
  const [cells, setCells] = useState<DriftCell[]>(() => buildInitialCells());
  const [modelFilter, setModelFilter] = useState<ModelFamilyFilter>('all');
  const [metricMode, setMetricMode] = useState<DriftMetricMode>('sigma');
  const [selectedKey, setSelectedKey] = useState<string>(
    `${REGIONS[0]}__${CLUSTERS[1]}`
  );

  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [chartWidth, setChartWidth] = useState(780);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      setChartWidth(Math.max(520, Math.floor(el.getBoundingClientRect().width)));
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const visibleCells = useMemo(() => {
    return cells.map((cell) => {
      const matchesFilter =
        modelFilter === 'all' || cell.activeModel === modelFilter;
      return {
        ...cell,
        dimmed: !matchesFilter,
      };
    });
  }, [cells, modelFilter]);

  const selectedCell = useMemo(() => {
    const found = visibleCells.find(
      (c) => `${c.region}__${c.cluster}` === selectedKey
    );
    return found ?? visibleCells[0];
  }, [visibleCells, selectedKey]);

  const summaryStats = useMemo(() => {
    const active = visibleCells.filter((c) => !c.dimmed);
    const list = active.length > 0 ? active : visibleCells;
    const maxSigma = Math.max(...list.map((c) => c.sigma));
    const avgSigma =
      list.reduce((acc, c) => acc + c.sigma, 0) / Math.max(1, list.length);
    const criticalClusters = list.filter((c) => c.sigma >= 2.0).length;
    const recalibratedCount = cells.filter((c) => c.recalibrated).length;

    return {
      maxSigma,
      avgSigma,
      criticalClusters,
      recalibratedCount,
    };
  }, [visibleCells, cells]);

  const metricValue = (c: DriftCell): number => {
    if (metricMode === 'schemaFailPct') return c.schemaFailPct;
    if (metricMode === 'embeddingShift') return c.embeddingShift;
    return c.sigma;
  };

  const formatMetric = (c: DriftCell): string => {
    if (metricMode === 'schemaFailPct') return `${c.schemaFailPct.toFixed(1)}%`;
    if (metricMode === 'embeddingShift') return c.embeddingShift.toFixed(3);
    return `${c.sigma.toFixed(2)}σ`;
  };

  // Render D3 Geographic Region x Deployment Cluster Drift Matrix
  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;

    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();

    const height = 340;
    const margin = { top: 34, right: 20, bottom: 24, left: 158 };
    const innerW = Math.max(320, chartWidth - margin.left - margin.right);
    const innerH = height - margin.top - margin.bottom;

    const g = svg
      .attr('width', chartWidth)
      .attr('height', height)
      .append('g')
      .attr('transform', `translate(${margin.left},${margin.top})`);

    const xScale = d3
      .scaleBand<string>()
      .domain(CLUSTERS)
      .range([0, innerW])
      .padding(0.08);

    const yScale = d3
      .scaleBand<string>()
      .domain(REGIONS)
      .range([0, innerH])
      .padding(0.1);

    const maxDomain =
      metricMode === 'schemaFailPct'
        ? 4.0
        : metricMode === 'embeddingShift'
        ? 0.25
        : 3.0;

    const colorScale = d3
      .scaleLinear<string>()
      .domain([0, maxDomain * 0.45, maxDomain * 0.75, maxDomain])
      .range(['#f0fdfa', '#99f6e4', '#fbbf24', '#dc2626'])
      .clamp(true);

    // Top X Axis (Deployment Clusters)
    const xAxis = d3.axisTop(xScale).tickSize(0);
    const xG = g.append('g').call(xAxis);
    xG.select('.domain').remove();
    xG.selectAll('text')
      .attr('fill', '#334155')
      .attr('font-size', '11px')
      .attr('font-weight', '600')
      .attr('font-family', 'ui-monospace, SFMono-Regular, Menlo, monospace')
      .attr('dy', '-6');

    // Left Y Axis (Geographic Regions)
    const yAxis = d3.axisLeft(yScale).tickSize(0);
    const yG = g.append('g').call(yAxis);
    yG.select('.domain').remove();
    yG.selectAll('text')
      .attr('fill', '#0f172a')
      .attr('font-size', '12px')
      .attr('font-weight', '500')
      .attr('dx', '-8');

    // Cells
    const cellGroups = g
      .selectAll('.drift-cell')
      .data(visibleCells)
      .enter()
      .append('g')
      .attr('class', 'drift-cell')
      .attr(
        'transform',
        (d) => `translate(${xScale(d.cluster) ?? 0},${yScale(d.region) ?? 0})`
      )
      .style('cursor', 'pointer')
      .on('click', (_, d) => {
        setSelectedKey(`${d.region}__${d.cluster}`);
      });

    cellGroups
      .append('rect')
      .attr('width', xScale.bandwidth())
      .attr('height', yScale.bandwidth())
      .attr('rx', 5)
      .attr('fill', (d) =>
        d.dimmed ? '#f1f5f9' : colorScale(metricValue(d))
      )
      .attr('stroke', (d) =>
        `${d.region}__${d.cluster}` === `${selectedCell.region}__${selectedCell.cluster}`
          ? '#0f172a'
          : '#cbd5e1'
      )
      .attr('stroke-width', (d) =>
        `${d.region}__${d.cluster}` === `${selectedCell.region}__${selectedCell.cluster}`
          ? 2.2
          : 0.8
      );

    cellGroups
      .append('text')
      .attr('x', xScale.bandwidth() / 2)
      .attr('y', yScale.bandwidth() / 2 + 4)
      .attr('text-anchor', 'middle')
      .attr('font-size', '11px')
      .attr('font-weight', '600')
      .attr('font-family', 'ui-monospace, SFMono-Regular, Menlo, monospace')
      .attr('fill', (d) => {
        if (d.dimmed) return '#94a3b8';
        return d.sigma >= 2.25 ? '#ffffff' : '#0f172a';
      })
      .text((d) => formatMetric(d));
  }, [chartWidth, visibleCells, metricMode, selectedCell]);

  const handleRecalibrateCluster = (target: DriftCell) => {
    setCells((prev) =>
      prev.map((c) => {
        if (c.region === target.region && c.cluster === target.cluster) {
          return {
            ...c,
            sigma: 0.48,
            schemaFailPct: 0.2,
            embeddingShift: 0.039,
            recalibrated: true,
          };
        }
        return c;
      })
    );

    recordAuditEvent({
      category: 'Configuration Change',
      severity: 'Warning',
      sourceModule: 'Global Drift Heatmap',
      action: 'Triggered Cluster Fallback & Baseline Recalibration',
      resource: `${target.region} / ${target.cluster}`,
      details: `Mitigated ${target.sigma.toFixed(2)}σ drift on ${target.activeModel}; pinned traffic to verified shadow gold-standard weights.`,
    });
  };

  const handleResetSimulation = () => {
    setCells(buildInitialCells());
  };

  const impactedFeatures = useMemo(() => {
    return features.slice(0, 3);
  }, [features]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500">
            {companyName} <span aria-hidden="true">·</span> Regional &amp; Kubernetes Cluster Output Stability
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            Global Drift Heatmap
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div
            role="group"
            aria-label="Drift metric dimension"
            className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-1"
          >
            {(
              [
                { id: 'sigma', label: 'Drift Intensity (σ)' },
                { id: 'schemaFailPct', label: 'Schema Fail %' },
                { id: 'embeddingShift', label: 'Cosine Shift' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setMetricMode(m.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  metricMode === m.id
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleResetSimulation}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh Telemetry
          </button>
        </div>
      </div>

      {/* Model Family Filter Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'all', label: 'All Model Families' },
              { id: 'gpt-4o', label: 'OpenAI GPT-4o' },
              { id: 'claude-3.5-sonnet', label: 'Claude 3.5 Sonnet' },
              { id: 'gemini-2.5', label: 'Gemini 2.5 Pro / Flash' },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setModelFilter(f.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                modelFilter === f.id
                  ? 'bg-teal-700 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-4 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-xs bg-teal-200 border border-teal-400" />
            Nominal (&lt;1.2σ)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-xs bg-amber-400" />
            Elevated (1.2–2.0σ)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-xs bg-red-600" />
            Critical Drift (&ge;2.0σ)
          </span>
        </div>
      </div>

      {/* 4-KPI Summary Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Global Mean Drift</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {summaryStats.avgSigma.toFixed(2)}σ
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            Across 6 regions &times; 6 clusters (36 cells)
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Peak Cluster Anomaly</p>
          <p
            className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${
              summaryStats.maxSigma >= 2.0 ? 'text-red-700' : 'text-teal-700'
            }`}
          >
            {summaryStats.maxSigma.toFixed(2)}σ
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            Alert threshold configured at 2.00σ
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">
            Clusters Exceeding 2.0σ
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold text-amber-700 tabular-nums">
            {summaryStats.criticalClusters}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            Eligible for automated fallback pinning
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">
            Recalibrated Enclaves
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold text-teal-700 tabular-nums">
            {summaryStats.recalibratedCount}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            Verified via Shadow Gold-Standard Eval
          </p>
        </div>
      </div>

      {/* Main Split: D3 Heatmap Matrix + Cluster Cell Inspector */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-8">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="text-base font-semibold text-slate-900">
              Region &times; Deployment Cluster Drift Intensity Matrix (D3)
            </h2>
            <p className="text-xs text-slate-500">
              Click any regional deployment cluster cell to inspect embedding shift, schema pass degradation, and trigger remediation
            </p>
          </div>

          <div ref={containerRef} className="mt-4 w-full overflow-x-auto">
            <svg
              ref={svgRef}
              role="img"
              aria-label="D3 global model drift heatmap across geographic regions and deployment clusters"
              className="block"
            />
          </div>
        </div>

        {/* Cluster Cell Inspector */}
        <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4 lg:col-span-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="text-base font-semibold text-slate-900">
              Cluster Drift Inspector
            </h2>
            <span
              className={`inline-flex items-center gap-1 text-xs font-semibold ${
                selectedCell.sigma >= 2.0
                  ? 'text-red-700'
                  : selectedCell.sigma >= 1.2
                  ? 'text-amber-700'
                  : 'text-teal-700'
              }`}
            >
              {selectedCell.sigma >= 2.0 ? (
                <AlertTriangle className="h-3.5 w-3.5" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5" />
              )}
              {selectedCell.sigma >= 2.0
                ? 'Critical Drift'
                : selectedCell.sigma >= 1.2
                ? 'Elevated'
                : 'Nominal'}
            </span>
          </div>

          <div>
            <p className="text-sm font-semibold text-slate-900">
              {selectedCell.region}
            </p>
            <p className="font-mono text-xs text-slate-500">
              Cluster: {selectedCell.cluster} <span aria-hidden="true">·</span>{' '}
              {selectedCell.activeModel}
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3 border-y border-slate-100 py-3">
            <div>
              <p className="text-xs text-slate-500">Std Dev</p>
              <p className="mt-1 font-mono text-base font-semibold text-slate-900 tabular-nums">
                {selectedCell.sigma.toFixed(2)}σ
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Schema Fail</p>
              <p className="mt-1 font-mono text-base font-semibold text-slate-900 tabular-nums">
                {selectedCell.schemaFailPct.toFixed(1)}%
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Cosine Δ</p>
              <p className="mt-1 font-mono text-base font-semibold text-slate-900 tabular-nums">
                {selectedCell.embeddingShift.toFixed(3)}
              </p>
            </div>
          </div>

          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-500">Evaluated Completions</span>
              <span className="font-mono text-slate-800 tabular-nums">
                {selectedCell.sampleVolume.toLocaleString()}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Remediation State</span>
              <span className="font-medium text-slate-800">
                {selectedCell.recalibrated
                  ? 'Pinned to Gold Fallback'
                  : 'Tracking Upstream Live'}
              </span>
            </div>
          </div>

          <div className="space-y-1.5 border-t border-slate-100 pt-3">
            <p className="text-xs font-medium text-slate-700">
              Routed Workloads in Enclave
            </p>
            <div className="space-y-1 text-xs text-slate-600">
              {impactedFeatures.map((f) => (
                <div key={f.id} className="flex items-center justify-between">
                  <span className="truncate">{f.featureName}</span>
                  <span className="font-mono text-slate-500 tabular-nums">
                    {f.qualityParityPct.toFixed(1)}% parity
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              disabled={selectedCell.recalibrated}
              onClick={() => handleRecalibrateCluster(selectedCell)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-teal-800 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              {selectedCell.recalibrated
                ? 'Cluster Recalibrated'
                : 'Recalibrate & Pin Fallback'}
            </button>

            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('drift')}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                Drift Thresholds
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
