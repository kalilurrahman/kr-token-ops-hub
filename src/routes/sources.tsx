import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { ExternalLink, Search } from "lucide-react";
import content from "@/tokenops/content.json";
import type { TokenOpsContent } from "@/tokenops/data";

const data = content as TokenOpsContent;

export const Route = createFileRoute("/sources")({
  component: SourcesPage,
  head: () => ({
    meta: [
      { title: "Sources — TokenOps Atlas" },
      {
        name: "description",
        content: "Reference material used by the TokenOps guide and implementation spec.",
      },
      { property: "og:title", content: "Sources — TokenOps Atlas" },
      {
        property: "og:description",
        content: "Reference material used by the TokenOps guide and implementation spec.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function extractUrl(source: string): string | null {
  const match = source.match(/https?:\/\/[^\s)]+/);
  return match ? match[0].replace(/[.,;]+$/, "") : null;
}

function SourcesPage() {
  const [query, setQuery] = useState("");
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return data.sources;
    return data.sources.filter((s) => s.toLowerCase().includes(q));
  }, [query]);

  return (
    <section className="stack">
      <div className="page-heading">
        <p className="eyebrow">Citations &amp; references</p>
        <h1>Sources</h1>
        <p>
          Primary documentation, pricing pages, standards, and research used by the TokenOps guide
          and implementation spec.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
        <div className="relative w-full sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter sources..."
            aria-label="Filter reference sources"
            className="h-9 w-full rounded-lg border border-border bg-surface-1 pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
        <p className="m-0 text-xs text-muted-foreground tabular-nums">
          {filtered.length} of {data.sources.length} sources
        </p>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-border bg-card p-6 text-center text-sm text-muted-foreground">
          No sources match &ldquo;{query}&rdquo;.
        </div>
      ) : (
        <ol className="divide-y divide-border rounded-xl border border-border bg-card">
          {filtered.map((source, index) => {
            const url = extractUrl(source);
            return (
              <li
                key={source}
                className="flex flex-wrap items-start justify-between gap-3 px-4 py-3.5 text-sm"
              >
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <span className="mt-0.5 w-6 shrink-0 font-mono text-xs tabular-nums text-muted-foreground">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <span className="min-w-0 break-words text-foreground">{source}</span>
                </div>
                {url && (
                  <a
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-primary underline-offset-4 hover:underline"
                  >
                    Open <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
