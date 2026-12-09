import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import {
  ArrowUpRight,
  CheckCircle2,
  GitCompare,
  Play,
  RotateCcw,
  ShieldAlert,
} from 'lucide-react';
import { FeaturePolicy, NavSection } from '../types/tokenops';
import { formatCurrency } from '../utils/costCalculator';
import { useGlobalAuditLog } from './GlobalAuditLogProvider';

interface ShadowBenchmarkModuleProps {
  companyName: string;
  features: FeaturePolicy[];
  onNavigate: (section: NavSection) => void;
}

interface TestPromptSample {
  id: string;
  promptTitle: string;
  workflowType: FeaturePolicy['workflowType'];
  goldStandardOutput: string;
  productionOutput: string;
  goldScore: number; // 0-100 semantic similarity vs gold
  prodScore: number;
  costDeltaUsd: number;
  latencyDeltaMs: number;
  status: 'Matched' | 'Minor Degradation' | 'Severe Degradation';
}

const INITIAL_SAMPLES: TestPromptSample[] = [
  {
    id: 'sample-1',
    promptTitle: 'Inbound Tier-1 Billing Dispute Triage',
    workflowType: 'Classification',
    goldStandardOutput: '{"category": "billing_invoice", "priority": "high", "escalate": true, "confidence": 0.98}',
    productionOutput: '{"category": "billing_invoice", "priority": "normal", "escalate": false, "confidence": 0.84}',
    goldScore: 99.2,
    prodScore: 89.4,
    costDeltaUsd: -0.0024,
    latencyDeltaMs: -180,
    status: 'Minor Degradation',
  },
  {
    id: 'sample-2',
    promptTitle: 'Medical Record PII Redaction & Summary',
    workflowType: 'Summarization',
    goldStandardOutput: 'Patient [REDACTED] admitted for acute bronchitis. Prescribed amoxicillin 500mg q8h. Vitals stable.',
    productionOutput: 'Patient [REDACTED] admitted for respiratory illness. Prescribed amoxicillin 500mg. Vitals good.',
    goldScore: 98.8,
    prodScore: 74.2,
    costDeltaUsd: -0.0068,
    latencyDeltaMs: -340,
    status: 'Severe Degradation',
  },
  {
    id: 'sample-3',
    promptTitle: 'Multi-Turn Contract Indemnity Extraction',
    workflowType: 'Extraction',
    goldStandardOutput: '{"indemnity_cap_usd": 5000000, "liability_carveout": "gross_negligence", "governing_law": "California"}',
    productionOutput: '{"indemnity_cap_usd": 5000000, "liability_carveout": "wilful_misconduct", "governing_law": "California"}',
    goldScore: 99.5,
    prodScore: 96.1,
    costDeltaUsd: -0.0112,
    latencyDeltaMs: -410,
    status: 'Matched',
  },
  {
    id: 'sample-4',
    promptTitle: 'Customer Success RAG Draft Response',
    workflowType: 'RAG Support',
    goldStandardOutput: 'Hello Sarah, your VAT invoice for November has been updated with your updated EU VAT ID.',
    productionOutput: 'Hello Sarah, your November VAT invoice is now updated with your tax identifier.',
    goldScore: 99.0,
    prodScore: 94.8,
    costDeltaUsd: -0.0041,
    latencyDeltaMs: -220,
    status: 'Matched',
  },
  {
    id: 'sample-5',
    promptTitle: 'Autonomous Agent Tool-Use Reasoning Loop',
    workflowType: 'Agent Reasoning',
    goldStandardOutput: 'SUCCESS: Verified database schema, created Stripe metered billing meter, and dispatched webhook.',
    productionOutput: 'SUCCESS: Checked database schema and created Stripe billing item.',
    goldScore: 98.4,
    prodScore: 81.5,
    costDeltaUsd: -0.0154,
    latencyDeltaMs: -560,
    status: 'Minor Degradation',
  },
];

