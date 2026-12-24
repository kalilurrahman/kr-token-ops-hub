import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Briefcase,
  Check,
  CheckSquare,
  FileText,
  Square,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { cn } from "@/lib/utils";
import { techniques, type Technique } from "../data/tokenopsContent";
import content from "@/tokenops/content.json";
import type { TokenOpsContent } from "@/tokenops/data";
import { PlaybookChecklist, type PlaybookChecklistItem } from "@/components/PlaybookChecklist";

const TECHNIQUES_CHECKLIST: readonly PlaybookChecklistItem[] = [
  {
    id: "tech-eval-baseline",
    label: "Capture golden eval set before compressing prompts",
    detail: "Verify quality delta so token cuts never increase hidden retry loops.",
    impact: "Protects yield",
  },
  {
    id: "tech-cache-ttl-audit",
    label: "Audit 5-min vs 1-hr cache TTL hit ratios",
    detail: "Match TTL window to actual inter-request arrival frequency on Tool Guides.",
    impact: "Avoids write tax",
  },
  {
    id: "tech-rag-rerank",
    label: "Trim RAG retrieval from top-10 to reranked top-3 chunks",
    detail: "Remove low-relevance context before crossing 100K/200K pricing cliffs.",
    impact: "20–50% input cut",
  },
  {
    id: "tech-mcp-lazy",
    label: "Lazy-load MCP tool schemas per task intent",
    detail: "Avoid resending unused tool JSON definitions on every multi-agent turn.",
    impact: "15–35% prefix cut",
  },
  {
    id: "tech-json-strict",
    label: "Replace free-form prose responses with strict schemas",
    detail: "Measure retry rates when enabling structured output constraints.",
    impact: "10–35% output cut",
  },
  {
    id: "tech-compaction",
    label: "Compact long conversation threads before pricing cliffs",
    detail: "Summarize historical turns to prevent quadratic token growth.",
    impact: "Prevents 2–5× cliff",
  },
];

const data = content as TokenOpsContent;
const techniqueBriefings = data.library.filter((i) => i.category === "Techniques");

