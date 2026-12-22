import { useMemo } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, Calculator, Compass, Cpu, ShieldCheck } from "lucide-react";
import {
  generateArchitecturePrescription,
  type ArchitectureIntakeInput,
  type DataSensitivity,
  type LatencySla,
  type PrimaryWorkload,
  type SpendBand,
} from "@/lib/roadmap-wizard";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { modelCatalogue } from "@/tokenops/data";
import type { NavSection } from "../../tokenops_v2/src/types/tokenops";

interface ArchitectureIntakeWizardProps {
  compact?: boolean;
  onLaunchStudioSection?: (section: NavSection) => void;
}

export function ArchitectureIntakeWizard({
  compact = false,
  onLaunchStudioSection,
}: ArchitectureIntakeWizardProps) {
  const { profile, updateProfile } = useWorkspace();

  const input: ArchitectureIntakeInput = useMemo(
    () => ({
      workload: profile.primaryWorkload,
      spendBand: profile.spendBand,
      latencySla: profile.latencySla,
      dataSensitivity: profile.dataSensitivity,
    }),
    [profile.primaryWorkload, profile.spendBand, profile.latencySla, profile.dataSensitivity],
  );

  const prescription = useMemo(
    () => generateArchitecturePrescription(input, modelCatalogue),
    [input],
  );

  const update = <K extends keyof ArchitectureIntakeInput>(
    key: K,
    value: ArchitectureIntakeInput[K],
  ) => {
    if (key === "workload") updateProfile({ primaryWorkload: value as PrimaryWorkload });
    else if (key === "spendBand") updateProfile({ spendBand: value as SpendBand });
    else if (key === "latencySla") updateProfile({ latencySla: value as LatencySla });
    else if (key === "dataSensitivity") {
      const next = value as DataSensitivity;
      updateProfile({
        dataSensitivity: next,
        zdrRequired: next !== "standard",
      });
    }
  };

  return (
    <div
      className={`rounded-2xl border border-border bg-card ${compact ? "p-4" : "p-6"}`}
      aria-label="60-Second TokenOps Architecture Intake Wizard"
    >
      <div className="flex flex-col gap-1 border-b border-border pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow mb-1">60-second architecture intake</p>
          <h2 className={`${compact ? "text-lg" : "text-2xl"} font-semibold text-foreground`}>
            Prescribe your routing stack, guardrails, and next tool
          </h2>
        </div>
        <span className="text-xs text-muted-foreground">
          Live from verified pricing · 100% browser-local
        </span>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="grid gap-1.5 text-xs font-medium text-muted-foreground">
          1. Primary workload
          <select
            value={input.workload}
            onChange={(e) => update("workload", e.target.value as PrimaryWorkload)}
            className="rounded-lg border border-border bg-surface-1 px-3 py-2 text-sm text-foreground"
          >
            <option value="coding-mcp-agents">Coding &amp; MCP Agents</option>
            <option value="saas-copilot">SaaS Copilot (Seat-Priced)</option>
            <option value="rag-retrieval">Enterprise RAG &amp; Search</option>
            <option value="batch-extraction">Batch &amp; Document Extraction</option>
          </select>
        </label>

        <label className="grid gap-1.5 text-xs font-medium text-muted-foreground">
          2. Monthly AI spend band
          <select
            value={input.spendBand}
            onChange={(e) => update("spendBand", e.target.value as SpendBand)}
            className="rounded-lg border border-border bg-surface-1 px-3 py-2 text-sm text-foreground"
          >
            <option value="under-10k">&lt;$10K / month</option>
            <option value="10k-50k">$10K – $50K / month</option>
            <option value="50k-250k">$50K – $250K / month</option>
            <option value="over-250k">$250K+ / month</option>
          </select>
        </label>

        <label className="grid gap-1.5 text-xs font-medium text-muted-foreground">
          3. Latency &amp; SLA target
          <select
            value={input.latencySla}
            onChange={(e) => update("latencySla", e.target.value as LatencySla)}
            className="rounded-lg border border-border bg-surface-1 px-3 py-2 text-sm text-foreground"
          >
            <option value="realtime-sub-2s">Realtime (&lt;2s TTFT)</option>
            <option value="interactive-5s">Interactive (2–5s)</option>
            <option value="async-batch">Async / Batch (up to 24h)</option>
          </select>
        </label>

        <label className="grid gap-1.5 text-xs font-medium text-muted-foreground">
          4. Data &amp; retention posture
          <select
            value={input.dataSensitivity}
            onChange={(e) => update("dataSensitivity", e.target.value as DataSensitivity)}
            className="rounded-lg border border-border bg-surface-1 px-3 py-2 text-sm text-foreground"
          >
            <option value="standard">Standard Commercial API</option>
            <option value="zdr-enterprise">Enterprise ZDR Required</option>
            <option value="self-hosted-sovereign">Sovereign / Self-Hosted VPC</option>
          </select>
        </label>
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-12">
        <div className="grid gap-3 sm:grid-cols-2 lg:col-span-5">
          <div className="rounded-xl border border-border bg-surface-1 p-4">
            <div className="text-xs font-medium text-muted-foreground">
              Primary / Escalation Route
            </div>
            <div className="mt-1 text-base font-semibold text-foreground">
              {prescription.primaryRoute.name}
            </div>
            <div className="mt-0.5 font-mono text-xs tabular-nums text-money-text">
              {prescription.primaryRoute.provider} · {prescription.primaryRoute.priceSummary}
            </div>
            <p className="mt-2 m-0 text-xs leading-5 text-muted-foreground">
              {prescription.primaryRoute.rationale}
            </p>
          </div>

          <div className="rounded-xl border border-border bg-surface-1 p-4">
            <div className="text-xs font-medium text-muted-foreground">
              Default Utility / Triage Route
            </div>
            <div className="mt-1 text-base font-semibold text-foreground">
              {prescription.utilityRoute.name}
            </div>
            <div className="mt-0.5 font-mono text-xs tabular-nums text-saving">
              {prescription.utilityRoute.provider} · {prescription.utilityRoute.priceSummary}
            </div>
            <p className="mt-2 m-0 text-xs leading-5 text-muted-foreground">
              {prescription.utilityRoute.rationale}
            </p>
          </div>
        </div>

        <div className="grid gap-4 rounded-xl border border-border bg-surface-1 p-4 sm:grid-cols-2 lg:col-span-7">
          <div>
            <div className="text-xs font-semibold text-foreground">
              Highest-ROI engineering levers
            </div>
            <ul className="mt-2 m-0 grid gap-1.5 pl-4 text-xs leading-5 text-muted-foreground">
              {prescription.topLevers.map((lever) => (
                <li key={lever}>{lever}</li>
              ))}
            </ul>
          </div>
          <div>
            <div className="text-xs font-semibold text-foreground">Mandatory guardrails</div>
            <ul className="mt-2 m-0 grid gap-1.5 pl-4 text-xs leading-5 text-muted-foreground">
              {prescription.guardrails.map((rule) => (
                <li key={rule}>{rule}</li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-border pt-4 text-xs">
        <a
          href={`/calculator${prescription.calculatorAnchor}`}
          className="secondary-action whitespace-nowrap !py-2 !px-3 text-xs"
        >
          <Calculator size={14} aria-hidden="true" />
          <span>{prescription.calculatorLabel}</span>
        </a>

        <Link to="/governance" className="secondary-action whitespace-nowrap !py-2 !px-3 text-xs">
          <ShieldCheck size={14} aria-hidden="true" />
          <span>Export Policy-as-Code</span>
        </Link>

        <Link to="/roadmap" className="secondary-action whitespace-nowrap !py-2 !px-3 text-xs">
          <Compass size={14} aria-hidden="true" />
          <span>Build 30/60/90 Rollout Plan</span>
        </Link>

        {onLaunchStudioSection ? (
          <button
            type="button"
            onClick={() => onLaunchStudioSection(prescription.studioSection)}
            className="primary-action button-action whitespace-nowrap !py-2 !px-3 text-xs"
          >
            <Cpu size={14} aria-hidden="true" />
            <span>{prescription.studioLabel}</span>
            <ArrowRight size={14} aria-hidden="true" />
          </button>
        ) : (
          <Link
            to="/studio"
            search={{ section: prescription.studioSection }}
            className="secondary-action whitespace-nowrap !py-2 !px-3 text-xs"
          >
            <Cpu size={14} aria-hidden="true" />
            <span>{prescription.studioLabel}</span>
            <ArrowRight size={14} aria-hidden="true" />
          </Link>
        )}
      </div>
    </div>
  );
}
