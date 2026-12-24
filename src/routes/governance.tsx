import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileArchive,
  FileCode2,
  Printer,
  Scale,
  Search,
  ShieldCheck,
  Sparkles,
  Terminal,
} from "lucide-react";
import { LastReviewed } from "@/components/LastReviewed";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { IndustryBlueprintBar } from "@/components/IndustryBlueprintBar";
import { ExecutiveQbrDeck } from "@/components/ExecutiveQbrDeck";
import { VendorRfqPanel } from "@/components/governance/VendorRfqPanel";
import { PrCostDiffPanel } from "@/components/governance/PrCostDiffPanel";
import { IncidentRcaPanel } from "@/components/governance/IncidentRcaPanel";
import { ContractClauseAuditorPanel } from "@/components/governance/ContractClauseAuditorPanel";
import { ShowbackAllocationPanel } from "@/components/governance/ShowbackAllocationPanel";
import { BoardPacketBuilderPanel } from "@/components/governance/BoardPacketBuilderPanel";
import { TelemetryTagAuditPanel } from "@/components/governance/TelemetryTagAuditPanel";
import { PromptSanitizerPanel } from "@/components/governance/PromptSanitizerPanel";
import { DeployConfigGeneratorPanel } from "@/components/governance/DeployConfigGeneratorPanel";
import { AgenticGatewaySimulatorPanel } from "@/components/gateway/AgenticGatewaySimulatorPanel";
import { VarianceBridgeWaterfallPanel } from "@/components/finops/VarianceBridgeWaterfallPanel";
import { MonthEndClosePackPanel } from "@/components/finops/MonthEndClosePackPanel";
import { evaluateMaturityScorecard } from "@/lib/maturity-scorecard";
import { createPromptHandoffSearch, resolvePromptHandoff } from "@/lib/prompt-handoff";
import {
  DEFAULT_BOARD_BRIEF_INPUT,
  DEFAULT_GOVERNANCE_CONFIG,
  LINTER_PRESETS,
  generateBoardUnitEconomicsBrief,
  generatePolicyArtifact,
  generatePolicyBundle,
  getEligibleModels,
  lintPromptAndSchema,
  type BoardBriefInput,
  type DataClassificationTier,
  type GovernancePolicyConfig,
  type PolicyArtifactFormat,
  type ThinkingEffortCap,
} from "@/lib/governance-tools";
import { hostedModelOptions, modelCatalogue, pricingReviewedDate } from "@/tokenops/data";

export type HubTab =
  | "policy"
  | "deploy"
  | "linter"
  | "sanitizer"
  | "tags"
  | "gateway"
  | "pr-gate"
  | "rca"
  | "compliance"
  | "contracts"
  | "showback"
  | "packet"
  | "brief"
  | "qbr"
  | "rfq";

const VALID_GOVERNANCE_TABS: readonly HubTab[] = [
  "policy",
  "deploy",
  "linter",
  "sanitizer",
  "tags",
  "gateway",
  "pr-gate",
  "rca",
  "compliance",
  "contracts",
  "showback",
  "packet",
  "brief",
  "qbr",
  "rfq",
];

const GOVERNANCE_TAB_LABELS: readonly { id: HubTab; label: string }[] = [
  { id: "policy", label: "Policy-as-Code Generator" },
  { id: "deploy", label: "Gateway YAML, CI Gate & OTel SDK" },
  { id: "linter", label: "Prompt & MCP Token Linter" },
  { id: "sanitizer", label: "PII & Cost Sanitizer" },
  { id: "tags", label: "Telemetry Tag Auditor" },
  { id: "gateway", label: "Agentic Gateway Simulator" },
  { id: "pr-gate", label: "PR Cost Diff Gate" },
  { id: "rca", label: "Incident Post-Mortem & RCA" },
  { id: "compliance", label: "ZDR & Retention Matrix" },
  { id: "contracts", label: "Contract & SLA Auditor" },
  { id: "showback", label: "Showback & Allocation" },
  { id: "packet", label: "Board Packet Builder" },
  { id: "brief", label: "CFO & Board Brief" },
  { id: "qbr", label: "Executive QBR Deck" },
  { id: "rfq", label: "Vendor RFQ Scorecard" },
];