export const ShadowBenchmarkModule: React.FC<ShadowBenchmarkModuleProps> = ({
  companyName,
  onNavigate,
}) => {
  const { recordAuditEvent } = useGlobalAuditLog();

  const [goldModel, setGoldModel] = useState('Claude 3.7 Sonnet (Frontier Gold)');
  const [prodModel, setProdModel] = useState('Gemini 2.5 Flash (Economy Router)');
  const [similarityThreshold, setSimilarityThreshold] = useState(88.0);
  const [isRunningBenchmark, setIsRunningBenchmark] = useState(false);
  const [selectedSampleId, setSelectedSampleId] = useState(INITIAL_SAMPLES[0].id);

  const svgRef = useRef<SVGSVGElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState<number>(820);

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

  const samples = INITIAL_SAMPLES;
  const selectedSample =
    samples.find((s) => s.id === selectedSampleId) ?? samples[0];

  const kpis = useMemo(() => {
    const avgGold =
      samples.reduce((s, x) => s + x.goldScore, 0) / Math.max(1, samples.length);
    const avgProd =
      samples.reduce((s, x) => s + x.prodScore, 0) / Math.max(1, samples.length);
    const degradedCount = samples.filter(
      (x) => x.prodScore < similarityThreshold
    ).length;
    const totalSavings = samples.reduce((s, x) => s + Math.abs(x.costDeltaUsd), 0);

    return {
      avgGold,
      avgProd,
      degradedCount,
      totalSavingsMonthly: totalSavings * 180000, // scaled to monthly volume
    };
  }, [samples, similarityThreshold]);

  // D3 Bar/Scatter Quality Comparison Renderer
  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl || samples.length === 0) return;

    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();

    const margin = { top: 32, right: 24, bottom: 44, left: 180 };
    const height = 310;
    const innerWidth = Math.max(260, containerWidth - margin.left - margin.right);
    const innerHeight = height - margin.top - margin.bottom;

    svg
      .attr('width', containerWidth)
      .attr('height', height)
      .attr('viewBox', `0 0 ${containerWidth} ${height}`);

    const g = svg
      .append('g')
      .attr('transform', `translate(${margin.left},${margin.top})`);

    const y = d3
      .scaleBand()
      .domain(samples.map((s) => s.promptTitle))
      .range([0, innerHeight])
      .padding(0.22);

    const x = d3.scaleLinear().domain([60, 100]).range([0, innerWidth]);

    // X Axis
    g.append('g')
      .attr('transform', `translate(0,${innerHeight})`)
      .call(d3.axisBottom(x).ticks(5).tickSize(0).tickFormat((d) => `${d}%`))
      .call((sel) => sel.select('.domain').remove())
      .call((sel) =>
        sel
          .selectAll('text')
          .attr('fill', '#64748b')
          .attr('font-size', '11px')
          .attr('font-family', 'DM Sans, sans-serif')
      );

    // Y Axis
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

    // Threshold Reference Line
    const threshX = x(similarityThreshold);
    g.append('line')
      .attr('x1', threshX)
      .attr('x2', threshX)
      .attr('y1', 0)
      .attr('y2', innerHeight)
      .attr('stroke', '#dc2626')
      .attr('stroke-dasharray', '4 4')
      .attr('stroke-width', 1.5);

    g.append('text')
      .attr('x', threshX + 6)
      .attr('y', 10)
      .attr('fill', '#dc2626')
      .attr('font-size', '10px')
      .attr('font-weight', '600')
      .text(`Threshold (${similarityThreshold}%)`);

    // Draw Gold Standard reference bar (ghosted)
    g.selectAll('.bar-gold')
      .data(samples)
      .join('rect')
      .attr('class', 'bar-gold')
      .attr('x', 0)
      .attr('y', (d) => y(d.promptTitle) ?? 0)
      .attr('width', (d) => x(d.goldScore))
      .attr('height', y.bandwidth() / 2)
      .attr('rx', 3)
      .attr('fill', '#cbd5e1');

    // Draw Production model score bar
    g.selectAll('.bar-prod')
      .data(samples)
      .join('rect')
      .attr('class', 'bar-prod')
      .attr('x', 0)
      .attr('y', (d) => (y(d.promptTitle) ?? 0) + y.bandwidth() / 2)
      .attr('width', (d) => x(d.prodScore))
      .attr('height', y.bandwidth() / 2)
      .attr('rx', 3)
      .attr('fill', (d) => (d.prodScore < similarityThreshold ? '#dc2626' : '#0f766e'));
  }, [samples, containerWidth, similarityThreshold]);

  const handleRunBenchmark = () => {
    setIsRunningBenchmark(true);
    window.setTimeout(() => {
      setIsRunningBenchmark(false);
      recordAuditEvent({
        category: 'Configuration Change',
        severity: 'Info',
        sourceModule: 'Shadow Benchmark',
        action: 'Executed Real-Time Shadow Benchmark Evaluation',
        resource: `${prodModel} vs ${goldModel}`,
        details: `Ran comparative evaluation across 5 golden test prompts. Found ${kpis.degradedCount} degradation alerts.`,
      });
      notify(
        `Completed shadow benchmark sweep. ${kpis.degradedCount} prompt workflows flagged for degradation.`
      );
    }, 900);
  };

  const notify = (msg: string) => {
    // handled via audit log & notification banner
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500">
            {companyName} <span aria-hidden="true">·</span> Product Ops &amp; Gold Standard Evaluation
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            Shadow Benchmark Module
          </h1>
          <p className="mt-1 text-sm text-slate-600 max-w-2xl">
            Automatically shadows production traffic against a controlled, high-fidelity 'gold standard' model to visualize semantic quality degradation metrics and unit-economic savings in real-time.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleRunBenchmark}
            disabled={isRunningBenchmark}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Play className={`h-3.5 w-3.5 ${isRunningBenchmark ? 'animate-spin' : ''}`} />
            {isRunningBenchmark ? 'Running Shadow Sweep...' : 'Run Shadow Benchmark'}
          </button>
          <button
            type="button"
            onClick={() => onNavigate('benchmark')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            Model Benchmark Studio
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Gold Standard (Baseline)</p>
          <p className="mt-2 text-base font-semibold text-slate-900 truncate">
            {goldModel}
          </p>
          <p className="mt-1.5 font-mono text-xs text-slate-500 tabular-nums">
            Mean Score: {kpis.avgGold.toFixed(1)}%
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Production (Shadow)</p>
          <p className="mt-2 text-base font-semibold text-teal-700 truncate">
            {prodModel}
          </p>
          <p className="mt-1.5 font-mono text-xs text-slate-500 tabular-nums">
            Mean Score: {kpis.avgProd.toFixed(1)}%
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Degradation Alerts</p>
          <p
            className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${
              kpis.degradedCount > 0 ? 'text-red-700' : 'text-emerald-700'
            }`}
          >
            {kpis.degradedCount}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            Below {similarityThreshold}% similarity floor
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Est. Monthly Savings</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatCurrency(kpis.totalSavingsMonthly)}/mo
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            By routing to economy tier
          </p>
        </div>
      </div>

      {/* Model Pair Selector & Threshold Controls */}
      <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-col gap-4 border-b border-slate-100 pb-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <div>
              <label htmlFor="gold-mod" className="block font-medium text-slate-600">
                Gold Standard Reference Model
              </label>
              <select
                id="gold-mod"
                value={goldModel}
                onChange={(e) => setGoldModel(e.target.value)}
                className="mt-1 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 focus:outline-none"
              >
                <option value="Claude 3.7 Sonnet (Frontier Gold)">
                  Claude 3.7 Sonnet (Frontier Gold)
                </option>
                <option value="GPT-4o (Frontier Gold)">GPT-4o (Frontier Gold)</option>
              </select>
            </div>

            <div>
              <label htmlFor="prod-mod" className="block font-medium text-slate-600">
                Production Shadow Model
              </label>
              <select
                id="prod-mod"
                value={prodModel}
                onChange={(e) => setProdModel(e.target.value)}
                className="mt-1 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 focus:outline-none"
              >
                <option value="Gemini 2.5 Flash (Economy Router)">
                  Gemini 2.5 Flash (Economy Router)
                </option>
                <option value="GPT-4o Mini">GPT-4o Mini</option>
                <option value="Claude 3.5 Haiku">Claude 3.5 Haiku</option>
                <option value="Llama 3.3 70B (Groq LPU)">Llama 3.3 70B (Groq)</option>
              </select>
            </div>
          </div>

          <div className="flex items-center gap-3 text-xs">
            <label htmlFor="sim-thresh" className="font-medium text-slate-600 whitespace-nowrap">
              Quality Floor:
            </label>
            <input
              id="sim-thresh"
              type="range"
              min={75}
              max={95}
              step={1}
              value={similarityThreshold}
              onChange={(e) => setSimilarityThreshold(Number(e.target.value))}
              className="w-28 accent-teal-700 cursor-pointer"
            />
            <span className="font-mono font-semibold text-slate-900 tabular-nums">
              {similarityThreshold}%
            </span>
          </div>
        </div>

        {/* D3 Chart Container */}
        <div ref={containerRef} className="w-full overflow-x-auto pt-2">
          <div className="flex items-center justify-between text-xs text-slate-500 px-2 pb-1">
            <span className="font-semibold text-slate-700">
              D3 Quality Comparison (Ghost = Gold Standard · Teal/Red = Production Score)
            </span>
            <span className="font-mono text-[11px]">
              Red bar = Below {similarityThreshold}% similarity threshold
            </span>
          </div>
          <svg
            ref={svgRef}
            role="img"
            aria-label="D3 shadow benchmark quality comparison chart"
            className="block w-full"
          />
        </div>
      </div>

      {/* Sample Output Inspector & Side-by-Side Diff */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-5 space-y-3">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="text-base font-semibold text-slate-900">
              Evaluated Test Prompt Samples
            </h2>
            <p className="text-xs text-slate-500">
              Select any sample to inspect output divergence
            </p>
          </div>

          <div className="space-y-2">
            {samples.map((s) => {
              const isSelected = s.id === selectedSampleId;
              const isDegraded = s.prodScore < similarityThreshold;
              return (
                <div
                  key={s.id}
                  onClick={() => setSelectedSampleId(s.id)}
                  className={`cursor-pointer rounded-lg border p-3 transition-colors ${
                    isSelected
                      ? 'border-teal-600 bg-teal-50/40'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900 truncate">
                      {s.promptTitle}
                    </span>
                    <span
                      className={`font-mono text-[11px] font-bold tabular-nums shrink-0 ${
                        isDegraded ? 'text-red-700' : 'text-emerald-700'
                      }`}
                    >
                      {s.prodScore}% sim
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
                    <span>{s.workflowType}</span>
                    <span className="font-mono text-teal-700">
                      Saved {formatCurrency(Math.abs(s.costDeltaUsd))} / call
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Side-by-Side Output Diff */}
        <div className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <p className="text-xs font-medium text-teal-700">
                Output Divergence Inspector
              </p>
              <h2 className="text-base font-semibold text-slate-900">
                {selectedSample.promptTitle}
              </h2>
            </div>
            <span
              className={`rounded px-2.5 py-1 text-xs font-medium ${
                selectedSample.prodScore >= similarityThreshold
                  ? 'bg-emerald-50 text-emerald-800'
                  : 'bg-red-50 text-red-800'
              }`}
            >
              Similarity: {selectedSample.prodScore}% (Gold: {selectedSample.goldScore}%)
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-md border border-slate-200 bg-slate-50 p-3.5 space-y-1.5">
              <div className="text-xs font-semibold text-slate-700">
                Gold Standard ({goldModel})
              </div>
              <pre className="max-h-40 overflow-auto rounded bg-white p-2.5 font-mono text-[11px] leading-relaxed text-slate-800 whitespace-pre-wrap">
                {selectedSample.goldStandardOutput}
              </pre>
            </div>

            <div className="rounded-md border border-slate-200 bg-slate-50 p-3.5 space-y-1.5">
              <div className="text-xs font-semibold text-slate-700">
                Production Shadow ({prodModel})
              </div>
              <pre
                className={`max-h-40 overflow-auto rounded bg-white p-2.5 font-mono text-[11px] leading-relaxed whitespace-pre-wrap ${
                  selectedSample.prodScore < similarityThreshold
                    ? 'text-red-700 border border-red-200 bg-red-50/30'
                    : 'text-slate-800'
                }`}
              >
                {selectedSample.productionOutput}
              </pre>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-md bg-slate-50 px-4 py-3 text-xs">
            <span className="text-slate-600">
              Cost &amp; Latency Delta vs Gold Standard:
            </span>
            <span className="font-mono font-semibold text-slate-900 tabular-nums">
              {formatCurrency(Math.abs(selectedSample.costDeltaUsd))} saved / call ·{' '}
              {selectedSample.latencyDeltaMs}ms faster
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
