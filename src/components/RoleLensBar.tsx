import { Link } from "@tanstack/react-router";
import { ArrowRight, Eye, X } from "lucide-react";
import { useWorkspace } from "@/components/WorkspaceProvider";
import type { WorkspaceLens } from "@/lib/workspace-context";

interface LensShortcut {
  label: string;
  to: string;
  hash?: string;
  search?: Record<string, string>;
}

const LENS_CONFIG: Record<
  WorkspaceLens,
  {
    label: string;
    shortLabel: string;
    summary: string;
    shortcuts: LensShortcut[];
  }
> = {
  all: {
    label: "All Roles",
    shortLabel: "All",
    summary: "Showing full TokenOps Atlas workflows across engineering, finance, and governance.",
    shortcuts: [],
  },
  cfo: {
    label: "CFO / Finance",
    shortLabel: "CFO",
    summary:
      "Prioritizing margin governance, QBR variance bridges, budget bands, and contract risk.",
    shortcuts: [
      { label: "Tenant Margin Heatmap", to: "/dashboard", hash: "tenant-margin-heatmap" },
      { label: "Variance Bridge", to: "/dashboard", hash: "variance-bridge" },
      { label: "P10–P90 Forecast", to: "/dashboard", hash: "budget-forecast-bands" },
      { label: "Executive QBR", to: "/governance", search: { tab: "qbr" } },
      { label: "Contract & SLA Audit", to: "/governance", search: { tab: "contracts" } },
    ],
  },
  engineer: {
    label: "AI Engineer",
    shortLabel: "Engineer",
    summary:
      "Prioritizing trace span debugging, prompt cache hygiene, MCP bloat, and PR cost gates.",
    shortcuts: [
      { label: "Config, CI & OTel SDK", to: "/governance", search: { tab: "deploy" } },
      { label: "Multi-Agent DAG Modeler", to: "/optimize", hash: "agent-dag-modeler" },
      { label: "Trace Waterfall Debugger", to: "/token-tracker", hash: "trace-debugger" },
      { label: "Coding Agent vs. BYOK", to: "/calculator", hash: "coding-agent-roi" },
      { label: "PR Cost Diff Gate", to: "/governance", search: { tab: "pr-gate" } },
    ],
  },
  finops: {
    label: "FinOps Lead",
    shortLabel: "FinOps",
    summary: "Prioritizing cloud commits (EDP/MACC/CUD), tag completeness, showback, and RCAs.",
    shortcuts: [
      { label: "Counterfactual Replay", to: "/token-tracker", hash: "counterfactual-replay" },
      { label: "Telemetry Tag Auditor", to: "/governance", search: { tab: "tags" } },
      { label: "Showback & Allocation", to: "/governance", search: { tab: "showback" } },
      { label: "EDP / MACC / CUD Optimizer", to: "/dashboard", hash: "cloud-commit-optimizer" },
      { label: "Config, CI & OTel SDK", to: "/governance", search: { tab: "deploy" } },
    ],
  },
};

export const WORKSPACE_LENS_OPTIONS: readonly { value: WorkspaceLens; label: string }[] = [
  { value: "all", label: "All Roles" },
  { value: "cfo", label: "CFO Lens" },
  { value: "engineer", label: "Engineer Lens" },
  { value: "finops", label: "FinOps Lens" },
];

/** Compact header selector to switch the active role-based lens across Atlas. */
export function RoleLensSwitcher() {
  const { profile, updateProfile } = useWorkspace();

  return (
    <label className="hidden items-center gap-1.5 rounded-md border border-border bg-surface-1 px-2 py-1 text-xs text-muted-foreground md:inline-flex">
      <Eye size={13} className="shrink-0 text-primary" aria-hidden="true" />
      <span className="sr-only">Active role lens</span>
      <select
        aria-label="Active role lens"
        value={profile.activeLens}
        onChange={(event) => updateProfile({ activeLens: event.target.value as WorkspaceLens })}
        className="cursor-pointer bg-transparent pr-1 font-medium text-foreground focus:outline-none"
      >
        {WORKSPACE_LENS_OPTIONS.map((opt) => (
          <option key={opt.value} value={opt.value} className="bg-card text-foreground">
            {opt.label}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Contextual quick-jump bar displayed beneath the header when a role lens is active. */
export function RoleLensBanner() {
  const { profile, updateProfile } = useWorkspace();
  if (profile.activeLens === "all") return null;

  const config = LENS_CONFIG[profile.activeLens];

  return (
    <div
      role="region"
      aria-label={`${config.label} lens shortcuts`}
      className="mb-4 flex flex-col gap-2.5 rounded-xl border border-primary/40 bg-primary/10 px-3.5 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between sm:px-4"
    >
      <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex shrink-0 items-center gap-1 font-mono font-semibold text-primary uppercase">
            <Eye size={13} aria-hidden="true" />
            {config.label} Lens
          </span>
          <button
            type="button"
            onClick={() => updateProfile({ activeLens: "all" })}
            className="inline-flex min-h-8 items-center gap-1 rounded-md border border-border bg-card px-2 font-medium text-muted-foreground hover:text-foreground whitespace-nowrap sm:hidden"
          >
            <X size={12} aria-hidden="true" />
            <span>Show All</span>
          </button>
        </div>
        <span className="hidden text-muted-foreground xl:inline">{config.summary}</span>
        <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] sm:flex-wrap sm:overflow-visible sm:pb-0">
          {config.shortcuts.map((item) => (
            <Link
              key={item.label}
              to={item.to}
              hash={item.hash}
              search={item.search}
              className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-md border border-border bg-card px-2.5 font-medium text-foreground transition-colors hover:border-primary/50 hover:text-primary whitespace-nowrap sm:min-h-7 sm:px-2"
            >
              <span>{item.label}</span>
              <ArrowRight size={11} aria-hidden="true" />
            </Link>
          ))}
        </div>
      </div>

      <button
        type="button"
        onClick={() => updateProfile({ activeLens: "all" })}
        className="hidden shrink-0 items-center gap-1 rounded-md border border-border bg-card px-2.5 py-1 font-medium text-muted-foreground hover:text-foreground whitespace-nowrap sm:inline-flex"
      >
        <X size={12} aria-hidden="true" />
        <span>Show All</span>
      </button>
    </div>
  );
}