export const Route = createFileRoute("/governance")({
  validateSearch: (
    search: Record<string, unknown>,
  ): { tab?: HubTab; prompt?: string; handoff?: string } => ({
    ...(typeof search.tab === "string" && VALID_GOVERNANCE_TABS.includes(search.tab as HubTab)
      ? { tab: search.tab as HubTab }
      : {}),
    ...(typeof search.prompt === "string" ? { prompt: search.prompt } : {}),
    ...(typeof search.handoff === "string" ? { handoff: search.handoff } : {}),
  }),
  component: GovernanceHubPage,
  head: () => ({
    meta: [
      { title: "Governance Hub & Prompt Linter — TokenOps Atlas" },
      {
        name: "description",
        content:
          "Generate Policy-as-Code guardrails (LiteLLM, Envoy AI Gateway, Portkey, Kong, GitHub Actions, OpenTelemetry FOCUS), lint prompt cache prefixes locally, and inspect ZDR retention rules.",
      },
      { property: "og:title", content: "Governance Hub & Prompt Linter — TokenOps Atlas" },
      {
        property: "og:description",
        content:
          "Executable TokenOps governance: policy-as-code exports, browser-local prompt & MCP schema token linting, and verified ZDR retention matrices.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

const ARTIFACT_FORMATS: readonly { id: PolicyArtifactFormat; label: string }[] = [
  { id: "litellm", label: "LiteLLM Proxy YAML" },
  { id: "envoy", label: "Envoy AI Gateway" },
  { id: "portkey", label: "Portkey Gateway" },
  { id: "kong", label: "Kong AI decK YAML" },
  { id: "github-action", label: "GitHub PR Cost Gate" },
  { id: "otel-focus", label: "OTel GenAI + FOCUS" },
];

function GovernanceHubPage() {
  const search = Route.useSearch();
  const { tab: searchTab } = search;
  const navigate = Route.useNavigate();
  const { profile } = useWorkspace();
  const incomingPrompt = useMemo(() => resolvePromptHandoff(search), [search]);
  const [activeTab, setActiveTabState] = useState<HubTab>(
    searchTab ?? (incomingPrompt ? "linter" : "policy"),
  );
  useEffect(() => {
    if (searchTab) setActiveTabState(searchTab);
    else if (incomingPrompt) setActiveTabState("linter");
  }, [searchTab, incomingPrompt]);
  const setActiveTab = (next: HubTab) => {
    setActiveTabState(next);
    void navigate({ search: { tab: next === "policy" ? undefined : next }, replace: true });
  };
  const maturity = useMemo(
    () => evaluateMaturityScorecard(profile.maturityScores, profile.orgName),
    [profile.maturityScores, profile.orgName],
  );

  return (
    <section className="stack">
      <div className="page-heading">
        <p className="eyebrow">Governance &amp; enforcement</p>
        <h1>Policy-as-Code Hub, Prompt Linter &amp; Board Brief</h1>
        <p>
          Move beyond static checklists. Generate enforceable gateway guardrails, audit prompt
          cache-prefix stability and MCP schema tax locally in your browser, filter models by
          verified Zero Data Retention (ZDR), and export a CFO unit-economics brief (
          {pricingReviewedDate}).
        </p>
        <LastReviewed page="/governance" />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 text-xs tabular-nums">
        <div className="flex flex-wrap items-center gap-2 text-muted-foreground">
          <span className="font-semibold text-foreground">{profile.orgName} Maturity</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono font-semibold text-money-text">
            {maturity.averageScore.toFixed(1)}/5.0 ({maturity.levelLabel})
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Top gap:{" "}
            <strong className="text-foreground">
              {maturity.topGaps[0]?.title} ({maturity.topGaps[0]?.score}/5)
            </strong>
          </span>
        </div>
        <a
          href="/roadmap#maturity-scorecard"
          className="inline-flex items-center gap-1 font-semibold text-money-text underline-offset-4 hover:underline whitespace-nowrap"
        >
          <span>Edit 5-Pillar Scorecard</span>
          <ArrowRight size={13} aria-hidden="true" />
        </a>
      </div>

      <IndustryBlueprintBar compact />

      <div className="md:hidden">
        <label className="grid gap-1.5 text-xs font-semibold text-muted-foreground">
          Jump to Governance Module ({GOVERNANCE_TAB_LABELS.length})
          <select
            aria-label="Jump to governance module"
            value={activeTab}
            onChange={(e) => setActiveTab(e.target.value as HubTab)}
            className="min-h-12 w-full rounded-xl border border-border bg-card px-3 text-sm font-medium text-foreground"
          >
            {GOVERNANCE_TAB_LABELS.map((tab) => (
              <option key={tab.id} value={tab.id}>
                {tab.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="filter-tabs" role="tablist" aria-label="Governance workbench modules">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "policy"}
          className={`filter-tab whitespace-nowrap ${activeTab === "policy" ? "active" : ""}`}
          onClick={() => setActiveTab("policy")}
        >
          Policy-as-Code Generator
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "deploy"}
          className={`filter-tab whitespace-nowrap ${activeTab === "deploy" ? "active" : ""}`}
          onClick={() => setActiveTab("deploy")}
        >
          Config, CI &amp; OTel SDK
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "linter"}
          className={`filter-tab whitespace-nowrap ${activeTab === "linter" ? "active" : ""}`}
          onClick={() => setActiveTab("linter")}
        >
          Prompt &amp; MCP Token Linter
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "sanitizer"}
          className={`filter-tab whitespace-nowrap ${activeTab === "sanitizer" ? "active" : ""}`}
          onClick={() => setActiveTab("sanitizer")}
        >
          PII &amp; Cost Sanitizer
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "tags"}
          className={`filter-tab whitespace-nowrap ${activeTab === "tags" ? "active" : ""}`}
          onClick={() => setActiveTab("tags")}
        >
          Telemetry Tag Auditor
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "gateway"}
          className={`filter-tab whitespace-nowrap ${activeTab === "gateway" ? "active" : ""}`}
          onClick={() => setActiveTab("gateway")}
        >
          Agentic Gateway Simulator
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "pr-gate"}
          className={`filter-tab whitespace-nowrap ${activeTab === "pr-gate" ? "active" : ""}`}
          onClick={() => setActiveTab("pr-gate")}
        >
          PR Cost Diff Gate
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "rca"}
          className={`filter-tab whitespace-nowrap ${activeTab === "rca" ? "active" : ""}`}
          onClick={() => setActiveTab("rca")}
        >
          Incident Post-Mortem &amp; RCA
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "compliance"}
          className={`filter-tab whitespace-nowrap ${activeTab === "compliance" ? "active" : ""}`}
          onClick={() => setActiveTab("compliance")}
        >
          ZDR &amp; Retention Matrix
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "contracts"}
          className={`filter-tab whitespace-nowrap ${activeTab === "contracts" ? "active" : ""}`}
          onClick={() => setActiveTab("contracts")}
        >
          Contract &amp; SLA Auditor
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "showback"}
          className={`filter-tab whitespace-nowrap ${activeTab === "showback" ? "active" : ""}`}
          onClick={() => setActiveTab("showback")}
        >
          Showback &amp; Allocation
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "packet"}
          className={`filter-tab whitespace-nowrap ${activeTab === "packet" ? "active" : ""}`}
          onClick={() => setActiveTab("packet")}
        >
          Board Packet Builder
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "brief"}
          className={`filter-tab whitespace-nowrap ${activeTab === "brief" ? "active" : ""}`}
          onClick={() => setActiveTab("brief")}
        >
          CFO &amp; Board Brief
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "qbr"}
          className={`filter-tab whitespace-nowrap ${activeTab === "qbr" ? "active" : ""}`}
          onClick={() => setActiveTab("qbr")}
        >
          Executive QBR Deck
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "rfq"}
          className={`filter-tab whitespace-nowrap ${activeTab === "rfq" ? "active" : ""}`}
          onClick={() => setActiveTab("rfq")}
        >
          Vendor RFQ Scorecard
        </button>
      </div>

      {activeTab === "policy" && <PolicyAsCodePanel />}
      {activeTab === "deploy" && <DeployConfigGeneratorPanel />}
      {activeTab === "linter" && <PromptLinterPanel initialPrompt={incomingPrompt} />}
      {activeTab === "sanitizer" && <PromptSanitizerPanel />}
      {activeTab === "tags" && <TelemetryTagAuditPanel />}
      {activeTab === "gateway" && <AgenticGatewaySimulatorPanel />}
      {activeTab === "pr-gate" && <PrCostDiffPanel />}
      {activeTab === "rca" && <IncidentRcaPanel />}
      {activeTab === "compliance" && <ComplianceMatrixPanel />}
      {activeTab === "contracts" && <ContractClauseAuditorPanel />}
      {activeTab === "showback" && <ShowbackAllocationPanel />}
      {activeTab === "packet" && <BoardPacketBuilderPanel />}
      {activeTab === "brief" && <BoardBriefPanel />}
      {activeTab === "qbr" && (
        <div className="stack">
          <ExecutiveQbrDeck />
          <VarianceBridgeWaterfallPanel />
          <MonthEndClosePackPanel />
        </div>
      )}
      {activeTab === "rfq" && <VendorRfqPanel />}
    </section>
  );
}

