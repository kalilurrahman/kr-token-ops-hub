import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import {
  ArrowDownRight,
  Copy,
  GitBranch,
  Plus,
  Trash2,
} from 'lucide-react';
import { FeaturePolicy } from '../types/tokenops';
import { computeFeatureCost, formatCurrency } from '../utils/costCalculator';
import { useGlobalAuditLog } from './GlobalAuditLogProvider';

interface WhatIfCostSimulatorProps {
  companyName: string;
  features: FeaturePolicy[];
  embedded?: boolean;
}

type PricingTierModel =
  | 'on_demand'
  | 'reserved_1yr'
  | 'reserved_3yr'
  | 'hybrid_ptu_batch';

interface ScenarioBranch {
  id: string;
  name: string;
  pricingModel: PricingTierModel;
  monthlyGrowthPct: number;
  forceSmartRouting: boolean;
  forceSemanticCache: boolean;
  forcePrefixCache: boolean;
  batchOffloadEligible: boolean;
  reservedCommitSharePct: number;
}

const PRICING_MODEL_META: Record<
  PricingTierModel,
  { label: string; discountPct: number; commitmentNote: string }
> = {
  on_demand: {
    label: 'On-Demand Pay-As-You-Go',
    discountPct: 0,
    commitmentNote: 'Zero commit · standard token list rates',
  },
  reserved_1yr: {
    label: '1-Year Reserved PTU',
    discountPct: 0.32,
    commitmentNote: '32% off committed throughput · 12-mo term',
  },
  reserved_3yr: {
    label: '3-Year Enterprise Commit',
    discountPct: 0.48,
    commitmentNote: '48% off committed throughput · 36-mo term',
  },
  hybrid_ptu_batch: {
    label: 'Reserved PTU + Async Batch Pool',
    discountPct: 0.41,
    commitmentNote: '41% blended discount · PTU real-time + 50% batch queue',
  },
};

const BRANCH_COLORS = ['#0f172a', '#0f766e', '#2563eb', '#d97706', '#7c3aed'];

const INITIAL_BRANCHES: ScenarioBranch[] = [
  {
    id: 'branch-baseline',
    name: 'Current Ledger State (On-Demand)',
    pricingModel: 'on_demand',
    monthlyGrowthPct: 4,
    forceSmartRouting: false,
    forceSemanticCache: false,
    forcePrefixCache: false,
    batchOffloadEligible: false,
    reservedCommitSharePct: 0,
  },
  {
    id: 'branch-reserved-1yr',
    name: 'Branch A: 1-Yr Reserved PTU (80% Commit)',
    pricingModel: 'reserved_1yr',
    monthlyGrowthPct: 4,
    forceSmartRouting: true,
    forceSemanticCache: true,
    forcePrefixCache: true,
    batchOffloadEligible: false,
    reservedCommitSharePct: 80,
  },
  {
    id: 'branch-hybrid-max',
    name: 'Branch B: Hybrid PTU + Batch Offload',
    pricingModel: 'hybrid_ptu_batch',
    monthlyGrowthPct: 4,
    forceSmartRouting: true,
    forceSemanticCache: true,
    forcePrefixCache: true,
    batchOffloadEligible: true,
    reservedCommitSharePct: 85,
  },
];

interface BranchProjection {
  branch: ScenarioBranch;
  month1SpendUsd: number;
  annualProjectedUsd: number;
  unoptimizedAnnualUsd: number;
  annualSavingsVsCurrentUsd: number;
  monthlySeries: number[];
}

