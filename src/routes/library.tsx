import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Fragment, useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  Check,
  Download,
  Library as LibraryIcon,
  Search,
  StickyNote,
} from "lucide-react";
import {
  highlightParts,
  markdownToPlainText,
  searchLibrary,
  searchTerms,
} from "@/lib/library-search";
import { useWorkspace } from "@/components/WorkspaceProvider";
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
  const status = !searching
    ? ""
    : hits.length === 0
      ? `No documents match “${query.trim()}”${filter === "All" ? "" : " in this category"}.`
      : `${hits.length} of ${inCategory.length} documents match${text ? "" : " by title or description (searching the full text…)"}.`;

  return (
    <section className="stack">
      <div className="page-heading">
        <p className="eyebrow">Content library</p>
        <h1>The full TokenOps reference library</h1>
        <p>
          {data.library.length} long-form artifacts — every guide, playbook, checklist, reference,
          and operating template from the TokenOps content pack. Read in the browser or download the
          source markdown.
        </p>
        <p className="mt-2 text-xs text-muted-foreground tabular-nums">
          Local reading progress: {readCount} / {data.library.length} read
        </p>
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

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="filter-tabs">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              className={`filter-tab ${filter === cat ? "active" : ""}`}
              onClick={() => setFilter(cat)}
            >
              {cat === "All" ? "All" : (libraryCategoryMeta[cat]?.label ?? cat)}
            </button>
          ))}
        </div>
        <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-muted-foreground">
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
        <p className="hero-copy -mt-2 text-[var(--muted)]">{libraryCategoryMeta[filter].tagline}</p>
      )}

      <div className="section-grid two library-results">
        {hits.map(({ doc: item, snippet }) => {
          const isRead = readSet.has(item.file);
          const hasNote = Boolean(profile.readerNotes[item.file]?.trim());
          return (
            <article className="resource-card" key={item.file}>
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
                <p className="m-0 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                  <span className="font-semibold text-foreground">{item.format}</span>
                  <span aria-hidden="true">·</span>
                  <span>{item.category}</span>
                  {isRead && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 font-medium text-saving">
                        <Check size={12} aria-hidden="true" /> Read
                      </span>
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
                <div className="flex gap-2">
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
    </section>
  );
}
