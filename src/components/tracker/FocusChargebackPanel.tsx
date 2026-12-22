import { useMemo } from "react";
import { Download, FileJson } from "lucide-react";
import { useWorkspace } from "@/components/WorkspaceProvider";
import {
  SAMPLE_FOCUS_RUNS,
  buildFocusChargebackRows,
  focusRowsToCsv,
  focusRowsToJson,
  summarizeFocusRows,
} from "@/lib/focus-chargeback";
import { CURRENCY_CONFIGS } from "@/lib/workspace-context";
import type { TokenRun } from "@/types/token-tracker.types";

interface FocusChargebackPanelProps {
  runs: readonly TokenRun[];
}

function downloadText(content: string, mime: string, filename: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function FocusChargebackPanel({ runs }: FocusChargebackPanelProps) {
  const { profile } = useWorkspace();
  const usingSample = runs.length === 0;
  const sourceRuns = usingSample ? SAMPLE_FOCUS_RUNS : runs;
  const currencyConfig = CURRENCY_CONFIGS[profile.currency];

  const rows = useMemo(
    () =>
      buildFocusChargebackRows(sourceRuns, {
        currency: profile.currency,
        fxRate: currencyConfig.defaultRateFromUsd,
        enterpriseDiscountPct: profile.enterpriseDiscountPct,
      }),
    [
      sourceRuns,
      profile.currency,
      currencyConfig.defaultRateFromUsd,
      profile.enterpriseDiscountPct,
    ],
  );

  const summary = useMemo(() => summarizeFocusRows(rows), [rows]);

  const dateTag = new Date().toISOString().slice(0, 10);

  return (
    <section
      aria-labelledby="focus-chargeback-heading"
      className="rounded-xl border border-border bg-card p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
        <div>
          <p className="eyebrow mb-1">
            FOCUS 1.2 Chargeback Export {usingSample ? "· Sample Preview" : "· Live Tracker Data"}
          </p>
          <h2 id="focus-chargeback-heading" className="text-xl font-semibold text-foreground">
            Billing &amp; Showback Generator
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Maps {usingSample ? "3 clearly labeled sample runs" : `${runs.length} filtered runs`}{" "}
            into FOCUS 1.2 schema ({profile.currency}
            {profile.enterpriseDiscountPct > 0
              ? `, ${profile.enterpriseDiscountPct}% EDP applied`
              : ", list rates"}
            ). Generated 100% locally.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              downloadText(
                focusRowsToCsv(rows),
                "text/csv;charset=utf-8;",
                `tokenops-focus-1.2-${dateTag}.csv`,
              )
            }
            className="primary-action button-action whitespace-nowrap text-xs"
          >
            <Download size={14} aria-hidden="true" />
            <span>Export FOCUS CSV</span>
          </button>
          <button
            type="button"
            onClick={() =>
              downloadText(
                focusRowsToJson(rows),
                "application/json;charset=utf-8;",
                `tokenops-focus-1.2-${dateTag}.json`,
              )
            }
            className="secondary-action whitespace-nowrap text-xs"
          >
            <FileJson size={14} aria-hidden="true" />
            <span>Export FOCUS JSON</span>
          </button>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 tabular-nums sm:grid-cols-4">
        <div className="rounded-lg border border-border bg-surface-1 p-3">
          <div className="text-xs text-muted-foreground">Chargeback rows</div>
          <div className="mt-0.5 font-mono text-base font-semibold text-foreground">
            {summary.rows}
          </div>
        </div>
        <div className="rounded-lg border border-border bg-surface-1 p-3">
          <div className="text-xs text-muted-foreground">Total tokens</div>
          <div className="mt-0.5 font-mono text-base font-semibold text-foreground">
            {(summary.totalTokens / 1_000_000).toFixed(2)}M
          </div>
        </div>
        <div className="rounded-lg border border-border bg-surface-1 p-3">
          <div className="text-xs text-muted-foreground">Effective cost ({profile.currency})</div>
          <div className="mt-0.5 font-mono text-base font-semibold text-money-text">
            {currencyConfig.symbol}
            {summary.effectiveCost.toLocaleString(undefined, {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}
          </div>
        </div>
        <div className="rounded-lg border border-border bg-surface-1 p-3">
          <div className="text-xs text-muted-foreground">Vs baseline ({profile.currency})</div>
          <div className="mt-0.5 font-mono text-base font-semibold text-saving">
            {currencyConfig.symbol}
            {summary.baselineSavings.toLocaleString(undefined, {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}
          </div>
        </div>
      </div>

      <div className="mt-4 overflow-x-auto rounded-lg border border-border">
        <table className="w-full min-w-[780px] text-left text-xs tabular-nums">
          <thead className="bg-surface-2 text-muted-foreground">
            <tr>
              <th className="p-2.5 font-medium">SubAccount (Workload)</th>
              <th className="p-2.5 font-medium">Provider</th>
              <th className="p-2.5 font-medium">Resource (Model)</th>
              <th className="p-2.5 text-right font-medium">Tokens</th>
              <th className="p-2.5 text-right font-medium">ListCost</th>
              <th className="p-2.5 text-right font-medium">EffectiveCost</th>
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, 8).map((row, idx) => (
              <tr
                key={`${row.SubAccountName}-${row.ResourceName}-${idx}`}
                className="border-t border-border"
              >
                <td className="p-2.5 font-medium text-foreground">{row.SubAccountName}</td>
                <td className="p-2.5 text-muted-foreground">{row.ProviderName}</td>
                <td className="p-2.5 text-foreground">{row.ResourceName}</td>
                <td className="p-2.5 text-right font-mono text-foreground">
                  {row.ConsumedQuantity.toLocaleString()}
                </td>
                <td className="p-2.5 text-right font-mono text-muted-foreground">
                  {currencyConfig.symbol}
                  {row.ListCost.toFixed(2)}
                </td>
                <td className="p-2.5 text-right font-mono font-semibold text-saving">
                  {currencyConfig.symbol}
                  {row.EffectiveCost.toFixed(2)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
