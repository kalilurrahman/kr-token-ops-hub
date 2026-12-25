import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Check, Copy, Download, ExternalLink, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  categorizeSources,
  formatSourcesBibtex,
  formatSourcesMarkdown,
  type SourceCategory,
} from "@/lib/source-citations";
import content from "@/tokenops/content.json";
import type { TokenOpsContent } from "@/tokenops/data";

const data = content as TokenOpsContent;

const SOURCE_CATEGORIES: readonly ("All" | SourceCategory)[] = [
  "All",
  "Vendor Docs & Pricing",
  "Standards & FinOps",
  "Tooling & Telemetry",
  "Research & Benchmarks",
];

export const Route = createFileRoute("/sources")({
  component: SourcesPage,
  head: () => ({
    meta: [
      { title: "Sources & Citations — TokenOps Atlas" },
      {
        name: "description",
        content:
          "Categorized primary documentation, pricing pages, FinOps standards, and research citations with BibTeX and Markdown export.",
      },
      { property: "og:title", content: "Sources & Citations — TokenOps Atlas" },
      {
        property: "og:description",
        content:
          "Categorized primary documentation, pricing pages, FinOps standards, and research citations with BibTeX and Markdown export.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function SourcesPage() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<"All" | SourceCategory>("All");
  const [copiedBib, setCopiedBib] = useState(false);

  const categorized = useMemo(() => categorizeSources(data.sources), []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return categorized.filter((item) => {
      if (category !== "All" && item.category !== category) return false;
      if (!q) return true;
      return item.raw.toLowerCase().includes(q) || item.category.toLowerCase().includes(q);
    });
  }, [categorized, category, query]);

  const linkedCount = useMemo(
    () => categorized.filter((s) => Boolean(s.url)).length,
    [categorized],
  );
  const vendorCount = useMemo(
    () => categorized.filter((s) => s.category === "Vendor Docs & Pricing").length,
    [categorized],
  );
  const standardsCount = useMemo(
    () =>
      categorized.filter(
        (s) => s.category === "Standards & FinOps" || s.category === "Tooling & Telemetry",
      ).length,
    [categorized],
  );

  const copyBibtex = async () => {
    try {
      await navigator.clipboard.writeText(formatSourcesBibtex(filtered));
      setCopiedBib(true);
      window.setTimeout(() => setCopiedBib(false), 1600);
    } catch {
      setCopiedBib(false);
    }
  };

  const downloadFile = (filename: string, body: string, mime: string) => {
    const blob = new Blob([body], { type: mime });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="stack">
      <div className="page-heading">
        <p className="eyebrow">Citations &amp; references</p>
        <h1>Sources</h1>
        <p>
          Categorized primary documentation, pricing schedules, FinOps standards, and research used
          across TokenOps Atlas — exportable as BibTeX or Markdown.
        </p>

        <div className="mt-4 grid grid-cols-2 gap-2.5 lg:grid-cols-4 tabular-nums">
          <div className="rounded-lg border border-border bg-card p-3">
            <div className="text-[11px] font-medium text-muted-foreground">Total Sources</div>
            <div className="mt-0.5 font-mono text-lg font-bold text-foreground">
              {categorized.length}
            </div>
          </div>
          <div className="rounded-lg border border-border bg-card p-3">
            <div className="text-[11px] font-medium text-muted-foreground">Direct Links</div>
            <div className="mt-0.5 font-mono text-lg font-bold text-saving">{linkedCount}</div>
          </div>
          <div className="rounded-lg border border-border bg-card p-3">
            <div className="text-[11px] font-medium text-muted-foreground">
              Vendor &amp; Pricing
            </div>
            <div className="mt-0.5 font-mono text-lg font-bold text-foreground">{vendorCount}</div>
          </div>
          <div className="rounded-lg border border-border bg-card p-3">
            <div className="text-[11px] font-medium text-muted-foreground">
              Standards &amp; Tooling
            </div>
            <div className="mt-0.5 font-mono text-lg font-bold text-money-text">
              {standardsCount}
            </div>
          </div>
        </div>
      </div>

      {/* Single-row sticky mobile category filter */}
      <div className="sticky top-[var(--header-h,56px)] z-20 -mx-1 border-b border-border bg-background/95 px-1 py-2 backdrop-blur md:hidden no-print">
        <label className="flex items-center gap-2 text-xs">
          <span className="shrink-0 font-semibold text-muted-foreground">Topic</span>
          <select
            aria-label="Filter sources by category"
            value={category}
            onChange={(e) => setCategory(e.target.value as "All" | SourceCategory)}
            className="min-h-10 w-full rounded-lg border border-border bg-card px-3 text-sm font-medium text-foreground"
          >
            {SOURCE_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="grid gap-3 border-b border-border pb-4 no-print">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-full sm:max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter sources..."
              aria-label="Filter reference sources"
              className="min-h-10 w-full rounded-lg border border-border bg-surface-1 pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-10 whitespace-nowrap"
              onClick={() => void copyBibtex()}
            >
              {copiedBib ? (
                <Check className="h-3.5 w-3.5 text-saving" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{copiedBib ? "Copied BibTeX" : "Copy BibTeX"}</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-10 whitespace-nowrap"
              onClick={() =>
                downloadFile(
                  "tokenops-sources.bib",
                  formatSourcesBibtex(filtered),
                  "application/x-bibtex;charset=utf-8;",
                )
              }
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Export .bib</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-10 whitespace-nowrap"
              onClick={() =>
                downloadFile(
                  "tokenops-sources.md",
                  formatSourcesMarkdown(filtered),
                  "text/markdown;charset=utf-8;",
                )
              }
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Export .md</span>
            </Button>
          </div>
        </div>

        <div className="hidden flex-wrap items-center justify-between gap-2 md:flex">
          <div className="filter-tabs" role="tablist" aria-label="Source category filter">
            {SOURCE_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={category === cat}
                onClick={() => setCategory(cat)}
                className={`filter-tab whitespace-nowrap ${category === cat ? "active" : ""}`}
              >
                {cat}
              </button>
            ))}
          </div>
          <p className="m-0 text-xs text-muted-foreground tabular-nums">
            Showing {filtered.length} of {categorized.length} sources
          </p>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-border bg-card p-6 text-center text-sm text-muted-foreground">
          No sources match &ldquo;{query}&rdquo;.
        </div>
      ) : (
        <ol className="divide-y divide-border rounded-xl border border-border bg-card">
          {filtered.map((source) => (
            <li
              key={source.id}
              className="flex flex-wrap items-start justify-between gap-3 px-4 py-3.5 text-sm print-keep"
            >
              <div className="flex min-w-0 flex-1 items-start gap-3">
                <span className="mt-0.5 w-6 shrink-0 font-mono text-xs tabular-nums text-muted-foreground">
                  {String(source.index).padStart(2, "0")}
                </span>
                <div className="min-w-0 flex-1">
                  <span className="block break-words text-foreground">{source.title}</span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">
                    {source.category}
                  </span>
                </div>
              </div>
              {source.url && (
                <a
                  href={source.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-9 shrink-0 items-center gap-1 text-xs font-medium text-primary underline-offset-4 hover:underline no-print"
                >
                  Open <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
