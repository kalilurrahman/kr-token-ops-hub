import { useEffect, useMemo, useState } from "react";
import { Check, Copy, Download, FileText, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useWorkspace } from "@/components/WorkspaceProvider";
import {
  buildUnifiedExecutiveReport,
  computeReportMetrics,
  DEFAULT_REPORT_SECTIONS,
  type ReportSectionFlags,
  type TrackerEvidenceSummary,
} from "@/lib/executive-report";
import { listTokenRuns } from "@/lib/token-tracker-storage";

const SECTION_OPTIONS: readonly { key: keyof ReportSectionFlags; label: string; desc: string }[] = [
  {
    key: "workspaceKpis",
    label: "Workspace KPIs",
    desc: "Spend, budget utilization & cache hit rate",
  },
  {
    key: "maturityScorecard",
    label: "Maturity Scorecard",
    desc: "5-pillar scores and next actions",
  },
  { key: "roadmapPlan", label: "30/60/90 Roadmap", desc: "Phased execution plan from your Tray" },
  {
    key: "businessCaseTray",
    label: "Business Case Tray",
    desc: "Savings, risk avoidance & Year-1 net value",
  },
  {
    key: "trackerEvidence",
    label: "Tracker Evidence",
    desc: "Measured runs and verified baseline delta",
  },
];

export function ExecutiveReportBuilderPanel() {
  const { profile, formatMoney } = useWorkspace();
  const [sections, setSections] = useState<ReportSectionFlags>(DEFAULT_REPORT_SECTIONS);
  const [copied, setCopied] = useState(false);
  const [tracker, setTracker] = useState<TrackerEvidenceSummary>({
    runCount: 0,
    actualSpendUsd: 0,
    baselineSpendUsd: 0,
    cachedTokenSharePct: 0,
    lastRunDate: null,
  });

  useEffect(() => {
    let active = true;
    void listTokenRuns()
      .then((runs) => {
        if (!active || runs.length === 0) return;
        const actualSpendUsd = runs.reduce((s, r) => s + r.actualCostUsd, 0);
        const baselineSpendUsd = runs.reduce((s, r) => s + r.baselineCostUsd, 0);
        const totalIn = runs.reduce((s, r) => s + r.actual.input + r.actual.cachedInput, 0);
        const cachedIn = runs.reduce((s, r) => s + r.actual.cachedInput, 0);
        const sortedDates = runs
          .map((r) => r.runDate)
          .filter(Boolean)
          .sort();
        setTracker({
          runCount: runs.length,
          actualSpendUsd,
          baselineSpendUsd,
          cachedTokenSharePct: totalIn > 0 ? (cachedIn / totalIn) * 100 : 0,
          lastRunDate: sortedDates[sortedDates.length - 1] ?? null,
        });
      })
      .catch(() => {
        // Ignore unavailable IndexedDB
      });
    return () => {
      active = false;
    };
  }, []);

  const metrics = useMemo(() => computeReportMetrics(profile, tracker), [profile, tracker]);

  const markdown = useMemo(
    () =>
      buildUnifiedExecutiveReport({
        profile,
        sections,
        tracker,
      }),
    [profile, sections, tracker],
  );

  const toggleSection = (key: keyof ReportSectionFlags) => {
    setSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const copyReport = async () => {
    try {
      await navigator.clipboard.writeText(markdown);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  const downloadReport = () => {
    const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `tokenops-executive-report-${new Date().toISOString().slice(0, 10)}.md`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="grid gap-4">
      <div className="rounded-xl border border-border bg-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
          <div>
            <p className="eyebrow mb-1">Unified Executive Export Center</p>
            <h2 className="m-0 flex items-center gap-2 text-lg font-semibold text-foreground">
              <FileText className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>Unified Executive Report Builder</span>
            </h2>
            <p className="mt-1 m-0 text-xs text-muted-foreground">
              Combine your live Workspace KPIs, Maturity Scorecard, 30/60/90 Roadmap, Business Case
              Tray, and Tracker evidence into one board-ready Markdown or PDF pack.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              className="min-h-10 whitespace-nowrap"
              onClick={downloadReport}
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>Download (.md)</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-10 whitespace-nowrap"
              onClick={() => void copyReport()}
            >
              {copied ? (
                <Check className="h-4 w-4 text-saving" aria-hidden="true" />
              ) : (
                <Copy className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{copied ? "Copied" : "Copy Markdown"}</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-10 whitespace-nowrap"
              onClick={() => window.print()}
            >
              <Printer className="h-4 w-4" aria-hidden="true" />
              <span>Print / PDF</span>
            </Button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2.5 lg:grid-cols-4 tabular-nums">
          <div className="rounded-lg border border-border bg-surface-1 p-3">
            <div className="text-[11px] font-medium text-muted-foreground">Annualized Run-Rate</div>
            <div className="mt-1 font-mono text-lg font-bold text-foreground">
              {formatMoney(metrics.annualizedSpendUsd, { maximumFractionDigits: 0 })}
            </div>
          </div>
          <div className="rounded-lg border border-border bg-surface-1 p-3">
            <div className="text-[11px] font-medium text-muted-foreground">Maturity Score</div>
            <div className="mt-1 font-mono text-lg font-bold text-foreground">
              {metrics.maturityAverage.toFixed(1)}/5 · {metrics.maturityBand}
            </div>
          </div>
          <div className="rounded-lg border border-border bg-surface-1 p-3">
            <div className="text-[11px] font-medium text-muted-foreground">Tray Net Year-1</div>
            <div className="mt-1 font-mono text-lg font-bold text-saving">
              {formatMoney(metrics.trayNetFirstYearUsd, { maximumFractionDigits: 0 })}
            </div>
          </div>
          <div className="rounded-lg border border-border bg-surface-1 p-3">
            <div className="text-[11px] font-medium text-muted-foreground">Tracker Runs</div>
            <div className="mt-1 font-mono text-lg font-bold text-foreground">
              {tracker.runCount}
            </div>
          </div>
        </div>

        <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          {SECTION_OPTIONS.map((opt) => (
            <label
              key={opt.key}
              className="flex min-h-11 cursor-pointer items-start gap-2.5 rounded-lg border border-border bg-surface-1 p-3 text-xs"
            >
              <input
                type="checkbox"
                checked={sections[opt.key]}
                onChange={() => toggleSection(opt.key)}
                className="mt-0.5 h-4 w-4 accent-primary"
              />
              <span>
                <span className="block font-semibold text-foreground">{opt.label}</span>
                <span className="block text-[11px] text-muted-foreground">{opt.desc}</span>
              </span>
            </label>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-border bg-card p-5">
        <div className="flex items-center justify-between gap-2 border-b border-border pb-3">
          <h3 className="m-0 text-sm font-semibold text-foreground">Live Markdown Preview</h3>
          <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
            {markdown.split("\n").length} lines
          </span>
        </div>
        <pre
          className="mt-3 max-h-[460px] overflow-auto rounded-lg border border-border bg-surface-1 p-4 font-mono text-xs leading-relaxed text-foreground whitespace-pre-wrap"
          tabIndex={0}
        >
          {markdown}
        </pre>
      </div>
    </section>
  );
}
