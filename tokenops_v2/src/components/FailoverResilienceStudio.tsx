import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Zap,
} from "lucide-react";
import { MODEL_CATALOG } from "../data/mockData";
import { FeaturePolicy } from "../types/tokenops";
import { formatCurrency, getModelById } from "../utils/costCalculator";

interface FailoverResilienceStudioProps {
  companyName: string;
  features: FeaturePolicy[];
}

type ProviderName = "OpenAI" | "Anthropic" | "Google" | "Groq";
type FaultType = "none" | "openai_503" | "anthropic_429" | "latency_spike";
type ConfigFormat = "yaml" | "terraform" | "json";

interface ProviderHealth {
  provider: ProviderName;
  rpmUsed: number;
  rpmLimit: number;
  tpmUsedK: number;
  tpmLimitK: number;
  p95Ms: number;
  status: "Nominal" | "Rate Limited (429)" | "Outage (503)" | "Degraded Latency";
}

interface ChaosRunSummary {
  faultLabel: string;
  requestsTested: number;
  salvagedByFailover: number;
  primarySucceeded: number;
  droppedRequests: number;
  effectiveSlaPct: number;
  routedToModel: string;
  avgFailoverOverheadMs: number;
  costDeltaUsd: number;
}

export const FailoverResilienceStudio: React.FC<FailoverResilienceStudioProps> = ({
  companyName,
  features,
}) => {
  const [selectedFeatureId, setSelectedFeatureId] = useState(features[0]?.id ?? "");
  const [chainModelIds, setChainModelIds] = useState<string[]>([
    "gpt-4o",
    "claude-sonnet",
    "gemini-flash",
  ]);
  const [latencyCutoffMs, setLatencyCutoffMs] = useState<number>(1800);
  const [spilloverTpmPct, setSpilloverTpmPct] = useState<number>(85);
  const [maxRetries, setMaxRetries] = useState<number>(2);
  const [activeFault, setActiveFault] = useState<FaultType>("none");
  const [configFormat, setConfigFormat] = useState<ConfigFormat>("yaml");
  const [copiedConfig, setCopiedConfig] = useState(false);

  const activeFeature = useMemo(
    () => features.find((f) => f.id === selectedFeatureId) ?? features[0],
    [features, selectedFeatureId],
  );

  const providerHealthList: ProviderHealth[] = useMemo(() => {
    return [
      {
        provider: "OpenAI",
        rpmUsed: activeFault === "openai_503" ? 0 : 1840,
        rpmLimit: 3500,
        tpmUsedK: activeFault === "openai_503" ? 0 : 410,
        tpmLimitK: 800,
        p95Ms: activeFault === "latency_spike" ? 2840 : 880,
        status:
          activeFault === "openai_503"
            ? "Outage (503)"
            : activeFault === "latency_spike"
              ? "Degraded Latency"
              : "Nominal",
      },
      {
        provider: "Anthropic",
        rpmUsed: activeFault === "anthropic_429" ? 2000 : 1120,
        rpmLimit: 2000,
        tpmUsedK: activeFault === "anthropic_429" ? 400 : 215,
        tpmLimitK: 400,
        p95Ms: activeFault === "latency_spike" ? 2420 : 1040,
        status:
          activeFault === "anthropic_429"
            ? "Rate Limited (429)"
            : activeFault === "latency_spike"
              ? "Degraded Latency"
              : "Nominal",
      },
      {
        provider: "Google",
        rpmUsed: activeFault === "none" ? 1420 : 2680,
        rpmLimit: 4000,
        tpmUsedK: activeFault === "none" ? 320 : 610,
        tpmLimitK: 1000,
        p95Ms: 340,
        status: "Nominal",
      },
      {
        provider: "Groq",
        rpmUsed: activeFault === "none" ? 620 : 1190,
        rpmLimit: 3000,
        tpmUsedK: activeFault === "none" ? 140 : 290,
        tpmLimitK: 600,
        p95Ms: 215,
        status: "Nominal",
      },
    ];
  }, [activeFault]);

  const chaosSummary: ChaosRunSummary | null = useMemo(() => {
    if (activeFault === "none") return null;

    const healthMap = new Map(providerHealthList.map((p) => [p.provider, p]));
    const chainModels = chainModelIds.map((id) => getModelById(id));

    const isModelHealthy = (modelId: string) => {
      const m = getModelById(modelId);
      const h = healthMap.get(m.provider);
      if (!h) return true;
      if (h.status === "Outage (503)" || h.status === "Rate Limited (429)") {
        return false;
      }
      if (h.p95Ms > latencyCutoffMs) {
        return false;
      }
      return true;
    };

    const primary = chainModels[0];
    const firstHealthy = chainModels.find((m) => isModelHealthy(m.id));
    const requestsTested = 500;

    if (!firstHealthy) {
      return {
        faultLabel:
          activeFault === "openai_503"
            ? "OpenAI 503 Regional Outage"
            : activeFault === "anthropic_429"
              ? "Anthropic 429 TPM Quota Exhaustion"
              : "Primary Provider Latency Spike (>2.4s)",
        requestsTested,
        salvagedByFailover: 0,
        primarySucceeded: 0,
        droppedRequests: requestsTested,
        effectiveSlaPct: 0,
        routedToModel: "None (All hops degraded)",
        avgFailoverOverheadMs: 0,
        costDeltaUsd: 0,
      };
    }

    const primaryHealthy = isModelHealthy(primary.id);
    const salvagedByFailover = primaryHealthy ? 0 : 498;
    const primarySucceeded = primaryHealthy ? 500 : 0;
    const droppedRequests = primaryHealthy ? 0 : 2;
    const costPerReqPrimary = (1.8 * primary.inputPer1M + 0.35 * primary.outputPer1M) / 1000;
    const costPerReqFallback =
      (1.8 * firstHealthy.inputPer1M + 0.35 * firstHealthy.outputPer1M) / 1000;
    const costDeltaUsd = (costPerReqFallback - costPerReqPrimary) * salvagedByFailover;

    return {
      faultLabel:
        activeFault === "openai_503"
          ? "OpenAI 503 Regional Outage"
          : activeFault === "anthropic_429"
            ? "Anthropic 429 TPM Quota Exhaustion"
            : `Latency Spike Exceeding ${latencyCutoffMs}ms SLA`,
      requestsTested,
      salvagedByFailover,
      primarySucceeded,
      droppedRequests,
      effectiveSlaPct: ((primarySucceeded + salvagedByFailover) / requestsTested) * 100,
      routedToModel: `${firstHealthy.provider} · ${firstHealthy.name}`,
      avgFailoverOverheadMs: primaryHealthy ? 0 : 18,
      costDeltaUsd,
    };
  }, [activeFault, chainModelIds, providerHealthList, latencyCutoffMs]);

  const handleMoveHop = (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= chainModelIds.length) return;
    setChainModelIds((prev) => {
      const next = [...prev];
      const temp = next[index];
      next[index] = next[targetIdx];
      next[targetIdx] = temp;
      return next;
    });
  };

  const handleChangeHopModel = (index: number, newModelId: string) => {
    setChainModelIds((prev) => prev.map((id, i) => (i === index ? newModelId : id)));
  };

  const exportedPolicy = useMemo(() => {
    const slug = (activeFeature?.featureName ?? "default_workflow")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_");

    if (configFormat === "yaml") {
      return `apiVersion: tokenops.io/v1
kind: ResiliencePolicy
metadata:
  name: ${slug}_failover
  workspace: "${companyName}"
spec:
  latencySlaCutoffMs: ${latencyCutoffMs}
  tpmSpilloverThresholdPct: ${spilloverTpmPct}
  maxRetriesPerHop: ${maxRetries}
  fallbackChain:
${chainModelIds
  .map((id, i) => {
    const m = getModelById(id);
    return `    - priority: ${i + 1}\n      provider: ${m.provider.toLowerCase()}\n      model: ${m.id}`;
  })
  .join("\n")}`;
    }

    if (configFormat === "terraform") {
      return `resource "tokenops_resilience_policy" "${slug}" {
  workspace_name            = "${companyName}"
  feature_slug              = "${slug}"
  latency_sla_cutoff_ms     = ${latencyCutoffMs}
  tpm_spillover_percent     = ${spilloverTpmPct}
  max_retries_per_hop       = ${maxRetries}
  ordered_fallback_models   = [${chainModelIds.map((id) => `"${id}"`).join(", ")}]
}`;
    }

    return JSON.stringify(
      {
        feature: slug,
        workspace: companyName,
        latencySlaCutoffMs: latencyCutoffMs,
        tpmSpilloverThresholdPct: spilloverTpmPct,
        maxRetriesPerHop: maxRetries,
        fallbackChain: chainModelIds.map((id, i) => ({
          priority: i + 1,
          provider: getModelById(id).provider,
          model: id,
        })),
      },
      null,
      2,
    );
  }, [
    activeFeature,
    companyName,
    configFormat,
    chainModelIds,
    latencyCutoffMs,
    spilloverTpmPct,
    maxRetries,
  ]);

  const handleCopyConfig = () => {
    navigator.clipboard?.writeText(exportedPolicy);
    setCopiedConfig(true);
    setTimeout(() => setCopiedConfig(false), 1800);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Zero-Downtime AI Operations <span aria-hidden="true">·</span> Multi-Provider Failover
            &amp; Chaos Testing
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            Failover Resilience &amp; Rate-Limit Spillover Studio
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Select workflow for failover policy"
            value={activeFeature?.id}
            onChange={(e) => setSelectedFeatureId(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800"
          >
            {features.map((f) => (
              <option key={f.id} value={f.id}>
                {f.featureName} ({f.workflowType})
              </option>
            ))}
          </select>

          {activeFault !== "none" && (
            <button
              type="button"
              onClick={() => setActiveFault("none")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Restore Healthy State
            </button>
          )}
        </div>
      </div>

      {/* Live Chaos Fault Injection Controls */}
      <div className="rounded-lg border border-slate-200 bg-white p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Chaos Fault Injector (Test Failover SLA)
            </h2>
            <p className="text-xs text-slate-500">
              Inject upstream provider outages or 429 rate-limit walls to verify automatic
              cross-provider rerouting
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: "openai_503", label: "Inject OpenAI 503 Outage" },
                { id: "anthropic_429", label: "Inject Anthropic 429 Limit" },
                { id: "latency_spike", label: "Inject p99 Latency Spike" },
              ] as { id: FaultType; label: string }[]
            ).map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => setActiveFault((prev) => (prev === btn.id ? "none" : btn.id))}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  activeFault === btn.id
                    ? "bg-red-700 text-white"
                    : "border border-slate-200 bg-white text-slate-800 hover:bg-slate-50"
                }`}
              >
                <Zap className="h-3.5 w-3.5" />
                {btn.label}
              </button>
            ))}
          </div>
        </div>

        {chaosSummary && (
          <div className="mt-4 grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <p className="text-xs text-slate-500">Active Fault Scenario</p>
              <p className="mt-1 text-xs font-semibold text-red-700">{chaosSummary.faultLabel}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Effective SLA Preserved</p>
              <p className="mt-1 font-mono text-lg font-semibold text-emerald-700 tabular-nums">
                {chaosSummary.effectiveSlaPct.toFixed(1)}% (
                {chaosSummary.salvagedByFailover + chaosSummary.primarySucceeded}/
                {chaosSummary.requestsTested})
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Active Fallback Target</p>
              <p className="mt-1 text-xs font-semibold text-slate-900">
                {chaosSummary.routedToModel}
              </p>
              <p className="text-xs text-slate-500 tabular-nums">
                +{chaosSummary.avgFailoverOverheadMs} ms switchover
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Failover Cost Impact (500 reqs)</p>
              <p className="mt-1 font-mono text-sm font-semibold text-teal-700 tabular-nums">
                {chaosSummary.costDeltaUsd <= 0
                  ? `${formatCurrency(chaosSummary.costDeltaUsd, 2)} (Cheaper fallback)`
                  : `+${formatCurrency(chaosSummary.costDeltaUsd, 2)}`}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Provider Quota & Health Ledger */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {providerHealthList.map((p) => {
          const tpmPct = Math.min(100, Math.round((p.tpmUsedK / p.tpmLimitK) * 100));
          const isAlert = p.status !== "Nominal";
          const statusClass =
            p.status === "Nominal"
              ? "text-emerald-700"
              : p.status === "Outage (503)"
                ? "text-red-700"
                : "text-amber-700";

          return (
            <div key={p.provider} className="rounded-lg border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-slate-900">{p.provider}</p>
                <span
                  className={`inline-flex items-center gap-1 text-xs font-medium ${statusClass}`}
                >
                  {isAlert && <AlertTriangle className="h-3.5 w-3.5" />}
                  {p.status}
                </span>
              </div>

              <div className="mt-3 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">TPM Quota Used</span>
                  <span className="font-mono font-medium text-slate-900 tabular-nums">
                    {p.tpmUsedK}k / {p.tpmLimitK}k ({tpmPct}%)
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-sm bg-slate-100">
                  <div
                    className={`h-full transition-all ${
                      tpmPct >= spilloverTpmPct
                        ? "bg-amber-600"
                        : p.status === "Outage (503)"
                          ? "bg-red-600"
                          : "bg-teal-700"
                    }`}
                    style={{ width: `${tpmPct}%` }}
                  />
                </div>
                <div className="flex justify-between pt-1 text-slate-500">
                  <span className="font-mono tabular-nums">
                    {p.rpmUsed.toLocaleString()} / {p.rpmLimit.toLocaleString()} RPM
                  </span>
                  <span className="font-mono font-medium text-slate-800 tabular-nums">
                    p95: {p.p95Ms} ms
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Ordered Fallback Chain Builder + Declarative GitOps Export */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-6">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="text-base font-semibold text-slate-900">
              Ordered Fallback Chain &amp; SLA Thresholds
            </h2>
            <p className="text-xs text-slate-500">
              Reorder priority hops or adjust automatic latency and quota spillover triggers
            </p>
          </div>

          <div className="mt-4 space-y-2.5">
            {chainModelIds.map((modelId, index) => {
              const spec = getModelById(modelId);
              return (
                <div
                  key={`${index}-${modelId}`}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-slate-200 bg-slate-50 px-3.5 py-2.5"
                >
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-xs font-semibold text-slate-500 tabular-nums">
                      0{index + 1}.
                    </span>
                    <select
                      aria-label={`Priority ${index + 1} model`}
                      value={modelId}
                      onChange={(e) => handleChangeHopModel(index, e.target.value)}
                      className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900"
                    >
                      {MODEL_CATALOG.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.provider} · {m.name} (${m.inputPer1M}/1M)
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs text-slate-500 tabular-nums">
                      ~{spec.avgLatencyMs} ms
                    </span>
                    <button
                      type="button"
                      aria-label="Move hop up"
                      disabled={index === 0}
                      onClick={() => handleMoveHop(index, -1)}
                      className="rounded border border-slate-200 bg-white p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label="Move hop down"
                      disabled={index === chainModelIds.length - 1}
                      onClick={() => handleMoveHop(index, 1)}
                      className="rounded border border-slate-200 bg-white p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-5 grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 sm:grid-cols-3">
            <div>
              <div className="flex justify-between text-xs">
                <label htmlFor="sla-ms" className="font-medium text-slate-700">
                  Latency Cutoff
                </label>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {latencyCutoffMs} ms
                </span>
              </div>
              <input
                id="sla-ms"
                type="range"
                min={800}
                max={4000}
                step={200}
                value={latencyCutoffMs}
                onChange={(e) => setLatencyCutoffMs(Number(e.target.value))}
                className="mt-2 w-full accent-teal-700"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs">
                <label htmlFor="tpm-spill" className="font-medium text-slate-700">
                  TPM Spillover
                </label>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {spilloverTpmPct}%
                </span>
              </div>
              <input
                id="tpm-spill"
                type="range"
                min={60}
                max={95}
                step={5}
                value={spilloverTpmPct}
                onChange={(e) => setSpilloverTpmPct(Number(e.target.value))}
                className="mt-2 w-full accent-teal-700"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs">
                <label htmlFor="hop-retries" className="font-medium text-slate-700">
                  Retries / Hop
                </label>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {maxRetries}x
                </span>
              </div>
              <input
                id="hop-retries"
                type="range"
                min={0}
                max={4}
                step={1}
                value={maxRetries}
                onChange={(e) => setMaxRetries(Number(e.target.value))}
                className="mt-2 w-full accent-teal-700"
              />
            </div>
          </div>
        </div>

        {/* Declarative GitOps Config Export */}
        <div className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-teal-700" />
              <h2 className="text-base font-semibold text-slate-900">
                GitOps Declarative Policy Export
              </h2>
            </div>

            <div className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 p-0.5">
              {(
                [
                  { id: "yaml", label: "YAML" },
                  { id: "terraform", label: "Terraform" },
                  { id: "json", label: "JSON" },
                ] as { id: ConfigFormat; label: string }[]
              ).map((fmt) => (
                <button
                  key={fmt.id}
                  type="button"
                  onClick={() => setConfigFormat(fmt.id)}
                  className={`rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 ${
                    configFormat === fmt.id
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {fmt.label}
                </button>
              ))}
            </div>
          </div>

          <pre className="mt-3 max-h-72 overflow-auto rounded-md border border-slate-200 bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100">
            <code>{exportedPolicy}</code>
          </pre>

          <div className="mt-3 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={handleCopyConfig}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              {copiedConfig ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copiedConfig ? "Copied Policy Config" : `Copy ${configFormat.toUpperCase()} Config`}
            </button>
            <span className="inline-flex items-center gap-1 text-xs text-slate-500">
              <RefreshCw className="h-3 w-3" /> Synced via GitHub Actions / ArgoCD
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
