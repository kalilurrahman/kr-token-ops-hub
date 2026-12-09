import React, { useMemo, useState } from 'react';
import { Download, FileText } from 'lucide-react';
import { ROADMAP_MARKDOWN_SPEC, ROADMAP_PHASES } from '../data/mockData';
import { formatCurrency } from '../utils/costCalculator';

interface CommercialRoadmapViewProps {
  onDownloadMarkdown: () => void;
}

export const CommercialRoadmapView: React.FC<CommercialRoadmapViewProps> = ({
  onDownloadMarkdown,
}) => {
  const [monthlySpendUsd, setMonthlySpendUsd] = useState(12000);
  const [capturePct, setCapturePct] = useState(42);
  const [includeMarginAddon, setIncludeMarginAddon] = useState(true);
  const [useGainshare, setUseGainshare] = useState(false);
  const [activePhaseId, setActivePhaseId] = useState(ROADMAP_PHASES[0].id);
  const [showMarkdownPreview, setShowMarkdownPreview] = useState(false);

  const roi = useMemo(() => {
    const grossSavings = monthlySpendUsd * (capturePct / 100);

    let basePlanName = 'Starter';
    let basePlanPrice = 79;

    if (monthlySpendUsd > 25000) {
      basePlanName = 'Scale';
      basePlanPrice = 999;
    } else if (monthlySpendUsd > 5000) {
      basePlanName = 'Growth';
      basePlanPrice = 299;
    }

    const effectiveFee = useGainshare
      ? 99 + grossSavings * 0.12
      : basePlanPrice + (includeMarginAddon && basePlanName === 'Growth' ? 199 : 0);

    const netCustomerBenefit = grossSavings - effectiveFee;
    const multiple = effectiveFee > 0 ? grossSavings / effectiveFee : 0;

    return {
      grossSavings,
      basePlanName,
      effectiveFee,
      netCustomerBenefit,
      multiple,
    };
  }, [monthlySpendUsd, capturePct, includeMarginAddon, useGainshare]);

  const activePhase =
    ROADMAP_PHASES.find((p) => p.id === activePhaseId) ?? ROADMAP_PHASES[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Commercialization &amp; Build Plan <span aria-hidden="true">·</span> SMB Packaging, Upsell &amp; 24-Week Execution
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            Pricing Architecture &amp; Engineering Roadmap
          </h1>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setShowMarkdownPreview((v) => !v)}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <FileText className="h-3.5 w-3.5" />
            {showMarkdownPreview ? 'Hide Markdown Spec' : 'View Markdown Spec'}
          </button>
          <button
            type="button"
            onClick={onDownloadMarkdown}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Download Roadmap (.md)
          </button>
        </div>
      </div>

      {showMarkdownPreview && (
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="text-base font-semibold text-slate-900">
              TOKENOPS_ATLAS_PRODUCT_ROADMAP.md
            </h2>
            <span className="text-xs text-slate-500">
              Saved in workspace root
            </span>
          </div>
          <pre className="mt-3 max-h-96 overflow-y-auto rounded-md border border-slate-200 bg-slate-50 p-4 font-mono text-xs leading-relaxed text-slate-800 whitespace-pre-wrap">
            {ROADMAP_MARKDOWN_SPEC}
          </pre>
        </div>
      )}

      {/* Interactive Packaging & Upsell ROI Simulator */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-6">
          <h2 className="text-base font-semibold text-slate-900">
            SMB Commercial Packaging &amp; Upsell Simulator
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Model net customer savings and TokenOps Atlas monetization across spend bands
          </p>

          <div className="mt-4 space-y-4">
            <div>
              <div className="flex justify-between text-xs">
                <label htmlFor="smb-spend" className="font-medium text-slate-700">
                  Prospect Monthly AI API Spend
                </label>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {formatCurrency(monthlySpendUsd)}/mo
                </span>
              </div>
              <input
                id="smb-spend"
                type="range"
                min={1000}
                max={60000}
                step={1000}
                value={monthlySpendUsd}
                onChange={(e) => setMonthlySpendUsd(Number(e.target.value))}
                className="mt-2 w-full accent-teal-700"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs">
                <label htmlFor="capture-pct" className="font-medium text-slate-700">
                  Verified Optimization Capture Rate
                </label>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {capturePct}%
                </span>
              </div>
              <input
                id="capture-pct"
                type="range"
                min={25}
                max={60}
                step={1}
                value={capturePct}
                onChange={(e) => setCapturePct(Number(e.target.value))}
                className="mt-2 w-full accent-teal-700"
              />
            </div>

            <div className="flex flex-wrap gap-3 pt-1">
              <button
                type="button"
                onClick={() => setIncludeMarginAddon((v) => !v)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                  includeMarginAddon
                    ? 'bg-slate-900 text-white'
                    : 'border border-slate-200 bg-white text-slate-700'
                }`}
              >
                SaaS Margin Add-on (+$199/mo)
              </button>
              <button
                type="button"
                onClick={() => setUseGainshare((v) => !v)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                  useGainshare
                    ? 'bg-teal-700 text-white'
                    : 'border border-slate-200 bg-white text-slate-700'
                }`}
              >
                Gainshare Pricing ($99 + 12% savings)
              </button>
            </div>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-6">
          <h2 className="text-base font-semibold text-slate-900">
            Unit Economics &amp; Payback Summary
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Recommended Tier: {useGainshare ? 'Gainshare Bridge' : roi.basePlanName}
          </p>

          <div className="mt-4 grid grid-cols-2 gap-4 border-y border-slate-100 py-4">
            <div>
              <p className="text-xs text-slate-500">Gross AI Spend Saved</p>
              <p className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
                {formatCurrency(roi.grossSavings)}/mo
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">TokenOps Monthly Fee (MRR)</p>
              <p className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
                {formatCurrency(roi.effectiveFee)}/mo
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Net Customer Profit Kept</p>
              <p className="mt-1 font-mono text-xl font-semibold text-teal-700 tabular-nums">
                {formatCurrency(roi.netCustomerBenefit)}/mo
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Customer ROI Multiple</p>
              <p className="mt-1 font-mono text-xl font-semibold text-emerald-700 tabular-nums">
                {roi.multiple.toFixed(1)}x payback
              </p>
            </div>
          </div>

          <p className="mt-3 text-xs text-slate-600">
            Upsell Trigger: When tracked monthly AI spend approaches the tier cap or blocked loop savings exceed subscription cost, surface a 1-click annual Growth/Scale upgrade prompt.
          </p>
        </div>
      </div>

      {/* Concrete Tier Matrix */}
      <div className="rounded-lg border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">
            Commercial Tier Matrix (Concrete Limits)
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                <th className="px-5 py-2.5 font-medium">Dimension</th>
                <th className="px-4 py-2.5 font-medium">Audit ($0) · Evaluation</th>
                <th className="px-4 py-2.5 font-medium">Starter ($79/mo) · Early Startups</th>
                <th className="px-4 py-2.5 font-medium">Growth ($299/mo) · Scaling SMBs</th>
                <th className="px-5 py-2.5 font-medium">Scale ($999/mo) · Mid-Market SaaS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              <tr>
                <td className="px-5 py-3 font-medium text-slate-900">Tracked AI Spend Cap</td>
                <td className="px-4 py-3 font-mono text-slate-600 tabular-nums">$500/mo + CSV</td>
                <td className="px-4 py-3 font-mono text-slate-800 tabular-nums">Up to $5,000/mo</td>
                <td className="px-4 py-3 font-mono text-slate-800 tabular-nums">Up to $25,000/mo</td>
                <td className="px-5 py-3 font-mono text-slate-800 tabular-nums">Up to $100,000/mo</td>
              </tr>
              <tr>
                <td className="px-5 py-3 font-medium text-slate-900">Smart Model Router</td>
                <td className="px-4 py-3 text-slate-500">Simulation only</td>
                <td className="px-4 py-3 text-slate-500">1 rule / workspace</td>
                <td className="px-4 py-3 text-slate-900">Unlimited + Schema Fallback</td>
                <td className="px-5 py-3 text-slate-900">Unlimited + Custom Classifiers</td>
              </tr>
              <tr>
                <td className="px-5 py-3 font-medium text-slate-900">Caching &amp; Batch Offload</td>
                <td className="px-4 py-3 text-slate-500">Estimated in report</td>
                <td className="px-4 py-3 text-slate-700">Exact hash cache</td>
                <td className="px-4 py-3 text-slate-900">Semantic + Prefix + Batch API</td>
                <td className="px-5 py-3 text-slate-900">Dedicated Vector Namespace</td>
              </tr>
              <tr>
                <td className="px-5 py-3 font-medium text-slate-900">Shadow Replay &amp; Evals</td>
                <td className="px-4 py-3 text-slate-500">Not included</td>
                <td className="px-4 py-3 text-slate-700">50 traces/mo</td>
                <td className="px-4 py-3 text-slate-900">5,000 traces/mo + PR Diffs</td>
                <td className="px-5 py-3 text-slate-900">50,000 traces/mo + Custom Judge</td>
              </tr>
              <tr>
                <td className="px-5 py-3 font-medium text-slate-900">Governance &amp; Margins</td>
                <td className="px-4 py-3 text-slate-500">1 user</td>
                <td className="px-4 py-3 text-slate-700">Hard caps + Slack alerts</td>
                <td className="px-4 py-3 text-slate-700">Add-on: Customer Margin (+$199)</td>
                <td className="px-5 py-3 text-slate-900">Customer COGS + PII + Self-Host</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* 24-Week Engineering Roadmap Explorer */}
      <div className="rounded-lg border border-slate-200 bg-white p-5">
        <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              24-Week Product Engineering Build Plan
            </h2>
            <p className="text-xs text-slate-500">
              Select a phase to inspect architecture components, deliverables, and exit criteria
            </p>
          </div>

          <div className="inline-flex flex-wrap items-center rounded-lg border border-slate-200 bg-slate-50 p-1">
            {ROADMAP_PHASES.map((phase) => (
              <button
                key={phase.id}
                type="button"
                onClick={() => setActivePhaseId(phase.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  phase.id === activePhase.id
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {phase.phaseLabel} · {phase.weeks}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-5">
            <p className="text-xs font-medium text-teal-700">
              {activePhase.phaseLabel} <span aria-hidden="true">·</span> {activePhase.weeks}
            </p>
            <h3 className="text-lg font-semibold text-slate-900">
              {activePhase.title}
            </h3>
            <p className="text-sm leading-relaxed text-slate-600">
              {activePhase.objective}
            </p>
            <div className="border-t border-slate-100 pt-3">
              <p className="text-xs font-medium text-slate-500">Phase Exit Criteria</p>
              <p className="mt-1 text-xs font-medium text-slate-900">
                {activePhase.exitCriteria}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-7">
            <div className="rounded-md border border-slate-200 bg-slate-50 p-4">
              <h4 className="text-xs font-semibold text-slate-900">
                Architecture Stack &amp; Components
              </h4>
              <ul className="mt-3 space-y-2 text-xs text-slate-700">
                {activePhase.architectureFocus.map((item) => (
                  <li key={item} className="leading-relaxed">
                    • {item}
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-md border border-slate-200 bg-slate-50 p-4">
              <h4 className="text-xs font-semibold text-slate-900">
                Commercial Deliverables
              </h4>
              <ul className="mt-3 space-y-2 text-xs text-slate-700">
                {activePhase.deliverables.map((item) => (
                  <li key={item} className="leading-relaxed">
                    • {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
