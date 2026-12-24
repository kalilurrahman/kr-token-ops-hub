import { useEffect, useMemo, useState } from "react";
import {
  Briefcase,
  Check,
  Code2,
  Copy,
  Download,
  GitPullRequest,
  RotateCcw,
  ServerCog,
  Terminal,
  X,
} from "lucide-react";
import { useWorkspace } from "@/components/WorkspaceProvider";
import {
  ALL_FOCUS_TAGS,
  DEFAULT_DEPLOY_CONFIG_INPUT,
  estimateDeployGovernanceImpact,
  generateGatewayYamlConfig,
  generateGitHubPrCostGateYaml,
  generateOtelFocusSdkSnippet,
  type DeployConfigInput,
  type GatewayVendorFormat,
  type SdkLanguageFormat,
} from "@/lib/gateway-config-generator";
import {
  TOOL_HANDOFF_EVENT,
  consumeDeployConfigHandoff,
  type DeployConfigHandoffPayload,
  type DeployConfigSubTab,
} from "@/lib/tool-handoff";
import { hostedModelOptions } from "@/tokenops/data";

const SUB_TABS: readonly {
  id: DeployConfigSubTab;
  label: string;
  shortLabel: string;
}[] = [
  { id: "gateway", label: "LiteLLM & Kong Gateway YAML", shortLabel: "Gateway YAML" },
  { id: "ci-gate", label: "GitHub Actions PR Cost-Gate", shortLabel: "PR Cost-Gate" },
  { id: "otel-sdk", label: "OTel & FOCUS 1.2 SDK", shortLabel: "OTel SDK" },
];

