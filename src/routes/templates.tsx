import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import content from "@/tokenops/content.json";
import type { TokenOpsContent } from "@/tokenops/data";
import { ResourceCard } from "@/components/ResourceCard";

const data = content as TokenOpsContent;

export const Route = createFileRoute("/templates")({
  component: TemplatesPage,
  head: () => ({
    meta: [
      { title: "Templates — TokenOps Atlas" },
      {
        name: "description",
        content: "Starter operating artifacts for making TokenOps repeatable.",
      },
      { property: "og:title", content: "Templates — TokenOps Atlas" },
      {
        property: "og:description",
        content: "Starter operating artifacts for making TokenOps repeatable.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

const categories = ["All", "Engineering", "Finance", "Governance"] as const;

function TemplatesPage() {
  const [filter, setFilter] = useState<(typeof categories)[number]>("All");
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.templates.filter((t) => {
      if (filter !== "All" && t.category !== filter) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.desc.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q)
      );
    });
  }, [filter, query]);

  return (
    <section className="stack">
      <div className="page-heading">
        <p className="eyebrow">Operating artifacts</p>
        <h1>Templates</h1>
        <p>
          Starter operating artifacts for making TokenOps repeatable. Each template is ready to
          download and customize for engineering, finance, and governance workflows.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="filter-tabs" role="tablist" aria-label="Filter template category">
          {categories.map((cat) => {
            const count =
              cat === "All"
                ? data.templates.length
                : data.templates.filter((t) => t.category === cat).length;
            return (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={filter === cat}
                className={`filter-tab whitespace-nowrap tabular-nums ${filter === cat ? "active" : ""}`}
                onClick={() => setFilter(cat)}
              >
                {cat} ({count})
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter templates..."
            aria-label="Filter downloadable templates"
            className="h-9 w-full rounded-lg border border-border bg-surface-1 pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
      </div>

      <p className="m-0 text-xs text-muted-foreground tabular-nums">
        Showing {filtered.length} of {data.templates.length} downloadable templates
      </p>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-border bg-card p-6 text-center text-sm text-muted-foreground">
          No templates match &ldquo;{query}&rdquo;.
        </div>
      ) : (
        <div className="section-grid two">
          {filtered.map((template) => (
            <ResourceCard key={template.title} item={template} />
          ))}
        </div>
      )}
    </section>
  );
}
