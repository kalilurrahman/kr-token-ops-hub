import { useMemo, useState } from "react";
import { Check, Copy, Download, RotateCcw } from "lucide-react";
import { useWorkspace } from "@/components/WorkspaceProvider";
import {
  DEFAULT_RFQ_WEIGHTS,
  RFQ_CRITERIA,
  buildDefaultRfqVendors,
  buildRfqMarkdown,
  normalizeRfqWeights,
  scoreVendorRfq,
  type RfqCriterionKey,
  type RfqVendorEntry,
  type RfqWeights,
} from "@/lib/vendor-rfq";
import { modelCatalogue } from "@/tokenops/data";

export function VendorRfqPanel() {
  const { profile, updateProfile, formatRate } = useWorkspace();
  const baseVendors = useMemo(() => buildDefaultRfqVendors(modelCatalogue), []);

  const weights = useMemo<RfqWeights>(() => {
    if (!profile.vendorRfqWeights) return DEFAULT_RFQ_WEIGHTS;
    return {
      cost: profile.vendorRfqWeights.cost ?? DEFAULT_RFQ_WEIGHTS.cost,
      caching: profile.vendorRfqWeights.caching ?? DEFAULT_RFQ_WEIGHTS.caching,
      compliance: profile.vendorRfqWeights.compliance ?? DEFAULT_RFQ_WEIGHTS.compliance,
      latency: profile.vendorRfqWeights.latency ?? DEFAULT_RFQ_WEIGHTS.latency,
      context: profile.vendorRfqWeights.context ?? DEFAULT_RFQ_WEIGHTS.context,
      edp: profile.vendorRfqWeights.edp ?? DEFAULT_RFQ_WEIGHTS.edp,
    };
  }, [profile.vendorRfqWeights]);

  const vendors = useMemo<RfqVendorEntry[]>(() => {
    return baseVendors.map((v) => {
      const saved = profile.vendorRfqScores[v.id];
      if (!saved) return v;
      return {
        ...v,
        scores: {
          cost: saved.cost ?? v.scores.cost,
          caching: saved.caching ?? v.scores.caching,
          compliance: saved.compliance ?? v.scores.compliance,
          latency: saved.latency ?? v.scores.latency,
          context: saved.context ?? v.scores.context,
          edp: saved.edp ?? v.scores.edp,
        },
      };
    });
  }, [baseVendors, profile.vendorRfqScores]);

  const [copied, setCopied] = useState(false);

  const normalized = useMemo(() => normalizeRfqWeights(weights), [weights]);
  const ranked = useMemo(() => scoreVendorRfq(vendors, weights), [vendors, weights]);
  const markdown = useMemo(
    () => buildRfqMarkdown(ranked, weights, profile.orgName),
    [ranked, weights, profile.orgName],
  );

  const updateWeight = (key: RfqCriterionKey, value: number) => {
    updateProfile({
      vendorRfqWeights: { ...weights, [key]: Math.min(100, Math.max(0, value)) },
    });
  };

  const updateScore = (vendorId: string, key: RfqCriterionKey, value: number) => {
    const existing = profile.vendorRfqScores[vendorId] ?? {};
    updateProfile({
      vendorRfqScores: {
        ...profile.vendorRfqScores,
        [vendorId]: { ...existing, [key]: Math.min(5, Math.max(0, value)) },
      },
    });
  };

  const resetDefaults = () => {
    updateProfile({ vendorRfqWeights: null, vendorRfqScores: {} });
  };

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
    const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `vendor-rfq-scorecard-${new Date().toISOString().slice(0, 10)}.md`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const leader = ranked[0];

  return (
    <div className="stack">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-5">
        <div>
          <p className="text-xs text-muted-foreground">
            Auto-saved locally &amp; included in Unified Local Backup · Self-hosted open-weight
            rates stay N/A
          </p>
          <h2 className="mt-0.5 text-xl font-semibold text-foreground">
            Weighted Vendor RFQ Scorecard
          </h2>
          {leader && (
            <p className="mt-1 text-xs text-muted-foreground tabular-nums">
              Current leader:{" "}
              <strong className="text-saving">
                {leader.vendor} ({leader.modelName})
              </strong>{" "}
              at{" "}
              <strong className="font-mono text-foreground">
                {leader.weightedScore.toFixed(1)}/100
              </strong>
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={resetDefaults}
            className="secondary-action whitespace-nowrap text-xs"
          >
            <RotateCcw size={14} aria-hidden="true" />
            <span>Reset</span>
          </button>
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="secondary-action whitespace-nowrap text-xs"
          >
            {copied ? (
              <Check size={14} aria-hidden="true" />
            ) : (
              <Copy size={14} aria-hidden="true" />
            )}
            <span>{copied ? "Copied" : "Copy Markdown"}</span>
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="primary-action button-action whitespace-nowrap text-xs"
          >
            <Download size={14} aria-hidden="true" />
            <span>Export .md</span>
          </button>
        </div>
      </div>

      <section className="rounded-xl border border-border bg-card p-5">
        <h3 className="text-sm font-semibold text-foreground">
          Criterion weights (auto-normalized to 100%)
        </h3>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {RFQ_CRITERIA.map((c) => (
            <label key={c.key} className="grid gap-1 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-foreground">{c.label}</span>
                <span className="font-mono tabular-nums text-money-text">
                  {(normalized[c.key] * 100).toFixed(0)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={60}
                step={5}
                value={weights[c.key]}
                onChange={(e) => updateWeight(c.key, Number(e.target.value))}
                className="w-full"
              />
              <span className="text-muted-foreground">{c.hint}</span>
            </label>
          ))}
        </div>
      </section>

      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <table className="w-full min-w-[920px] text-left text-sm tabular-nums">
          <thead className="bg-surface-2 text-xs text-muted-foreground">
            <tr>
              <th className="p-3 font-medium">Rank &amp; Vendor</th>
              <th className="p-3 font-medium">Blended (3:1)</th>
              {RFQ_CRITERIA.map((c) => (
                <th key={c.key} className="p-3 text-center font-medium">
                  {c.label}
                  <div className="font-mono text-[11px] font-normal">
                    {(normalized[c.key] * 100).toFixed(0)}%
                  </div>
                </th>
              ))}
              <th className="p-3 text-right font-medium">Score</th>
            </tr>
          </thead>
          <tbody>
            {ranked.map((vendor) => (
              <tr key={vendor.id} className="border-t border-border">
                <td className="p-3">
                  <div className="font-semibold text-foreground">
                    #{vendor.rank} {vendor.vendor}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {vendor.modelName} · {Math.round(vendor.contextTokens / 1000)}K ctx ·{" "}
                    <span className={vendor.zdrEligible ? "text-saving" : "text-risk"}>
                      {vendor.zdrEligible ? "ZDR" : "Std"}
                    </span>
                  </div>
                </td>
                <td className="p-3 font-mono text-xs text-foreground">
                  {vendor.blendedPerMtok !== null ? (
                    formatRate(vendor.blendedPerMtok, true)
                  ) : (
                    <span className="text-muted-foreground">Self-hosted</span>
                  )}
                </td>
                {RFQ_CRITERIA.map((c) => (
                  <td key={c.key} className="p-2 text-center">
                    <input
                      type="number"
                      min={0}
                      max={5}
                      step={0.5}
                      aria-label={`${vendor.vendor} ${c.label} score`}
                      value={vendor.scores[c.key]}
                      onChange={(e) => updateScore(vendor.id, c.key, Number(e.target.value))}
                      className="w-16 rounded-md border border-border bg-surface-1 px-2 py-1 text-center font-mono text-xs text-foreground"
                    />
                  </td>
                ))}
                <td className="p-3 text-right">
                  <span
                    className={`font-mono text-base font-bold ${
                      vendor.rank === 1 ? "text-saving" : "text-foreground"
                    }`}
                  >
                    {vendor.weightedScore.toFixed(1)}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
