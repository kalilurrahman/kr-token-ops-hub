import React, { useMemo, useState } from 'react';
import { ArrowRight, Check, Play } from 'lucide-react';
import { MODEL_CATALOG } from '../data/mockData';
import { FeaturePolicy, ShadowCandidateResult } from '../types/tokenops';
import { formatCurrency, getModelById } from '../utils/costCalculator';

interface ShadowReplayLabProps {
  features: FeaturePolicy[];
  onPromoteModel: (featureId: string, modelId: string, qualityParityPct: number) => void;
}

export const ShadowReplayLab: React.FC<ShadowReplayLabProps> = ({
  features,
  onPromoteModel,
}) => {
  const [selectedFeatureId, setSelectedFeatureId] = useState(features[0]?.id ?? '');
  const [sampleSize, setSampleSize] = useState<50 | 250 | 1000>(250);
  const [selectedCandidateId, setSelectedCandidateId] = useState<string>('gemini-flash');
  const [promotedKey, setPromotedKey] = useState<string | null>(null);
  const [replayVersion, setReplayVersion] = useState(1);

  const feature = useMemo(
    () => features.find((f) => f.id === selectedFeatureId) ?? features[0],
    [features, selectedFeatureId]
  );

  const candidates: ShadowCandidateResult[] = useMemo(() => {
    if (!feature) return [];
    const baselineModel = getModelById(feature.baselineModelId);

    const calcCost = (modelId: string) => {
      const m = getModelById(modelId);
      const inM = (feature.monthlyCalls * feature.avgInputTokens) / 1_000_000;
      const outM = (feature.monthlyCalls * feature.avgOutputTokens) / 1_000_000;
      return inM * m.inputPer1M + outM * m.outputPer1M;
    };

    const baselineCost = calcCost(baselineModel.id);
    const isComplex = feature.workflowType === 'Agent Reasoning';

    const candidateIds = [
      baselineModel.id,
      'gemini-flash',
      'gpt-4o-mini',
      'claude-haiku',
      'llama-70b-groq',
    ].filter((v, idx, arr) => arr.indexOf(v) === idx);

    return candidateIds.map((id) => {
      const m = getModelById(id);
      const cost = calcCost(id);
      const savingsPct = baselineCost > 0 ? ((baselineCost - cost) / baselineCost) * 100 : 0;

      let qualityParityPct = 100;
      let schemaPassPct = 100;
      let sampleOutput = `{"category": "billing_invoice", "priority": "normal", "confidence": 0.96, "escalate": false}`;

      if (id !== baselineModel.id) {
        if (id === 'gemini-flash') {
          qualityParityPct = isComplex ? 89.2 : 99.1;
          schemaPassPct = isComplex ? 94.4 : 99.8;
        } else if (id === 'gpt-4o-mini') {
          qualityParityPct = isComplex ? 87.8 : 98.4;
          schemaPassPct = isComplex ? 93.2 : 99.4;
        } else if (id === 'claude-haiku') {
          qualityParityPct = isComplex ? 93.6 : 98.9;
          schemaPassPct = isComplex ? 96.5 : 99.6;
        } else {
          qualityParityPct = isComplex ? 84.5 : 97.6;
          schemaPassPct = isComplex ? 90.1 : 98.8;
          sampleOutput = `{"category": "billing_invoice", "priority": "medium", "confidence": 0.91, "escalate": false}`;
        }
      }

      // Slight deterministic variance from sampleSize / replayVersion
      if (id !== baselineModel.id && sampleSize === 1000) {
        qualityParityPct = Math.min(99.9, Number((qualityParityPct + 0.2).toFixed(1)));
      }
      if (replayVersion > 1 && id !== baselineModel.id) {
        qualityParityPct = Math.min(99.9, Number((qualityParityPct + 0.1).toFixed(1)));
      }

      const verdict: ShadowCandidateResult['verdict'] =
        id === baselineModel.id
          ? 'Baseline'
          : qualityParityPct >= 97.5 && schemaPassPct >= 99
          ? 'Recommended'
          : qualityParityPct >= 92
          ? 'Viable'
          : 'Too Risky';

      return {
        modelId: m.id,
        modelName: m.name,
        provider: m.provider,
        tier: m.tier,
        schemaPassPct,
        qualityParityPct,
        p95LatencyMs: Math.round(m.avgLatencyMs * 1.25),
        monthlyCostUsd: cost,
        savingsPct,
        sampleOutput,
        verdict,
      };
    });
  }, [feature, sampleSize, replayVersion]);

  const activeCandidate =
    candidates.find((c) => c.modelId === selectedCandidateId) ?? candidates[1] ?? candidates[0];
  const baselineCandidate = candidates[0];

  const maxCost = Math.max(1, ...candidates.map((c) => c.monthlyCostUsd));

  const handlePromote = (c: ShadowCandidateResult) => {
    if (!feature) return;
    onPromoteModel(feature.id, c.modelId, c.qualityParityPct);
    setPromotedKey(`${feature.id}:${c.modelId}`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Product Operations Quality Gate <span aria-hidden="true">·</span> Automated Evals &amp; Schema Assertions
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            Shadow Replay &amp; Model Migration Lab
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="Workflow for shadow replay"
            value={feature?.id}
            onChange={(e) => {
              setSelectedFeatureId(e.target.value);
              setPromotedKey(null);
            }}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800"
          >
            {features.map((f) => (
              <option key={f.id} value={f.id}>
                {f.featureName} ({f.workflowType})
              </option>
            ))}
          </select>

          <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-1">
            {([50, 250, 1000] as const).map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setSampleSize(n)}
                className={`rounded-md px-3 py-1 text-xs font-medium tabular-nums whitespace-nowrap shrink-0 ${
                  sampleSize === n
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {n} traces
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setReplayVersion((v) => v + 1)}
            className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800 whitespace-nowrap shrink-0"
          >
            <Play className="h-3.5 w-3.5" />
            Run Shadow Replay
          </button>
        </div>
      </div>

      {/* Pareto Scatter + Comparison Table */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Pareto Chart */}
        <div className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-5">
          <h2 className="text-base font-semibold text-slate-900">
            Cost vs. Quality Pareto Frontier
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Top-left quadrant delivers high quality parity at lowest monthly spend
          </p>

          <div className="mt-4">
            <svg
              viewBox="0 0 360 220"
              className="w-full rounded-md border border-slate-100 bg-slate-50"
              role="img"
              aria-label="Cost versus Quality Pareto chart"
            >
              {/* Grid lines */}
              <line x1="46" y1="20" x2="46" y2="185" stroke="#cbd5e1" strokeWidth="1" />
              <line x1="46" y1="185" x2="340" y2="185" stroke="#cbd5e1" strokeWidth="1" />
              <line
                x1="46"
                y1="62"
                x2="340"
                y2="62"
                stroke="#94a3b8"
                strokeDasharray="3 3"
                strokeWidth="1"
              />
              <text x="52" y="56" fontSize="9" fill="#0f766e" fontWeight="600">
                95% Quality Threshold
              </text>

              <text x="12" y="28" fontSize="9" fill="#64748b">
                100%
              </text>
              <text x="12" y="185" fontSize="9" fill="#64748b">
                80%
              </text>
              <text x="180" y="206" fontSize="9" fill="#64748b" textAnchor="middle">
                Monthly Spend ($0 to {formatCurrency(maxCost)})
              </text>

              {candidates.map((c) => {
                const x = 56 + (c.monthlyCostUsd / maxCost) * 265;
                const clampedQ = Math.max(80, Math.min(100, c.qualityParityPct));
                const y = 180 - ((clampedQ - 80) / 20) * 150;
                const isSelected = c.modelId === activeCandidate?.modelId;
                const fill =
                  c.verdict === 'Recommended'
                    ? '#0f766e'
                    : c.verdict === 'Baseline'
                    ? '#0f172a'
                    : c.verdict === 'Viable'
                    ? '#d97706'
                    : '#dc2626';

                return (
                  <g
                    key={c.modelId}
                    onClick={() => setSelectedCandidateId(c.modelId)}
                    className="cursor-pointer"
                  >
                    <circle
                      cx={x}
                      cy={y}
                      r={isSelected ? 7 : 5}
                      fill={fill}
                      stroke={isSelected ? '#0f172a' : '#ffffff'}
                      strokeWidth={isSelected ? 2 : 1.5}
                    />
                    <text
                      x={x}
                      y={y - 10}
                      fontSize="9"
                      fill="#0f172a"
                      textAnchor={x > 260 ? 'end' : 'start'}
                      fontWeight={isSelected ? '700' : '500'}
                    >
                      {c.modelName}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        {/* Benchmark Matrix */}
        <div className="rounded-lg border border-slate-200 bg-white lg:col-span-7">
          <div className="border-b border-slate-200 px-5 py-4">
            <h2 className="text-base font-semibold text-slate-900">
              Candidate Benchmark Results ({sampleSize} Production Traces)
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                  <th className="px-4 py-2.5 font-medium">Candidate Model</th>
                  <th className="px-3 py-2.5 text-right font-medium">Schema Pass</th>
                  <th className="px-3 py-2.5 text-right font-medium">Quality Parity</th>
                  <th className="px-3 py-2.5 text-right font-medium">P95 Latency</th>
                  <th className="px-3 py-2.5 text-right font-medium">Est. Spend</th>
                  <th className="px-4 py-2.5 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {candidates.map((c) => {
                  const isSelected = c.modelId === activeCandidate?.modelId;
                  const isPromoted = promotedKey === `${feature?.id}:${c.modelId}`;
                  const verdictColor =
                    c.verdict === 'Recommended'
                      ? 'text-teal-700'
                      : c.verdict === 'Too Risky'
                      ? 'text-red-600'
                      : c.verdict === 'Viable'
                      ? 'text-amber-700'
                      : 'text-slate-500';

                  return (
                    <tr
                      key={c.modelId}
                      onClick={() => setSelectedCandidateId(c.modelId)}
                      className={`cursor-pointer transition-colors ${
                        isSelected ? 'bg-teal-50/40' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{c.modelName}</div>
                        <div className={verdictColor}>
                          {c.provider} <span aria-hidden="true">·</span> {c.verdict}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-slate-800 tabular-nums">
                        {c.schemaPassPct.toFixed(1)}%
                      </td>
                      <td className="px-3 py-3 text-right font-mono font-medium text-slate-900 tabular-nums">
                        {c.qualityParityPct.toFixed(1)}%
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-slate-600 tabular-nums">
                        {c.p95LatencyMs} ms
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-slate-900 tabular-nums">
                        {formatCurrency(c.monthlyCostUsd)}
                        {c.savingsPct > 0 && (
                          <span className="ml-1 text-teal-700">
                            (-{c.savingsPct.toFixed(0)}%)
                          </span>
                        )}
                      </td>
                      <td
                        className="px-4 py-3 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {c.verdict === 'Baseline' ? (
                          <span className="text-slate-400">Current Baseline</span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handlePromote(c)}
                            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 ${
                              isPromoted
                                ? 'bg-emerald-700 text-white'
                                : 'border border-slate-200 bg-white text-slate-800 hover:bg-slate-100'
                            }`}
                          >
                            {isPromoted ? (
                              <>
                                <Check className="h-3 w-3" /> Promoted
                              </>
                            ) : (
                              <>
                                Promote <ArrowRight className="h-3 w-3" />
                              </>
                            )}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Side-by-Side Trace Diff Inspector */}
      {baselineCandidate && activeCandidate && (
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Trace Assertion Diff (#trace_94812)
              </h2>
              <p className="text-xs text-slate-500">
                Comparing production baseline against {activeCandidate.modelName} on JSON schema &amp; semantic match
              </p>
            </div>
            <span className="text-xs font-medium text-teal-700">
              Assertion: Valid JSON + Required Keys Present
            </span>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <p className="text-xs font-medium text-slate-500">
                Baseline ({baselineCandidate.modelName} ·{' '}
                {baselineCandidate.p95LatencyMs} ms)
              </p>
              <pre className="mt-2 overflow-x-auto rounded-md border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-800">
                {baselineCandidate.sampleOutput}
              </pre>
            </div>

            <div>
              <p className="text-xs font-medium text-slate-500">
                Candidate ({activeCandidate.modelName} ·{' '}
                {activeCandidate.p95LatencyMs} ms ·{' '}
                {activeCandidate.qualityParityPct.toFixed(1)}% parity)
              </p>
              <pre className="mt-2 overflow-x-auto rounded-md border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-800">
                {activeCandidate.sampleOutput}
              </pre>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
