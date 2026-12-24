import { useMemo, useState } from "react";
import { Check, Copy, Download, FileText, Printer } from "lucide-react";
import { useWorkspace } from "@/components/WorkspaceProvider";
import {
  BOARD_PACKET_SECTIONS,
  buildBoardPacketMarkdown,
  type BoardPacketSectionId,
} from "@/lib/board-packet";

export function BoardPacketBuilderPanel() {
  const { profile, formatMoney } = useWorkspace();
  const [title, setTitle] = useState("Executive AI FinOps Board Packet");
  const [periodLabel, setPeriodLabel] = useState("Q4 2026");
  const [selected, setSelected] = useState<BoardPacketSectionId[]>([
    "exec-summary",
    "business-case",
    "maturity-governance",
    "contract-readiness",
    "scenarios",
    "team-budgets",
  ]);
  const [copied, setCopied] = useState(false);

  const toggleSection = (id: BoardPacketSectionId) => {
    setSelected((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const markdown = useMemo(
    () =>
      buildBoardPacketMarkdown({
        profile,
        title: title.trim() || "Executive AI FinOps Board Packet",
        periodLabel: periodLabel.trim() || "Q4 2026",
        selectedSections: selected,
        formatMoney,
      }),
    [profile, title, periodLabel, selected, formatMoney],
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(markdown);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleDownload = () => {
    const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `tokenops-board-packet-${periodLabel.toLowerCase().replace(/\s+/g, "-")}.md`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section
      id="board-packet-builder"
      className="stack rounded-xl border border-border bg-card p-6"
      aria-labelledby="board-packet-builder-heading"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
        <div className="max-w-2xl">
          <div className="flex items-center gap-1.5 font-mono text-xs font-semibold tracking-wider text-primary uppercase">
            <FileText size={13} aria-hidden="true" />
            <span>Executive Export · Multi-Module Composer</span>
          </div>
          <h2
            id="board-packet-builder-heading"
            className="mt-1 text-xl font-semibold text-foreground"
          >
            Executive Board Packet Builder
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Bundle live Workspace KPIs, your Business Case Tray, Contract Readiness score, saved
            scenarios, maturity gaps, and team budget caps into one print-ready report or Markdown
            deck. Generated 100% locally.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="secondary-action whitespace-nowrap text-xs"
          >
            {copied ? (
              <Check size={13} aria-hidden="true" />
            ) : (
              <Copy size={13} aria-hidden="true" />
            )}
            <span>{copied ? "Copied Packet" : "Copy Markdown"}</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="secondary-action whitespace-nowrap text-xs"
          >
            <Printer size={13} aria-hidden="true" />
            <span>Print / PDF</span>
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="primary-action button-action whitespace-nowrap text-xs"
          >
            <Download size={13} aria-hidden="true" />
            <span>Download (.md)</span>
          </button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="flex flex-col gap-3 lg:col-span-5">
          <div className="grid gap-3 rounded-lg border border-border bg-surface-1 p-4 sm:grid-cols-2">
            <label className="grid gap-1 text-xs font-medium text-muted-foreground sm:col-span-2">
              Packet Title
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="rounded-md border border-border bg-card px-3 py-1.5 text-sm text-foreground"
              />
            </label>
            <label className="grid gap-1 text-xs font-medium text-muted-foreground sm:col-span-2">
              Reporting Period
              <input
                type="text"
                value={periodLabel}
                onChange={(e) => setPeriodLabel(e.target.value)}
                className="rounded-md border border-border bg-card px-3 py-1.5 font-mono text-sm text-foreground"
              />
            </label>
          </div>

          <div className="grid gap-2 rounded-lg border border-border bg-surface-1 p-4">
            <div className="text-xs font-semibold text-foreground">
              Select Modules to Include ({selected.length}/{BOARD_PACKET_SECTIONS.length})
            </div>
            {BOARD_PACKET_SECTIONS.map((sec) => {
              const checked = selected.includes(sec.id);
              return (
                <label
                  key={sec.id}
                  className={`flex cursor-pointer items-start gap-2.5 rounded-lg border p-2.5 text-xs transition-colors ${
                    checked ? "border-primary/40 bg-primary/10" : "border-border bg-card"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleSection(sec.id)}
                    className="mt-0.5 h-4 w-4 accent-primary"
                  />
                  <div>
                    <div className="font-semibold text-foreground">{sec.title}</div>
                    <div className="text-muted-foreground">{sec.description}</div>
                  </div>
                </label>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col gap-2 lg:col-span-7">
          <div className="text-xs font-semibold text-muted-foreground uppercase">
            Live Markdown Packet Preview
          </div>
          <pre className="m-0 max-h-[540px] flex-1 overflow-auto rounded-lg border border-border bg-surface-1 p-4 font-mono text-xs leading-6 text-foreground whitespace-pre-wrap">
            <code>{markdown}</code>
          </pre>
        </div>
      </div>
    </section>
  );
}
