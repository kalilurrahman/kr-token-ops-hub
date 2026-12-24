import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Fragment, useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Check,
  Clock,
  Download,
  ExternalLink,
  Library as LibraryIcon,
  Search,
  StickyNote,
  Wrench,
} from "lucide-react";
import {
  highlightParts,
  markdownToPlainText,
  searchLibrary,
  searchTerms,
} from "@/lib/library-search";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { toolGuides } from "@/data/tokenopsContent";
import content from "@/tokenops/content.json";
import type { TokenOpsContent } from "@/tokenops/data";
import { downloadLibraryFile, libraryCategoryMeta } from "@/tokenops/data";

const data = content as TokenOpsContent;

export const Route = createFileRoute("/library")({
  // The search words live in the URL (?q=) so a search can be shared, bookmarked or reloaded.
  // `q` is always returned (undefined when empty) so a raw value can't bypass this check.
  validateSearch: (search: Record<string, unknown>): { q?: string } => {
    const raw = search["q"];
    const q = typeof raw === "number" ? String(raw) : raw;
    return { q: typeof q === "string" && q.trim() ? q.slice(0, 200) : undefined };
  },
  component: LibraryPage,
  head: () => ({
    meta: [
      { title: "Library — TokenOps Atlas" },
      {
        name: "description",
        content: `${data.library.length} guides, playbooks, checklists, references, and operating templates for running TokenOps in production.`,
      },
      { property: "og:title", content: "TokenOps Library" },
      {
        property: "og:description",
        content:
          "Guides, playbooks, checklists, references, and operating templates for running TokenOps.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

const CATEGORIES = [
  "All",
  "Models",
  "Techniques",
  "Trends",
  "Advanced",
  "Checklist",
  "Guide",
  "Playbook",
  "Reference",
  "Operating",
] as const;

type ReferenceScope = "library" | "all" | "tools" | "sources";

function estimateReadMinutes(category: string, desc: string, plainText?: string): number {
  if (plainText) {
    const words = plainText.trim().split(/\s+/).filter(Boolean).length;
    return Math.max(2, Math.round(words / 220));
  }
  const baseByCat: Record<string, number> = {
    Playbook: 10,
    Guide: 9,
    Operating: 8,
    Advanced: 9,
    Techniques: 7,
    Trends: 6,
    Models: 6,
    Reference: 5,
    Checklist: 4,
  };
  const bonus = desc.length > 140 ? 2 : desc.length > 80 ? 1 : 0;
  return (baseByCat[category] ?? 6) + bonus;
}

function extractUrl(source: string): string | null {
  const match = source.match(/https?:\/\/[^\s)]+/);
  return match ? match[0].replace(/[.,;]+$/, "") : null;
}

type LibraryText = Record<string, string>;
let libraryText: Promise<LibraryText> | null = null;

/** The documents' plain text, loaded on first search (it is ~230 KB gzipped, shared with /read). */
function loadLibraryText(): Promise<LibraryText> {
  libraryText ??= import("@/tokenops/documents.json")
    .then(({ default: documents }) =>
      Object.fromEntries(
        Object.entries((documents as { library: Record<string, string> }).library).map(
          ([file, markdown]) => [file, markdownToPlainText(markdown)],
        ),
      ),
    )
    .catch((error: unknown) => {
      libraryText = null; // let the next search try again
      throw error;
    });
  return libraryText;
}

function Highlighted({ text, terms }: { text: string; terms: string[] }) {
  return highlightParts(text, terms).map((part, index) =>
    part.match ? (
      <mark key={index}>{part.text}</mark>
    ) : (
      <Fragment key={index}>{part.text}</Fragment>
    ),
  );
}

function LibraryPage() {
  const { q } = Route.useSearch();
  const navigate = useNavigate({ from: "/library" });
  const { profile } = useWorkspace();
  const [scope, setScope] = useState<ReferenceScope>("library");
  const [filter, setFilter] = useState<(typeof CATEGORIES)[number]>("All");
  const [hideRead, setHideRead] = useState(false);
  const [query, setQuery] = useState(q ?? "");
  const [text, setText] = useState<LibraryText | null>(null);
  const terms = useMemo(() => searchTerms(query), [query]);
  const searching = terms.length > 0;

  const readSet = useMemo(() => new Set(profile.readBriefingFiles), [profile.readBriefingFiles]);
  const readCount = useMemo(
    () => data.library.filter((i) => readSet.has(i.file)).length,
    [readSet],
  );

  // Load the full text once someone searches; focusing the box starts the download early.
  useEffect(() => {
    if (!searching || text) return;
    let current = true;
    loadLibraryText().then(
      (loaded) => current && setText(loaded),
      () => {},
    );
    return () => {
      current = false;
    };
  }, [searching, text]);
  useEffect(() => {
    void navigate({
      search: { q: query.trim() ? query : undefined },
      replace: true,
      resetScroll: false,
    });
  }, [navigate, query]);

  const inCategory = useMemo(() => {
    const base =
      filter === "All" ? data.library : data.library.filter((i) => i.category === filter);
    return hideRead ? base.filter((i) => !readSet.has(i.file)) : base;
  }, [filter, hideRead, readSet]);

  const hits = useMemo(
    () => searchLibrary(inCategory, query, text ?? undefined),
    [inCategory, query, text],
  );
  const toolGuideHits = useMemo(() => {
    const qLower = query.trim().toLowerCase();
    if (!qLower) return toolGuides;
    return toolGuides.filter(
      (g) =>
        g.name.toLowerCase().includes(qLower) ||
        g.tagline.toLowerCase().includes(qLower) ||
        g.bestFor.toLowerCase().includes(qLower) ||
        g.keyLevers.some(
          (l) => l.title.toLowerCase().includes(qLower) || l.detail.toLowerCase().includes(qLower),
        ),
    );
  }, [query]);
  const sourceHits = useMemo(() => {
    const qLower = query.trim().toLowerCase();
    if (!qLower) return data.sources;
    return data.sources.filter((s) => s.toLowerCase().includes(qLower));
  }, [query]);

  const readPct = data.library.length > 0 ? Math.round((readCount / data.library.length) * 100) : 0;

  const status = !searching
    ? ""
    : scope === "tools"
      ? `${toolGuideHits.length} of ${toolGuides.length} tool guides match.`
      : scope === "sources"
        ? `${sourceHits.length} of ${data.sources.length} sources match.`
        : scope === "all"
          ? `${hits.length} library docs, ${toolGuideHits.length} tool guides, and ${sourceHits.length} sources match.`
          : hits.length === 0
            ? `No documents match “${query.trim()}”${filter === "All" ? "" : " in this category"}.`
            : `${hits.length} of ${inCategory.length} documents match${text ? "" : " by title or description (searching the full text…)"}.`;

  return (
    <section className="stack">
      <div className="page-heading">
        <p className="eyebrow">Content library &amp; reference finder</p>
        <h1>The full TokenOps reference library</h1>
        <p>
          Search across {data.library.length} long-form guides, {toolGuides.length} tool playbooks,
          and {data.sources.length} cited primary sources from one place.
        </p>
        <div className="mt-4 grid grid-cols-2 gap-2.5 lg:grid-cols-4 tabular-nums">
          <div className="rounded-lg border border-border bg-card p-3">
            <div className="text-[11px] font-medium text-muted-foreground">Library Docs</div>
            <div className="mt-0.5 font-mono text-lg font-bold text-foreground">
              {data.library.length}
            </div>
          </div>
          <div className="rounded-lg border border-border bg-card p-3">
            <div className="text-[11px] font-medium text-muted-foreground">Tool Guides</div>
            <div className="mt-0.5 font-mono text-lg font-bold text-foreground">
              {toolGuides.length}
            </div>
          </div>
          <div className="rounded-lg border border-border bg-card p-3">
            <div className="text-[11px] font-medium text-muted-foreground">Primary Sources</div>
            <div className="mt-0.5 font-mono text-lg font-bold text-foreground">
              {data.sources.length}
            </div>
          </div>
          <div className="rounded-lg border border-border bg-card p-3">
            <div className="text-[11px] font-medium text-muted-foreground">Read Progress</div>
            <div className="mt-0.5 font-mono text-lg font-bold text-saving">
              {readPct}% ({readCount}/{data.library.length})
            </div>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 text-xs">
        <div className="text-muted-foreground">
          <strong className="text-foreground">Need copy-and-lint scaffolds?</strong> Open the
          unified Prompt, Pattern &amp; Template Workbench with one-click Governance Prefix Linter
          handoffs.
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/prompt-templates"
            className="inline-flex min-h-10 items-center rounded-lg bg-primary px-3 font-semibold text-primary-foreground whitespace-nowrap"
          >
            Open Workbench
          </Link>
          <Link
            to="/prompt-templates"
            search={{ tab: "patterns" }}
            className="secondary-action min-h-10 whitespace-nowrap !py-1.5 !px-3 text-xs"
          >
            15 Patterns
          </Link>
        </div>
      </div>

      <form className="library-search" role="search" onSubmit={(e) => e.preventDefault()}>
        <div className="library-search-field">
          <Search size={18} aria-hidden="true" />
          <input
            type="search"
            aria-label="Search the library"
            placeholder={`Search ${data.library.length} documents (e.g. prompt caching, budget alerts)…`}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onFocus={() => void loadLibraryText().catch(() => {})}
            autoComplete="off"
            spellCheck={false}
          />
        </div>
        <p className="library-search-status" role="status">
          {status}
        </p>
      </form>

      <div
        className="flex flex-wrap items-center gap-2 no-print"
        role="tablist"
        aria-label="Reference source scope"
      >
        {(
          [
            { id: "library", label: `Library (${hits.length})` },
            {
              id: "all",
              label: `All References (${hits.length + toolGuideHits.length + sourceHits.length})`,
            },
            { id: "tools", label: `Tool Guides (${toolGuideHits.length})` },
            { id: "sources", label: `Sources (${sourceHits.length})` },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={scope === item.id}
            onClick={() => setScope(item.id)}
            className={`filter-tab min-h-9 whitespace-nowrap ${scope === item.id ? "active" : ""}`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Single-row sticky mobile category filter (Library & All modes) */}
      {(scope === "library" || scope === "all") && (
        <>
          <div className="sticky top-[var(--header-h,56px)] z-20 -mx-1 flex items-center gap-2 border-b border-border bg-background/95 px-1 py-2 backdrop-blur md:hidden no-print">
            <select
              aria-label="Filter library by category"
              value={filter}
              onChange={(e) => setFilter(e.target.value as (typeof CATEGORIES)[number])}
              className="min-h-10 min-w-0 flex-1 rounded-lg border border-border bg-card px-2.5 text-xs font-medium text-foreground"
            >
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat === "All" ? "All categories" : (libraryCategoryMeta[cat]?.label ?? cat)}
                </option>
              ))}
            </select>
            <label className="flex min-h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 text-xs font-medium text-muted-foreground whitespace-nowrap">
              <input
                type="checkbox"
                checked={hideRead}
                onChange={(e) => setHideRead(e.target.checked)}
                className="h-4 w-4 accent-primary"
              />
              Unread
            </label>
          </div>

          <div className="hidden flex-wrap items-center justify-between gap-3 md:flex no-print">
            <div className="filter-tabs">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  className={`filter-tab whitespace-nowrap ${filter === cat ? "active" : ""}`}
                  onClick={() => setFilter(cat)}
                >
                  {cat === "All" ? "All" : (libraryCategoryMeta[cat]?.label ?? cat)}
                </button>
              ))}
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-muted-foreground whitespace-nowrap">
              <input
                type="checkbox"
                checked={hideRead}
                onChange={(e) => setHideRead(e.target.checked)}
                className="h-4 w-4 accent-primary"
              />
              Hide read
            </label>
          </div>

          {filter !== "All" && libraryCategoryMeta[filter] && (
            <p className="hero-copy -mt-2 text-[var(--muted)]">
              {libraryCategoryMeta[filter].tagline}
            </p>
          )}

          <div className="section-grid two library-results">
            {hits.map(({ doc: item, snippet }) => {
              const isRead = readSet.has(item.file);
              const hasNote = Boolean(profile.readerNotes[item.file]?.trim());
              const readMins = estimateReadMinutes(item.category, item.desc, text?.[item.file]);
              return (
                <article className="resource-card print-keep" key={item.file}>
                  <div className="resource-card-header">
                    <div className="resource-card-icon">
                      <LibraryIcon size={22} />
                    </div>
                    <div>
                      <h2>
                        <Highlighted text={item.title} terms={terms} />
                      </h2>
                      <p>
                        <Highlighted text={item.desc} terms={terms} />
                      </p>
                      {snippet && (
                        <p className="library-snippet">
                          <Highlighted text={snippet} terms={terms} />
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="resource-card-footer">
                    <p className="m-0 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground tabular-nums">
                      <span className="font-semibold text-foreground">{item.format}</span>
                      <span aria-hidden="true">·</span>
                      <span>{item.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock size={12} aria-hidden="true" /> ~{readMins} min
                      </span>
                      {isRead ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 font-medium text-saving">
                            <Check size={12} aria-hidden="true" /> Read
                          </span>
                        </>
                      ) : (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>Unread</span>
                        </>
                      )}
                      {hasNote && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 font-medium text-money-text">
                            <StickyNote size={12} aria-hidden="true" /> Note
                          </span>
                        </>
                      )}
                    </p>
                    <div className="flex gap-2 no-print">
                      <Link className="download-btn" to="/read/$" params={{ _splat: item.file }}>
                        <BookOpen size={15} /> Read
                      </Link>
                      <button
                        type="button"
                        className="download-btn"
                        onClick={() => downloadLibraryFile(item.file)}
                      >
                        <Download size={15} /> Download
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}

      {(scope === "tools" || scope === "all") && (
        <section aria-label="Tool guides matches" className="grid gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="m-0 flex items-center gap-2 text-lg font-semibold text-foreground">
              <Wrench size={16} className="text-primary" aria-hidden="true" />
              <span>Tool Guides ({toolGuideHits.length})</span>
            </h2>
            <Link
              to="/tool-guides"
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
            >
              <span>Open Tool Guides</span>
              <ArrowRight size={13} aria-hidden="true" />
            </Link>
          </div>
          {toolGuideHits.length === 0 ? (
            <p className="m-0 text-sm text-muted-foreground">No matching tool guides.</p>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {toolGuideHits.map((g) => (
                <article
                  key={g.id}
                  className="rounded-xl border border-border bg-card p-4 print-keep"
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="m-0 text-base font-semibold text-foreground">{g.name}</h3>
                    <span className="text-xs text-muted-foreground">{g.unit}</span>
                  </div>
                  <p className="mt-1 m-0 text-xs text-saving">{g.tagline}</p>
                  <p className="mt-1.5 m-0 text-xs text-muted-foreground">{g.bestFor}</p>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {(scope === "sources" || scope === "all") && (
        <section aria-label="Primary sources matches" className="grid gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="m-0 text-lg font-semibold text-foreground">
              Cited Sources ({sourceHits.length})
            </h2>
            <Link
              to="/sources"
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
            >
              <span>Open Full Sources</span>
              <ArrowRight size={13} aria-hidden="true" />
            </Link>
          </div>
          {sourceHits.length === 0 ? (
            <p className="m-0 text-sm text-muted-foreground">No matching primary sources.</p>
          ) : (
            <ol className="m-0 divide-y divide-border rounded-xl border border-border bg-card p-0 list-none">
              {sourceHits.slice(0, scope === "all" ? 12 : sourceHits.length).map((src, idx) => {
                const url = extractUrl(src);
                return (
                  <li
                    key={src}
                    className="flex flex-wrap items-start justify-between gap-3 px-4 py-3 text-xs"
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-2.5">
                      <span className="font-mono text-muted-foreground tabular-nums">
                        {String(idx + 1).padStart(2, "0")}
                      </span>
                      <span className="min-w-0 break-words text-foreground">{src}</span>
                    </div>
                    {url && (
                      <a
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex shrink-0 items-center gap-1 font-medium text-primary hover:underline no-print"
                      >
                        <span>Open</span>
                        <ExternalLink size={12} aria-hidden="true" />
                      </a>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      )}
    </section>
  );
}
