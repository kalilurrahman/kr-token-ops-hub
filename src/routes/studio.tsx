import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type ComponentType } from "react";
import { ArrowLeft, Calculator, BookOpen, Compass } from "lucide-react";
import type { NavSection } from "../../tokenops_v2/src/types/tokenops";
import type { TokenOpsStudioProps } from "../../tokenops_v2/src/App";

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
  validateSearch: (search: Record<string, unknown>): { section?: NavSection } => ({
    section: parseSection(search.section),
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

function OpsStudioPage() {
  const { section } = Route.useSearch();
  const navigate = useNavigate({ from: "/studio" });
  const [StudioApp, setStudioApp] = useState<ComponentType<TokenOpsStudioProps> | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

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
    return () => {
      active = false;
    };
  }, []);

  const handleSectionChange = (nextSection: NavSection) => {
    void navigate({
      search: nextSection === "overview" ? { section: undefined } : { section: nextSection },
      replace: true,
    });
  };

  return (
    <div className="flex flex-col">
      <div className="border-b border-border bg-surface-1 px-4 py-2.5 lg:px-8">
        <div className="mx-auto flex max-w-[1528px] flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-foreground">Ops Studio</span>
            <span aria-hidden="true">·</span>
            <span>Interactive Commercial Workbench</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">40 modules · 5 FinOps &amp; Product Ops pillars</span>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <Link
              to="/calculator"
              className="inline-flex items-center gap-1.5 text-muted-foreground transition-colors hover:text-foreground"
            >
              <Calculator className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Cost Calculator</span>
            </Link>
            <Link
              to="/library"
              className="inline-flex items-center gap-1.5 text-muted-foreground transition-colors hover:text-foreground"
            >
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reference Library</span>
            </Link>
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-muted-foreground transition-colors hover:text-foreground"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Atlas Home</span>
            </Link>
          </div>
        </div>
      </div>

      {loadError ? (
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
