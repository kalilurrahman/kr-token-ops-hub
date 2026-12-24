import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  ClipboardList,
  FileDiff,
  Gauge,
  GitBranch,
  Layers,
  Sparkles,
  Terminal,
  Wrench,
} from "lucide-react";
import { techniques, toolGuides, templates, meta } from "../data/tokenopsContent";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { evaluateMaturityScorecard } from "@/lib/maturity-scorecard";
import { FIFTEEN_PATTERNS } from "@/lib/pattern-tracker";
import { summarizeDrillCertification } from "@/lib/incident-drills";
import { PlaybookChecklist, type PlaybookChecklistItem } from "@/components/PlaybookChecklist";
import { PromptDiffCostPanel } from "@/components/optimize/PromptDiffCostPanel";
import { McpToolBloatAuditor } from "@/components/optimize/McpToolBloatAuditor";
import { PromptTokenizerLab } from "@/components/optimize/PromptTokenizerLab";
import { PayloadCompactionLab } from "@/components/optimize/PayloadCompactionLab";
import { AgentMemoryCompactionLab } from "@/components/optimize/AgentMemoryCompactionLab";
import { AgentDagModelerPanel } from "@/components/optimize/AgentDagModelerPanel";

export type OptimizeTab = "prompt-diff" | "dag" | "bloat" | "memory" | "playbook";

const OPTIMIZE_TABS: readonly { id: OptimizeTab; label: string; shortLabel: string }[] = [
  { id: "prompt-diff", label: "Prompt Diff & Tokenizer", shortLabel: "Prompt Diff" },
  { id: "dag", label: "Multi-Agent DAG Modeler", shortLabel: "Agent DAG" },
  { id: "bloat", label: "MCP & Payload Compaction", shortLabel: "MCP & JSON" },
  { id: "memory", label: "Agent Memory Curve", shortLabel: "Memory" },
  { id: "playbook", label: "Playbook & Guides", shortLabel: "Playbook" },
];

const OPTIMIZE_HASH_TO_TAB: Record<string, OptimizeTab> = {
  "prompt-diff": "prompt-diff",
  "prompt-tokenizer": "prompt-diff",
  "agent-dag-modeler": "dag",
  "mcp-auditor": "bloat",
  "payload-compaction": "bloat",
  "memory-compaction": "memory",
};

function parseOptimizeTab(val: unknown): OptimizeTab | undefined {
  if (
    val === "prompt-diff" ||
    val === "dag" ||
    val === "bloat" ||
    val === "memory" ||
    val === "playbook"
  ) {
    return val;
  }
  return undefined;
}

const OPTIMIZE_CHECKLIST: readonly PlaybookChecklistItem[] = [
  {
    id: "opt-tag-calls",
    label: "Tag every LLM call by team, feature, and workload",
    detail: "Attach gateway headers so FOCUS showback can allocate 100% of token spend.",
    impact: "Visibility baseline",
  },
  {
    id: "opt-cache-prefix",
    label: "Freeze static system prompts & MCP schemas at prefix head",
    detail: "Remove timestamps and request IDs from cached prefixes before turning on TTL caching.",
    impact: "50–90% on cached input",
  },
  {
    id: "opt-model-tiering",
    label: "Route classification & extraction to small/nano models",
    detail: "Escalate to frontier reasoning models only on low confidence or complex tasks.",
    impact: "40–80% spend cut",
  },
  {
    id: "opt-batch-async",
    label: "Move non-urgent pipelines to 24h Batch APIs",
    detail: "Add dead-letter sync fallback for SLA-sensitive retries and shard large daily queues.",
    impact: "~50% discount",
  },
  {
    id: "opt-output-caps",
    label: "Cap output length and reasoning effort per route",
    detail:
      "Enforce JSON schemas and thinking-token budgets so verbose outputs cannot spike bills.",
    impact: "15–40% output cut",
  },
  {
    id: "opt-loop-breakers",
    label: "Enforce agent turn caps and per-run cost circuit breakers",
    detail: "Stop runaway multi-agent loops before they multiply inherited context cost.",
    impact: "Caps tail risk",
  },
];