export function DeployConfigGeneratorPanel() {
  const { profile, formatMoney, addBusinessCaseItem } = useWorkspace();
  const modelChoices = useMemo(() => hostedModelOptions.filter((m) => m.outputPrice > 0), []);

  const [activeSubTab, setActiveSubTab] = useState<DeployConfigSubTab>("gateway");
  const [handoffBanner, setHandoffBanner] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [added, setAdded] = useState(false);

  const [input, setInput] = useState<DeployConfigInput>(() => ({
    ...DEFAULT_DEPLOY_CONFIG_INPUT,
    orgSlug: profile.orgName,
    monthlyHardCapUsd: profile.monthlyAiBudgetUsd,
    targetCacheHitPct: profile.cacheHitRatePct,
    requireZdr: profile.zdrRequired,
    enterpriseDiscountPct: profile.enterpriseDiscountPct,
    primaryModelId:
      modelChoices.find((m) => m.id.includes("sonnet"))?.id ??
      modelChoices[0]?.id ??
      DEFAULT_DEPLOY_CONFIG_INPUT.primaryModelId,
    fallbackModelId:
      modelChoices.find((m) => m.id.includes("mini") || m.id.includes("flash"))?.id ??
      modelChoices[1]?.id ??
      DEFAULT_DEPLOY_CONFIG_INPUT.fallbackModelId,
    batchModelId:
      modelChoices.find((m) => m.id.includes("flash") || m.id.includes("nano"))?.id ??
      modelChoices[1]?.id ??
      DEFAULT_DEPLOY_CONFIG_INPUT.batchModelId,
  }));

  useEffect(() => {
    const applyHandoff = (payload: DeployConfigHandoffPayload | null) => {
      if (!payload) return;
      if (payload.subTab) setActiveSubTab(payload.subTab);
      setInput((prev) => ({
        ...prev,
        ...(payload.primaryModelId ? { primaryModelId: payload.primaryModelId } : {}),
        ...(payload.fallbackModelId ? { fallbackModelId: payload.fallbackModelId } : {}),
        ...(payload.breakerUsdPerMin !== undefined
          ? { breakerUsdPerMin: payload.breakerUsdPerMin }
          : {}),
        ...(payload.maxRpmPerTenant !== undefined
          ? { maxRpmPerTenant: payload.maxRpmPerTenant }
          : {}),
        ...(payload.monthlyHardCapUsd !== undefined
          ? { monthlyHardCapUsd: payload.monthlyHardCapUsd }
          : {}),
        ...(payload.targetCacheHitPct !== undefined
          ? { targetCacheHitPct: payload.targetCacheHitPct }
          : {}),
        ...(payload.maxAgentTurns !== undefined ? { maxAgentTurns: payload.maxAgentTurns } : {}),
        ...(payload.ciMaxDeltaPct !== undefined ? { ciMaxDeltaPct: payload.ciMaxDeltaPct } : {}),
        ...(payload.ciMaxMonthlyDeltaUsd !== undefined
          ? { ciMaxMonthlyDeltaUsd: payload.ciMaxMonthlyDeltaUsd }
          : {}),
        ...(payload.ciMonthlyRequests !== undefined
          ? { ciMonthlyRequests: payload.ciMonthlyRequests }
          : {}),
        ...(payload.requiredFocusTags?.length
          ? { requiredFocusTags: payload.requiredFocusTags }
          : {}),
        ...(payload.autoFallbackOnTrip !== undefined
          ? { autoFallbackOnTrip: payload.autoFallbackOnTrip }
          : {}),
      }));
      setHandoffBanner(`Prefilled parameters from ${payload.sourceLabel}.`);
    };

    applyHandoff(consumeDeployConfigHandoff());

    const onHandoff = (event: Event) => {
      const detail = (event as CustomEvent<{ target?: string }>).detail;
      if (detail?.target === "deploy-config") {
        applyHandoff(consumeDeployConfigHandoff());
      }
    };
    window.addEventListener(TOOL_HANDOFF_EVENT, onHandoff);
    return () => window.removeEventListener(TOOL_HANDOFF_EVENT, onHandoff);
  }, []);

  const impact = useMemo(() => estimateDeployGovernanceImpact(input), [input]);

  const artifact = useMemo(() => {
    if (activeSubTab === "ci-gate") return generateGitHubPrCostGateYaml(input);
    if (activeSubTab === "otel-sdk") return generateOtelFocusSdkSnippet(input);
    return generateGatewayYamlConfig(input);
  }, [activeSubTab, input]);

  const updateNum = (key: keyof DeployConfigInput, value: string, min = 0, max?: number) => {
    const n = Number(value);
    if (!Number.isFinite(n)) return;
    const bounded = max !== undefined ? Math.min(max, Math.max(min, n)) : Math.max(min, n);
    setInput((prev) => ({ ...prev, [key]: bounded }));
  };

  const toggleFocusTag = (tag: string) => {
    setInput((prev) => {
      const exists = prev.requiredFocusTags.includes(tag);
      const next = exists
        ? prev.requiredFocusTags.filter((t) => t !== tag)
        : [...prev.requiredFocusTags, tag];
      return { ...prev, requiredFocusTags: next.length > 0 ? next : [tag] };
    });
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(artifact.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleDownload = () => {
    const blob = new Blob([artifact.content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = artifact.filename;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleAddToTray = () => {
    addBusinessCaseItem({
      id: "production-config-ci-guardrails",
      title: "Automated Gateway Circuit Breakers, PR Cost-Gate & FOCUS Telemetry",
      sourceTool: "Production Config & CI Generator",
      sourcePath: "/governance?tab=deploy",
      monthlyImpactUsd: impact.totalMonthlyGovernanceValueUsd,
      implementationCostUsd: 2_800,
      category: "risk-avoidance",
      notes: `${input.gatewayFormat.toUpperCase()} gateway fallback (${input.primaryModelId} → ${input.fallbackModelId}), GitHub PR gate (+${input.ciMaxDeltaPct}% max delta), and ${input.requiredFocusTags.length} enforced FOCUS 1.2 tags.`,
    });
    setAdded(true);
    window.setTimeout(() => setAdded(false), 1800);
  };

  return (
    <section
      id="deploy-config-generator"
      className="stack rounded-xl border border-border bg-card p-4 sm:p-6"
      aria-labelledby="deploy-config-heading"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
        <div className="max-w-2xl">
          <p className="text-xs font-medium text-primary">Production Config &amp; FinOps Code</p>
          <h2 id="deploy-config-heading" className="mt-1 text-xl font-semibold text-foreground">
            Gateway YAML, GitHub PR Cost-Gate &amp; OTel FOCUS SDK Generator
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Compile your TokenOps circuit-breaker thresholds, routing fallbacks, PR merge gates, and
            FOCUS 1.2 telemetry tags into copy-ready production artifacts locally in your browser.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setInput({
                ...DEFAULT_DEPLOY_CONFIG_INPUT,
                orgSlug: profile.orgName,
                monthlyHardCapUsd: profile.monthlyAiBudgetUsd,
                targetCacheHitPct: profile.cacheHitRatePct,
                requireZdr: profile.zdrRequired,
                enterpriseDiscountPct: profile.enterpriseDiscountPct,
              });
              setHandoffBanner(null);
            }}
            className="secondary-action min-h-11 whitespace-nowrap text-xs"
          >
            <RotateCcw size={14} aria-hidden="true" />
            <span>Reset</span>
          </button>
          <button
            type="button"
            onClick={handleAddToTray}
            className="secondary-action min-h-11 whitespace-nowrap text-xs"
          >
            {added ? (
              <Check size={14} className="text-saving" aria-hidden="true" />
            ) : (
              <Briefcase size={14} aria-hidden="true" />
            )}
            <span>{added ? "Added to Tray" : "Add Governance Impact to Tray"}</span>
          </button>
        </div>
      </div>

      {handoffBanner && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-saving/40 bg-saving/10 px-4 py-2.5 text-xs text-saving"
        >
          <span className="font-medium">{handoffBanner}</span>
          <button
            type="button"
            onClick={() => setHandoffBanner(null)}
            className="inline-flex min-h-8 items-center gap-1 rounded-md px-2 text-saving hover:bg-saving/15"
            aria-label="Dismiss handoff notice"
          >
            <X size={13} aria-hidden="true" />
            <span>Dismiss</span>
          </button>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 tabular-nums">
        <div className="rounded-lg border border-saving/40 bg-saving/10 p-3.5">
          <div className="text-xs text-saving">Est. Monthly Governance Value</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-saving">
            {formatMoney(impact.totalMonthlyGovernanceValueUsd)}
          </div>
          <div className="mt-0.5 text-xs text-saving">Breaker + CI regression prevention</div>
        </div>
        <div className="rounded-lg border border-border bg-surface-1 p-3.5">
          <div className="text-xs text-muted-foreground">Runaway Surge Avoidance</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-foreground">
            {formatMoney(impact.estimatedMonthlyRiskAvoidanceUsd)}/mo
          </div>
          <div className="mt-0.5 text-xs text-muted-foreground">
            Breaker at ${input.breakerUsdPerMin.toFixed(2)}/min · {input.maxAgentTurns} turns max
          </div>
        </div>
        <div className="rounded-lg border border-border bg-surface-1 p-3.5">
          <div className="text-xs text-muted-foreground">CI Prompt Regression Shield</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-money-text">
            {formatMoney(impact.estimatedCiWastePreventedUsd)}/mo
          </div>
          <div className="mt-0.5 text-xs text-muted-foreground">
            Blocks +{input.ciMaxDeltaPct}% or +{formatMoney(input.ciMaxMonthlyDeltaUsd)}/mo PRs
          </div>
        </div>
        <div className="rounded-lg border border-border bg-surface-1 p-3.5">
          <div className="text-xs text-muted-foreground">FOCUS 1.2 Attribution Coverage</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-foreground">
            {impact.estimatedTagVisibilityLiftPct}%
          </div>
          <div className="mt-0.5 text-xs text-muted-foreground">
            {input.requiredFocusTags.length}/{ALL_FOCUS_TAGS.length} required tags ·{" "}
            {impact.guardrailChecksCount}/6 active controls
          </div>
        </div>
      </div>

      <div
        className="grid grid-cols-1 gap-1.5 rounded-lg border border-border bg-surface-1 p-1 sm:grid-cols-3"
        role="tablist"
        aria-label="Production artifact type"
      >
        {SUB_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeSubTab === tab.id}
            onClick={() => setActiveSubTab(tab.id)}
            className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
              activeSubTab === tab.id
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {tab.id === "gateway" && <ServerCog size={14} aria-hidden="true" />}
            {tab.id === "ci-gate" && <GitPullRequest size={14} aria-hidden="true" />}
            {tab.id === "otel-sdk" && <Code2 size={14} aria-hidden="true" />}
            <span className="sm:hidden">{tab.shortLabel}</span>
            <span className="hidden sm:inline">{tab.label}</span>
          </button>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="grid content-start gap-3 rounded-lg border border-border bg-surface-1 p-4 lg:col-span-5">
          {activeSubTab === "gateway" && (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="grid gap-1 text-xs font-medium text-muted-foreground">
                  Gateway Engine
                  <select
                    value={input.gatewayFormat}
                    onChange={(e) =>
                      setInput((prev) => ({
                        ...prev,
                        gatewayFormat: e.target.value as GatewayVendorFormat,
                      }))
                    }
                    className="min-h-11 rounded-md border border-border bg-card px-2.5 text-sm text-foreground"
                  >
                    <option value="litellm">LiteLLM Proxy YAML</option>
                    <option value="kong">Kong AI Gateway (decK)</option>
                  </select>
                </label>
                <label className="grid gap-1 text-xs font-medium text-muted-foreground">
                  Environment
                  <select
                    value={input.environment}
                    onChange={(e) =>
                      setInput((prev) => ({
                        ...prev,
                        environment: e.target.value === "staging" ? "staging" : "production",
                      }))
                    }
                    className="min-h-11 rounded-md border border-border bg-card px-2.5 text-sm text-foreground"
                  >
                    <option value="production">Production</option>
                    <option value="staging">Staging</option>
                  </select>
                </label>
              </div>

              <label className="grid gap-1 text-xs font-medium text-muted-foreground">
                Primary Frontier Model
                <select
                  value={input.primaryModelId}
                  onChange={(e) =>
                    setInput((prev) => ({ ...prev, primaryModelId: e.target.value }))
                  }
                  className="min-h-11 rounded-md border border-border bg-card px-2.5 text-sm text-foreground"
                >
                  {modelChoices.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} (${m.inputPrice}/${m.outputPrice} Mtok)
                    </option>
                  ))}
                </select>
              </label>

              <label className="grid gap-1 text-xs font-medium text-muted-foreground">
                Circuit-Breaker Fallback Model
                <select
                  value={input.fallbackModelId}
                  onChange={(e) =>
                    setInput((prev) => ({ ...prev, fallbackModelId: e.target.value }))
                  }
                  className="min-h-11 rounded-md border border-border bg-card px-2.5 text-sm text-foreground"
                >
                  {modelChoices.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} (${m.inputPrice}/${m.outputPrice} Mtok)
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="grid gap-1 text-xs font-medium text-muted-foreground">
                  Breaker Limit ($/min)
                  <input
                    type="number"
                    step={0.05}
                    min={0.05}
                    value={input.breakerUsdPerMin}
                    onChange={(e) => updateNum("breakerUsdPerMin", e.target.value, 0.05)}
                    className="min-h-11 rounded-md border border-border bg-card px-2.5 font-mono text-sm text-foreground"
                  />
                </label>
                <label className="grid gap-1 text-xs font-medium text-muted-foreground">
                  Max RPM / Tenant
                  <input
                    type="number"
                    min={1}
                    value={input.maxRpmPerTenant}
                    onChange={(e) => updateNum("maxRpmPerTenant", e.target.value, 1)}
                    className="min-h-11 rounded-md border border-border bg-card px-2.5 font-mono text-sm text-foreground"
                  />
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="grid gap-1 text-xs font-medium text-muted-foreground">
                  Monthly Hard Cap ($)
                  <input
                    type="number"
                    min={100}
                    value={input.monthlyHardCapUsd}
                    onChange={(e) => updateNum("monthlyHardCapUsd", e.target.value, 100)}
                    className="min-h-11 rounded-md border border-border bg-card px-2.5 font-mono text-sm text-foreground"
                  />
                </label>
                <label className="grid gap-1 text-xs font-medium text-muted-foreground">
                  Cache TTL (seconds)
                  <input
                    type="number"
                    min={60}
                    step={60}
                    value={input.cacheTtlSeconds}
                    onChange={(e) => updateNum("cacheTtlSeconds", e.target.value, 60)}
                    className="min-h-11 rounded-md border border-border bg-card px-2.5 font-mono text-sm text-foreground"
                  />
                </label>
              </div>

              <div className="grid gap-2 pt-1 text-xs text-foreground">
                <label className="inline-flex min-h-10 cursor-pointer items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={input.autoFallbackOnTrip}
                    onChange={(e) =>
                      setInput((prev) => ({ ...prev, autoFallbackOnTrip: e.target.checked }))
                    }
                    className="h-4 w-4 rounded border-border"
                  />
                  <span>Auto-route to fallback tier when breaker trips</span>
                </label>
                <label className="inline-flex min-h-10 cursor-pointer items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={input.enablePiiRedaction}
                    onChange={(e) =>
                      setInput((prev) => ({ ...prev, enablePiiRedaction: e.target.checked }))
                    }
                    className="h-4 w-4 rounded border-border"
                  />
                  <span>Enable pre-call PII redaction &amp; secret scrubbing</span>
                </label>
                <label className="inline-flex min-h-10 cursor-pointer items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={input.requireZdr}
                    onChange={(e) =>
                      setInput((prev) => ({ ...prev, requireZdr: e.target.checked }))
                    }
                    className="h-4 w-4 rounded border-border"
                  />
                  <span>Enforce Zero Data Retention (disable payload logging)</span>
                </label>
              </div>
            </>
          )}

          {activeSubTab === "ci-gate" && (
            <>
              <label className="grid gap-1 text-xs font-medium text-muted-foreground">
                Target Production Model
                <select
                  value={input.primaryModelId}
                  onChange={(e) =>
                    setInput((prev) => ({ ...prev, primaryModelId: e.target.value }))
                  }
                  className="min-h-11 rounded-md border border-border bg-card px-2.5 text-sm text-foreground"
                >
                  {modelChoices.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="grid gap-1 text-xs font-medium text-muted-foreground">
                  Max PR Token Growth (%)
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={input.ciMaxDeltaPct}
                    onChange={(e) => updateNum("ciMaxDeltaPct", e.target.value, 1, 100)}
                    className="min-h-11 rounded-md border border-border bg-card px-2.5 font-mono text-sm text-foreground"
                  />
                </label>
                <label className="grid gap-1 text-xs font-medium text-muted-foreground">
                  Max Monthly Cost Delta ($)
                  <input
                    type="number"
                    min={10}
                    value={input.ciMaxMonthlyDeltaUsd}
                    onChange={(e) => updateNum("ciMaxMonthlyDeltaUsd", e.target.value, 10)}
                    className="min-h-11 rounded-md border border-border bg-card px-2.5 font-mono text-sm text-foreground"
                  />
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="grid gap-1 text-xs font-medium text-muted-foreground">
                  Monthly Requests Volume
                  <input
                    type="number"
                    min={1000}
                    step={10000}
                    value={input.ciMonthlyRequests}
                    onChange={(e) => updateNum("ciMonthlyRequests", e.target.value, 1000)}
                    className="min-h-11 rounded-md border border-border bg-card px-2.5 font-mono text-sm text-foreground"
                  />
                </label>
                <label className="grid gap-1 text-xs font-medium text-muted-foreground">
                  Context Cliff Block (tokens)
                  <input
                    type="number"
                    min={4000}
                    step={4000}
                    value={input.blockContextCliffTokens}
                    onChange={(e) => updateNum("blockContextCliffTokens", e.target.value, 4000)}
                    className="min-h-11 rounded-md border border-border bg-card px-2.5 font-mono text-sm text-foreground"
                  />
                </label>
              </div>

              <label className="grid gap-1 text-xs font-medium text-muted-foreground">
                Watched Repository Paths (comma-separated)
                <input
                  type="text"
                  value={input.ciWatchedPaths}
                  onChange={(e) =>
                    setInput((prev) => ({ ...prev, ciWatchedPaths: e.target.value }))
                  }
                  className="min-h-11 rounded-md border border-border bg-card px-2.5 font-mono text-sm text-foreground"
                />
              </label>

              <label className="inline-flex min-h-10 cursor-pointer items-center gap-2.5 pt-1 text-xs text-foreground">
                <input
                  type="checkbox"
                  checked={input.ciFailOnCacheInstability}
                  onChange={(e) =>
                    setInput((prev) => ({ ...prev, ciFailOnCacheInstability: e.target.checked }))
                  }
                  className="h-4 w-4 rounded border-border"
                />
                <span>Block PR if dynamic timestamps/UUIDs break cache prefix head</span>
              </label>
            </>
          )}

          {activeSubTab === "otel-sdk" && (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="grid gap-1 text-xs font-medium text-muted-foreground">
                  SDK Language
                  <select
                    value={input.sdkLanguage}
                    onChange={(e) =>
                      setInput((prev) => ({
                        ...prev,
                        sdkLanguage: e.target.value as SdkLanguageFormat,
                      }))
                    }
                    className="min-h-11 rounded-md border border-border bg-card px-2.5 text-sm text-foreground"
                  >
                    <option value="typescript">TypeScript (Node / Edge)</option>
                    <option value="python">Python (FastAPI / LangGraph)</option>
                  </select>
                </label>
                <label className="grid gap-1 text-xs font-medium text-muted-foreground">
                  EDP Discount (%)
                  <input
                    type="number"
                    min={0}
                    max={60}
                    value={input.enterpriseDiscountPct}
                    onChange={(e) => updateNum("enterpriseDiscountPct", e.target.value, 0, 60)}
                    className="min-h-11 rounded-md border border-border bg-card px-2.5 font-mono text-sm text-foreground"
                  />
                </label>
              </div>

              <label className="grid gap-1 text-xs font-medium text-muted-foreground">
                OTLP Collector Endpoint
                <input
                  type="text"
                  value={input.otelExporterEndpoint}
                  onChange={(e) =>
                    setInput((prev) => ({ ...prev, otelExporterEndpoint: e.target.value }))
                  }
                  className="min-h-11 rounded-md border border-border bg-card px-2.5 font-mono text-sm text-foreground"
                />
              </label>

              <div className="grid gap-2">
                <span className="text-xs font-medium text-muted-foreground">
                  Mandatory FOCUS 1.2 Span Attributes
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  {ALL_FOCUS_TAGS.map((tag) => {
                    const active = input.requiredFocusTags.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => toggleFocusTag(tag)}
                        aria-pressed={active}
                        className={`min-h-10 rounded-md border px-2.5 text-left font-mono text-xs transition-colors ${
                          active
                            ? "border-primary/50 bg-primary/10 text-primary"
                            : "border-border bg-card text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="inline-flex min-h-10 cursor-pointer items-center gap-2.5 pt-1 text-xs text-foreground">
                <input
                  type="checkbox"
                  checked={input.rejectUntaggedRequests}
                  onChange={(e) =>
                    setInput((prev) => ({ ...prev, rejectUntaggedRequests: e.target.checked }))
                  }
                  className="h-4 w-4 rounded border-border"
                />
                <span>Fail-fast throw when required FOCUS tags are missing</span>
              </label>
            </>
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-3 rounded-lg border border-border bg-surface-1 p-4 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <Terminal size={15} className="shrink-0 text-primary" aria-hidden="true" />
                <span className="truncate">{artifact.title}</span>
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground">
                <span className="font-mono">{artifact.filename}</span> · {artifact.summary}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="secondary-action min-h-10 whitespace-nowrap text-xs"
              >
                {copied ? (
                  <Check size={13} className="text-saving" aria-hidden="true" />
                ) : (
                  <Copy size={13} aria-hidden="true" />
                )}
                <span>{copied ? "Copied" : "Copy"}</span>
              </button>
              <button
                type="button"
                onClick={handleDownload}
                className="secondary-action min-h-10 whitespace-nowrap text-xs"
              >
                <Download size={13} aria-hidden="true" />
                <span>Download</span>
              </button>
            </div>
          </div>

          <pre className="max-h-[460px] overflow-x-auto overflow-y-auto rounded-lg border border-border bg-card p-3.5 font-mono text-xs leading-relaxed text-foreground">
            <code>{artifact.content}</code>
          </pre>
        </div>
      </div>
    </section>
  );
}