function simulateBranch(
  branch: ScenarioBranch,
  features: FeaturePolicy[]
): Omit<BranchProjection, 'annualSavingsVsCurrentUsd'> {
  let month1Base = 0;
  let month1Opt = 0;

  features.forEach((f) => {
    const simulatedFeature: FeaturePolicy = {
      ...f,
      smartRoutingEnabled: branch.forceSmartRouting ? true : f.smartRoutingEnabled,
      semanticCacheEnabled: branch.forceSemanticCache
        ? true
        : f.semanticCacheEnabled,
      prefixCacheEnabled: branch.forcePrefixCache ? true : f.prefixCacheEnabled,
      batchOffloadEnabled:
        branch.batchOffloadEligible &&
        (f.workflowType === 'Summarization' || f.workflowType === 'Extraction')
          ? true
          : f.batchOffloadEnabled,
    };

    const rawCost = computeFeatureCost(f, 1);
    const simCost = computeFeatureCost(simulatedFeature, 1);

    month1Base += rawCost.baselineUsd;
    month1Opt += simCost.optimizedUsd;
  });

  const pricingMeta = PRICING_MODEL_META[branch.pricingModel];
  const coveredFraction =
    branch.pricingModel === 'on_demand'
      ? 0
      : Math.min(1, Math.max(0, branch.reservedCommitSharePct / 100));
  const effectivePricingDiscount = coveredFraction * pricingMeta.discountPct;

  const discountedMonth1 = month1Opt * (1 - effectivePricingDiscount);

  const monthlySeries: number[] = [];
  let annualProjectedUsd = 0;
  let unoptimizedAnnualUsd = 0;
  const g = branch.monthlyGrowthPct / 100;

  for (let m = 0; m < 12; m += 1) {
    const growthFactor = Math.pow(1 + g, m);
    const mSpend = discountedMonth1 * growthFactor;
    monthlySeries.push(mSpend);
    annualProjectedUsd += mSpend;
    unoptimizedAnnualUsd += month1Base * growthFactor;
  }

  return {
    branch,
    month1SpendUsd: discountedMonth1,
    annualProjectedUsd,
    unoptimizedAnnualUsd,
    monthlySeries,
  };
}

