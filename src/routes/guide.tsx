import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowDown, ArrowLeft, ArrowUp, Download, Printer } from "lucide-react";
import { renderMarkdown } from "@/lib/markdown";
import guideRaw from "@/tokenops/guide.md?raw";

const html = renderMarkdown(guideRaw);
const wordCount = guideRaw.trim().split(/\s+/).length;
const readTimeMin = Math.max(1, Math.round(wordCount / 220));

export const Route = createFileRoute("/guide")({
  component: GuidePage,
  head: () => ({
    meta: [
      { title: "Guide — TokenOps Atlas" },
      {
        name: "description",
        content:
          "The complete TokenOps operating manual — a FinOps-style playbook for LLM token visibility, allocation, optimization, and governance across teams and models.",
      },
      { property: "og:type", content: "article" },
      { property: "og:title", content: "TokenOps Operating Manual" },
      {
        property: "og:description",
        content:
          "The complete TokenOps operating manual — a FinOps-style playbook for LLM token visibility, allocation, optimization, and governance.",
      },
      { property: "og:url", content: "https://tokenops.kalilurrahman.com/guide" },
      { name: "twitter:card", content: "summary" },
    ],
    links: [{ rel: "canonical", href: "https://tokenops.kalilurrahman.com/guide" }],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "Article",
          headline: "TokenOps Operating Manual",
          description:
            "The complete TokenOps operating manual — a FinOps-style playbook for LLM token visibility, allocation, optimization, and governance.",
          author: { "@type": "Person", name: "Kalilur Rahman" },
          publisher: {
            "@type": "Organization",
            name: "TokenOps Atlas",
            logo: {
              "@type": "ImageObject",
              url: "https://tokenops.kalilurrahman.com/icon-512.png",
            },
          },
          mainEntityOfPage: "https://tokenops.kalilurrahman.com/guide",
        }),
      },
    ],
  }),
});

function GuidePage() {
  const downloadGuide = () => {
    const blob = new Blob([guideRaw], { type: "text/markdown;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "tokenops-operating-manual.md";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="reader-shell" id="guide-top">
      <header className="reader-toolbar reader-toolbar-title">
        <div className="reader-title-block">
          <div className="reader-kicker">
            <span>Master guide</span>
            <span>Operating manual</span>
          </div>
          <h1>TokenOps Operating Manual</h1>
          <p className="tabular-nums">
            {wordCount.toLocaleString()} words · ~{readTimeMin} min read · Complete source manual
          </p>
        </div>
        <div className="reader-actions print:hidden" aria-label="Guide controls">
          <Link to="/" className="reader-icon-btn" title="Back home" aria-label="Back home">
            <ArrowLeft size={18} />
          </Link>
          <a
            className="reader-icon-btn"
            href="#guide-bottom"
            title="Jump to bottom"
            aria-label="Jump to bottom"
          >
            <ArrowDown size={18} />
          </a>
          <button
            type="button"
            className="reader-icon-btn"
            onClick={() => window.print()}
            title="Print / Save PDF"
            aria-label="Print guide"
          >
            <Printer size={18} />
          </button>
          <button
            type="button"
            className="reader-icon-btn"
            onClick={downloadGuide}
            title="Download guide"
            aria-label="Download guide"
          >
            <Download size={18} />
          </button>
        </div>
      </header>
      <article className="guide reader-article" dangerouslySetInnerHTML={{ __html: html }} />
      <nav
        className="reader-bottom-nav print:hidden"
        id="guide-bottom"
        aria-label="Guide navigation"
      >
        <span />
        <a
          className="reader-icon-btn"
          href="#guide-top"
          title="Jump to top"
          aria-label="Jump to top"
        >
          <ArrowUp size={18} />
        </a>
        <span />
      </nav>
    </section>
  );
}
