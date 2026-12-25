import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type ComponentType } from "react";
import {
  ArrowLeft,
  Calculator,
  BookOpen,
  Compass,
  SlidersHorizontal,
  X,
  Activity,
  FileSpreadsheet,
  Layers,
  Server,
  Globe,
  Cloud,
  Cpu,
} from "lucide-react";
import { ArchitectureIntakeWizard } from "@/components/ArchitectureIntakeWizard";
import { IndustryBlueprintBar } from "@/components/IndustryBlueprintBar";
import { InvoiceTrapAuditorPanel } from "@/components/studio/InvoiceTrapAuditorPanel";
import { GatewayFailoverSimulatorPanel } from "@/components/studio/GatewayFailoverSimulatorPanel";
import { PromptLatencyArbitragePanel } from "@/components/studio/PromptLatencyArbitragePanel";
import { MultiCloudCommitOptimizerPanel } from "@/components/studio/MultiCloudCommitOptimizerPanel";
import { AgentMemoryBloatVisualizerPanel } from "@/components/studio/AgentMemoryBloatVisualizerPanel";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { listTokenRuns, TOKEN_TRACKER_CHANGED } from "@/lib/token-tracker-storage";
import { summarizeTokenRuns } from "@/lib/token-tracker";
import type { NavSection } from "../../tokenops_v2/src/types/tokenops";
import type { StudioRolePreset, TokenOpsStudioProps } from "../../tokenops_v2/src/App";

const VALID_SECTIONS = new Set<NavSection>([
  "overview",
  "audit",
  "router",
  "agents",
  "failover",
  "incidentresponse",
  "benchmark",
  "shadowbenchmark",
  "replay",
  "prompts",
  "finetuning",
  "margins",
  "chargeback",
  "chargebackapi",
  "finopsconnector",
  "capacity",
  "trust",
  "compliance",
  "complianceexport",
  "piishield",
  "securitykeys",
  "auditlog",
  "anomalydetection",
  "livetracing",
  "latency",
  "drift",
  "insights",
  "enterprisesso",
  "ecosystembench",
  "policyguardrails",
  "providerreconciliation",
  "revenueattribution",
  "compliancesandbox",
  "executivesummary",
  "providerreliability",
  "whatifsimulator",
  "weeklysummary",
  "budgetwebhooks",
  "driftheatmap",
  "roadmap",
]);

function parseSection(value: unknown): NavSection | undefined {
  if (typeof value === "string" && VALID_SECTIONS.has(value as NavSection)) {
    return value as NavSection;
  }
  return undefined;
}