export const Route = createFileRoute("/optimize")({
  validateSearch: (search: Record<string, unknown>): { tab?: OptimizeTab } => ({
    ...(parseOptimizeTab(search.tab) ? { tab: parseOptimizeTab(search.tab) } : {}),
  }),
  component: OptimizeHub,
  head: () => ({
    meta: [
      { title: "Token Optimization Playbook — TokenOps Atlas" },
      {
        name: "description",
        content:
          "Reduce AI token and credit spend with prompt diffs, multi-agent DAG modeling, MCP bloat auditing, payload compaction, and reusable prompt controls.",
      },
      { property: "og:title", content: "Token Optimization Playbook — TokenOps Atlas" },
      {
        property: "og:description",
        content:
          "A practical workbench for selecting and applying high-impact token optimization methods.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

const cards = [
  {
    to: "/techniques",
    icon: Layers,
    title: "Techniques Catalog",
    desc: "Every high-leverage way to cut tokens — caching, routing, compression, RAG, output control and more.",
    stat: `${techniques.length} techniques`,
  },
  {
    to: "/tool-guides",
    icon: Wrench,
    title: "Tool-Specific Guides",
    desc: "Playbooks for Claude, ChatGPT/OpenAI, Gemini, Cursor, Copilot and media tools — synced with live pricing.json rates.",
    stat: `${toolGuides.length} tools`,
  },
  {
    to: "/caveman",
    icon: Sparkles,
    title: "Caveman Compression",
    desc: "Interactive local prompt compressor: strip filler, inspect the token diff, and price monthly savings.",
    stat: "Live Lab",
  },
  {
    to: "/prompt-templates",
    icon: ClipboardList,
    title: "Prompt Templates",
    desc: "Searchable scaffolds with token counts, Caveman/Linter handoffs, and locally saved checklists.",
    stat: `${templates.length} templates`,
  },
];

function OptimizeHub() {
  const navigate = useNavigate({ from: Route.fullPath });
  const { tab: searchTab } = Route.useSearch();
  const { profile } = useWorkspace();
  const [activeTab, setActiveTab] = useState<OptimizeTab>(searchTab ?? "prompt-diff");

  useEffect(() => {
    if (searchTab) setActiveTab(searchTab);
  }, [searchTab]);

  useEffect(() => {
    const syncHash = () => {
      const hashId = window.location.hash.replace(/^#/, "");
      const mapped = OPTIMIZE_HASH_TO_TAB[hashId];
      if (mapped) {
        setActiveTab(mapped);
        window.setTimeout(() => {
          document.getElementById(hashId)?.scrollIntoView({ behavior: "smooth", block: "start" });
        }, 80);
      }
    };
    syncHash();
    window.addEventListener("hashchange", syncHash);
    return () => window.removeEventListener("hashchange", syncHash);
  }, []);

  const selectTab = (next: OptimizeTab) => {
    setActiveTab(next);
    void navigate({
      search: next === "prompt-diff" ? {} : { tab: next },
      replace: true,
      resetScroll: false,
    });
  };

  const maturity = evaluateMaturityScorecard(profile.maturityScores, profile.orgName);
  const drills = summarizeDrillCertification(profile.drillBestScores);
  const adoptedCount = profile.adoptedPatternIds.length;
  const totalPatterns = FIFTEEN_PATTERNS.length;

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:py-10">
      <div>
        <div className="flex items-center gap-2 text-sm font-medium text-saving">
          <Gauge className="h-4 w-4" />
          Optimize Workbench
        </div>
        <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
          Spend the fewest tokens for the best result
        </h1>
        <p className="mt-2 max-w-3xl text-base text-muted-foreground sm:text-lg">
          Hands-on optimization labs for Before/After prompt diff pricing, Multi-Agent DAG retry
          modeling, MCP tool-bloat auditing, JSON/YAML/TOON compaction, and conversation memory
          trimming.
        </p>
      </div>

      {/* Sticky Mobile & Desktop Sub-Navigation */}
      <div
        className="sticky top-[var(--to-header-h)] z-20 -mx-4 border-y border-border bg-background/95 px-4 py-2.5 backdrop-blur sm:mx-0 sm:rounded-xl sm:border sm:px-3"
        role="navigation"
        aria-label="Optimize labs"
      >
        <div className="md:hidden">
          <label className="sr-only" htmlFor="optimize-mobile-jumper">
            Jump to optimization lab
          </label>
          <select
            id="optimize-mobile-jumper"
            value={activeTab}
            onChange={(e) => selectTab(e.target.value as OptimizeTab)}
            className="min-h-11 w-full rounded-lg border border-border bg-card px-3 text-sm font-semibold text-foreground"
          >
            {OPTIMIZE_TABS.map((tab) => (
              <option key={tab.id} value={tab.id}>
                {tab.label}
              </option>
            ))}
          </select>
        </div>

        <div className="mt-2 flex gap-1.5 overflow-x-auto pb-0.5 md:hidden">
          {OPTIMIZE_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => selectTab(tab.id)}
              className={`min-h-9 shrink-0 rounded-md border px-2.5 text-xs font-semibold whitespace-nowrap ${
                activeTab === tab.id
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-muted-foreground"
              }`}
            >
              {tab.shortLabel}
            </button>
          ))}
        </div>

        <div className="hidden flex-wrap gap-1.5 md:flex" role="tablist" aria-label="Optimize tabs">
          {OPTIMIZE_TABS.map((tab) => {
            const TabIcon =
              tab.id === "prompt-diff"
                ? FileDiff
                : tab.id === "dag"
                  ? GitBranch
                  : tab.id === "bloat"
                    ? Terminal
                    : tab.id === "memory"
                      ? Layers
                      : BookOpen;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                onClick={() => selectTab(tab.id)}
                className={`inline-flex min-h-10 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                  activeTab === tab.id
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-transparent bg-transparent text-muted-foreground hover:bg-surface-1 hover:text-foreground"
                }`}
              >
                <TabIcon size={14} aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Compact 2x2 Mobile / 4-col Desktop Readiness KPIs */}
      <section
        aria-label="Workspace optimization readiness"
        className="grid grid-cols-2 gap-2.5 lg:grid-cols-4 tabular-nums"
      >
        <div className="rounded-xl border border-border bg-card p-3 sm:p-4">
          <p className="text-[11px] font-medium text-muted-foreground sm:text-xs">Maturity Score</p>
          <p className="mt-1 font-mono text-lg font-bold sm:text-2xl">
            {maturity.averageScore.toFixed(1)} / 5
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            {maturity.levelLabel} ·{" "}
            <Link to="/roadmap" className="text-primary underline-offset-4 hover:underline">
              Scorecard
            </Link>
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-3 sm:p-4">
          <p className="text-[11px] font-medium text-muted-foreground sm:text-xs">
            Patterns Adopted
          </p>
          <p className="mt-1 font-mono text-lg font-bold sm:text-2xl">
            {adoptedCount} / {totalPatterns}
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            <Link to="/patterns" className="text-primary underline-offset-4 hover:underline">
              Manage patterns →
            </Link>
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-3 sm:p-4">
          <p className="text-[11px] font-medium text-muted-foreground sm:text-xs">
            Incident Drills
          </p>
          <p className="mt-1 font-mono text-lg font-bold sm:text-2xl">
            {drills.passedCount} / {drills.totalDrills}
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            <Link
              to="/training"
              search={{ course: undefined, module: undefined }}
              className="text-primary underline-offset-4 hover:underline"
            >
              Drills &amp; Exam →
            </Link>
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-3 sm:p-4">
          <p className="text-[11px] font-medium text-muted-foreground sm:text-xs">
            Interactive Tools
          </p>
          <p className="mt-1 font-mono text-lg font-bold text-saving sm:text-2xl">6 Live Labs</p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            <Link to="/calculator" className="text-primary underline-offset-4 hover:underline">
              38 Calculators →
            </Link>
          </p>
        </div>
      </section>

      {activeTab === "prompt-diff" && (
        <div className="space-y-6">
          <PromptDiffCostPanel />
          <PromptTokenizerLab />
        </div>
      )}

      {activeTab === "dag" && <AgentDagModelerPanel />}

      {activeTab === "bloat" && (
        <div className="space-y-6">
          <McpToolBloatAuditor />
          <PayloadCompactionLab />
        </div>
      )}

      {activeTab === "memory" && <AgentMemoryCompactionLab />}

      {activeTab === "playbook" && (
        <div className="space-y-8">
          <div className="grid gap-4 sm:grid-cols-2">
            {cards.map((c) => (
              <Link
                key={c.to}
                to={c.to}
                className="group rounded-xl border border-border bg-card p-5 transition hover:border-saving/60 hover:shadow-lg"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <c.icon className="h-6 w-6 text-saving" />
                  <span className="text-xs font-medium tabular-nums text-muted-foreground">
                    {c.stat}
                  </span>
                </div>
                <h2 className="mt-3 text-lg font-semibold">{c.title}</h2>
                <p className="mt-1.5 text-sm text-muted-foreground">{c.desc}</p>
                <span className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-saving group-hover:gap-2">
                  Open <ArrowRight className="h-4 w-4 transition-all" />
                </span>
              </Link>
            ))}
          </div>

          <div className="rounded-xl border border-border bg-surface-1 p-5">
            <div className="flex items-center gap-2 font-semibold">
              <BookOpen className="h-5 w-5" /> The four moves that win every time
            </div>
            <div className="mt-4 grid gap-4 sm:grid-cols-4">
              {[
                [
                  "Plan first",
                  "Architect & draft in a free chat before spending paid tokens/credits.",
                ],
                ["Smallest model", "Route by difficulty; escalate only on low confidence."],
                ["Reuse outputs", "Cache prefixes, cache answers, reuse renders & clips."],
                ["Batch", "Queue non-urgent work for ~50% off."],
              ].map(([title, desc]) => (
                <div key={title}>
                  <div className="font-medium">{title}</div>
                  <div className="mt-1 text-sm text-muted-foreground">{desc}</div>
                </div>
              ))}
            </div>
          </div>

          <PlaybookChecklist
            title="Optimization rollout checklist"
            subtitle="Track your team's progress across the six highest-leverage TokenOps controls."
            items={OPTIMIZE_CHECKLIST}
          />
        </div>
      )}

      <p className="pt-2 text-xs text-muted-foreground">
        {meta.disclaimer} Last reviewed {meta.reviewed}.
      </p>
    </div>
  );
}