export const WhatIfCostSimulator: React.FC<WhatIfCostSimulatorProps> = ({
  companyName,
  features,
  embedded = false,
}) => {
  const { recordAuditEvent } = useGlobalAuditLog();
  const [branches, setBranches] = useState<ScenarioBranch[]>(INITIAL_BRANCHES);
  const [activeBranchId, setActiveBranchId] = useState<string>(
    INITIAL_BRANCHES[1].id
  );
  const [newBranchName, setNewBranchName] = useState('');

  const chartWrapperRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [chartWidth, setChartWidth] = useState(720);

  useEffect(() => {
    const el = chartWrapperRef.current;
    if (!el) return;
    const update = () => {
      setChartWidth(Math.max(360, Math.floor(el.getBoundingClientRect().width)));
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const projections: BranchProjection[] = useMemo(() => {
    const rawList = branches.map((b) => simulateBranch(b, features));
    const currentAnnual =
      rawList[0]?.annualProjectedUsd ??
      simulateBranch(INITIAL_BRANCHES[0], features).annualProjectedUsd;

    return rawList.map((item) => ({
      ...item,
      annualSavingsVsCurrentUsd: currentAnnual - item.annualProjectedUsd,
    }));
  }, [branches, features]);

  const activeProjection =
    projections.find((p) => p.branch.id === activeBranchId) ?? projections[0];

  const activeBranch = activeProjection.branch;

  // Render D3 12-Month Scenario Branch Trajectory Chart
  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;

    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();

    const height = 260;
    const margin = { top: 18, right: 24, bottom: 34, left: 68 };
    const innerW = Math.max(240, chartWidth - margin.left - margin.right);
    const innerH = height - margin.top - margin.bottom;

    const g = svg
      .attr('width', chartWidth)
      .attr('height', height)
      .append('g')
      .attr('transform', `translate(${margin.left},${margin.top})`);

    const months = d3.range(1, 13);
    const maxY =
      d3.max(projections, (p) => d3.max(p.monthlySeries)) ?? 10000;

    const x = d3
      .scaleLinear()
      .domain([1, 12])
      .range([0, innerW]);

    const y = d3
      .scaleLinear()
      .domain([0, maxY * 1.1])
      .nice()
      .range([innerH, 0]);

    // Horizontal grid lines
    g.append('g')
      .call(
        d3
          .axisLeft(y)
          .ticks(5)
          .tickSize(-innerW)
          .tickFormat(() => '')
      )
      .call((grid) => grid.select('.domain').remove())
      .call((grid) =>
        grid
          .selectAll('line')
          .attr('stroke', '#f1f5f9')
          .attr('stroke-dasharray', '3,3')
      );

    const xAxis = d3
      .axisBottom(x)
      .ticks(12)
      .tickFormat((d) => `M${d}`);

    const yAxis = d3
      .axisLeft(y)
      .ticks(5)
      .tickFormat((d) => `$${d3.format('~s')(Number(d))}`);

    const xG = g
      .append('g')
      .attr('transform', `translate(0,${innerH})`)
      .call(xAxis);
    xG.select('.domain').attr('stroke', '#cbd5e1');
    xG.selectAll('text')
      .attr('fill', '#64748b')
      .attr('font-size', '11px')
      .attr('font-family', 'ui-monospace, SFMono-Regular, Menlo, monospace');

    const yG = g.append('g').call(yAxis);
    yG.select('.domain').remove();
    yG.selectAll('line').remove();
    yG.selectAll('text')
      .attr('fill', '#64748b')
      .attr('font-size', '11px')
      .attr('font-family', 'ui-monospace, SFMono-Regular, Menlo, monospace');

    const lineGen = d3
      .line<number>()
      .x((_, idx) => x(months[idx]))
      .y((val) => y(val))
      .curve(d3.curveMonotoneX);

    projections.forEach((proj, idx) => {
      const color = BRANCH_COLORS[idx % BRANCH_COLORS.length];
      const isSelected = proj.branch.id === activeBranch.id;

      g.append('path')
        .datum(proj.monthlySeries)
        .attr('fill', 'none')
        .attr('stroke', color)
        .attr('stroke-width', isSelected ? 3 : 1.75)
        .attr('stroke-opacity', isSelected ? 1 : 0.55)
        .attr('d', lineGen);

      g.selectAll(`.pt-${idx}`)
        .data(proj.monthlySeries)
        .enter()
        .append('circle')
        .attr('cx', (_, mIdx) => x(months[mIdx]))
        .attr('cy', (val) => y(val))
        .attr('r', isSelected ? 3.5 : 2)
        .attr('fill', color)
        .attr('fill-opacity', isSelected ? 1 : 0.6);
    });
  }, [chartWidth, projections, activeBranch.id]);

  const updateActiveBranch = (patch: Partial<ScenarioBranch>) => {
    setBranches((prev) =>
      prev.map((b) => (b.id === activeBranch.id ? { ...b, ...patch } : b))
    );
  };

  const handleCreateBranch = () => {
    const label =
      newBranchName.trim() ||
      `Branch ${String.fromCharCode(65 + branches.length - 1)}: Custom Reserved`;
    const created: ScenarioBranch = {
      ...activeBranch,
      id: `branch-${Date.now()}`,
      name: label,
    };
    setBranches((prev) => [...prev, created]);
    setActiveBranchId(created.id);
    setNewBranchName('');

    recordAuditEvent({
      category: 'Configuration Change',
      severity: 'Info',
      sourceModule: 'What-If Cost Simulator',
      action: 'Created FinOps Scenario Branch',
      resource: label,
      details: `Cloned pricing model (${PRICING_MODEL_META[created.pricingModel].label}) at ${created.reservedCommitSharePct}% commit coverage.`,
    });
  };

  const handleCloneActiveBranch = () => {
    const clonedName = `${activeBranch.name} (Copy)`;
    const created: ScenarioBranch = {
      ...activeBranch,
      id: `branch-${Date.now()}`,
      name: clonedName,
    };
    setBranches((prev) => [...prev, created]);
    setActiveBranchId(created.id);
  };

  const handleDeleteBranch = (id: string) => {
    if (branches.length <= 1 || id === 'branch-baseline') return;
    const remaining = branches.filter((b) => b.id !== id);
    setBranches(remaining);
    if (activeBranchId === id) {
      setActiveBranchId(remaining[0].id);
    }
  };

  return (
    <section
      className={
        embedded
          ? 'rounded-lg border border-slate-200 bg-white p-5 space-y-5'
          : 'space-y-6'
      }
    >
      {/* Header */}
      <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500">
            {companyName} <span aria-hidden="true">·</span> Multi-Branch Annual FinOps Modeling
          </p>
          <h2
            className={
              embedded
                ? 'mt-0.5 text-lg font-semibold text-slate-900'
                : 'mt-1 text-2xl font-semibold tracking-tight text-slate-900'
            }
          >
            What-If Cost Simulator &amp; Scenario Branches
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={newBranchName}
            onChange={(e) => setNewBranchName(e.target.value)}
            placeholder="New branch name..."
            className="w-48 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none"
          />
          <button
            type="button"
            onClick={handleCreateBranch}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            New Scenario Branch
          </button>
          <button
            type="button"
            onClick={handleCloneActiveBranch}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Copy className="h-3.5 w-3.5" />
            Clone Active
          </button>
        </div>
      </div>

      {/* Scenario Branch Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {projections.map((proj, idx) => {
          const isSelected = proj.branch.id === activeBranch.id;
          return (
            <button
              key={proj.branch.id}
              type="button"
              onClick={() => setActiveBranchId(proj.branch.id)}
              className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                isSelected
                  ? 'border-teal-700 bg-teal-50/70 text-teal-950'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <GitBranch className="h-3.5 w-3.5 text-teal-700" />
              <span>
                {idx === 0 ? 'main' : `branch-${idx}`} / {proj.branch.name}
              </span>
              <span className="font-mono text-slate-500 tabular-nums">
                ({formatCurrency(proj.annualProjectedUsd)}/yr)
              </span>
            </button>
          );
        })}
      </div>

      {/* Main Split: Branch Controls + D3 Annual Projection */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Branch Configuration Controls */}
        <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4 lg:col-span-5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                {activeBranch.name}
              </h3>
              <p className="text-xs text-slate-500">
                {PRICING_MODEL_META[activeBranch.pricingModel].commitmentNote}
              </p>
            </div>
            {activeBranch.id !== 'branch-baseline' && (
              <button
                type="button"
                onClick={() => handleDeleteBranch(activeBranch.id)}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50 whitespace-nowrap shrink-0"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete
              </button>
            )}
          </div>

          {/* Pricing Model Selector */}
          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-700">
              Pricing &amp; Commitment Model
            </label>
            <div className="grid grid-cols-1 gap-2">
              {(Object.keys(PRICING_MODEL_META) as PricingTierModel[]).map(
                (modelKey) => {
                  const meta = PRICING_MODEL_META[modelKey];
                  const selected = activeBranch.pricingModel === modelKey;
                  return (
                    <button
                      key={modelKey}
                      type="button"
                      onClick={() =>
                        updateActiveBranch({
                          pricingModel: modelKey,
                          reservedCommitSharePct:
                            modelKey === 'on_demand'
                              ? 0
                              : Math.max(70, activeBranch.reservedCommitSharePct),
                        })
                      }
                      className={`flex items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                        selected
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span className="font-medium">{meta.label}</span>
                      <span
                        className={`font-mono tabular-nums ${
                          selected ? 'text-teal-300' : 'text-teal-700'
                        }`}
                      >
                        {meta.discountPct > 0
                          ? `-${Math.round(meta.discountPct * 100)}% rate`
                          : 'List rate'}
                      </span>
                    </button>
                  );
                }
              )}
            </div>
          </div>

          {/* Sliders */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <div className="flex justify-between text-xs">
                <label
                  htmlFor="commit-share-slider"
                  className="font-medium text-slate-700"
                >
                  Committed Coverage
                </label>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {activeBranch.pricingModel === 'on_demand'
                    ? '0%'
                    : `${activeBranch.reservedCommitSharePct}%`}
                </span>
              </div>
              <input
                id="commit-share-slider"
                type="range"
                min={0}
                max={100}
                step={5}
                disabled={activeBranch.pricingModel === 'on_demand'}
                value={
                  activeBranch.pricingModel === 'on_demand'
                    ? 0
                    : activeBranch.reservedCommitSharePct
                }
                onChange={(e) =>
                  updateActiveBranch({
                    reservedCommitSharePct: Number(e.target.value),
                  })
                }
                className="mt-1.5 w-full accent-teal-700 disabled:opacity-40"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs">
                <label
                  htmlFor="growth-rate-slider"
                  className="font-medium text-slate-700"
                >
                  MoM Token Growth
                </label>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  +{activeBranch.monthlyGrowthPct}%/mo
                </span>
              </div>
              <input
                id="growth-rate-slider"
                type="range"
                min={0}
                max={15}
                step={1}
                value={activeBranch.monthlyGrowthPct}
                onChange={(e) =>
                  updateActiveBranch({
                    monthlyGrowthPct: Number(e.target.value),
                  })
                }
                className="mt-1.5 w-full accent-teal-700"
              />
            </div>
          </div>

          {/* Optimization Policy Overrides */}
          <div className="space-y-2 border-t border-slate-100 pt-3">
            <p className="text-xs font-medium text-slate-700">
              Runtime Optimization Toggles across All Workloads
            </p>
            <div className="grid grid-cols-2 gap-2 text-xs">
              {[
                {
                  key: 'forceSmartRouting' as const,
                  label: '100% Smart Router',
                },
                {
                  key: 'forceSemanticCache' as const,
                  label: 'Global Semantic Cache',
                },
                {
                  key: 'forcePrefixCache' as const,
                  label: 'System Prefix Caching',
                },
                {
                  key: 'batchOffloadEligible' as const,
                  label: 'Async Batch Offload',
                },
              ].map((item) => {
                const enabled = activeBranch[item.key];
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() =>
                      updateActiveBranch({ [item.key]: !enabled })
                    }
                    className={`flex items-center justify-between rounded-md border px-2.5 py-2 font-medium transition-colors ${
                      enabled
                        ? 'border-teal-700 bg-teal-50 text-teal-900'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <span className="truncate">{item.label}</span>
                    <span className="font-mono text-[11px] tabular-nums">
                      {enabled ? 'ON' : 'OFF'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right: KPI Impact & D3 Multi-Branch Chart */}
        <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4 lg:col-span-7">
          <div className="grid grid-cols-1 gap-4 border-b border-slate-100 pb-4 sm:grid-cols-3">
            <div>
              <p className="text-xs text-slate-500">Month-1 Run Rate</p>
              <p className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
                {formatCurrency(activeProjection.month1SpendUsd)}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">12-Month Annual Projection</p>
              <p className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
                {formatCurrency(activeProjection.annualProjectedUsd)}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">
                Annual Delta vs. Current Ledger
              </p>
              <p
                className={`mt-1 inline-flex items-center gap-1 font-mono text-xl font-semibold tabular-nums ${
                  activeProjection.annualSavingsVsCurrentUsd >= 0
                    ? 'text-teal-700'
                    : 'text-amber-700'
                }`}
              >
                {activeProjection.annualSavingsVsCurrentUsd > 0 && (
                  <ArrowDownRight className="h-4 w-4" />
                )}
                {activeProjection.annualSavingsVsCurrentUsd >= 0
                  ? `${formatCurrency(activeProjection.annualSavingsVsCurrentUsd)} saved`
                  : `+${formatCurrency(Math.abs(activeProjection.annualSavingsVsCurrentUsd))}`}
              </p>
            </div>
          </div>

          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">
                12-Month Cumulative Trajectory by Scenario Branch (D3)
              </h3>
              <span className="text-xs text-slate-500">
                Highlighted curve = selected branch
              </span>
            </div>
            <div ref={chartWrapperRef} className="mt-3 w-full">
              <svg
                ref={svgRef}
                role="img"
                aria-label="D3 12-month cost projection across scenario branches"
                className="block"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Side-by-Side Scenario Branch Comparison Table */}
      <div className="rounded-lg border border-slate-200 bg-white overflow-x-auto">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
              <th className="px-5 py-2.5 font-medium">Scenario Branch</th>
              <th className="px-4 py-2.5 font-medium">Pricing Model</th>
              <th className="px-4 py-2.5 text-right font-medium">Commit %</th>
              <th className="px-4 py-2.5 text-right font-medium">MoM Growth</th>
              <th className="px-4 py-2.5 text-right font-medium">Month 1</th>
              <th className="px-4 py-2.5 text-right font-medium">
                12-Mo Annualized
              </th>
              <th className="px-5 py-2.5 text-right font-medium">
                Net Annual Impact
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {projections.map((proj) => {
              const isSelected = proj.branch.id === activeBranch.id;
              return (
                <tr
                  key={proj.branch.id}
                  onClick={() => setActiveBranchId(proj.branch.id)}
                  className={`cursor-pointer transition-colors ${
                    isSelected ? 'bg-teal-50/50' : 'hover:bg-slate-50'
                  }`}
                >
                  <td className="px-5 py-3 font-semibold text-slate-900">
                    {proj.branch.name}
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {PRICING_MODEL_META[proj.branch.pricingModel].label}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-slate-700 tabular-nums">
                    {proj.branch.pricingModel === 'on_demand'
                      ? '0%'
                      : `${proj.branch.reservedCommitSharePct}%`}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-slate-700 tabular-nums">
                    +{proj.branch.monthlyGrowthPct}%
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-slate-800 tabular-nums">
                    {formatCurrency(proj.month1SpendUsd)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                    {formatCurrency(proj.annualProjectedUsd)}
                  </td>
                  <td
                    className={`px-5 py-3 text-right font-mono font-semibold tabular-nums ${
                      proj.annualSavingsVsCurrentUsd > 0
                        ? 'text-teal-700'
                        : proj.annualSavingsVsCurrentUsd < 0
                        ? 'text-amber-700'
                        : 'text-slate-500'
                    }`}
                  >
                    {proj.annualSavingsVsCurrentUsd > 0
                      ? `-${formatCurrency(proj.annualSavingsVsCurrentUsd)}`
                      : proj.annualSavingsVsCurrentUsd < 0
                      ? `+${formatCurrency(Math.abs(proj.annualSavingsVsCurrentUsd))}`
                      : 'Baseline'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
};
