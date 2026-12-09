import React, { useMemo, useState } from 'react';
import { Check, Copy, Play } from 'lucide-react';
import { MODEL_CATALOG } from '../data/mockData';
import { CustomerMarginRow, FeaturePolicy } from '../types/tokenops';
import {
  computeFeatureCost,
  formatCurrency,
  getModelById,
} from '../utils/costCalculator';
import { RateLimiterController } from './RateLimiterController';

interface GatewayRouterLabProps {
  features: FeaturePolicy[];
  customers?: CustomerMarginRow[];
  selectedFeatureId: string;
  onSelectFeature: (id: string) => void;
  onUpdateFeature: (id: string, patch: Partial<FeaturePolicy>) => void;
}

type SdkLang = 'node' | 'python' | 'vercel' | 'langchain';

interface SimTrace {
  promptText: string;
  featureName: string;
  cacheHit: boolean;
  cacheType: 'Exact Match' | 'Semantic Vector (0.94)' | 'Cache Miss';
  routedModel: string;
  baselineModel: string;
  escalated: boolean;
  schemaValid: boolean;
  latencyMs: number;
  baselineCostUsd: number;
  actualCostUsd: number;
}

const SAMPLE_PROMPTS = [
  {
    label: 'Short Triage Ticket (Simple)',
    text: 'Classify support ticket #4821: "Customer asks how to download last month VAT invoice PDF from billing tab." Return JSON {category, priority}.',
  },
  {
    label: 'Repeated FAQ Query (Cache Hit)',
    text: 'How do I reset SSO SAML certificates for my workspace without logging out active users?',
  },
  {
    label: 'Complex Multi-Clause Dispute (Escalation)',
    text: 'Analyze conflicting SLA indemnity terms across addendum B section 4.2 and invoice #9931 credit memo; produce structured legal exception JSON.',
  },
];

