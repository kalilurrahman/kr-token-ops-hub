import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { ArrowRight, Check, CheckSquare, Copy, Download, Search, Square } from "lucide-react";
import { LastReviewed } from "@/components/LastReviewed";
import { useWorkspace } from "@/components/WorkspaceProvider";
import {
  FIFTEEN_PATTERNS,
  exportPatternChecklistMarkdown,
  type PatternCategory,
  type PatternEffort,
  type PatternImpact,
} from "@/lib/pattern-tracker";

export const Route = createFileRoute("/patterns")({
  component: PatternsPage,
  head: () => ({
    meta: [
      { title: "15 Optimization Patterns & Adoption Tracker — TokenOps Atlas" },
      {
        name: "description",
        content:
          "Interactive 15-pattern TokenOps adoption matrix with impact/effort filters, local progress tracking, and direct links to calculators and guardrails.",
      },
      {
        property: "og:title",
        content: "15 Optimization Patterns & Adoption Tracker — TokenOps Atlas",
      },
      {
        property: "og:description",
        content:
          "Filter 15 production TokenOps optimization patterns by impact, effort, and category, track adoption locally, and export a team Markdown checklist.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

const CATEGORIES: readonly ("All" | PatternCategory)[] = [
  "All",
  "Prompt & Context",
  "Routing & Models",
  "Agents & Multimodal",
  "Governance & Margin",
];

function PatternsPage() {
  const { profile, updateProfile } = useWorkspace();
  const [category, setCategory] = useState<"All" | PatternCategory>("All");
  const [impact, setImpact] = useState<"All" | PatternImpact>("All");
  const [effort, setEffort] = useState<"All" | PatternEffort>("All");
  const [status, setStatus] = useState<"all" | "adopted" | "remaining">("all");
  const [query, setQuery] = useState("");
  const [copied, setCopied] = useState(false);

  const adoptedSet = useMemo(() => new Set(profile.adoptedPatternIds), [profile.adoptedPatternIds]);

  const togglePattern = (id: string) => {
    const next = adoptedSet.has(id)
      ? profile.adoptedPatternIds.filter((item) => item !== id)
      : [...profile.adoptedPatternIds, id];
    updateProfile({ adoptedPatternIds: next });
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return FIFTEEN_PATTERNS.filter((p) => {
      if (category !== "All" && p.category !== category) return false;
      if (impact !== "All" && p.impact !== impact) return false;
      if (effort !== "All" && p.effort !== effort) return false;
      if (status === "adopted" && !adoptedSet.has(p.id)) return false;
      if (status === "remaining" && adoptedSet.has(p.id)) return false;
      if (
        q &&
        !p.title.toLowerCase().includes(q) &&
        !p.summary.toLowerCase().includes(q) &&
        !p.category.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [category, impact, effort, status, query, adoptedSet]);

  const adoptedCount = FIFTEEN_PATTERNS.filter((p) => adoptedSet.has(p.id)).length;
  const quickWinsRemaining = FIFTEEN_PATTERNS.filter(
    (p) => p.impact === "High" && p.effort === "Low" && !adoptedSet.has(p.id),
  ).length;
  const adoptionPct = Math.round((adoptedCount / FIFTEEN_PATTERNS.length) * 100);

  const checklistMarkdown = useMemo(
    () => exportPatternChecklistMarkdown(profile.adoptedPatternIds, profile.orgName),
    [profile.adoptedPatternIds, profile.orgName],
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(checklistMarkdown);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleDownload = () => {
    const blob = new Blob([checklistMarkdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "tokenops-15-pattern-checklist.md";
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="stack">
      <div className="page-heading">
        <p className="eyebrow">Optimization matrix · saved locally</p>
        <h1>15 TokenOps Optimization Patterns</h1>
        <p>
          Filter reusable production patterns by category, impact, and engineering effort. Check off
          what your team has shipped to track progress locally and export a Markdown checklist.
        </p>
        <LastReviewed page="/patterns" />
      </div>

      <div className="rounded-xl border border-border bg-card p-5 tabular-nums">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="grid grid-cols-3 gap-6">
            <div>
              <div className="text-xs text-muted-foreground">Patterns adopted</div>
              <div className="mt-0.5 font-mono text-2xl font-semibold text-foreground">
                {adoptedCount} / {FIFTEEN_PATTERNS.length}
              </div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground">Coverage</div>
              <div className="mt-0.5 font-mono text-2xl font-semibold text-saving">
                {adoptionPct}%
              </div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground">High-impact quick wins left</div>
              <div className="mt-0.5 font-mono text-2xl font-semibold text-money-text">
                {quickWinsRemaining}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="secondary-action whitespace-nowrap text-xs"
            >
              {copied ? (
                <Check size={14} aria-hidden="true" />
              ) : (
                <Copy size={14} aria-hidden="true" />
              )}
              <span>{copied ? "Copied checklist" : "Copy Markdown"}</span>
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="primary-action button-action whitespace-nowrap text-xs"
            >
              <Download size={14} aria-hidden="true" />
              <span>Export .md</span>
            </button>
          </div>
        </div>

        <svg
          viewBox="0 0 100 8"
          preserveAspectRatio="none"
          className="mt-4 h-2 w-full overflow-hidden rounded-full bg-surface-2"
          aria-hidden="true"
        >
          <rect
            x={0}
            y={0}
            width={Math.min(100, Math.max(0, adoptionPct))}
            height={8}
            rx={4}
            className="fill-saving"
          />
        </svg>
      </div>

      <div className="grid gap-3 rounded-xl border border-border bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="filter-tabs" role="tablist" aria-label="Filter patterns by category">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={category === cat}
                className={`filter-tab whitespace-nowrap ${category === cat ? "active" : ""}`}
                onClick={() => setCategory(cat)}
              >
                {cat}
              </button>
            ))}
          </div>

          <label className="relative flex items-center">
            <Search
              size={14}
              className="pointer-events-none absolute left-3 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter patterns..."
              aria-label="Filter optimization patterns"
              className="rounded-lg border border-border bg-surface-1 py-1.5 pl-8 pr-3 text-xs text-foreground"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-4 border-t border-border pt-3 text-xs text-muted-foreground">
          <label className="inline-flex items-center gap-2">
            <span>Impact</span>
            <select
              value={impact}
              onChange={(e) => setImpact(e.target.value as "All" | PatternImpact)}
              className="rounded-md border border-border bg-surface-1 px-2.5 py-1 text-xs text-foreground"
            >
              <option value="All">All</option>
              <option value="High">High</option>
              <option value="Medium">Medium</option>
            </select>
          </label>

          <label className="inline-flex items-center gap-2">
            <span>Effort</span>
            <select
              value={effort}
              onChange={(e) => setEffort(e.target.value as "All" | PatternEffort)}
              className="rounded-md border border-border bg-surface-1 px-2.5 py-1 text-xs text-foreground"
            >
              <option value="All">All</option>
              <option value="Low">Low (Quick win)</option>
              <option value="Medium">Medium</option>
              <option value="High">High</option>
            </select>
          </label>

          <div className="filter-tabs" role="tablist" aria-label="Filter by adoption status">
            {(
              [
                { id: "all", label: `All (${FIFTEEN_PATTERNS.length})` },
                { id: "remaining", label: `Remaining (${FIFTEEN_PATTERNS.length - adoptedCount})` },
                { id: "adopted", label: `Adopted (${adoptedCount})` },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={status === item.id}
                onClick={() => setStatus(item.id)}
                className={`filter-tab whitespace-nowrap ${status === item.id ? "active" : ""}`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-border bg-card p-8 text-center text-sm text-muted-foreground">
          No patterns match your active filters.{" "}
          <button
            type="button"
            onClick={() => {
              setCategory("All");
              setImpact("All");
              setEffort("All");
              setStatus("all");
              setQuery("");
            }}
            className="font-semibold text-money-text underline-offset-4 hover:underline"
          >
            Clear filters
          </button>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((pattern) => {
            const isAdopted = adoptedSet.has(pattern.id);
            return (
              <article
                key={pattern.id}
                className={`flex flex-col justify-between rounded-xl border bg-card p-5 transition-colors ${
                  isAdopted ? "border-saving/50" : "border-border"
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="text-xs text-muted-foreground tabular-nums">
                      <span className="font-mono font-semibold text-foreground">
                        {pattern.number}
                      </span>
                      <span aria-hidden="true"> · </span>
                      <span>{pattern.category}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => togglePattern(pattern.id)}
                      aria-pressed={isAdopted}
                      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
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
                  </div>

                  <h2 className="mt-2.5 text-base font-semibold text-foreground">
                    {pattern.title}
                  </h2>
                  <p className="mt-1.5 text-xs leading-5 text-muted-foreground">
                    {pattern.summary}
                  </p>

                  <div className="mt-3 border-t border-border pt-2.5 text-xs text-muted-foreground tabular-nums">
                    <span>Impact: </span>
                    <strong className="text-foreground">{pattern.impact}</strong>
                    <span aria-hidden="true"> · </span>
                    <span>Effort: </span>
                    <strong className="text-foreground">{pattern.effort}</strong>
                    <span aria-hidden="true"> · </span>
                    <strong className="text-saving">{pattern.typicalSavingsBand}</strong>
                  </div>

                  <p className="mt-2 m-0 text-xs leading-5 text-muted-foreground">
                    <strong className="text-foreground">Exit check:</strong>{" "}
                    {pattern.verificationCheck}
                  </p>
                </div>

                <div className="mt-4 border-t border-border pt-3">
                  <a
                    href={pattern.actionHref}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-money-text underline-offset-4 hover:underline"
                  >
                    <span>{pattern.actionLabel}</span>
                    <ArrowRight size={13} aria-hidden="true" />
                  </a>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
