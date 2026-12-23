import { useEffect, useMemo, useState } from "react";
import { Check, Copy, Download, FileCheck2 } from "lucide-react";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { generateFinopsClosePack } from "@/lib/finops-close-pack";
import { listTokenRuns, TOKEN_TRACKER_CHANGED } from "@/lib/token-tracker-storage";
import type { TokenRun } from "@/types/token-tracker.types";

export function MonthEndClosePackPanel({ runs: providedRuns }: { runs?: readonly TokenRun[] }) {
  const { profile, formatMoney } = useWorkspace();
  const [loadedRuns, setLoadedRuns] = useState<TokenRun[]>([]);
  const [closingPeriod, setClosingPeriod] = useState("2026-12");
  const [financeOwner, setFinanceOwner] = useState("AI FinOps Lead");
  const [invoiceVarianceUsd, setInvoiceVarianceUsd] = useState(0);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (providedRuns !== undefined) return;
    let active = true;
    const load = () => {
      void listTokenRuns()
        .then((items) => {
          if (active) setLoadedRuns(items);
        })
        .catch(() => {});
    };
    load();
    window.addEventListener(TOKEN_TRACKER_CHANGED, load);
    return () => {
      active = false;
      window.removeEventListener(TOKEN_TRACKER_CHANGED, load);
    };
  }, [providedRuns]);

  const activeRuns = providedRuns ?? loadedRuns;

  const pack = useMemo(
    () =>
      generateFinopsClosePack({
        profile,
        runs: activeRuns,
        closingPeriod,
        financeOwner,
        invoiceVarianceUsd,
      }),
    [profile, activeRuns, closingPeriod, financeOwner, invoiceVarianceUsd],
  );

  const downloadMarkdown = () => {
    const blob = new Blob([pack.closeMarkdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `tokenops-finops-close-${pack.closingPeriod}.md`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const downloadJson = () => {
    const blob = new Blob([pack.closeJson], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `tokenops-finops-close-${pack.closingPeriod}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const copySummary = async () => {
    try {
      await navigator.clipboard.writeText(pack.closeMarkdown);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be blocked in headless frames
    }
  };

  return (
    <section
      id="month-end-close-pack"
      aria-labelledby="close-pack-heading"
      className="rounded-xl border border-border bg-card p-5 tabular-nums"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
        <div>
          <p className="eyebrow mb-1">Month-End Accounting &amp; Sign-Off</p>
          <h2
            id="close-pack-heading"
            className="m-0 flex items-center gap-2 text-xl font-semibold text-foreground"
          >
            <FileCheck2 size={18} className="text-money-text" aria-hidden="true" />
            <span>Month-End FinOps Close Pack Exporter</span>
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Bundles FOCUS 1.2 allocation totals, Team Budget variance, Governance maturity, and ZDR
            attestation into a CFO-ready close pack (100% browser-local).
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={copySummary}
            className="secondary-action !py-1.5 !px-3 text-xs"
          >
            {copied ? (
              <>
                <Check size={13} className="text-saving" aria-hidden="true" />
                <span>Copied close pack</span>
              </>
            ) : (
              <>
                <Copy size={13} aria-hidden="true" />
                <span>Copy Markdown</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={downloadJson}
            className="secondary-action !py-1.5 !px-3 text-xs"
          >
            <Download size={13} aria-hidden="true" />
            <span>Export JSON</span>
          </button>
          <button
            type="button"
            onClick={downloadMarkdown}
            className="primary-action !py-1.5 !px-3 text-xs"
          >
            <Download size={13} aria-hidden="true" />
            <span>Export Close Pack (.md)</span>
          </button>
        </div>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <label className="grid gap-1 text-xs text-muted-foreground">
          Closing period (YYYY-MM)
          <input
            type="text"
            value={closingPeriod}
            onChange={(e) => setClosingPeriod(e.target.value)}
            className="rounded-lg border border-border bg-surface-1 px-3 py-2 font-mono text-sm text-foreground"
          />
        </label>
        <label className="grid gap-1 text-xs text-muted-foreground">
          Prepared by / Finance owner
          <input
            type="text"
            value={financeOwner}
            onChange={(e) => setFinanceOwner(e.target.value)}
            className="rounded-lg border border-border bg-surface-1 px-3 py-2 text-sm text-foreground"
          />
        </label>
        <label className="grid gap-1 text-xs text-muted-foreground">
          Reconciled invoice variance (USD)
          <input
            type="number"
            step={1}
            value={invoiceVarianceUsd}
            onChange={(e) => setInvoiceVarianceUsd(Number(e.target.value) || 0)}
            className="rounded-lg border border-border bg-surface-1 px-3 py-2 font-mono text-sm text-foreground"
          />
        </label>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-border bg-surface-1 p-3">
          <div className="text-xs text-muted-foreground">Close readiness score</div>
          <div
            className={`mt-1 font-mono text-xl font-semibold ${pack.closeReadinessScore >= 80 ? "text-saving" : "text-money-text"}`}
          >
            {pack.closeReadinessScore}/100
          </div>
          <div className="text-xs text-muted-foreground">
            {pack.isLiveTelemetry ? `${activeRuns.length} live Tracker runs` : "Sample telemetry"}
          </div>
        </div>

        <div className="rounded-lg border border-border bg-surface-1 p-3">
          <div className="text-xs text-muted-foreground">Net FOCUS spend ({pack.currency})</div>
          <div className="mt-1 font-mono text-xl font-semibold text-foreground">
            {formatMoney(pack.totalEffectiveSpend / Math.max(0.0001, pack.fxRate), {
              maximumFractionDigits: 2,
            })}
          </div>
          <div className="text-xs text-muted-foreground">FX: {pack.fxRate} per USD</div>
        </div>

        <div className="rounded-lg border border-border bg-surface-1 p-3">
          <div className="text-xs text-muted-foreground">Team budget status</div>
          <div
            className={`mt-1 font-mono text-xl font-semibold ${pack.overBudgetTeams > 0 ? "text-risk" : "text-saving"}`}
          >
            {pack.overBudgetTeams} over · {pack.watchTeams} watch
          </div>
          <div className="text-xs text-muted-foreground">
            {profile.teamBudgets.length} configured caps
          </div>
        </div>

        <div className="rounded-lg border border-border bg-surface-1 p-3">
          <div className="text-xs text-muted-foreground">Governance maturity</div>
          <div className="mt-1 font-mono text-xl font-semibold text-money-text">
            {pack.maturityAvg.toFixed(1)}/5.0
          </div>
          <div className="text-xs text-muted-foreground">{pack.maturityLevel}</div>
        </div>
      </div>

      <details className="mt-4 rounded-lg border border-border bg-surface-1 p-3.5">
        <summary className="cursor-pointer text-xs font-semibold text-foreground">
          Preview generated Month-End Close Pack Markdown
        </summary>
        <pre className="mt-3 max-h-64 overflow-auto whitespace-pre-wrap font-mono text-xs leading-5 text-muted-foreground">
          {pack.closeMarkdown}
        </pre>
      </details>
    </section>
  );
}
