import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Printer,
  StickyNote,
  Trash2,
} from "lucide-react";
import { renderMarkdown, slugify } from "@/lib/markdown";
import { resolveReaderLink } from "@/lib/reader-links";
import { readerEntries, resolveReaderPath } from "@/lib/reader-catalog";
import { LastReviewed } from "@/components/LastReviewed";
import { WorkloadAdviser } from "@/components/adviser/WorkloadAdviser";
import { ReaderBookmark } from "@/components/ReaderBookmark";
import { useWorkspace } from "@/components/WorkspaceProvider";
import documents from "@/tokenops/documents.json";
import { downloadLibraryFile, downloadTemplate } from "@/tokenops/data";
import { cn } from "@/lib/utils";

const documentStore = documents as {
  library: Record<string, string>;
  templates: Record<string, string>;
};

interface TocItem {
  level: 2 | 3;
  text: string;
  id: string;
}

function extractToc(markdown: string): TocItem[] {
  const items: TocItem[] = [];
  const seen = new Map<string, number>();
  let inCode = false;
  for (const line of markdown.split(/\r?\n/)) {
    if (line.trim().startsWith("```")) {
      inCode = !inCode;
      continue;
    }
    if (inCode) continue;
    const match = line.match(/^(#{2,3})\s+(.+?)\s*#*\s*$/);
    if (!match) continue;
    const level = match[1].length as 2 | 3;
    const text = match[2].replace(/[`*_]/g, "").trim();
    const base = slugify(text);
    if (!text || !base) continue;
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    const id = count ? `${base}-${count}` : base;
    items.push({ level, text, id });
  }
  return items;
}

export const Route = createFileRoute("/read/$")({
  component: ReaderPage,
  head: ({ params }) => {
    const path = (params as { _splat?: string })._splat ?? "";
    const resolved = resolveReaderPath(path);
    const item = readerEntries.find((i) => i.source === resolved.source && i.key === resolved.key);
    const title = item ? `${item.title} — TokenOps Atlas` : "Read — TokenOps Atlas";
    return {
      meta: [
        { title },
        {
          name: "description",
          content: item?.desc ?? "Read TokenOps reference material in your browser.",
        },
        { property: "og:title", content: title },
        {
          property: "og:description",
          content: item?.desc ?? "Read TokenOps reference material in your browser.",
        },
        { property: "og:type", content: "article" },
        { name: "twitter:card", content: "summary" },
      ],
    };
  },
});

function ReaderPage() {
  const { _splat } = Route.useParams() as { _splat: string };
  const path = _splat;
  if (!path) throw notFound();

  const { profile, updateProfile } = useWorkspace();
  const [copied, setCopied] = useState(false);

  const resolved = resolveReaderPath(path);
  const raw =
    resolved.source === "template"
      ? documentStore.templates[resolved.key]
      : documentStore.library[resolved.key];
  if (!raw) throw notFound();

  const item = readerEntries.find((i) => i.source === resolved.source && i.key === resolved.key);
  const currentIndex = readerEntries.findIndex(
    (i) => i.source === resolved.source && i.key === resolved.key,
  );
  const previous = currentIndex > 0 ? readerEntries[currentIndex - 1] : null;
  const next =
    currentIndex >= 0 && currentIndex < readerEntries.length - 1
      ? readerEntries[currentIndex + 1]
      : null;

  const isMarkdown = resolved.key.toLowerCase().endsWith(".md");
  // Links between documents point at their content-pack paths; open their reader pages instead.
  const html = useMemo(
    () =>
      isMarkdown
        ? renderMarkdown(raw, (href) => resolveReaderLink(href, resolved, documentStore))
        : null,
    [isMarkdown, raw, resolved],
  );
  const toc = useMemo(() => (isMarkdown ? extractToc(raw) : []), [isMarkdown, raw]);
  const wordCount = useMemo(() => raw.trim().split(/\s+/).filter(Boolean).length, [raw]);
  const readTimeMin = Math.max(1, Math.round(wordCount / 220));

  const docKey = resolved.key;
  const isRead = profile.readBriefingFiles.includes(docKey);
  const noteText = profile.readerNotes[docKey] ?? "";
  const [noteCopied, setNoteCopied] = useState(false);

  const toggleRead = () => {
    const nextRead = new Set(profile.readBriefingFiles);
    if (nextRead.has(docKey)) nextRead.delete(docKey);
    else nextRead.add(docKey);
    updateProfile({ readBriefingFiles: Array.from(nextRead) });
  };

  const updateNote = (nextText: string) => {
    const nextNotes = { ...profile.readerNotes };
    const bounded = nextText.slice(0, 4000);
    if (bounded.trim().length > 0) {
      nextNotes[docKey] = bounded;
    } else {
      delete nextNotes[docKey];
    }
    updateProfile({ readerNotes: nextNotes });
  };

  const handleCopyNote = async () => {
    if (!noteText.trim()) return;
    try {
      await navigator.clipboard.writeText(noteText);
      setNoteCopied(true);
      setTimeout(() => setNoteCopied(false), 1600);
    } catch {
      // Ignore clipboard restriction
    }
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(raw);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const handleDownload = () => {
    if (resolved.source === "template") downloadTemplate(resolved.key);
    else downloadLibraryFile(resolved.key);
  };

  const bookmarkEligible = item?.category === "Models" || item?.category === "Techniques";

  return (
    <section className="reader-shell" id="reader-top">
      <header className="reader-toolbar reader-toolbar-title">
        <div className="reader-title-block">
          <div className="reader-kicker">
            <span>{resolved.source === "template" ? "Starter resource" : "Content library"}</span>
            {item && <span>{item.category}</span>}
          </div>
          <h1>{item?.title ?? resolved.key}</h1>
          {item && <p>{item.desc}</p>}
        </div>
        <div className="reader-actions print:hidden" aria-label="Reader controls">
          {resolved.source === "template" ? (
            <Link
              to="/resources"
              className="reader-icon-btn"
              title="Back to resources"
              aria-label="Back to resources"
            >
              <ArrowLeft size={18} />
            </Link>
          ) : (
            <Link
              to="/library"
              className="reader-icon-btn"
              title="Back to library"
              aria-label="Back to library"
            >
              <ArrowLeft size={18} />
            </Link>
          )}
          {previous && (
            <Link
              to="/read/$"
              params={{ _splat: previous.readPath }}
              className="reader-icon-btn"
              title="Previous document"
              aria-label="Previous document"
            >
              <ChevronLeft size={18} />
            </Link>
          )}
          {next && (
            <Link
              to="/read/$"
              params={{ _splat: next.readPath }}
              className="reader-icon-btn"
              title="Next document"
              aria-label="Next document"
            >
              <ChevronRight size={18} />
            </Link>
          )}
          <a
            className="reader-icon-btn"
            href="#reader-bottom"
            title="Jump to bottom"
            aria-label="Jump to bottom"
          >
            <ArrowDown size={18} />
          </a>
          <button
            type="button"
            className="reader-icon-btn"
            onClick={() => void handleCopy()}
            title="Copy markdown source"
            aria-label="Copy markdown source"
          >
            {copied ? <Check size={18} className="text-saving" /> : <Copy size={18} />}
          </button>
          <button
            type="button"
            className="reader-icon-btn"
            onClick={() => window.print()}
            title="Print / Save PDF"
            aria-label="Print document"
          >
            <Printer size={18} />
          </button>
          <button
            type="button"
            className="reader-icon-btn"
            onClick={handleDownload}
            title="Download source"
            aria-label="Download source"
          >
            <Download size={18} />
          </button>
          {bookmarkEligible && item && (
            <ReaderBookmark
              item={{
                file: item.key,
                title: item.title,
                description: item.desc,
                category: item.category,
                savedAt: "",
              }}
            />
          )}
        </div>
      </header>

      <article className="guide reader-article" id="reader-content">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3 text-xs text-muted-foreground tabular-nums">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {item && (
              <>
                <span className="font-semibold text-foreground">{item.format}</span>
                <span aria-hidden="true">·</span>
                <span>{item.category}</span>
                <span aria-hidden="true">·</span>
              </>
            )}
            <span>{wordCount.toLocaleString()} words</span>
            <span aria-hidden="true">·</span>
            <span>~{readTimeMin} min read</span>
          </div>
          <button
            type="button"
            onClick={toggleRead}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition print:hidden",
              isRead
                ? "border-saving/50 bg-saving-fill text-saving"
                : "border-border bg-surface-1 text-foreground hover:bg-surface-2",
            )}
          >
            <Check size={13} aria-hidden="true" />
            <span>{isRead ? "Marked as read" : "Mark as read"}</span>
          </button>
        </div>

        <LastReviewed page={`${resolved.source}/${resolved.key}`} />

        {toc.length >= 3 && (
          <details className="my-4 rounded-lg border border-border bg-surface-1 p-3.5 print:hidden">
            <summary className="cursor-pointer text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              On this page ({toc.length} sections)
            </summary>
            <ul className="mt-2.5 space-y-1 text-sm">
              {toc.map((entry, idx) => (
                <li key={`${entry.id}-${idx}`} className={cn(entry.level === 3 && "pl-4 text-xs")}>
                  <a
                    href={`#${entry.id}`}
                    className="text-foreground underline-offset-4 hover:text-primary hover:underline"
                  >
                    {entry.text}
                  </a>
                </li>
              ))}
            </ul>
          </details>
        )}

        {isMarkdown && html && <div dangerouslySetInnerHTML={{ __html: html }} />}
        {!isMarkdown && <pre className="whitespace-pre-wrap break-words">{raw}</pre>}

        <details
          className="mt-6 rounded-xl border border-border bg-surface-1 p-4 print:hidden"
          open={Boolean(noteText.trim())}
        >
          <summary className="flex cursor-pointer items-center justify-between gap-2 text-xs font-semibold text-foreground">
            <span className="inline-flex items-center gap-1.5">
              <StickyNote size={14} className="text-money-text" aria-hidden="true" />
              <span>Private Margin Notes (device-local &amp; synced to backup)</span>
            </span>
            <span className="font-mono font-normal tabular-nums text-muted-foreground">
              {noteText.length}/4000
            </span>
          </summary>
          <div className="mt-3 grid gap-2">
            <textarea
              rows={4}
              value={noteText}
              onChange={(e) => updateNote(e.target.value)}
              placeholder="Jot vendor contract caveats, internal team owners, or benchmark takeaways for this briefing..."
              aria-label="Private margin notes for this document"
              className="w-full rounded-lg border border-border bg-card p-3 text-xs leading-5 text-foreground"
            />
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
              <span>Stored only in this browser and included in Unified Local Backup JSON.</span>
              <div className="flex items-center gap-2">
                {noteText.trim().length > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={() => void handleCopyNote()}
                      className="secondary-action !py-1 !px-2.5 text-xs"
                    >
                      {noteCopied ? (
                        <>
                          <Check size={12} className="text-saving" aria-hidden="true" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy size={12} aria-hidden="true" />
                          <span>Copy note</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => updateNote("")}
                      className="secondary-action !py-1 !px-2.5 text-xs text-risk"
                    >
                      <Trash2 size={12} aria-hidden="true" />
                      <span>Clear</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </details>
      </article>

      {bookmarkEligible && item && <WorkloadAdviser currentBriefing={item.title} />}

      <nav
        className="reader-bottom-nav print:hidden"
        id="reader-bottom"
        aria-label="Document navigation"
      >
        {previous ? (
          <Link
            to="/read/$"
            params={{ _splat: previous.readPath }}
            className="reader-icon-btn reader-icon-btn-wide"
          >
            <ChevronLeft size={18} /> Previous
          </Link>
        ) : (
          <span />
        )}
        <a
          className="reader-icon-btn"
          href="#reader-top"
          title="Jump to top"
          aria-label="Jump to top"
        >
          <ArrowUp size={18} />
        </a>
        {next ? (
          <Link
            to="/read/$"
            params={{ _splat: next.readPath }}
            className="reader-icon-btn reader-icon-btn-wide"
          >
            Next <ChevronRight size={18} />
          </Link>
        ) : (
          <span />
        )}
      </nav>
    </section>
  );
}
