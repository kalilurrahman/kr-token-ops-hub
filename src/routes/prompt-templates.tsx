import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Copy, CheckCheck, RotateCcw, Search, Sparkles, ShieldCheck } from "lucide-react";
import { templates, checklists } from "../data/tokenopsContent";
import { estimateTokens } from "@/lib/caveman-compressor";
import { createPromptHandoffSearch } from "@/lib/prompt-handoff";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/prompt-templates")({
  component: TemplatesPage,
  head: () => ({
    meta: [
      { title: "Prompt Templates and Checklists — TokenOps Atlas" },
      {
        name: "description",
        content:
          "Copy practical prompt templates and interactive operational checklists for caching, routing, output control, compaction, and project memory.",
      },
      { property: "og:title", content: "Prompt Templates and Checklists — TokenOps Atlas" },
      {
        property: "og:description",
        content: "Reusable scaffolds for efficient prompts and production-ready TokenOps controls.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function TemplatesPage() {
  const { profile, updateProfile } = useWorkspace();
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  const copy = async (id: string, body: string) => {
    await navigator.clipboard.writeText(body);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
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
    if (next.has(key)) {
      next.delete(key);
    } else {
      next.add(key);
    }
    updateProfile({ checkedTemplateItems: Array.from(next) });
  };

  const clearAllChecks = () => {
    updateProfile({ checkedTemplateItems: [] });
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-12">
      <p className="eyebrow mb-1.5">Templates & Checklists</p>
      <h1 className="text-4xl font-bold tracking-tight">Prompt Templates & Checklists</h1>
      <p className="mt-3 max-w-3xl text-lg text-muted-foreground">
        Copy-paste scaffolds with estimated token footprints and direct handoffs to the Caveman Lab
        and Prompt Prefix Linter. Checklist progress saves locally on this device and exports in
        your Workspace JSON backup.
      </p>

      <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
        <div className="relative w-full sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter templates..."
            aria-label="Filter prompt templates"
            className="h-9 w-full rounded-lg border border-border bg-surface-1 pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
        <p className="text-xs text-muted-foreground tabular-nums">
          {filteredTemplates.length} of {templates.length} templates · {checkedCount} /{" "}
          {allChecklistKeys.length} checklist items done
        </p>
      </div>

      <div className="mt-6 space-y-5">
        {filteredTemplates.length === 0 ? (
          <div className="rounded-xl border border-border bg-card p-6 text-center text-sm text-muted-foreground">
            No templates match &ldquo;{query}&rdquo;.
          </div>
        ) : (
          filteredTemplates.map((t) => {
            const estTokens = estimateTokens(t.body);
            return (
              <article key={t.id} className="rounded-xl border border-border bg-card p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-semibold">{t.title}</h2>
                    <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                      ~{estTokens.toLocaleString()} tokens · {t.body.length.toLocaleString()} chars
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button asChild variant="outline" size="sm" className="h-7 px-2.5 text-xs">
                      <Link to="/caveman" search={createPromptHandoffSearch(t.body)}>
                        <Sparkles className="h-3.5 w-3.5" />
                        Compress in Lab
                      </Link>
                    </Button>
                    <Button asChild variant="outline" size="sm" className="h-7 px-2.5 text-xs">
                      <Link
                        to="/governance"
                        search={{ tab: "linter", ...createPromptHandoffSearch(t.body) }}
                      >
                        <ShieldCheck className="h-3.5 w-3.5" />
                        Lint Prefix
                      </Link>
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => copy(t.id, t.body)}
                      className="h-7 px-2.5 text-xs"
                    >
                      {copiedId === t.id ? (
                        <CheckCheck className="h-3.5 w-3.5 text-saving" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      {copiedId === t.id ? "Copied" : "Copy"}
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

      <section className="mt-12" aria-labelledby="checklists-heading">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="eyebrow mb-1">Local-First Tracker</p>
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
              className="h-8 text-xs"
            >
              <RotateCcw className="h-3.5 w-3.5" />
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
                        <label className="flex cursor-pointer items-start gap-2.5 text-left">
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
    </div>
  );
}
