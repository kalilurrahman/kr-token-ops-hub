import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { ArrowDown, ArrowLeft, ArrowUp, ChevronLeft, ChevronRight, Download } from "lucide-react";
import { renderMarkdown } from "@/lib/markdown";
import { resolveReaderLink } from "@/lib/reader-links";
import { readerEntries, resolveReaderPath } from "@/lib/reader-catalog";
import { LastReviewed } from "@/components/LastReviewed";
import { WorkloadAdviser } from "@/components/adviser/WorkloadAdviser";
import { ReaderBookmark } from "@/components/ReaderBookmark";
import documents from "@/tokenops/documents.json";
import { downloadLibraryFile, downloadTemplate } from "@/tokenops/data";
import type { SavedBriefing } from "@/types/reading-list.types";

const documentStore = documents as {
  library: Record<string, string>;
  templates: Record<string, string>;
};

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
  const html = isMarkdown
    ? renderMarkdown(raw, (href) => resolveReaderLink(href, resolved, documentStore))
    : null;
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
        <div className="reader-actions" aria-label="Reader controls">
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
        {item && (
          <div className="reader-meta-row">
            <span className="badge">{item.format}</span>
            <span className="category-tag">{item.category}</span>
          </div>
        )}
        <LastReviewed page={`${resolved.source}/${resolved.key}`} />
        {isMarkdown && html && <div dangerouslySetInnerHTML={{ __html: html }} />}
        {!isMarkdown && (
          <pre style={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}>{raw}</pre>
        )}
      </article>

      {bookmarkEligible && item && <WorkloadAdviser currentBriefing={item.title} />}

      <nav className="reader-bottom-nav" id="reader-bottom" aria-label="Document navigation">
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