function PolicyAsCodePanel() {
  const { profile, updateProfile } = useWorkspace();
  const [config, setConfig] = useState<GovernancePolicyConfig>(() => ({
    ...DEFAULT_GOVERNANCE_CONFIG,
    orgName: profile.orgName,
    monthlyHardCapUsd: profile.monthlyAiBudgetUsd,
    requireZdr: profile.zdrRequired,
  }));
  const [format, setFormat] = useState<PolicyArtifactFormat>("litellm");
  const [copied, setCopied] = useState(false);

  const syncedConfig = useMemo<GovernancePolicyConfig>(
    () => ({
      ...config,
      orgName: profile.orgName,
      monthlyHardCapUsd: profile.monthlyAiBudgetUsd,
      requireZdr: profile.zdrRequired,
    }),
    [config, profile.orgName, profile.monthlyAiBudgetUsd, profile.zdrRequired],
  );

  const eligibleModels = useMemo(
    () => getEligibleModels(syncedConfig, modelCatalogue),
    [syncedConfig],
  );
  const artifact = useMemo(
    () => generatePolicyArtifact(syncedConfig, format, eligibleModels, profile.teamBudgets),
    [syncedConfig, format, eligibleModels, profile.teamBudgets],
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(artifact.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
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

  const handleDownloadBundle = () => {
    const bundle = generatePolicyBundle(syncedConfig, eligibleModels, profile.teamBudgets);
    const blob = new Blob([bundle.content], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = bundle.filename;
    link.click();
    URL.revokeObjectURL(url);
  };

  const update = <K extends keyof GovernancePolicyConfig>(
    key: K,
    value: GovernancePolicyConfig[K],
  ) => {
    setConfig((prev) => ({ ...prev, [key]: value }));
    if (key === "orgName") updateProfile({ orgName: String(value) });
    else if (key === "monthlyHardCapUsd") updateProfile({ monthlyAiBudgetUsd: Number(value) });
    else if (key === "requireZdr") updateProfile({ zdrRequired: Boolean(value) });
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <form className="control-surface lg:col-span-5" onSubmit={(event) => event.preventDefault()}>
        <div className="border-b border-border pb-3">
          <h2 className="text-lg font-semibold text-foreground">Guardrail parameters</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Runs 100% locally in your browser — nothing is uploaded or stored remotely.
          </p>
        </div>

        <label>
          Organization / service slug
          <input
            type="text"
            value={syncedConfig.orgName}
            onChange={(e) => update("orgName", e.target.value)}
          />
        </label>

        <div className="grid gap-3 sm:grid-cols-2">
          <label>
            Environment
            <select
              value={syncedConfig.environment}
              onChange={(e) =>
                update("environment", e.target.value === "staging" ? "staging" : "production")
              }
            >
              <option value="production">Production</option>
              <option value="staging">Staging</option>
            </select>
          </label>

          <label>
            Data classification
            <select
              value={syncedConfig.dataTier}
              onChange={(e) => update("dataTier", e.target.value as DataClassificationTier)}
            >
              <option value="public">Public</option>
              <option value="confidential">Confidential</option>
              <option value="pii-phi">PII / PHI</option>
              <option value="regulated">Regulated (FINRA / HIPAA)</option>
            </select>
          </label>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label>
            Monthly hard cap ($)
            <input
              type="number"
              min={100}
              value={syncedConfig.monthlyHardCapUsd}
              onChange={(e) => update("monthlyHardCapUsd", Math.max(0, Number(e.target.value)))}
            />
          </label>
          <label>
            Per-tenant monthly cap ($)
            <input
              type="number"
              min={10}
              value={syncedConfig.perTenantCapUsd}
              onChange={(e) => update("perTenantCapUsd", Math.max(0, Number(e.target.value)))}
            />
          </label>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label>
            Alert threshold (%)
            <input
              type="number"
              min={10}
              max={100}
              value={config.alertThresholdPct}
              onChange={(e) =>
                update("alertThresholdPct", Math.min(100, Math.max(10, Number(e.target.value))))
              }
            />
          </label>
          <label>
            Max agent loop turns
            <input
              type="number"
              min={1}
              max={50}
              value={config.maxAgentTurns}
              onChange={(e) =>
                update("maxAgentTurns", Math.min(50, Math.max(1, Number(e.target.value))))
              }
            />
          </label>
        </div>

        <label>
          Max reasoning / thinking effort
          <select
            value={config.maxThinkingEffort}
            onChange={(e) => update("maxThinkingEffort", e.target.value as ThinkingEffortCap)}
          >
            <option value="minimal">Minimal (strict output cap)</option>
            <option value="low">Low (utility &amp; triage)</option>
            <option value="medium">Medium (balanced default)</option>
            <option value="high">High (frontier escalation only)</option>
          </select>
        </label>

        <div className="grid gap-2.5 border-t border-border pt-3 text-sm">
          <label className="!flex-row items-center gap-2.5">
            <input
              type="checkbox"
              className="!w-4 !h-4"
              checked={syncedConfig.requireZdr}
              onChange={(e) => update("requireZdr", e.target.checked)}
            />
            <span>Enforce Zero Data Retention (ZDR) eligible routes only</span>
          </label>
          <label className="!flex-row items-center gap-2.5">
            <input
              type="checkbox"
              className="!w-4 !h-4"
              checked={config.blockLongContextCliff}
              onChange={(e) => update("blockLongContextCliff", e.target.checked)}
            />
            <span>Compact context before 100K long-context pricing cliff</span>
          </label>
          <label className="!flex-row items-center gap-2.5">
            <input
              type="checkbox"
              className="!w-4 !h-4"
              checked={config.enablePiiRedaction}
              onChange={(e) => update("enablePiiRedaction", e.target.checked)}
            />
            <span>Enable gateway PII/secret redaction before upstream call</span>
          </label>
          <label className="!flex-row items-center gap-2.5">
            <input
              type="checkbox"
              className="!w-4 !h-4"
              checked={config.euResidencyOnly}
              onChange={(e) => update("euResidencyOnly", e.target.checked)}
            />
            <span>Restrict to EU-resident or self-hosted endpoints</span>
          </label>
        </div>
      </form>

      <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5 lg:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
          <div>
            <p className="text-xs text-muted-foreground">
              {eligibleModels.length} of {modelCatalogue.length} models eligible under current
              policy
            </p>
            <h2 className="mt-0.5 text-lg font-semibold text-foreground">{artifact.title}</h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="secondary-action whitespace-nowrap !py-2 !px-3 text-xs"
            >
              {copied ? (
                <Check size={15} aria-hidden="true" />
              ) : (
                <Copy size={15} aria-hidden="true" />
              )}
              <span>{copied ? "Copied" : "Copy"}</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadBundle}
              className="secondary-action whitespace-nowrap !py-2 !px-3 text-xs"
              title="Download all 6 gateway and CI configs plus team budgets in one JSON bundle"
            >
              <FileArchive size={15} aria-hidden="true" />
              <span>Export All-in-One Bundle</span>
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="primary-action button-action whitespace-nowrap !py-2 !px-3 text-xs"
            >
              <Download size={15} aria-hidden="true" />
              <span>Download {artifact.filename}</span>
            </button>
          </div>
        </div>

        <div className="filter-tabs" role="tablist" aria-label="Policy export format">
          {ARTIFACT_FORMATS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={format === item.id}
              className={`filter-tab whitespace-nowrap ${format === item.id ? "active" : ""}`}
              onClick={() => setFormat(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>

        <pre className="m-0 max-h-[520px] overflow-auto rounded-lg border border-border bg-surface-1 p-4 font-mono text-xs leading-6 text-foreground">
          <code>{artifact.content}</code>
        </pre>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3 text-xs text-muted-foreground">
          <span>Want to simulate these caps against live tenant margins and shadow replay?</span>
          <Link
            to="/studio"
            search={{ section: "policyguardrails" }}
            className="inline-flex items-center gap-1 font-semibold text-money-text"
          >
            Open Ops Studio Guardrails <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </div>
      </div>
    </div>
  );
}

function PromptLinterPanel({ initialPrompt }: { initialPrompt: string | null }) {
  const [prompt, setPrompt] = useState<string>(
    () => initialPrompt ?? LINTER_PRESETS.brokenCache.prompt,
  );
  const [schema, setSchema] = useState<string>(LINTER_PRESETS.brokenCache.schema);
  const [turnsPerRun, setTurnsPerRun] = useState<number>(LINTER_PRESETS.brokenCache.turnsPerRun);
  const [monthlyRuns, setMonthlyRuns] = useState<number>(LINTER_PRESETS.brokenCache.monthlyRuns);
  const [showCompressed, setShowCompressed] = useState(false);

  useEffect(() => {
    if (initialPrompt) setPrompt(initialPrompt);
  }, [initialPrompt]);

  const lint = useMemo(
    () => lintPromptAndSchema(prompt, schema, turnsPerRun, monthlyRuns),
    [prompt, schema, turnsPerRun, monthlyRuns],
  );

  const generativeModels = useMemo(
    () => hostedModelOptions.filter((m) => m.outputPrice > 0).slice(0, 8),
    [],
  );

  const loadPreset = (key: keyof typeof LINTER_PRESETS) => {
    const preset = LINTER_PRESETS[key];
    setPrompt(preset.prompt);
    setSchema(preset.schema);
    setTurnsPerRun(preset.turnsPerRun);
    setMonthlyRuns(preset.monthlyRuns);
    setShowCompressed(false);
  };

  return (
    <div className="stack">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Terminal size={16} className="text-saving" aria-hidden="true" />
          <span>100% browser-local inspection — prompts and schemas never leave this device.</span>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/caveman"
            search={createPromptHandoffSearch(prompt)}
            className="secondary-action whitespace-nowrap !py-1.5 !px-3 text-xs"
          >
            <Sparkles size={13} aria-hidden="true" />
            <span>Compress in Caveman Lab</span>
          </Link>
          <button
            type="button"
            className="secondary-action whitespace-nowrap !py-1.5 !px-3 text-xs"
            onClick={() => loadPreset("brokenCache")}
          >
            Load broken-cache example
          </button>
          <button
            type="button"
            className="secondary-action whitespace-nowrap !py-1.5 !px-3 text-xs"
            onClick={() => loadPreset("mcpCodingAgent")}
          >
            Load cache-ready MCP agent
          </button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="flex flex-col gap-4 lg:col-span-7">
          <div className="rounded-xl border border-border bg-card p-5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="linter-prompt" className="text-sm font-semibold text-foreground">
                System prompt / instruction prefix
              </label>
              <span className="font-mono text-xs tabular-nums text-muted-foreground">
                ~{lint.promptTokens.toLocaleString()} tokens
              </span>
            </div>
            <textarea
              id="linter-prompt"
              rows={9}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              className="mt-2 w-full rounded-lg border border-border bg-surface-1 p-3 font-mono text-xs leading-6 text-foreground"
              placeholder="Paste your system prompt here..."
            />

            <div className="mt-4 flex items-center justify-between gap-2">
              <label htmlFor="linter-schema" className="text-sm font-semibold text-foreground">
                MCP / function tool schemas (JSON)
              </label>
              <span className="font-mono text-xs tabular-nums text-muted-foreground">
                {lint.toolCount} tools · ~{lint.schemaTokens.toLocaleString()} tokens
              </span>
            </div>
            <textarea
              id="linter-schema"
              rows={7}
              value={schema}
              onChange={(e) => setSchema(e.target.value)}
              className="mt-2 w-full rounded-lg border border-border bg-surface-1 p-3 font-mono text-xs leading-6 text-foreground"
              placeholder='{"tools": [...]}'
            />

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1 text-xs text-muted-foreground">
                Avg agent turns / run (prefix resent each turn)
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={turnsPerRun}
                  onChange={(e) => setTurnsPerRun(Math.max(1, Number(e.target.value)))}
                  className="rounded-lg border border-border bg-surface-1 px-3 py-2 font-mono text-sm text-foreground"
                />
              </label>
              <label className="grid gap-1 text-xs text-muted-foreground">
                Monthly agent runs
                <input
                  type="number"
                  min={1}
                  value={monthlyRuns}
                  onChange={(e) => setMonthlyRuns(Math.max(0, Number(e.target.value)))}
                  className="rounded-lg border border-border bg-surface-1 px-3 py-2 font-mono text-sm text-foreground"
                />
              </label>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-4 lg:col-span-5">
          <div className="rounded-xl border border-border bg-card p-5 tabular-nums">
            <h2 className="text-lg font-semibold text-foreground">Prefix &amp; MCP audit</h2>
            <div className="mt-3 grid grid-cols-2 gap-3 border-b border-border pb-4 text-sm">
              <div>
                <div className="text-xs text-muted-foreground">Total static prefix</div>
                <div className="mt-0.5 font-mono text-xl font-semibold text-foreground">
                  {lint.totalPrefixTokens.toLocaleString()} tok
                </div>
              </div>
              <div>
                <div className="text-xs text-muted-foreground">Cache-prefix status</div>
                <div
                  className={`mt-0.5 text-sm font-semibold ${lint.cachePrefixStable ? "text-saving" : "text-risk"}`}
                >
                  {lint.cachePrefixStable ? "Stable for caching" : "Broken (dynamic head)"}
                </div>
              </div>
              <div>
                <div className="text-xs text-muted-foreground">Monthly prefix volume</div>
                <div className="mt-0.5 font-mono text-base font-semibold text-foreground">
                  {(lint.multiTurnTokenTax / 1_000_000).toFixed(1)}M tok
                </div>
              </div>
              <div>
                <div className="text-xs text-muted-foreground">Prose compression gain</div>
                <div className="mt-0.5 font-mono text-base font-semibold text-money-text">
                  -{lint.compressionSavingsPct.toFixed(1)}%
                </div>
              </div>
            </div>

            <div className="mt-4 grid gap-3">
              {lint.diagnostics.map((d) => (
                <div
                  key={d.code}
                  className="rounded-lg border border-border bg-surface-1 p-3 text-xs leading-5"
                >
                  <div className="flex items-center gap-2 font-semibold">
                    {d.severity === "critical" ? (
                      <AlertTriangle size={14} className="shrink-0 text-risk" aria-hidden="true" />
                    ) : d.severity === "ok" ? (
                      <CheckCircle2 size={14} className="shrink-0 text-saving" aria-hidden="true" />
                    ) : (
                      <FileCode2
                        size={14}
                        className="shrink-0 text-money-text"
                        aria-hidden="true"
                      />
                    )}
                    <span
                      className={
                        d.severity === "critical"
                          ? "text-risk"
                          : d.severity === "ok"
                            ? "text-saving"
                            : "text-money-text"
                      }
                    >
                      {d.title}
                    </span>
                  </div>
                  <p className="mt-1 m-0 text-muted-foreground">{d.detail}</p>
                </div>
              ))}
            </div>

            {lint.compressedPrompt && (
              <div className="mt-4 border-t border-border pt-3">
                <button
                  type="button"
                  onClick={() => setShowCompressed((prev) => !prev)}
                  className="secondary-action w-full justify-center !py-2 text-xs"
                >
                  {showCompressed ? "Hide compressed prompt preview" : "Preview compressed prompt"}
                </button>
                {showCompressed && (
                  <pre className="mt-3 max-h-40 overflow-auto whitespace-pre-wrap rounded-lg border border-border bg-surface-1 p-3 font-mono text-xs text-foreground">
                    {lint.compressedPrompt}
                  </pre>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <div className="border-b border-border p-4">
          <h2 className="text-base font-semibold text-foreground">
            Monthly prefix cost across verified models (
            {(lint.multiTurnTokenTax / 1_000_000).toFixed(1)}M input tokens/mo across {turnsPerRun}{" "}
            turns)
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Compares uncached prefix cost (broken cache) against turn 2..N cached reads once the
            prefix is stabilized.
          </p>
        </div>
        <table className="w-full min-w-[780px] border-collapse text-left text-sm tabular-nums">
          <thead>
            <tr className="border-b border-border text-xs text-muted-foreground">
              <th className="p-3.5 font-semibold text-foreground">Model</th>
              <th className="p-3.5 font-semibold text-foreground">Uncached / mo</th>
              <th className="p-3.5 font-semibold text-foreground">Stabilized w/ Cache / mo</th>
              <th className="p-3.5 font-semibold text-foreground">Monthly Savings</th>
            </tr>
          </thead>
          <tbody>
            {generativeModels.map((model) => {
              const mTokens = lint.multiTurnTokenTax / 1_000_000;
              const uncached = mTokens * model.inputPrice;
              const turn1Fraction = 1 / Math.max(1, turnsPerRun);
              const writeRate = model.cacheWriteShortPrice ?? model.inputPrice;
              const readRate = model.cachedInputPrice ?? model.inputPrice;
              const stabilized =
                mTokens * (turn1Fraction * writeRate + (1 - turn1Fraction) * readRate);
              const saved = uncached - stabilized;
              return (
                <tr key={model.id} className="border-b border-border last:border-b-0">
                  <td className="p-3.5">
                    <strong className="text-foreground">{model.name}</strong>
                    <span className="ml-2 text-xs text-muted-foreground">{model.provider}</span>
                  </td>
                  <td className="p-3.5 font-mono text-foreground">
                    ${uncached.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                  </td>
                  <td className="p-3.5 font-mono text-saving">
                    ${stabilized.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                  </td>
                  <td className="p-3.5 font-mono font-semibold text-money-text">
                    {saved >= 0
                      ? `$${saved.toLocaleString(undefined, { maximumFractionDigits: 2 })}`
                      : `-$${Math.abs(saved).toLocaleString(undefined, { maximumFractionDigits: 2 })}`}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function ComplianceMatrixPanel() {
  const [filter, setFilter] = useState<"all" | "zdr" | "thinking" | "cliffs">("all");
  const [query, setQuery] = useState("");
  const [sortKey, setSortKey] = useState<"name" | "zdr" | "cliff">("name");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return modelCatalogue.filter((item) => {
      if (filter === "zdr" && !item.zdrEligible) return false;
      if (filter === "thinking" && !item.thinkingAlwaysOn) return false;
      if (filter === "cliffs" && item.longContextThreshold === null) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.provider.toLowerCase().includes(q) ||
        item.license.toLowerCase().includes(q) ||
        item.notes.toLowerCase().includes(q)
      );
    });
  }, [filter, query]);

  const sortedFiltered = useMemo(() => {
    const list = [...filtered];
    list.sort((a, b) => {
      let cmp = 0;
      if (sortKey === "name") {
        cmp = a.name.localeCompare(b.name);
      } else if (sortKey === "zdr") {
        cmp = (b.zdrEligible ? 1 : 0) - (a.zdrEligible ? 1 : 0);
      } else if (sortKey === "cliff") {
        cmp = (b.longContextThreshold ?? 0) - (a.longContextThreshold ?? 0);
      }
      return sortDir === "asc" ? cmp : -cmp;
    });
    return list;
  }, [filtered, sortKey, sortDir]);

  const toggleSort = (key: typeof sortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("asc");
    }
  };

  const exportCsv = () => {
    const headers = [
      "Model",
      "Provider",
      "ZdrEligible",
      "ThinkingAlwaysOn",
      "ContextTokens",
      "Notes",
    ];
    const rows = sortedFiltered.map((item) => [
      item.name,
      item.provider,
      item.zdrEligible ? "Yes" : "No",
      item.thinkingAlwaysOn ? "Yes" : "No",
      item.contextTokens,
      item.notes,
    ]);
    const safeCell = (c: string | number) => {
      const raw = String(c);
      const safe = typeof c === "string" && /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
      return `"${safe.replaceAll('"', '""')}"`;
    };
    const csv = [headers.join(","), ...rows.map((r) => r.map(safeCell).join(","))].join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `tokenops-compliance-matrix-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="stack">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="filter-tabs" aria-label="Filter compliance matrix">
          {[
            { id: "all", label: `All models (${modelCatalogue.length})` },
            { id: "zdr", label: "ZDR eligible / self-hosted" },
            { id: "thinking", label: "Always-on thinking" },
            { id: "cliffs", label: "Long-context cliffs" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={`filter-tab whitespace-nowrap ${filter === tab.id ? "active" : ""}`}
              onClick={() => setFilter(tab.id as typeof filter)}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[175px]">
            <Search
              size={13}
              className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search models or licence..."
              aria-label="Search compliance matrix"
              className="w-full rounded-lg border border-border bg-card py-1.5 pr-3 pl-8 text-xs text-foreground"
            />
          </div>
          <button
            type="button"
            onClick={exportCsv}
            className="secondary-action whitespace-nowrap !py-1.5 !px-3 text-xs"
          >
            <Download size={13} aria-hidden="true" />
            <span>Export Filtered CSV</span>
          </button>
          <Link
            to="/models"
            className="inline-flex items-center gap-1 text-xs font-semibold text-money-text whitespace-nowrap"
          >
            <Scale size={14} aria-hidden="true" />
            <span>Full model comparison matrix</span>
          </Link>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <table className="w-full min-w-[960px] border-collapse text-left text-sm tabular-nums">
          <thead>
            <tr className="border-b border-border text-xs text-muted-foreground">
              <th
                className="cursor-pointer p-4 font-semibold text-foreground hover:text-money-text"
                onClick={() => toggleSort("name")}
              >
                Model {sortKey === "name" ? (sortDir === "asc" ? "↑" : "↓") : ""}
              </th>
              <th
                className="cursor-pointer p-4 font-semibold text-foreground hover:text-money-text"
                onClick={() => toggleSort("zdr")}
              >
                Data Retention / ZDR {sortKey === "zdr" ? (sortDir === "asc" ? "↑" : "↓") : ""}
              </th>
              <th className="p-4 font-semibold text-foreground">Thinking Billing</th>
              <th
                className="cursor-pointer p-4 font-semibold text-foreground hover:text-money-text"
                onClick={() => toggleSort("cliff")}
              >
                Context Cliff {sortKey === "cliff" ? (sortDir === "asc" ? "↑" : "↓") : ""}
              </th>
              <th className="p-4 font-semibold text-foreground">Contract &amp; Promo Notes</th>
            </tr>
          </thead>
          <tbody>
            {sortedFiltered.map((item) => (
              <tr key={item.id} className="border-b border-border align-top last:border-b-0">
                <td className="p-4">
                  <strong className="block text-foreground">{item.name}</strong>
                  <span className="text-xs text-muted-foreground">
                    {item.provider} · {item.license}
                  </span>
                </td>
                <td className="p-4 text-xs">
                  <div className="flex items-center gap-1.5 font-medium">
                    <ShieldCheck
                      size={14}
                      className={item.zdrEligible ? "text-saving" : "text-risk"}
                      aria-hidden="true"
                    />
                    <span className={item.zdrEligible ? "text-saving" : "text-risk"}>
                      {item.zdrEligible
                        ? item.accessModel === "proprietary"
                          ? "ZDR eligible (verify enterprise addendum)"
                          : "Self-hosted / full data control"
                        : "30-day retention default unless ZDR approved"}
                    </span>
                  </div>
                </td>
                <td className="p-4 text-xs text-muted-foreground">
                  {item.thinkingAlwaysOn ? (
                    <span className="font-medium text-money-text">
                      Always on — billed at output rate
                    </span>
                  ) : (
                    <span>Configurable / standard</span>
                  )}
                </td>
                <td className="p-4 font-mono text-xs text-muted-foreground">
                  {item.longContextThreshold
                    ? `>${Math.round(item.longContextThreshold / 1000)}K → $${item.longContextInputPrice}/$${item.longContextOutputPrice}`
                    : "None documented"}
                </td>
                <td className="p-4 text-xs leading-5 text-muted-foreground">
                  {item.promoExpires && (
                    <strong className="mr-1.5 text-risk">Promo ends {item.promoExpires}.</strong>
                  )}
                  {item.notes}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function BoardBriefPanel() {
  const { profile, updateProfile, formatMoney } = useWorkspace();
  const [localInput, setLocalInput] = useState<BoardBriefInput>(DEFAULT_BOARD_BRIEF_INPUT);
  const [copied, setCopied] = useState(false);

  const input = useMemo<BoardBriefInput>(
    () => ({
      ...localInput,
      companyName: profile.orgName,
      monthlyAiSpendUsd: profile.monthlyAiSpendUsd,
      monthlyAiBudgetUsd: profile.monthlyAiBudgetUsd,
      cacheHitRatePct: profile.cacheHitRatePct,
      zdrEnforced: profile.zdrRequired,
    }),
    [
      localInput,
      profile.orgName,
      profile.monthlyAiSpendUsd,
      profile.monthlyAiBudgetUsd,
      profile.cacheHitRatePct,
      profile.zdrRequired,
    ],
  );

  const brief = useMemo(() => generateBoardUnitEconomicsBrief(input), [input]);

  const update = <K extends keyof BoardBriefInput>(key: K, value: BoardBriefInput[K]) => {
    setLocalInput((prev) => ({ ...prev, [key]: value }));
    if (key === "companyName") updateProfile({ orgName: String(value) });
    else if (key === "monthlyAiSpendUsd") updateProfile({ monthlyAiSpendUsd: Number(value) });
    else if (key === "monthlyAiBudgetUsd") updateProfile({ monthlyAiBudgetUsd: Number(value) });
    else if (key === "cacheHitRatePct") updateProfile({ cacheHitRatePct: Number(value) });
    else if (key === "zdrEnforced") updateProfile({ zdrRequired: Boolean(value) });
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(brief.markdown);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleDownload = () => {
    const blob = new Blob([brief.markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = brief.filename;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <form className="control-surface lg:col-span-5" onSubmit={(event) => event.preventDefault()}>
        <div className="border-b border-border pb-3">
          <h2 className="text-lg font-semibold text-foreground">Unit-economics inputs</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Generates a board-ready executive one-pager locally in your browser — no financial data
            leaves your machine.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label>
            Company / platform name
            <input
              type="text"
              value={input.companyName}
              onChange={(e) => update("companyName", e.target.value)}
            />
          </label>
          <label>
            Reporting period
            <input
              type="text"
              value={input.quarterLabel}
              onChange={(e) => update("quarterLabel", e.target.value)}
            />
          </label>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label>
            Monthly recurring revenue ($)
            <input
              type="number"
              min={1}
              value={input.monthlyArrUsd}
              onChange={(e) => update("monthlyArrUsd", Math.max(1, Number(e.target.value)))}
            />
          </label>
          <label>
            Monthly resolved outcomes
            <input
              type="number"
              min={1}
              value={input.monthlyResolvedOutcomes}
              onChange={(e) =>
                update("monthlyResolvedOutcomes", Math.max(1, Number(e.target.value)))
              }
            />
          </label>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label>
            Actual monthly AI spend ($)
            <input
              type="number"
              min={0}
              value={input.monthlyAiSpendUsd}
              onChange={(e) => update("monthlyAiSpendUsd", Math.max(0, Number(e.target.value)))}
            />
          </label>
          <label>
            Planned monthly AI budget ($)
            <input
              type="number"
              min={1}
              value={input.monthlyAiBudgetUsd}
              onChange={(e) => update("monthlyAiBudgetUsd", Math.max(1, Number(e.target.value)))}
            />
          </label>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <label>
            Cache hit rate (%)
            <input
              type="number"
              min={0}
              max={100}
              value={input.cacheHitRatePct}
              onChange={(e) =>
                update("cacheHitRatePct", Math.min(100, Math.max(0, Number(e.target.value))))
              }
            />
          </label>
          <label>
            Frontier share (%)
            <input
              type="number"
              min={0}
              max={100}
              value={input.frontierTrafficSharePct}
              onChange={(e) =>
                update(
                  "frontierTrafficSharePct",
                  Math.min(100, Math.max(0, Number(e.target.value))),
                )
              }
            />
          </label>
          <label>
            Target savings (%)
            <input
              type="number"
              min={0}
              max={90}
              value={input.projectedOptimizationSavingsPct}
              onChange={(e) =>
                update(
                  "projectedOptimizationSavingsPct",
                  Math.min(90, Math.max(0, Number(e.target.value))),
                )
              }
            />
          </label>
        </div>

        <label>
          Headline Q+1 optimization initiative
          <input
            type="text"
            value={input.topInitiative}
            onChange={(e) => update("topInitiative", e.target.value)}
          />
        </label>

        <label className="!flex-row items-center gap-2.5 border-t border-border pt-3 text-sm">
          <input
            type="checkbox"
            className="!w-4 !h-4"
            checked={input.zdrEnforced}
            onChange={(e) => update("zdrEnforced", e.target.checked)}
          />
          <span>Zero Data Retention (ZDR) enforced on production routes</span>
        </label>
      </form>

      <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5 lg:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
          <div>
            <p className="text-xs text-muted-foreground">
              Executive summary · Ready for QBR, board deck, or Notion
            </p>
            <h2 className="mt-0.5 text-lg font-semibold text-foreground">
              {input.companyName} ({input.quarterLabel})
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="secondary-action whitespace-nowrap !py-2 !px-3 text-xs"
            >
              {copied ? (
                <Check size={15} aria-hidden="true" />
              ) : (
                <Copy size={15} aria-hidden="true" />
              )}
              <span>{copied ? "Copied" : "Copy Markdown"}</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="secondary-action whitespace-nowrap !py-2 !px-3 text-xs"
            >
              <Printer size={15} aria-hidden="true" />
              <span>Print / PDF</span>
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="primary-action button-action whitespace-nowrap !py-2 !px-3 text-xs"
            >
              <Download size={15} aria-hidden="true" />
              <span>Download .md</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 rounded-lg border border-border bg-surface-1 p-4 tabular-nums sm:grid-cols-4">
          <div>
            <div className="text-xs text-muted-foreground">AI COGS % MRR</div>
            <div className="mt-1 font-mono text-lg font-semibold text-foreground">
              {brief.aiCogsPctOfMrr.toFixed(1)}%
            </div>
          </div>
          <div>
            <div className="text-xs text-muted-foreground">Cost / outcome</div>
            <div className="mt-1 font-mono text-lg font-semibold text-foreground">
              ${brief.costPerResolvedOutcomeUsd.toFixed(4)}
            </div>
          </div>
          <div>
            <div className="text-xs text-muted-foreground">Budget variance</div>
            <div
              className={`mt-1 font-mono text-lg font-semibold ${
                brief.status === "over-budget"
                  ? "text-risk"
                  : brief.status === "watch"
                    ? "text-money-text"
                    : "text-saving"
              }`}
            >
              {brief.budgetVariancePct >= 0 ? "+" : ""}
              {brief.budgetVariancePct.toFixed(1)}%
            </div>
          </div>
          <div>
            <div className="text-xs text-muted-foreground">
              Annualized savings ({profile.currency})
            </div>
            <div className="mt-1 font-mono text-lg font-semibold text-saving">
              {formatMoney(brief.projectedAnnualSavingsUsd)}
            </div>
          </div>
        </div>

        <pre className="m-0 max-h-[460px] overflow-auto whitespace-pre-wrap rounded-lg border border-border bg-surface-1 p-4 font-mono text-xs leading-6 text-foreground">
          <code>{brief.markdown}</code>
        </pre>
      </div>
    </div>
  );
}
