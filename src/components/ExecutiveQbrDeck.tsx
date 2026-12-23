import { useEffect, useMemo, useState } from "react";
import { Download, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { evaluateMaturityScorecard, MATURITY_PILLARS } from "@/lib/maturity-scorecard";
import { FIFTEEN_PATTERNS } from "@/lib/pattern-tracker";
import { summarizeDrillCertification } from "@/lib/incident-drills";
import { INDUSTRY_BLUEPRINTS } from "@/lib/industry-blueprints";
import { listTokenRuns, TOKEN_TRACKER_CHANGED } from "@/lib/token-tracker-storage";
import { summarizeTokenRuns } from "@/lib/token-tracker";
import { estimateGreenOpsEmissions } from "@/lib/greenops-emissions";
import { pricingReviewedDate } from "@/tokenops/data";
import type { TokenRun } from "@/types/token-tracker.types";

export function ExecutiveQbrDeck() {
  const { profile, formatMoney } = useWorkspace();
  const [runs, setRuns] = useState<TokenRun[]>([]);

  useEffect(() => {
    const load = () => {
      void listTokenRuns()
        .then(setRuns)
        .catch(() => setRuns([]));
    };
    load();
    window.addEventListener(TOKEN_TRACKER_CHANGED, load);
    return () => window.removeEventListener(TOKEN_TRACKER_CHANGED, load);
  }, []);

  const maturity = useMemo(
    () => evaluateMaturityScorecard(profile.maturityScores, profile.orgName),
    [profile.maturityScores, profile.orgName],
  );
  const drills = useMemo(
    () => summarizeDrillCertification(profile.drillBestScores),
    [profile.drillBestScores],
  );
  const tracker = useMemo(() => summarizeTokenRuns(runs), [runs]);
  const blueprint = useMemo(
    () => INDUSTRY_BLUEPRINTS.find((b) => b.id === profile.activeBlueprintId) ?? null,
    [profile.activeBlueprintId],
  );

  const adoptedCount = profile.adoptedPatternIds.length;
  const totalPatterns = FIFTEEN_PATTERNS.length;
  const greenOps = useMemo(
    () =>
      estimateGreenOpsEmissions({
        monthlyTokens: tracker.actualTokens,
        outputSharePct: 22,
        region: "us-east-grid",
        modelTier: "balanced",
        cacheHitRatePct: profile.cacheHitRatePct,
        batchSharePct: 20,
      }),
    [profile.cacheHitRatePct, tracker.actualTokens],
  );
  const budgetPct =
    profile.monthlyAiBudgetUsd > 0
      ? Math.round((profile.monthlyAiSpendUsd / profile.monthlyAiBudgetUsd) * 100)
      : 0;

  const downloadMarkdown = () => {
    const lines = [
      `# TokenOps Executive QBR Deck — ${profile.orgName}`,
      `Generated: ${new Date().toISOString().slice(0, 10)} | Pricing Dataset: ${pricingReviewedDate}`,
      "",
      "## Slide 1 — Executive Spend Snapshot",
      `- **Monthly Run-Rate Spend:** ${formatMoney(profile.monthlyAiSpendUsd, { applyDiscount: false })}`,
      `- **Monthly Budget Ceiling:** ${formatMoney(profile.monthlyAiBudgetUsd, { applyDiscount: false })} (${budgetPct}% utilized)`,
      `- **Negotiated EDP Discount:** ${profile.enterpriseDiscountPct}%`,
      `- **Prompt Cache Hit Rate:** ${profile.cacheHitRatePct}%`,
      `- **ZDR Requirement:** ${profile.zdrRequired ? "Required (Zero Data Retention only)" : "Standard"}`,
      ...(blueprint ? [`- **Active Blueprint:** ${blueprint.label}`] : []),
      "",
      "## Slide 2 — Maturity & Readiness Scorecard",
      `- **Overall Score:** ${maturity.averageScore.toFixed(1)} / 5.0 (${maturity.levelLabel})`,
      `- **Estimated Savings Potential:** ${maturity.estimatedSavingsPotential}`,
      `- **Patterns Adopted:** ${adoptedCount} / ${totalPatterns}`,
      `- **Incident Drills Passed:** ${drills.passedCount} / ${drills.totalDrills} (${drills.badgeLabel})`,
      "",
      "### Pillar Breakdown",
      ...MATURITY_PILLARS.map((p) => `- **${p.title}:** ${profile.maturityScores[p.id] ?? 2} / 5`),
      "",
      "## Slide 3 — Local Tracker Evidence & GreenOps",
      tracker.runs > 0
        ? `- **Logged Runs:** ${tracker.runs} (${(tracker.actualTokens / 1_000_000).toFixed(2)}M tokens) | **Actual Cost:** ${formatMoney(tracker.actualCostUsd, { applyDiscount: false })} | **Verified Savings:** ${formatMoney(tracker.savingsUsd, { applyDiscount: false })} | **Est. Footprint:** ${greenOps.kgCo2ePerMonth.toFixed(1)} kg CO2e`
        : "- No local tracker runs imported yet. Import CSV/JSON usage on `/token-tracker` to attach verified evidence.",
      "",
      "## Slide 4 — Next-Quarter Remediation Priorities",
      ...maturity.topGaps
        .slice(0, 3)
        .map((gap, idx) => `${idx + 1}. **${gap.title} (${gap.score}/5)** — ${gap.remediation}`),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/markdown;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `tokenops-qbr-${profile.orgName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.md`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Toolbar hidden on print */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4 print:hidden">
        <div>
          <p className="eyebrow mb-0.5">One-Click Executive Pack</p>
          <p className="m-0 text-sm text-muted-foreground">
            Printable QBR slides built live from your local Workspace, Maturity Scorecard, Patterns,
            Drills, and Tracker runs. Zero data leaves your browser.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" onClick={downloadMarkdown}>
            <Download className="h-3.5 w-3.5" />
            Download QBR (.md)
          </Button>
          <Button type="button" size="sm" onClick={() => window.print()}>
            <Printer className="h-3.5 w-3.5" />
            Print / Save PDF
          </Button>
        </div>
      </div>

      {/* Printable Deck */}
      <article className="space-y-6">
        {/* Slide 1 */}
        <section className="rounded-xl border border-border bg-card p-6 break-inside-avoid">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border pb-3">
            <div>
              <p className="eyebrow mb-0.5">Slide 01 · Executive Overview</p>
              <h2 className="m-0 text-2xl font-bold">
                {profile.orgName} — AI Spend &amp; QBR Brief
              </h2>
            </div>
            <p className="text-xs text-muted-foreground tabular-nums">
              Pricing verified {pricingReviewedDate} · Currency: {profile.currency}
            </p>
          </div>
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Monthly Run-Rate</p>
              <p className="mt-1 text-2xl font-bold tabular-nums">
                {formatMoney(profile.monthlyAiSpendUsd, { applyDiscount: false })}
              </p>
              <p className="text-xs text-muted-foreground tabular-nums">
                {budgetPct}% of {formatMoney(profile.monthlyAiBudgetUsd, { applyDiscount: false })}{" "}
                budget
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-muted-foreground">Maturity Score</p>
              <p className="mt-1 text-2xl font-bold tabular-nums">
                {maturity.averageScore.toFixed(1)} / 5.0
              </p>
              <p className="text-xs text-muted-foreground">{maturity.levelLabel}</p>
            </div>
            <div>
              <p className="text-xs font-medium text-muted-foreground">Cache Hit Rate</p>
              <p className="mt-1 text-2xl font-bold tabular-nums">{profile.cacheHitRatePct}%</p>
              <p className="text-xs text-muted-foreground tabular-nums">
                EDP discount: {profile.enterpriseDiscountPct}%
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-muted-foreground">Savings Potential</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-saving">
                {maturity.estimatedSavingsPotential}
              </p>
              <p className="text-xs text-muted-foreground">
                {blueprint ? blueprint.label : profile.primaryWorkload}
              </p>
            </div>
          </div>
        </section>

        {/* Slide 2 */}
        <section className="rounded-xl border border-border bg-card p-6 break-inside-avoid">
          <p className="eyebrow mb-0.5">Slide 02 · Engineering Maturity &amp; Readiness</p>
          <h3 className="m-0 text-lg font-semibold">5-Pillar Scorecard &amp; Operational Proof</h3>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {MATURITY_PILLARS.map((pillar) => {
              const score = profile.maturityScores[pillar.id] ?? 2;
              return (
                <div key={pillar.id} className="rounded-lg border border-border bg-surface-1 p-3.5">
                  <p className="text-xs font-medium text-muted-foreground">{pillar.shortLabel}</p>
                  <p className="mt-1 text-xl font-bold tabular-nums">{score} / 5</p>
                  <svg
                    viewBox="0 0 100 6"
                    preserveAspectRatio="none"
                    className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-surface-3"
                    aria-hidden="true"
                  >
                    <rect
                      x={0}
                      y={0}
                      width={Math.min(100, Math.max(0, (score / 5) * 100))}
                      height={6}
                      rx={3}
                      className="fill-primary"
                    />
                  </svg>
                </div>
              );
            })}
          </div>
          <div className="mt-4 grid gap-4 border-t border-border pt-4 text-sm sm:grid-cols-3">
            <div>
              <span className="text-xs text-muted-foreground">15-Pattern Adoption</span>
              <div className="font-semibold tabular-nums">
                {adoptedCount} / {totalPatterns} patterns implemented
              </div>
            </div>
            <div>
              <span className="text-xs text-muted-foreground">Incident Drill Readiness</span>
              <div className="font-semibold tabular-nums">
                {drills.passedCount} / {drills.totalDrills} passed ({drills.badgeLabel})
              </div>
            </div>
            <div>
              <span className="text-xs text-muted-foreground">Compliance Posture</span>
              <div className="font-semibold">
                {profile.zdrRequired ? "Zero Data Retention enforced" : "Standard retention"}
              </div>
            </div>
          </div>
        </section>

        {/* Slide 3 */}
        <section className="rounded-xl border border-border bg-card p-6 break-inside-avoid">
          <p className="eyebrow mb-0.5">Slide 03 · Verified Telemetry &amp; 90-Day Priorities</p>
          <h3 className="m-0 text-lg font-semibold">
            Local Tracker Evidence &amp; Top Remediation Actions
          </h3>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <div className="rounded-lg border border-border bg-surface-1 p-4">
              <p className="text-xs font-semibold text-muted-foreground">Local Tracker Summary</p>
              {tracker.runs > 0 ? (
                <div className="mt-2 grid grid-cols-2 gap-3 text-xs tabular-nums">
                  <div>
                    <span className="text-muted-foreground">Imported runs</span>
                    <div className="text-base font-bold">{tracker.runs}</div>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Actual spend</span>
                    <div className="text-base font-bold">
                      {formatMoney(tracker.actualCostUsd, { applyDiscount: false })}
                    </div>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Baseline spend</span>
                    <div className="text-base font-bold">
                      {formatMoney(tracker.baselineCostUsd, { applyDiscount: false })}
                    </div>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Verified savings</span>
                    <div className="text-base font-bold text-saving">
                      {formatMoney(tracker.savingsUsd, { applyDiscount: false })}
                      {tracker.savingsPercent !== null
                        ? ` (${tracker.savingsPercent.toFixed(1)}%)`
                        : ""}
                    </div>
                  </div>
                  <div className="col-span-2 border-t border-border pt-2 text-[11px] text-muted-foreground">
                    Logged volume:{" "}
                    <strong className="font-mono text-foreground">
                      {(tracker.actualTokens / 1_000_000).toFixed(2)}M tok
                    </strong>{" "}
                    · Est. GreenOps footprint:{" "}
                    <strong className="font-mono text-foreground">
                      {greenOps.kgCo2ePerMonth.toFixed(1)} kg CO₂e
                    </strong>
                  </div>
                </div>
              ) : (
                <p className="mt-2 text-sm text-muted-foreground">
                  No local tracker runs imported yet. Upload OpenAI, Anthropic, LiteLLM, or OTel
                  CSV/JSON logs in the Token Tracker to populate verified savings evidence.
                </p>
              )}
            </div>
            <div className="rounded-lg border border-border bg-surface-1 p-4">
              <p className="text-xs font-semibold text-muted-foreground">
                Top 3 Next-Quarter Priorities
              </p>
              <ol className="mt-2 space-y-2 text-sm">
                {maturity.topGaps.slice(0, 3).map((gap, index) => (
                  <li key={gap.id} className="leading-snug">
                    <span className="font-mono text-xs font-semibold text-primary">
                      0{index + 1}
                    </span>{" "}
                    <strong className="text-foreground">
                      {gap.title} ({gap.score}/5):
                    </strong>{" "}
                    <span className="text-muted-foreground">{gap.remediation}</span>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </section>
      </article>
    </div>
  );
}
