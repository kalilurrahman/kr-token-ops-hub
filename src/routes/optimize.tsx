import { createFileRoute, Link } from "@tanstack/react-router";
import { Gauge, Layers, Wrench, Sparkles, ClipboardList, BookOpen, ArrowRight } from "lucide-react";
import { techniques, toolGuides, templates, meta } from "../data/tokenopsContent";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { evaluateMaturityScorecard } from "@/lib/maturity-scorecard";
import { FIFTEEN_PATTERNS } from "@/lib/pattern-tracker";
import { summarizeDrillCertification } from "@/lib/incident-drills";
import { PlaybookChecklist, type PlaybookChecklistItem } from "@/components/PlaybookChecklist";
import { McpToolBloatAuditor } from "@/components/optimize/McpToolBloatAuditor";
import { PromptTokenizerLab } from "@/components/optimize/PromptTokenizerLab";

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
  component: OptimizeHub,
  head: () => ({
    meta: [
      { title: "Token Optimization Playbook — TokenOps Atlas" },
      {
        name: "description",
        content:
          "Reduce AI token and credit spend with model routing, caching, context engineering, batching, and reusable prompt controls.",
      },
      { property: "og:title", content: "Token Optimization Playbook — TokenOps Atlas" },
      {
        property: "og:description",
        content:
          "A practical hub for selecting and applying high-impact token optimization methods.",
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
  const { profile } = useWorkspace();
  const maturity = evaluateMaturityScorecard(profile.maturityScores, profile.orgName);
  const drills = summarizeDrillCertification(profile.drillBestScores);
  const adoptedCount = profile.adoptedPatternIds.length;
  const totalPatterns = FIFTEEN_PATTERNS.length;

  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <div className="flex items-center gap-2 text-sm font-medium text-saving">
        <Gauge className="h-4 w-4" />
        Optimize
      </div>
      <h1 className="mt-2 text-4xl font-bold tracking-tight">
        Spend the fewest tokens for the best result
      </h1>
      <p className="mt-3 max-w-3xl text-lg text-muted-foreground">
        A complete, tool-by-tool playbook for token and credit optimization — from prompt caching
        and model routing to the Caveman compression lab. Plan first, pick the smallest sufficient
        model, reuse outputs, and batch.
      </p>

      <section
        aria-label="Workspace optimization readiness"
        className="mt-8 grid gap-4 rounded-xl border border-border bg-card p-5 sm:grid-cols-2 lg:grid-cols-4"
      >
        <div>
          <p className="text-xs font-medium text-muted-foreground">Maturity Score</p>
          <p className="mt-1 text-2xl font-bold tabular-nums">
            {maturity.averageScore.toFixed(1)} / 5
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {maturity.levelLabel} ·{" "}
            <Link to="/roadmap" className="text-primary underline-offset-4 hover:underline">
              Open scorecard
            </Link>
          </p>
        </div>
        <div>
          <p className="text-xs font-medium text-muted-foreground">Patterns Adopted</p>
          <p className="mt-1 text-2xl font-bold tabular-nums">
            {adoptedCount} / {totalPatterns}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Local tracker ·{" "}
            <Link to="/patterns" className="text-primary underline-offset-4 hover:underline">
              Manage patterns
            </Link>
          </p>
        </div>
        <div>
          <p className="text-xs font-medium text-muted-foreground">Incident Drills Passed</p>
          <p className="mt-1 text-2xl font-bold tabular-nums">
            {drills.passedCount} / {drills.totalDrills}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {drills.badgeLabel} ·{" "}
            <Link
              to="/training"
              search={{ course: undefined, module: undefined }}
              className="text-primary underline-offset-4 hover:underline"
            >
              Run drills
            </Link>
          </p>
        </div>
        <div>
          <p className="text-xs font-medium text-muted-foreground">
            Interactive Labs &amp; Next Actions
          </p>
          <div className="mt-1.5 flex flex-col gap-1 text-xs font-medium">
            <a
              href="#mcp-auditor"
              className="inline-flex items-center gap-1 text-saving underline-offset-4 hover:underline"
            >
              MCP Tool-Bloat Auditor <ArrowRight className="h-3 w-3" />
            </a>
            <a
              href="#prompt-tokenizer"
              className="inline-flex items-center gap-1 text-saving underline-offset-4 hover:underline"
            >
              Prompt Tokenizer &amp; Cliff Lab <ArrowRight className="h-3 w-3" />
            </a>
            <Link
              to="/calculator"
              className="inline-flex items-center gap-1 text-primary underline-offset-4 hover:underline"
            >
              Open 31 Calculators <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
        </div>
      </section>

      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        {cards.map((c) => (
          <Link
            key={c.to}
            to={c.to}
            className="group rounded-xl border border-border bg-card p-6 transition hover:border-saving/60 hover:shadow-lg"
          >
            <div className="flex items-baseline justify-between gap-2">
              <c.icon className="h-6 w-6 text-saving" />
              <span className="text-xs font-medium tabular-nums text-muted-foreground">
                {c.stat}
              </span>
            </div>
            <h2 className="mt-4 text-xl font-semibold">{c.title}</h2>
            <p className="mt-2 text-sm text-muted-foreground">{c.desc}</p>
            <span className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-saving group-hover:gap-2">
              Open <ArrowRight className="h-4 w-4 transition-all" />
            </span>
          </Link>
        ))}
      </div>

      <div className="mt-12 rounded-xl border border-border bg-surface-1 p-6">
        <div className="flex items-center gap-2 font-semibold">
          <BookOpen className="h-5 w-5" /> The four moves that win every time
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-4">
          {[
            ["Plan first", "Architect & draft in a free chat before spending paid tokens/credits."],
            ["Smallest model", "Route by difficulty; escalate only on low confidence."],
            ["Reuse outputs", "Cache prefixes, cache answers, reuse renders & clips."],
            ["Batch", "Queue non-urgent work for ~50% off."],
          ].map(([t, d]) => (
            <div key={t}>
              <div className="font-medium">{t}</div>
              <div className="mt-1 text-sm text-muted-foreground">{d}</div>
            </div>
          ))}
        </div>
      </div>

      <McpToolBloatAuditor />

      <PromptTokenizerLab />

      <PlaybookChecklist
        title="Optimization rollout checklist"
        subtitle="Track your team's progress across the six highest-leverage TokenOps controls."
        items={OPTIMIZE_CHECKLIST}
      />

      <p className="mt-8 text-xs text-muted-foreground">
        {meta.disclaimer} Last reviewed {meta.reviewed}.
      </p>
    </div>
  );
}
