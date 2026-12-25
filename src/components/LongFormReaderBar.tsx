import { useEffect, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, List } from "lucide-react";
import type { MarkdownTocItem } from "@/lib/reader-toc";

interface LongFormReaderBarProps {
  toc: readonly MarkdownTocItem[];
  readTimeMin: number;
  wordCount: number;
}

export function LongFormReaderBar({ toc, readTimeMin, wordCount }: LongFormReaderBarProps) {
  const [progressPct, setProgressPct] = useState(0);
  const [activeId, setActiveId] = useState<string>(toc[0]?.id ?? "");
  const [showOutline, setShowOutline] = useState(false);

  useEffect(() => {
    const updateScroll = () => {
      const doc = document.documentElement;
      const scrollTop = window.scrollY || doc.scrollTop || 0;
      const maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);
      const pct = Math.min(100, Math.max(0, Math.round((scrollTop / maxScroll) * 100)));
      setProgressPct(pct);

      let current = toc[0]?.id ?? "";
      for (const item of toc) {
        const el = document.getElementById(item.id);
        if (el) {
          const rect = el.getBoundingClientRect();
          if (rect.top <= 140) current = item.id;
          else break;
        }
      }
      if (current) setActiveId(current);
    };

    updateScroll();
    window.addEventListener("scroll", updateScroll, { passive: true });
    return () => window.removeEventListener("scroll", updateScroll);
  }, [toc]);

  const jumpToId = (id: string) => {
    setActiveId(id);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
      if (window.history?.replaceState) {
        window.history.replaceState(null, "", `#${id}`);
      }
    }
    setShowOutline(false);
  };

  const activeIdx = Math.max(
    0,
    toc.findIndex((item) => item.id === activeId),
  );
  const prevItem = activeIdx > 0 ? toc[activeIdx - 1] : null;
  const nextItem = activeIdx < toc.length - 1 ? toc[activeIdx + 1] : null;

  if (toc.length === 0) return null;

  return (
    <div className="sticky top-[var(--header-h,56px)] z-20 -mx-1 mb-4 rounded-xl border border-border bg-background/95 px-3 py-2 backdrop-blur no-print">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setShowOutline((v) => !v)}
          aria-expanded={showOutline}
          className="hidden min-h-9 shrink-0 items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 text-xs font-semibold text-foreground whitespace-nowrap hover:border-primary/50 sm:inline-flex"
        >
          <List size={14} aria-hidden="true" />
          <span>Sections ({toc.length})</span>
          <ChevronDown size={13} aria-hidden="true" />
        </button>

        <select
          aria-label="Jump to section"
          value={activeId}
          onChange={(e) => jumpToId(e.target.value)}
          className="min-h-10 min-w-0 flex-1 rounded-lg border border-border bg-card px-2.5 text-xs font-medium text-foreground"
        >
          {toc.map((item) => (
            <option key={item.id} value={item.id}>
              {item.level === 3 ? `— ${item.text}` : item.text}
            </option>
          ))}
        </select>

        <div className="flex shrink-0 items-center gap-1 tabular-nums">
          <button
            type="button"
            disabled={!prevItem}
            aria-label="Previous section"
            onClick={() => prevItem && jumpToId(prevItem.id)}
            className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg border border-border bg-card text-foreground disabled:opacity-40"
          >
            <ChevronLeft size={15} aria-hidden="true" />
          </button>
          <button
            type="button"
            disabled={!nextItem}
            aria-label="Next section"
            onClick={() => nextItem && jumpToId(nextItem.id)}
            className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg border border-border bg-card text-foreground disabled:opacity-40"
          >
            <ChevronRight size={15} aria-hidden="true" />
          </button>
          <span className="ml-1 font-mono text-xs font-semibold text-saving">{progressPct}%</span>
        </div>
      </div>

      {/* Live scroll progress meter */}
      <svg
        viewBox="0 0 100 4"
        preserveAspectRatio="none"
        className="mt-2 h-1 w-full overflow-hidden rounded-full bg-surface-2"
        aria-hidden="true"
      >
        <rect x={0} y={0} width={progressPct} height={4} rx={2} className="fill-saving" />
      </svg>

      {showOutline && (
        <nav
          aria-label="Document outline"
          className="mt-2.5 max-h-64 overflow-y-auto border-t border-border pt-2.5"
        >
          <div className="mb-1.5 flex items-center justify-between text-[11px] text-muted-foreground tabular-nums">
            <span>
              {wordCount.toLocaleString()} words · ~{readTimeMin} min read
            </span>
            <span>Click any heading to jump</span>
          </div>
          <div className="grid gap-1 sm:grid-cols-2">
            {toc.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => jumpToId(item.id)}
                className={`truncate rounded-md px-2 py-1.5 text-left text-xs transition ${
                  item.level === 3 ? "pl-5 text-muted-foreground" : "font-medium text-foreground"
                } ${activeId === item.id ? "bg-saving-fill text-saving" : "hover:bg-surface-2"}`}
              >
                {item.text}
              </button>
            ))}
          </div>
        </nav>
      )}
    </div>
  );
}