export const GatewayRouterLab: React.FC<GatewayRouterLabProps> = ({
  features,
  customers = [],
  selectedFeatureId,
  onSelectFeature,
  onUpdateFeature,
}) => {
  const [sdkLang, setSdkLang] = useState<SdkLang>('node');
  const [copied, setCopied] = useState(false);
  const [testPrompt, setTestPrompt] = useState(SAMPLE_PROMPTS[0].text);
  const [lastTrace, setLastTrace] = useState<SimTrace | null>(null);

  const activeFeature = useMemo(
    () => features.find((f) => f.id === selectedFeatureId) ?? features[0],
    [features, selectedFeatureId]
  );

  const sdkSnippet = useMemo(() => {
    const featureSlug = activeFeature
      ? activeFeature.featureName.toLowerCase().replace(/[^a-z0-9]+/g, '_')
      : 'inbound_triage';

    if (sdkLang === 'node') {
      return `import OpenAI from "openai";

const client = new OpenAI({
  apiKey: process.env.TOKENOPS_VIRTUAL_KEY,
  baseURL: "https://gateway.tokenops.kalilurrahman.com/v1",
  defaultHeaders: {
    "x-tokenops-feature": "${featureSlug}",
    "x-tokenops-customer": customerId,
    "x-tokenops-env": "production"
  }
});`;
    }
    if (sdkLang === 'python') {
      return `from openai import OpenAI

client = OpenAI(
    api_key=os.environ["TOKENOPS_VIRTUAL_KEY"],
    base_url="https://gateway.tokenops.kalilurrahman.com/v1",
    default_headers={
        "x-tokenops-feature": "${featureSlug}",
        "x-tokenops-customer": customer_id,
        "x-tokenops-env": "production",
    },
)`;
    }
    if (sdkLang === 'vercel') {
      return `import { createOpenAI } from "@ai-sdk/openai";

export const gateway = createOpenAI({
  apiKey: process.env.TOKENOPS_VIRTUAL_KEY,
  baseURL: "https://gateway.tokenops.kalilurrahman.com/v1",
  headers: {
    "x-tokenops-feature": "${featureSlug}",
    "x-tokenops-customer": customerId,
  },
});`;
    }
    return `from langchain_openai import ChatOpenAI

llm = ChatOpenAI(
    model="auto-router",
    openai_api_key=os.environ["TOKENOPS_VIRTUAL_KEY"],
    openai_api_base="https://gateway.tokenops.kalilurrahman.com/v1",
    default_headers={"x-tokenops-feature": "${featureSlug}"}
)`;
  }, [sdkLang, activeFeature]);

  const handleCopy = () => {
    navigator.clipboard?.writeText(sdkSnippet);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleSimulateCall = () => {
    if (!activeFeature) return;
    const baselineModel = getModelById(activeFeature.baselineModelId);
    const targetModel = getModelById(activeFeature.targetModelId);

    const estInputTokens = Math.max(120, Math.round(testPrompt.length * 1.35) + 450);
    const estOutputTokens = activeFeature.avgOutputTokens;

    const baselineCostUsd =
      (estInputTokens / 1_000_000) * baselineModel.inputPer1M +
      (estOutputTokens / 1_000_000) * baselineModel.outputPer1M;

    const looksLikeFaq =
      testPrompt.toLowerCase().includes('sso') ||
      testPrompt.toLowerCase().includes('reset') ||
      testPrompt.toLowerCase().includes('invoice pdf');
    const looksComplex =
      testPrompt.toLowerCase().includes('indemnity') ||
      testPrompt.toLowerCase().includes('conflicting') ||
      testPrompt.length > 260;

    const cacheHit = activeFeature.semanticCacheEnabled && looksLikeFaq;

    if (cacheHit) {
      setLastTrace({
        promptText: testPrompt,
        featureName: activeFeature.featureName,
        cacheHit: true,
        cacheType: 'Semantic Vector (0.94)',
        routedModel: 'Edge Vector Cache',
        baselineModel: baselineModel.name,
        escalated: false,
        schemaValid: true,
        latencyMs: 38,
        baselineCostUsd,
        actualCostUsd: 0,
      });
      return;
    }

    const useTarget =
      activeFeature.smartRoutingEnabled &&
      targetModel.id !== baselineModel.id &&
      !looksComplex;

    const chosenModel = useTarget ? targetModel : baselineModel;
    const escalated = activeFeature.smartRoutingEnabled && looksComplex;

    let actualCostUsd =
      (estInputTokens / 1_000_000) * chosenModel.inputPer1M +
      (estOutputTokens / 1_000_000) * chosenModel.outputPer1M;

    if (activeFeature.prefixCacheEnabled) {
      actualCostUsd *= 0.84;
    }

    setLastTrace({
      promptText: testPrompt,
      featureName: activeFeature.featureName,
      cacheHit: false,
      cacheType: 'Cache Miss',
      routedModel: chosenModel.name,
      baselineModel: baselineModel.name,
      escalated,
      schemaValid: true,
      latencyMs: chosenModel.avgLatencyMs + 7,
      baselineCostUsd,
      actualCostUsd,
    });
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-5">
        <p className="text-xs font-medium text-slate-500">
          Zero-Friction Proxy <span aria-hidden="true">·</span> OpenAI-Compatible SSE Gateway
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
          Drop-In Gateway &amp; Smart Model Router
        </h1>
      </div>

      {/* Top Grid: 1-Line SDK Integration + Live Request Simulator */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <h2 className="text-base font-semibold text-slate-900">
              1-Line Gateway Drop-In
            </h2>
            <div className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 p-0.5">
              {(
                [
                  { id: 'node', label: 'Node.js' },
                  { id: 'python', label: 'Python' },
                  { id: 'vercel', label: 'Vercel AI' },
                  { id: 'langchain', label: 'LangChain' },
                ] as { id: SdkLang; label: string }[]
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSdkLang(item.id)}
                  className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    sdkLang === item.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="relative mt-3">
            <pre className="overflow-x-auto rounded-md border border-slate-200 bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100">
              <code>{sdkSnippet}</code>
            </pre>
            <button
              type="button"
              onClick={handleCopy}
              className="mt-3 inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copied Integration Snippet' : 'Copy Snippet'}
            </button>
          </div>
        </div>

        {/* Live Gateway Decision Simulator */}
        <div className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-6">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <h2 className="text-base font-semibold text-slate-900">
              Live Router Decision Simulator
            </h2>
            {activeFeature && (
              <span className="text-xs text-slate-500">
                Policy: {activeFeature.featureName}
              </span>
            )}
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            {SAMPLE_PROMPTS.map((sample) => (
              <button
                key={sample.label}
                type="button"
                onClick={() => setTestPrompt(sample.text)}
                className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0"
              >
                {sample.label}
              </button>
            ))}
          </div>

          <textarea
            aria-label="Test prompt for router simulation"
            value={testPrompt}
            onChange={(e) => setTestPrompt(e.target.value)}
            rows={3}
            className="mt-3 w-full rounded-md border border-slate-200 bg-slate-50 p-3 text-xs text-slate-800 focus:border-teal-600 focus:bg-white focus:outline-none"
          />

          <div className="mt-3 flex items-center justify-between gap-4">
            <button
              type="button"
              onClick={handleSimulateCall}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <Play className="h-3.5 w-3.5" />
              Simulate Gateway Call
            </button>

            {lastTrace && (
              <span className="font-mono text-xs font-medium text-teal-700 tabular-nums">
                Saved ${(lastTrace.baselineCostUsd - lastTrace.actualCostUsd).toFixed(5)} on call
              </span>
            )}
          </div>

          {lastTrace && (
            <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-3 text-xs sm:grid-cols-4">
              <div>
                <p className="text-slate-500">Selected Route</p>
                <p className="mt-0.5 font-medium text-slate-900">{lastTrace.routedModel}</p>
              </div>
              <div>
                <p className="text-slate-500">Cache Lookup</p>
                <p className="mt-0.5 font-medium text-slate-900">{lastTrace.cacheType}</p>
              </div>
              <div>
                <p className="text-slate-500">Proxy + Model Latency</p>
                <p className="mt-0.5 font-mono font-medium text-slate-900 tabular-nums">
                  {lastTrace.latencyMs} ms
                </p>
              </div>
              <div>
                <p className="text-slate-500">Escalation / Guard</p>
                <p className="mt-0.5 font-medium text-slate-900">
                  {lastTrace.escalated ? 'Escalated to Frontier' : 'Passed Schema Guard'}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Interactive Routing Policy Matrix */}
      <div className="rounded-lg border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">
            Active Optimization Policy Matrix
          </h2>
          <p className="text-xs text-slate-500">
            Toggle routing, semantic caching, prefix ordering, and batch offloading per feature—changes update the Overview Margin Ledger immediately.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                <th className="px-5 py-2.5 font-medium">Feature</th>
                <th className="px-3 py-2.5 font-medium">Smart Routing</th>
                <th className="px-3 py-2.5 font-medium">Target Model</th>
                <th className="px-3 py-2.5 font-medium">Semantic Cache</th>
                <th className="px-3 py-2.5 font-medium">Prefix Cache</th>
                <th className="px-3 py-2.5 font-medium">Batch Offload</th>
                <th className="px-5 py-2.5 text-right font-medium">Monthly Savings</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {features.map((f) => {
                const cost = computeFeatureCost(f);
                const isSelected = f.id === activeFeature?.id;

                return (
                  <tr
                    key={f.id}
                    onClick={() => onSelectFeature(f.id)}
                    className={`cursor-pointer transition-colors ${
                      isSelected ? 'bg-teal-50/40' : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="px-5 py-3">
                      <div className="font-medium text-slate-900">{f.featureName}</div>
                      <div className="text-slate-500">
                        Baseline: {getModelById(f.baselineModelId).name}
                      </div>
                    </td>

                    <td className="px-3 py-3" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateFeature(f.id, {
                            smartRoutingEnabled: !f.smartRoutingEnabled,
                          })
                        }
                        className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 ${
                          f.smartRoutingEnabled
                            ? 'bg-teal-700 text-white'
                            : 'border border-slate-200 bg-white text-slate-600'
                        }`}
                      >
                        {f.smartRoutingEnabled ? 'Enabled' : 'Off'}
                      </button>
                    </td>

                    <td className="px-3 py-3" onClick={(e) => e.stopPropagation()}>
                      <select
                        aria-label={`Target model for ${f.featureName}`}
                        value={f.targetModelId}
                        disabled={!f.smartRoutingEnabled}
                        onChange={(e) =>
                          onUpdateFeature(f.id, { targetModelId: e.target.value })
                        }
                        className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-800 disabled:bg-slate-100 disabled:text-slate-400"
                      >
                        {MODEL_CATALOG.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name} (${m.inputPer1M}/1M)
                          </option>
                        ))}
                      </select>
                    </td>

                    <td className="px-3 py-3" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateFeature(f.id, {
                              semanticCacheEnabled: !f.semanticCacheEnabled,
                            })
                          }
                          className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 ${
                            f.semanticCacheEnabled
                              ? 'bg-slate-900 text-white'
                              : 'border border-slate-200 bg-white text-slate-600'
                          }`}
                        >
                          {f.semanticCacheEnabled ? 'On' : 'Off'}
                        </button>
                        {f.semanticCacheEnabled && (
                          <input
                            type="range"
                            min={0.86}
                            max={0.98}
                            step={0.01}
                            aria-label={`Cache threshold for ${f.featureName}`}
                            value={f.cacheThreshold}
                            onChange={(e) =>
                              onUpdateFeature(f.id, {
                                cacheThreshold: Number(e.target.value),
                              })
                            }
                            className="w-16 accent-teal-700"
                          />
                        )}
                        {f.semanticCacheEnabled && (
                          <span className="font-mono text-slate-600 tabular-nums">
                            {f.cacheThreshold.toFixed(2)}
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="px-3 py-3" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateFeature(f.id, {
                            prefixCacheEnabled: !f.prefixCacheEnabled,
                          })
                        }
                        className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 ${
                          f.prefixCacheEnabled
                            ? 'bg-slate-900 text-white'
                            : 'border border-slate-200 bg-white text-slate-600'
                        }`}
                      >
                        {f.prefixCacheEnabled ? 'Ordered' : 'Off'}
                      </button>
                    </td>

                    <td className="px-3 py-3" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateFeature(f.id, {
                            batchOffloadEnabled: !f.batchOffloadEnabled,
                          })
                        }
                        className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 ${
                          f.batchOffloadEnabled
                            ? 'bg-teal-700 text-white'
                            : 'border border-slate-200 bg-white text-slate-600'
                        }`}
                      >
                        {f.batchOffloadEnabled ? '50% Batch' : 'Realtime'}
                      </button>
                    </td>

                    <td className="px-5 py-3 text-right font-mono font-semibold text-teal-700 tabular-nums">
                      {formatCurrency(cost.totalSavingsUsd)}/mo
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Distributed Token Bucket Rate Limiter Controller */}
      <RateLimiterController customers={customers} />
    </div>
  );
};