export const Route = createFileRoute("/techniques")({
  component: TechniquesPage,
  head: () => ({
    meta: [
      { title: "Techniques — TokenOps Atlas" },
      {
        name: "description",
        content:
          "Hands-on token optimization techniques: compression, caching, routing, retrieval, batch arbitrage, output control, and the continuous improvement loop.",
      },
      { property: "og:title", content: "TokenOps Techniques" },
      {
        property: "og:description",
        content:
          "A landing grid of technique briefings plus a full catalog of token-saving methods with savings, effort, and impact.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

const categories = [
  "All",
  "Caching",
  "Context Engineering",
  "Model Strategy",
  "Prompt Craft",
  "Retrieval",
  "Output Control",
  "Agentic Workflow",
  "FinOps & Governance",
] as const;

const impactTextColor: Record<Technique["impact"], string> = {
  "Very High": "text-saving font-semibold",
  High: "text-info font-semibold",
  Medium: "text-money-text font-semibold",
  Low: "text-muted-foreground font-medium",
};

const essentialControls = [
  { label: "Small models", techniqueId: "small-model-first" },
  { label: "Multi-model routing", techniqueId: "model-routing" },
  { label: "Context trimming", techniqueId: "context-editing" },
  { label: "History summaries", techniqueId: "compaction" },
  { label: "Output limits", techniqueId: "output-control" },
  { label: "Focused RAG", techniqueId: "rag-not-stuffing" },
  { label: "Response caching", techniqueId: "response-cache" },
  { label: "Prompt caching", techniqueId: "prompt-caching" },
  { label: "Semantic caching", techniqueId: "semantic-cache" },
  { label: "Structured outputs", techniqueId: "structured-outputs" },
  { label: "Batch processing", techniqueId: "batch-api" },
  { label: "Agent guardrails", techniqueId: "agent-budgets" },
  { label: "Tool-first execution", techniqueId: "tool-first" },
  { label: "Query classification", techniqueId: "query-classification" },
  { label: "Cost dashboards", techniqueId: "finops-metering" },
] as const;

function TechniquesPage() {
  const { profile, updateProfile, addBusinessCaseItem } = useWorkspace();
  const [cat, setCat] = useState<(typeof categories)[number]>("All");
  const list = useMemo(
    () => (cat === "All" ? techniques : techniques.filter((t) => t.category === cat)),
    [cat],
  );

  const checkedSet = useMemo(
    () => new Set(profile.checkedPlaybookItems),
    [profile.checkedPlaybookItems],
  );
  const trayTitles = useMemo(
    () => new Set(profile.businessCaseItems.map((i) => i.title)),
    [profile.businessCaseItems],
  );

  const adoptedTechniquesCount = useMemo(
    () => techniques.filter((t) => checkedSet.has(`tech-id-${t.id}`)).length,
    [checkedSet],
  );
  const checklistDoneCount = useMemo(
    () => TECHNIQUES_CHECKLIST.filter((c) => checkedSet.has(c.id)).length,
    [checkedSet],
  );

  const toggleTechniqueAdopted = (id: string) => {
    const key = `tech-id-${id}`;
    const next = new Set(profile.checkedPlaybookItems);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    updateProfile({ checkedPlaybookItems: Array.from(next) });
  };

  const pushTechniqueToTray = (t: Technique) => {
    const spend = Math.max(0, profile.monthlyAiSpendUsd || 25_000);
    const weightPct =
      t.impact === "Very High" ? 12 : t.impact === "High" ? 7 : t.impact === "Medium" ? 3.5 : 1.5;
    const setupCost = t.effort === "Low" ? 1_000 : t.effort === "Medium" ? 4_000 : 10_000;
    addBusinessCaseItem({
      title: `Technique: ${t.name}`,
      sourceTool: "Techniques Field Guide",
      sourcePath: `/techniques#${t.id}`,
      monthlyImpactUsd: Math.round(spend * (weightPct / 100)),
      implementationCostUsd: setupCost,
      category: "savings",
      notes: `Typical savings: ${t.typicalSavings} · ${t.category}`,
    });
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-12">
      <p className="eyebrow mb-1.5">Techniques</p>
      <h1 className="text-4xl font-bold tracking-tight">Token Optimization Techniques</h1>
      <p className="mt-3 max-w-3xl text-lg text-muted-foreground">
        The full toolbox of token-saving techniques. Track adoption locally, push high-leverage
        methods to your Business Case Tray, and validate against quality evals.
      </p>

      <div className="mt-6 grid grid-cols-2 gap-2.5 lg:grid-cols-4 tabular-nums">
        <div className="rounded-lg border border-border bg-card p-3">
          <div className="text-[11px] font-medium text-muted-foreground">Techniques</div>
          <div className="mt-0.5 font-mono text-lg font-bold text-foreground">
            {techniques.length}
          </div>
        </div>
        <div className="rounded-lg border border-border bg-card p-3">
          <div className="text-[11px] font-medium text-muted-foreground">Briefings</div>
          <div className="mt-0.5 font-mono text-lg font-bold text-foreground">
            {techniqueBriefings.length}
          </div>
        </div>
        <div className="rounded-lg border border-border bg-card p-3">
          <div className="text-[11px] font-medium text-muted-foreground">Adopted</div>
          <div className="mt-0.5 font-mono text-lg font-bold text-saving">
            {adoptedTechniquesCount}/{techniques.length}
          </div>
        </div>
        <div className="rounded-lg border border-border bg-card p-3">
          <div className="text-[11px] font-medium text-muted-foreground">Validation Done</div>
          <div className="mt-0.5 font-mono text-lg font-bold text-money-text">
            {checklistDoneCount}/{TECHNIQUES_CHECKLIST.length}
          </div>
        </div>
      </div>

      <section className="mt-8 border-y border-border py-6" aria-labelledby="essential-controls">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="eyebrow mb-1">Practical framework</p>
            <h2 id="essential-controls" className="text-2xl font-semibold">
              15 essential cost controls
            </h2>
            <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
              Apply them in sequence: avoid the call, reduce the context, right-size execution,
              constrain generation, then measure accepted outcomes.
            </p>
          </div>
          <Button asChild variant="outline">
            <Link
              to="/read/$"
              params={{ _splat: "library/techniques/essential-token-optimization-controls.md" }}
            >
              <BookOpen /> Read the framework
            </Link>
          </Button>
        </div>
        <ol className="mt-5 grid gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
          {essentialControls.map((control, index) => (
            <li key={control.techniqueId}>
              <a
                href={`#${control.techniqueId}`}
                className="group flex min-h-10 items-center gap-3 rounded-md px-1 text-sm text-foreground outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="w-5 shrink-0 font-mono text-xs font-semibold tabular-nums text-muted-foreground group-hover:text-primary">
                  {String(index + 1).padStart(2, "0")}
                </span>
                {control.label}
              </a>
            </li>
          ))}
        </ol>
      </section>

      {/* ── Technique briefings grid (quick links to each article) ── */}
      <section className="mt-10">
        <div className="mb-4 flex items-center justify-between gap-4">
          <div>
            <p className="eyebrow mb-1">Briefings</p>
            <h2 className="m-0 text-2xl font-semibold tabular-nums">
              {techniqueBriefings.length} technique briefings
            </h2>
          </div>
          <Link to="/library" className="secondary-action">
            Browse library →
          </Link>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {techniqueBriefings.map((item) => (
            <Link
              key={item.file}
              to="/read/$"
              params={{ _splat: `library/${item.file}` }}
              className="group flex flex-col rounded-xl border border-border bg-card p-5 transition hover:border-primary/50 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <FileText className="h-4 w-4 text-primary" />
                <span>Briefing</span>
              </div>
              <h3 className="mt-2 font-semibold leading-snug">{item.title}</h3>
              <p className="mt-1 line-clamp-3 text-sm text-muted-foreground">{item.desc}</p>
              <span className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-primary">
                Read <ArrowRight className="h-4 w-4 transition-all group-hover:translate-x-0.5" />
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* ── Full techniques catalog ── */}
      <section className="mt-14">
        <div className="mb-4">
          <p className="eyebrow mb-1">Catalog</p>
          <h2 className="m-0 text-2xl font-semibold">Full techniques catalog</h2>
          <p className="mt-1 text-sm text-muted-foreground tabular-nums">
            Showing {list.length} of {techniques.length} techniques with typical savings, effort,
            and impact.
          </p>
        </div>

        {/* Single-row sticky mobile category filter */}
        <div className="sticky top-[var(--header-h,56px)] z-20 -mx-1 mt-4 border-b border-border bg-background/95 px-1 py-2 backdrop-blur md:hidden no-print">
          <label className="flex items-center gap-2 text-xs">
            <span className="shrink-0 font-semibold text-muted-foreground">Category</span>
            <select
              aria-label="Filter techniques by category"
              value={cat}
              onChange={(e) => setCat(e.target.value as (typeof categories)[number])}
              className="min-h-10 w-full rounded-lg border border-border bg-card px-3 text-sm font-medium text-foreground"
            >
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div
          className="mt-6 hidden flex-wrap gap-2 md:flex no-print"
          role="group"
          aria-label="Filter by category"
        >
          {categories.map((c) => (
            <Button
              key={c}
              type="button"
              size="sm"
              variant={cat === c ? "default" : "outline"}
              onClick={() => setCat(c)}
              aria-pressed={cat === c}
              className="rounded-lg whitespace-nowrap"
            >
              {c}
            </Button>
          ))}
        </div>

        <div className="mt-8 space-y-4">
          {list.map((t) => {
            const isAdopted = checkedSet.has(`tech-id-${t.id}`);
            const inTray = trayTitles.has(`Technique: ${t.name}`);
            return (
              <article
                key={t.id}
                id={t.id}
                className={`scroll-mt-24 rounded-xl border bg-card p-5 sm:p-6 print-keep ${
                  isAdopted ? "border-saving/50" : "border-border"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="text-xl font-semibold">{t.name}</h3>
                    <p className="mt-0.5 m-0 text-xs text-muted-foreground">
                      <span>{t.category}</span>
                      {" · "}
                      <span className={cn(impactTextColor[t.impact])}>{t.impact} impact</span>
                      {" · "}
                      <span>{t.effort} effort</span>
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 no-print">
                    <button
                      type="button"
                      onClick={() => toggleTechniqueAdopted(t.id)}
                      aria-pressed={isAdopted}
                      className={`inline-flex min-h-9 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium whitespace-nowrap ${
                        isAdopted
                          ? "border-saving/50 bg-saving-fill text-saving"
                          : "border-border bg-surface-1 text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {isAdopted ? (
                        <CheckSquare size={13} aria-hidden="true" />
                      ) : (
                        <Square size={13} aria-hidden="true" />
                      )}
                      <span>{isAdopted ? "Adopted" : "Mark adopted"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => pushTechniqueToTray(t)}
                      className={`inline-flex min-h-9 items-center gap-1 rounded-md border px-2.5 text-xs font-medium whitespace-nowrap ${
                        inTray
                          ? "border-saving/50 bg-saving-fill text-saving"
                          : "border-border bg-surface-1 text-foreground hover:border-primary/50"
                      }`}
                    >
                      {inTray ? (
                        <Check size={12} aria-hidden="true" />
                      ) : (
                        <Briefcase size={12} aria-hidden="true" />
                      )}
                      <span>{inTray ? "In Tray" : "Push to Tray"}</span>
                    </button>
                  </div>
                </div>

                <p className="mt-2 text-muted-foreground">{t.summary}</p>

                <ul className="mt-4 list-disc space-y-1 pl-5 text-sm">
                  {t.how.map((h, i) => (
                    <li key={i}>{h}</li>
                  ))}
                </ul>

                <div className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
                  <div className="rounded-lg bg-saving-fill px-3 py-2 text-saving">
                    <span className="font-semibold">Typical savings:</span> {t.typicalSavings}
                  </div>
                  <div className="rounded-lg bg-surface-1 px-3 py-2 text-muted-foreground">
                    <span className="font-semibold text-foreground">Applies to:</span>{" "}
                    {t.appliesTo.join(", ")}
                  </div>
                </div>

                {t.pitfalls && (
                  <p className="mt-3 rounded-lg border border-money/30 bg-money-fill px-3 py-2 text-sm text-money-text">
                    <span className="font-semibold">Watch out:</span> {t.pitfalls}
                  </p>
                )}
              </article>
            );
          })}
        </div>
      </section>

      <PlaybookChecklist
        title="Technique validation checklist"
        subtitle="Confirm each technique against quality and billing telemetry before scaling fleet-wide."
        items={TECHNIQUES_CHECKLIST}
      />
    </div>
  );
}
