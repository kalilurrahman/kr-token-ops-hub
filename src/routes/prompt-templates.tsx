import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  CheckCheck,
  CheckSquare,
  Copy,
  Layers,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Square,
} from "lucide-react";
import { templates, checklists } from "../data/tokenopsContent";
import { estimateTokens } from "@/lib/caveman-compressor";
import { createPromptHandoffSearch } from "@/lib/prompt-handoff";
import { FIFTEEN_PATTERNS, type PatternCategory } from "@/lib/pattern-tracker";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type WorkbenchTab = "templates" | "patterns" | "checklists";

export const Route = createFileRoute("/prompt-templates")({
  validateSearch: (search: Record<string, unknown>): { tab?: WorkbenchTab } => ({
    tab:
      search.tab === "patterns" || search.tab === "checklists" || search.tab === "templates"
        ? search.tab
        : undefined,
  }),
  component: TemplatesPage,
  head: () => ({
    meta: [
      { title: "Prompt, Pattern & Template Workbench — TokenOps Atlas" },
      {
        name: "description",
        content:
          "Unified TokenOps workbench: copy-and-lint prompt scaffolds, adopt 15 optimization patterns, and track operational checklists locally.",
      },
      { property: "og:title", content: "Prompt, Pattern & Template Workbench — TokenOps Atlas" },
      {
        property: "og:description",
        content:
          "Reusable scaffolds with one-click Governance prefix linting, Caveman Lab compression, 15 adoption patterns, and checklists.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

const WORKBENCH_TABS: readonly { id: WorkbenchTab; label: string }[] = [
  { id: "templates", label: "Prompt Templates" },
  { id: "patterns", label: "15 Patterns" },
  { id: "checklists", label: "Checklists" },
];

const PATTERN_CATEGORIES: readonly ("All" | PatternCategory)[] = [
  "All",
  "Prompt & Context",
  "Routing & Models",
  "Agents & Multimodal",
  "Governance & Margin",
];

function TemplatesPage() {
  const { tab: searchTab } = Route.useSearch();
  const navigate = useNavigate({ from: "/prompt-templates" });
  const { profile, updateProfile } = useWorkspace();
  const [activeTab, setActiveTab] = useState<WorkbenchTab>(searchTab ?? "templates");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [patternCat, setPatternCat] = useState<"All" | PatternCategory>("All");

  useEffect(() => {
    if (searchTab) setActiveTab(searchTab);
  }, [searchTab]);

  const selectTab = (next: WorkbenchTab) => {
    setActiveTab(next);
    void navigate({
      search: next === "templates" ? {} : { tab: next },
      replace: true,
      resetScroll: false,
    });
  };

  const copy = async (id: string, body: string) => {
    try {
      await navigator.clipboard.writeText(body);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // Clipboard blocked in sandboxed iframe
    }
  };

  const filteredTemplates = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return templates;
    return templates.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.useWhen.toLowerCase().includes(q) ||
        t.body.toLowerCase().includes(q),
    );
  }, [query]);

  const avgTemplateTokens = useMemo(() => {
    if (templates.length === 0) return 0;
    const total = templates.reduce((sum, t) => sum + estimateTokens(t.body), 0);
    return Math.round(total / templates.length);
  }, []);

  const adoptedSet = useMemo(() => new Set(profile.adoptedPatternIds), [profile.adoptedPatternIds]);

  const togglePattern = (id: string) => {
    const next = adoptedSet.has(id)
      ? profile.adoptedPatternIds.filter((item) => item !== id)
      : [...profile.adoptedPatternIds, id];
    updateProfile({ adoptedPatternIds: next });
  };

  const filteredPatterns = useMemo(() => {
    const q = query.trim().toLowerCase();
    return FIFTEEN_PATTERNS.filter((p) => {
      if (patternCat !== "All" && p.category !== patternCat) return false;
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
  }, [patternCat, query]);

  const allChecklistKeys = useMemo(
    () => checklists.flatMap((group) => group.items.map((_, index) => `${group.id}:${index}`)),
    [],
  );

  const checkedSet = useMemo(
    () => new Set(profile.checkedTemplateItems),
    [profile.checkedTemplateItems],
  );

  const checkedCount = useMemo(
    () => allChecklistKeys.filter((key) => checkedSet.has(key)).length,
    [allChecklistKeys, checkedSet],
  );

  const toggleChecklistItem = (key: string) => {
    const next = new Set(profile.checkedTemplateItems);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    updateProfile({ checkedTemplateItems: Array.from(next) });
  };

  const clearAllChecks = () => {
    updateProfile({ checkedTemplateItems: [] });
  };

  return (
    <section className="stack mx-auto max-w-5xl">
      <div className="page-heading">
        <p className="eyebrow">Unified knowledge workbench</p>
        <h1>Prompt, Pattern &amp; Template Workbench</h1>
        <p>
          Copy production prompt scaffolds, hand off straight to the Governance Prefix Linter or
          Caveman Lab, track adoption across 15 TokenOps patterns, and check off rollout controls —
          all persisted locally on this device.
        </p>
      </div>

      {/* Compact 2x2 Mobile / 4-col Desktop KPIs */}
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4 tabular-nums">
        <article className="rounded-xl border border-border bg-card p-3 sm:p-4">
          <span className="block text-[11px] font-medium text-muted-foreground sm:text-xs">
            Templates Ready
          </span>
          <strong className="mt-1 block font-mono text-lg font-semibold text-foreground sm:text-2xl">
            {templates.length}
          </strong>
        </article>
        <article className="rounded-xl border border-border bg-card p-3 sm:p-4">
          <span className="block text-[11px] font-medium text-muted-foreground sm:text-xs">
            Avg Prompt Size
          </span>
          <strong className="mt-1 block font-mono text-lg font-semibold text-money-text sm:text-2xl">
            ~{avgTemplateTokens} tok
          </strong>
        </article>
        <article className="rounded-xl border border-saving/40 bg-saving/10 p-3 sm:p-4">
          <span className="block text-[11px] font-medium text-saving sm:text-xs">
            Patterns Adopted
          </span>
          <strong className="mt-1 block font-mono text-lg font-semibold text-saving sm:text-2xl">
            {profile.adoptedPatternIds.length}/{FIFTEEN_PATTERNS.length}
          </strong>
        </article>
        <article className="rounded-xl border border-border bg-card p-3 sm:p-4">
          <span className="block text-[11px] font-medium text-muted-foreground sm:text-xs">
            Checklist Done
          </span>
          <strong className="mt-1 block font-mono text-lg font-semibold text-foreground sm:text-2xl">
            {checkedCount}/{allChecklistKeys.length}
          </strong>
        </article>
      </div>

      {/* Sticky Single-Row Sub-Navigation */}
      <div
        className="sticky top-[var(--to-header-h)] z-20 -mx-4 border-y border-border bg-background/95 px-4 py-2 backdrop-blur sm:mx-0 sm:rounded-xl sm:border sm:px-3"
        role="navigation"
        aria-label="Workbench sections"
      >
        <div className="flex items-center justify-between gap-2">
          <div
            className="flex flex-1 items-center gap-1 overflow-x-auto"
            role="tablist"
            aria-label="Prompt workbench tabs"
          >
            {WORKBENCH_TABS.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => selectTab(tab.id)}
                  className={`min-h-10 shrink-0 rounded-lg border px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                    isActive
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-transparent bg-transparent text-muted-foreground hover:bg-surface-1 hover:text-foreground"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
          <Link
            to="/library"
            className="hidden items-center gap-1 text-xs font-semibold text-money-text hover:underline whitespace-nowrap sm:inline-flex"
          >
            <Layers size={13} aria-hidden="true" />
            <span>Full Library</span>
          </Link>
        </div>
      </div>

      {activeTab !== "checklists" && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-full sm:max-w-sm">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                activeTab === "templates"
                  ? "Filter templates by title or use case..."
                  : "Filter 15 optimization patterns..."
              }
              aria-label="Filter workbench items"
              className="min-h-11 w-full rounded-lg border border-border bg-surface-1 pr-3 pl-9 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>
          {activeTab === "patterns" ? (
            <select
              aria-label="Filter patterns by category"
              value={patternCat}
              onChange={(e) => setPatternCat(e.target.value as "All" | PatternCategory)}
              className="min-h-11 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground"
            >
              {PATTERN_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          ) : (
            <p className="text-xs text-muted-foreground tabular-nums">
              {filteredTemplates.length} of {templates.length} templates
            </p>
          )}
        </div>
      )}

      {activeTab === "templates" && (
        <div className="space-y-4">
          {filteredTemplates.length === 0 ? (
            <div className="rounded-xl border border-border bg-card p-6 text-center text-sm text-muted-foreground">
              No templates match &ldquo;{query}&rdquo;.
            </div>
          ) : (
            filteredTemplates.map((t) => {
              const estTokens = estimateTokens(t.body);
              return (
                <article key={t.id} className="rounded-xl border border-border bg-card p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-semibold">{t.title}</h2>
                      <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                        ~{estTokens.toLocaleString()} tokens · {t.body.length.toLocaleString()}{" "}
                        chars
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button asChild variant="outline" size="sm" className="min-h-10 px-3 text-xs">
                        <Link to="/caveman" search={createPromptHandoffSearch(t.body)}>
                          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Compress</span>
                        </Link>
                      </Button>
                      <Button asChild variant="outline" size="sm" className="min-h-10 px-3 text-xs">
                        <Link
                          to="/governance"
                          search={{ tab: "linter", ...createPromptHandoffSearch(t.body) }}
                        >
                          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Lint Prefix</span>
                        </Link>
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => void copy(t.id, t.body)}
                        className="min-h-10 px-3 text-xs"
                      >
                        {copiedId === t.id ? (
                          <CheckCheck className="h-3.5 w-3.5 text-saving" aria-hidden="true" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        <span>{copiedId === t.id ? "Copied" : "Copy"}</span>
                      </Button>
                    </div>
                  </div>
                  <p className="mt-2 text-sm text-muted-foreground">
                    <span className="font-medium text-foreground">Use when:</span> {t.useWhen}
                  </p>
                  <pre
                    className="mt-3 overflow-x-auto rounded-lg border border-border bg-background p-4 text-sm leading-relaxed text-foreground"
                    tabIndex={0}
                  >
                    <code>{t.body}</code>
                  </pre>
                </article>
              );
            })
          )}
        </div>
      )}

      {activeTab === "patterns" && (
        <div className="grid gap-3 sm:grid-cols-2">
          {filteredPatterns.map((p) => {
            const adopted = adoptedSet.has(p.id);
            return (
              <article
                key={p.id}
                className={cn(
                  "flex flex-col justify-between gap-3 rounded-xl border p-4",
                  adopted ? "border-saving/50 bg-saving/5" : "border-border bg-card",
                )}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => togglePattern(p.id)}
                      className="flex min-h-10 items-start gap-2.5 text-left"
                    >
                      {adopted ? (
                        <CheckSquare
                          size={18}
                          className="mt-0.5 shrink-0 text-saving"
                          aria-hidden="true"
                        />
                      ) : (
                        <Square
                          size={18}
                          className="mt-0.5 shrink-0 text-muted-foreground"
                          aria-hidden="true"
                        />
                      )}
                      <span>
                        <strong className="block text-sm font-semibold text-foreground">
                          {p.title}
                        </strong>
                        <span className="text-[11px] text-muted-foreground">
                          {p.category} · {p.impact} impact · {p.effort} effort
                        </span>
                      </span>
                    </button>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{p.summary}</p>
                </div>
                <div className="flex items-center justify-between border-t border-border pt-2.5 text-xs">
                  <button
                    type="button"
                    onClick={() => void copy(p.id, `${p.title}\n\n${p.summary}`)}
                    className="inline-flex min-h-9 items-center gap-1 font-medium text-muted-foreground hover:text-foreground"
                  >
                    {copiedId === p.id ? (
                      <CheckCheck size={13} className="text-saving" aria-hidden="true" />
                    ) : (
                      <Copy size={13} aria-hidden="true" />
                    )}
                    <span>{copiedId === p.id ? "Copied" : "Copy brief"}</span>
                  </button>
                  <Link
                    to="/patterns"
                    className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
                  >
                    <span>Full Matrix</span>
                    <ArrowRight size={12} aria-hidden="true" />
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {activeTab === "checklists" && (
        <section aria-labelledby="checklists-heading">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 id="checklists-heading" className="text-2xl font-semibold">
                Operational Checklists
              </h2>
              <p className="mt-1 text-sm text-muted-foreground tabular-nums">
                {checkedCount} of {allChecklistKeys.length} checks completed · Stored in browser
                Workspace
              </p>
            </div>
            {checkedCount > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={clearAllChecks}
                className="min-h-10 text-xs"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Clear all checks
              </Button>
            )}
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {checklists.map((c) => {
              const doneInGroup = c.items.filter((_, i) => checkedSet.has(`${c.id}:${i}`)).length;
              return (
                <div key={c.id} className="rounded-xl border border-border bg-card p-5">
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="font-semibold">{c.title}</h3>
                    <span
                      className={cn(
                        "text-xs font-medium tabular-nums",
                        doneInGroup === c.items.length ? "text-saving" : "text-muted-foreground",
                      )}
                    >
                      {doneInGroup}/{c.items.length}
                    </span>
                  </div>
                  <ul className="mt-3 space-y-2.5 text-sm">
                    {c.items.map((it, i) => {
                      const key = `${c.id}:${i}`;
                      const checked = checkedSet.has(key);
                      return (
                        <li key={key}>
                          <label className="flex min-h-9 cursor-pointer items-start gap-2.5 text-left">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleChecklistItem(key)}
                              className="mt-1 h-4 w-4 shrink-0 rounded border-border accent-primary"
                            />
                            <span className={cn(checked && "text-muted-foreground line-through")}>
                              {it}
                            </span>
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </section>
  );
}