export const Route = createFileRoute("/studio")({
  validateSearch: (
    search: Record<string, unknown>,
  ): {
    section?: NavSection;
    view?: "workbench" | "auditor" | "failover" | "latency" | "commitments" | "agents";
  } => ({
    section: parseSection(search.section),
    view:
      search.view === "auditor"
        ? "auditor"
        : search.view === "failover"
          ? "failover"
          : search.view === "latency"
            ? "latency"
            : search.view === "commitments"
              ? "commitments"
              : search.view === "agents"
                ? "agents"
                : search.view === "workbench"
                  ? "workbench"
                  : undefined,
  }),
  component: OpsStudioPage,
  head: () => ({
    meta: [
      { title: "Ops Studio — Commercial TokenOps Workbench | TokenOps Atlas" },
      {
        name: "description",
        content:
          "Interactive 40-module commercial TokenOps workbench: Margin Ledger, Waste Audit, Smart Router Lab, What-If Cost Simulator, Agent Governance, and PII Shield.",
      },
      {
        property: "og:title",
        content: "Ops Studio — Commercial TokenOps Workbench | TokenOps Atlas",
      },
      {
        property: "og:description",
        content:
          "Interactive 40-module commercial TokenOps workbench: Margin Ledger, Waste Audit, Smart Router Lab, What-If Cost Simulator, Agent Governance, and PII Shield.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

const ROLE_PRESETS: readonly {
  id: StudioRolePreset;
  label: string;
  defaultSection: NavSection;
}[] = [
  { id: "all", label: "All 40", defaultSection: "overview" },
  { id: "platform", label: "Platform / Staff Eng", defaultSection: "router" },
  { id: "finops", label: "FinOps & Margin", defaultSection: "overview" },
  { id: "security", label: "Security & Gov", defaultSection: "policyguardrails" },
];

function OpsStudioPage() {
  const { section, view } = Route.useSearch();
  const navigate = useNavigate({ from: "/studio" });
  const { profile, formatMoney } = useWorkspace();
  const [StudioApp, setStudioApp] = useState<ComponentType<TokenOpsStudioProps> | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [rolePreset, setRolePreset] = useState<StudioRolePreset>("all");
  const [studioView, setStudioView] = useState<
    "workbench" | "auditor" | "failover" | "latency" | "commitments" | "agents"
  >(view ?? "workbench");
  const [wizardOpen, setWizardOpen] = useState(false);
  const [runCount, setRunCount] = useState(0);
  const [runSpendUsd, setRunSpendUsd] = useState(0);

  useEffect(() => {
    if (view) setStudioView(view);
  }, [view]);

  useEffect(() => {
    let active = true;
    import("../../tokenops_v2/src/App")
      .then((mod) => {
        if (active) {
          setStudioApp(() => mod.App);
        }
      })
      .catch((err) => {
        if (active) {
          setLoadError(err instanceof Error ? err.message : "Failed to load Ops Studio");
        }
      });
    const load = () => {
      void listTokenRuns()
        .then((items) => {
          if (active) {
            const sum = summarizeTokenRuns(items);
            setRunCount(sum.runs);
            setRunSpendUsd(sum.actualCostUsd);
          }
        })
        .catch(() => {});
    };
    load();
    window.addEventListener(TOKEN_TRACKER_CHANGED, load);
    return () => {
      active = false;
      window.removeEventListener(TOKEN_TRACKER_CHANGED, load);
    };
  }, []);

  const handleSectionChange = (nextSection: NavSection) => {
    void navigate({
      search: (prev) => ({
        ...prev,
        section: nextSection === "overview" ? undefined : nextSection,
      }),
      replace: true,
    });
  };

  const handleViewChange = (
    nextView: "workbench" | "auditor" | "failover" | "latency" | "commitments" | "agents",
  ) => {
    setStudioView(nextView);
    void navigate({
      search: (prev) => ({
        ...prev,
        view: nextView === "workbench" ? undefined : nextView,
      }),
      replace: true,
    });
  };

  const handleRolePresetChange = (preset: (typeof ROLE_PRESETS)[number]) => {
    setRolePreset(preset.id);
    if (studioView !== "workbench") handleViewChange("workbench");
    if (preset.id !== "all") {
      handleSectionChange(preset.defaultSection);
    }
  };

  return (
    <div className="flex flex-col">
      {/* Sticky Single-Row Studio Sub-Navigation (15% mobile sticky cap compliant) */}
      <div className="sticky top-[var(--to-header-h)] z-20 border-b border-border bg-surface-1/95 px-4 py-2 backdrop-blur lg:px-8">
        <div className="mx-auto flex max-w-[1528px] flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <div className="flex min-w-0 flex-1 items-center gap-2 md:gap-3">
            <div className="hidden items-center gap-2 xl:flex shrink-0">
              <span className="font-semibold text-foreground whitespace-nowrap">Ops Studio</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono whitespace-nowrap">Dec 2026 pricing</span>
            </div>

            <div
              role="tablist"
              aria-label="Ops Studio views and analytical labs"
              className="flex min-w-0 max-w-full items-center gap-1 overflow-x-auto rounded-lg border border-border bg-card p-0.5"
            >
              <button
                type="button"
                role="tab"
                aria-selected={studioView === "workbench"}
                onClick={() => handleViewChange("workbench")}
                className={`inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                  studioView === "workbench"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Layers size={13} aria-hidden="true" />
                <span>Workbench</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={studioView === "auditor"}
                onClick={() => handleViewChange("auditor")}
                className={`inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                  studioView === "auditor"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <FileSpreadsheet size={13} aria-hidden="true" />
                <span>Invoice Auditor</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={studioView === "failover"}
                onClick={() => handleViewChange("failover")}
                className={`inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                  studioView === "failover"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Server size={13} aria-hidden="true" />
                <span>Gateway Failover</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={studioView === "latency"}
                onClick={() => handleViewChange("latency")}
                className={`inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                  studioView === "latency"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Globe size={13} aria-hidden="true" />
                <span>Latency Arbitrage</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={studioView === "commitments"}
                onClick={() => handleViewChange("commitments")}
                className={`inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                  studioView === "commitments"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Cloud size={13} aria-hidden="true" />
                <span>Multi-Cloud Commits</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={studioView === "agents"}
                onClick={() => handleViewChange("agents")}
                className={`inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                  studioView === "agents"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Cpu size={13} aria-hidden="true" />
                <span>Agent Memory</span>
              </button>
            </div>

            {studioView === "workbench" && (
              <div
                className="hidden shrink-0 items-center gap-1 rounded-lg border border-border bg-card p-0.5 2xl:flex"
                role="tablist"
                aria-label="Filter Ops Studio modules by role"
              >
                {ROLE_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    role="tab"
                    aria-selected={rolePreset === preset.id}
                    onClick={() => handleRolePresetChange(preset)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                      rolePreset === preset.id
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 lg:gap-4">
            <select
              aria-label="Filter Studio role preset"
              value={rolePreset}
              onChange={(e) => {
                const match = ROLE_PRESETS.find((p) => p.id === e.target.value);
                if (match) handleRolePresetChange(match);
              }}
              className="min-h-9 rounded-md border border-border bg-card px-2 text-xs font-medium text-foreground lg:hidden"
            >
              {ROLE_PRESETS.map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {preset.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setWizardOpen((prev) => !prev)}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-border bg-card px-2.5 font-semibold text-money-text whitespace-nowrap transition-colors hover:border-money/60"
            >
              {wizardOpen ? (
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">
                {wizardOpen ? "Close Start Wizard" : "60-Sec Start Wizard"}
              </span>
              <span className="sm:hidden">Wizard</span>
            </button>
            <Link
              to="/calculator"
              className="hidden items-center gap-1.5 text-muted-foreground transition-colors hover:text-foreground xl:inline-flex"
            >
              <Calculator className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Calculator</span>
            </Link>
            <Link
              to="/library"
              className="hidden items-center gap-1.5 text-muted-foreground transition-colors hover:text-foreground xl:inline-flex"
            >
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Library</span>
            </Link>
            <Link
              to="/"
              className="hidden items-center gap-1.5 text-muted-foreground transition-colors hover:text-foreground xl:inline-flex"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Home</span>
            </Link>
          </div>
        </div>
      </div>

      {/* Compact 2x2 Mobile / 4-col Desktop Studio Telemetry KPIs */}
      <div className="border-b border-border bg-card px-4 py-3 lg:px-8">
        <div className="mx-auto grid max-w-[1528px] grid-cols-2 gap-2.5 lg:grid-cols-4 tabular-nums">
          <div className="rounded-lg border border-border bg-surface-1 px-3 py-2">
            <span className="block text-[11px] text-muted-foreground">
              Budget ({profile.orgName})
            </span>
            <strong className="font-mono text-base font-semibold text-foreground sm:text-lg">
              {formatMoney(profile.monthlyAiBudgetUsd)}
            </strong>
          </div>
          <div className="rounded-lg border border-border bg-surface-1 px-3 py-2">
            <span className="block text-[11px] text-muted-foreground">EDP Discount</span>
            <strong className="font-mono text-base font-semibold text-money-text sm:text-lg">
              -{profile.enterpriseDiscountPct}%
            </strong>
          </div>
          <div className="rounded-lg border border-border bg-surface-1 px-3 py-2">
            <span className="block text-[11px] text-muted-foreground">Cache Hit Rate</span>
            <strong className="font-mono text-base font-semibold text-saving sm:text-lg">
              {profile.cacheHitRatePct}%
            </strong>
          </div>
          <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-surface-1 px-3 py-2">
            <div className="min-w-0">
              <span className="block text-[11px] text-muted-foreground">Local Tracker</span>
              <strong className="font-mono text-base font-semibold text-foreground sm:text-lg">
                {runCount} run{runCount === 1 ? "" : "s"}
              </strong>
            </div>
            <Link
              to="/token-tracker"
              className="shrink-0 text-[11px] font-semibold text-money-text hover:underline whitespace-nowrap"
            >
              {formatMoney(runSpendUsd)} →
            </Link>
          </div>
        </div>
      </div>

      {wizardOpen && (
        <div className="border-b border-border bg-surface-2 px-4 py-5 lg:px-8">
          <div className="mx-auto grid max-w-[1528px] gap-4">
            <IndustryBlueprintBar compact />
            <ArchitectureIntakeWizard
              compact
              onLaunchStudioSection={(targetSection) => {
                setRolePreset("all");
                handleSectionChange(targetSection);
                setWizardOpen(false);
              }}
            />
          </div>
        </div>
      )}

      {studioView === "auditor" ? (
        <div className="mx-auto w-full max-w-[1528px] px-4 py-6 lg:px-8">
          <InvoiceTrapAuditorPanel />
        </div>
      ) : studioView === "failover" ? (
        <div className="mx-auto w-full max-w-[1528px] px-4 py-6 lg:px-8">
          <GatewayFailoverSimulatorPanel />
        </div>
      ) : studioView === "latency" ? (
        <div className="mx-auto w-full max-w-[1528px] px-4 py-6 lg:px-8">
          <PromptLatencyArbitragePanel />
        </div>
      ) : studioView === "commitments" ? (
        <div className="mx-auto w-full max-w-[1528px] px-4 py-6 lg:px-8">
          <MultiCloudCommitOptimizerPanel />
        </div>
      ) : studioView === "agents" ? (
        <div className="mx-auto w-full max-w-[1528px] px-4 py-6 lg:px-8">
          <AgentMemoryBloatVisualizerPanel />
        </div>
      ) : loadError ? (
        <div className="mx-auto my-12 max-w-lg rounded-xl border border-risk/40 bg-card p-6 text-center">
          <p className="text-base font-semibold text-foreground">Unable to load Ops Studio</p>
          <p className="mt-2 text-sm text-muted-foreground">{loadError}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-4 inline-flex items-center justify-center rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
          >
            Reload workbench
          </button>
        </div>
      ) : StudioApp ? (
        <div className="ops-studio-scope">
          <StudioApp
            embedded
            rolePreset={rolePreset}
            initialSection={section ?? "overview"}
            onSectionChange={handleSectionChange}
          />
        </div>
      ) : (
        <div className="mx-auto flex min-h-[70vh] w-full max-w-[1440px] gap-6 p-6">
          <div className="hidden w-60 shrink-0 space-y-3 rounded-xl border border-border bg-card p-4 lg:block">
            <div className="h-5 w-32 animate-pulse rounded bg-surface-2" />
            <div className="h-8 w-full animate-pulse rounded bg-surface-2" />
            <div className="mt-4 space-y-2">
              {Array.from({ length: 10 }).map((_, idx) => (
                <div key={idx} className="h-7 w-full animate-pulse rounded bg-surface-2" />
              ))}
            </div>
          </div>
          <div className="flex-1 space-y-6 rounded-xl border border-border bg-card p-6">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Compass className="h-4 w-4 text-saving" aria-hidden="true" />
              <span>Loading TokenOps Atlas Ops Studio…</span>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div key={idx} className="h-24 animate-pulse rounded-lg bg-surface-2" />
              ))}
            </div>
            <div className="h-72 animate-pulse rounded-lg bg-surface-2" />
          </div>
        </div>
      )}
    </div>
  );
}
