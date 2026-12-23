import { useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Clock3, ShieldCheck } from "lucide-react";
import { auditPricingDataset, type PricingAuditSeverity } from "@/lib/pricing-audit";
import { modelCatalogue, pricingReviewedDate } from "@/tokenops/data";

export function PricingAuditPanel() {
  const [filter, setFilter] = useState<"all" | PricingAuditSeverity>("all");
  const audit = useMemo(() => auditPricingDataset(modelCatalogue, pricingReviewedDate), []);

  const visibleRows = useMemo(
    () => (filter === "all" ? audit.rows : audit.rows.filter((r) => r.severity === filter)),
    [audit.rows, filter],
  );

  return (
    <div className="stack">
      <div className="rounded-xl border border-border bg-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
          <div>
            <p className="eyebrow mb-1">Dataset Integrity &amp; Expiry Watch</p>
            <h2 className="m-0 text-xl font-semibold text-foreground">
              pricing.json Freshness &amp; Promo-Expiry Audit
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Derived directly from <code className="font-mono">data/pricing.json</code> (snapshot{" "}
              {audit.reviewedDate}, oldest entry {audit.oldestVerifiedDate}). Verifies zero
              synthetic open-weight pricing and highlights promo cutoffs.
            </p>
          </div>
          <div className="filter-tabs" aria-label="Filter audit findings">
            {(
              [
                { id: "all", label: `All (${audit.rows.length})` },
                {
                  id: "action",
                  label: `Action (${audit.rows.filter((r) => r.severity === "action").length})`,
                },
                {
                  id: "watch",
                  label: `Watch (${audit.rows.filter((r) => r.severity === "watch").length})`,
                },
                {
                  id: "ok",
                  label: `Verified (${audit.rows.filter((r) => r.severity === "ok").length})`,
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                className={`filter-tab whitespace-nowrap ${filter === tab.id ? "active" : ""}`}
                onClick={() => setFilter(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 tabular-nums sm:grid-cols-4">
          <div className="rounded-lg border border-border bg-surface-1 p-3">
            <div className="text-xs text-muted-foreground">Models audited</div>
            <div className="mt-0.5 font-mono text-lg font-semibold text-foreground">
              {audit.totalModels}
            </div>
            <div className="text-[11px] text-muted-foreground">
              {audit.proprietaryCount} hosted · {audit.openModelCount} open
            </div>
          </div>
          <div className="rounded-lg border border-border bg-surface-1 p-3">
            <div className="text-xs text-muted-foreground">Open-weight null policy</div>
            <div className="mt-0.5 font-mono text-lg font-semibold text-saving">
              {audit.openWeightNullCompliantCount}/{audit.openModelCount}
            </div>
            <div className="text-[11px] text-muted-foreground">No synthetic token rates</div>
          </div>
          <div className="rounded-lg border border-border bg-surface-1 p-3">
            <div className="text-xs text-muted-foreground">Promo expiries flagged</div>
            <div
              className={`mt-0.5 font-mono text-lg font-semibold ${
                audit.promoWatchCount > 0 ? "text-money-text" : "text-saving"
              }`}
            >
              {audit.promoWatchCount}
            </div>
            <div className="text-[11px] text-muted-foreground">Intro windows &amp; cutoffs</div>
          </div>
          <div className="rounded-lg border border-border bg-surface-1 p-3">
            <div className="text-xs text-muted-foreground">Stale entries (&gt;60d)</div>
            <div
              className={`mt-0.5 font-mono text-lg font-semibold ${
                audit.staleCount > 0 ? "text-risk" : "text-saving"
              }`}
            >
              {audit.staleCount}
            </div>
            <div className="text-[11px] text-muted-foreground">
              ZDR coverage {audit.zdrEligibleCount}/{audit.totalModels}
            </div>
          </div>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <table className="w-full min-w-[820px] border-collapse text-left text-xs tabular-nums">
          <thead className="bg-surface-2 text-muted-foreground">
            <tr>
              <th className="p-3 font-semibold text-foreground">Status</th>
              <th className="p-3 font-semibold text-foreground">Model</th>
              <th className="p-3 font-semibold text-foreground">Verified</th>
              <th className="p-3 font-semibold text-foreground">Context Cliff</th>
              <th className="p-3 font-semibold text-foreground">ZDR / Caching</th>
              <th className="p-3 font-semibold text-foreground">Audit Finding</th>
            </tr>
          </thead>
          <tbody>
            {visibleRows.map((row) => (
              <tr key={row.id} className="border-t border-border align-top">
                <td className="p-3 whitespace-nowrap">
                  {row.severity === "action" ? (
                    <span className="inline-flex items-center gap-1 font-semibold text-risk">
                      <AlertTriangle size={13} aria-hidden="true" /> Action
                    </span>
                  ) : row.severity === "watch" ? (
                    <span className="inline-flex items-center gap-1 font-semibold text-money-text">
                      <Clock3 size={13} aria-hidden="true" /> Watch
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 font-medium text-saving">
                      <CheckCircle2 size={13} aria-hidden="true" /> Verified
                    </span>
                  )}
                </td>
                <td className="p-3">
                  <div className="font-semibold text-foreground">{row.name}</div>
                  <div className="text-muted-foreground">
                    {row.provider} · {row.accessModel}
                  </div>
                </td>
                <td className="p-3 font-mono text-foreground">{row.verifiedDate}</td>
                <td className="p-3 font-mono text-muted-foreground">
                  {row.longContextMultiplier ? `${row.longContextMultiplier}×` : "Flat"}
                </td>
                <td className="p-3">
                  <span className="inline-flex items-center gap-1 text-muted-foreground">
                    <ShieldCheck
                      size={13}
                      className={row.zdrEligible ? "text-saving" : "text-muted-foreground"}
                      aria-hidden="true"
                    />
                    {row.zdrEligible ? "ZDR" : "Std"} · {row.hasCaching ? "Cache" : "No cache"}
                  </span>
                </td>
                <td className="p-3 leading-5 text-muted-foreground">{row.finding}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
