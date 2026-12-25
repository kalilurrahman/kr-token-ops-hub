import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Download, Maximize2, Printer, X } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Button } from "@/components/ui/button";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { useChartTheme } from "@/lib/chart-theme";
import { evaluateMaturityScorecard, MATURITY_PILLARS } from "@/lib/maturity-scorecard";
import { FIFTEEN_PATTERNS } from "@/lib/pattern-tracker";
import { summarizeDrillCertification } from "@/lib/incident-drills";
import { INDUSTRY_BLUEPRINTS } from "@/lib/industry-blueprints";
import { listTokenRuns, TOKEN_TRACKER_CHANGED } from "@/lib/token-tracker-storage";
import { summarizeTokenRuns } from "@/lib/token-tracker";
import { evaluateRoiRealization, realizationStatusLabel } from "@/lib/roi-realization";
import { convertFromUsd } from "@/lib/workspace-context";
import { estimateGreenOpsEmissions } from "@/lib/greenops-emissions";
import { pricingReviewedDate } from "@/tokenops/data";
import type { TokenRun } from "@/types/token-tracker.types";

const TOTAL_SLIDES = 5;

export function ExecutiveQbrDeck() {
  const { profile, formatMoney } = useWorkspace();
  const [runs, setRuns] = useState<TokenRun[]>([]);
  const [presenting, setPresenting] = useState(false);
  const [slideIndex, setSlideIndex] = useState(0);

  useEffect(() => {
    if (!presenting) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setPresenting(false);
      } else if (event.key === "ArrowRight" || event.key === " ") {
        event.preventDefault();
        setSlideIndex((prev) => Math.min(TOTAL_SLIDES - 1, prev + 1));
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        setSlideIndex((prev) => Math.max(0, prev - 1));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [presenting]);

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
  const t = useChartTheme();
  const tracker = useMemo(() => summarizeTokenRuns(runs), [runs]);
  const roi = useMemo(
    () => evaluateRoiRealization(profile.businessCaseItems, runs),
    [profile.businessCaseItems, runs],
  );
  const fxScale = useMemo(
    () => convertFromUsd(1, profile.currency, profile.customFxRate),
    [profile.currency, profile.customFxRate],
  );
  const roiChartData = useMemo(
    () =>
      roi.initiatives.slice(0, 6).map((row) => ({
        name:
          row.initiative.title.length > 18
            ? `${row.initiative.title.slice(0, 17)}…`
            : row.initiative.title,
        projected: Number((row.projectedMonthlyUsd * fxScale).toFixed(2)),
        realized: Number((row.realizedSavingsUsd * fxScale).toFixed(2)),
      })),
    [roi.initiatives, fxScale],
  );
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
      "## Slide 4 — Projected vs Realized ROI",
      ...(roi.totalInitiatives > 0
        ? [
            `- **Projected Monthly Impact:** ${formatMoney(roi.totalProjectedMonthlyUsd, { maximumFractionDigits: 2 })}`,
            `- **Realized Savings (Linked Runs):** ${formatMoney(roi.totalRealizedSavingsUsd, { maximumFractionDigits: 2 })}`,
            `- **Realization Rate:** ${roi.portfolioRealizationPct !== null ? `${roi.portfolioRealizationPct.toFixed(1)}%` : "—"} (${roi.trackedInitiatives}/${roi.totalInitiatives} initiatives linked)`,
            `- **Unlinked Runs Pool:** ${roi.unlinkedRunsCount} runs (${formatMoney(roi.unlinkedSavingsUsd, { maximumFractionDigits: 2 })})`,
            "",
            "### Initiative Breakdown",
            ...roi.initiatives.map(
              (row) =>
                `- **${row.initiative.title}** — Projected: ${formatMoney(row.projectedMonthlyUsd, { maximumFractionDigits: 2 })}/mo | Realized: ${formatMoney(row.realizedSavingsUsd, { maximumFractionDigits: 2 })} | Status: ${realizationStatusLabel(row.status)} (${row.linkedRunsCount} runs)`,
            ),
          ]
        : [
            "- No Business Case Tray initiatives added yet. Add initiatives from Calculators or Ops Studio and link Token Tracker runs to track ROI realization.",
          ]),
      "",
      "## Slide 5 — Next-Quarter Remediation Priorities",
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
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="min-h-10"
            onClick={() => {
              setSlideIndex(0);
              setPresenting(true);
            }}
          >
            <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Present Slides</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="min-h-10"
            onClick={downloadMarkdown}
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Download QBR (.md)</span>
          </Button>
          <Button type="button" size="sm" className="min-h-10" onClick={() => window.print()}>
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Print / Save PDF</span>
          </Button>
        </div>
      </div>

      {presenting && (
        <div
          className="fixed inset-0 z-50 flex flex-col bg-background p-4 sm:p-8 print:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Executive QBR Presentation Mode"
        >
          <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3 border-b border-border pb-4">
            <div className="text-xs font-medium text-muted-foreground tabular-nums">
              <span className="font-semibold text-foreground">{profile.orgName}</span> · Slide{" "}
              <span className="font-mono text-foreground">
                {slideIndex + 1}/{TOTAL_SLIDES}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setPresenting(false)}
              className="secondary-action min-h-10 text-xs"
            >
              <X size={14} aria-hidden="true" />
              <span>Exit (Esc)</span>
            </button>
          </div>

          <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center py-6">
            {slideIndex === 0 && (
              <div className="space-y-8 rounded-2xl border border-border bg-card p-6 sm:p-10">
                <div>
                  <p className="eyebrow mb-2">Slide 01 · Executive Overview</p>
                  <h2 className="m-0 text-3xl font-bold tracking-tight sm:text-4xl">
                    {profile.orgName} — AI Spend &amp; QBR Brief
                  </h2>
                  <p className="mt-2 text-sm text-muted-foreground">
                    Verified pricing dataset: {pricingReviewedDate} · Currency: {profile.currency}
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-4 lg:grid-cols-4 tabular-nums">
                  <div className="rounded-xl border border-border bg-surface-1 p-5">
                    <span className="text-xs text-muted-foreground">Monthly Run-Rate</span>
                    <strong className="mt-2 block font-mono text-2xl font-bold sm:text-3xl">
                      {formatMoney(profile.monthlyAiSpendUsd, { applyDiscount: false })}
                    </strong>
                    <span className="mt-1 block text-xs text-muted-foreground">
                      {budgetPct}% of budget
                    </span>
                  </div>
                  <div className="rounded-xl border border-border bg-surface-1 p-5">
                    <span className="text-xs text-muted-foreground">Maturity Score</span>
                    <strong className="mt-2 block font-mono text-2xl font-bold text-money-text sm:text-3xl">
                      {maturity.averageScore.toFixed(1)}/5.0
                    </strong>
                    <span className="mt-1 block text-xs text-muted-foreground">
                      {maturity.levelLabel}
                    </span>
                  </div>
                  <div className="rounded-xl border border-border bg-surface-1 p-5">
                    <span className="text-xs text-muted-foreground">Cache Hit Rate</span>
                    <strong className="mt-2 block font-mono text-2xl font-bold sm:text-3xl">
                      {profile.cacheHitRatePct}%
                    </strong>
                    <span className="mt-1 block text-xs text-muted-foreground">
                      EDP: {profile.enterpriseDiscountPct}%
                    </span>
                  </div>
                  <div className="rounded-xl border border-saving/40 bg-saving/10 p-5">
                    <span className="text-xs text-saving">Savings Potential</span>
                    <strong className="mt-2 block font-mono text-2xl font-bold text-saving sm:text-3xl">
                      {maturity.estimatedSavingsPotential}
                    </strong>
                    <span className="mt-1 block text-xs text-saving">
                      {blueprint ? blueprint.label : profile.primaryWorkload}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {slideIndex === 1 && (
              <div className="space-y-6 rounded-2xl border border-border bg-card p-6 sm:p-10">
                <div>
                  <p className="eyebrow mb-2">Slide 02 · Engineering Maturity</p>
                  <h2 className="m-0 text-3xl font-bold tracking-tight">
                    5-Pillar Scorecard &amp; Operational Readiness
                  </h2>
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-5 tabular-nums">
                  {MATURITY_PILLARS.map((pillar) => {
                    const score = profile.maturityScores[pillar.id] ?? 2;
                    return (
                      <div
                        key={pillar.id}
                        className="rounded-xl border border-border bg-surface-1 p-4"
                      >
                        <p className="text-xs font-medium text-muted-foreground">
                          {pillar.shortLabel}
                        </p>
                        <p className="mt-2 font-mono text-2xl font-bold">{score} / 5</p>
                      </div>
                    );
                  })}
                </div>
                <div className="grid gap-4 border-t border-border pt-4 text-sm sm:grid-cols-3">
                  <div>
                    <span className="text-xs text-muted-foreground">Patterns Adopted</span>
                    <div className="text-lg font-semibold tabular-nums">
                      {adoptedCount} / {totalPatterns}
                    </div>
                  </div>
                  <div>
                    <span className="text-xs text-muted-foreground">Incident Drills</span>
                    <div className="text-lg font-semibold tabular-nums">
                      {drills.passedCount} / {drills.totalDrills} ({drills.badgeLabel})
                    </div>
                  </div>
                  <div>
                    <span className="text-xs text-muted-foreground">Data Retention</span>
                    <div className="text-lg font-semibold">
                      {profile.zdrRequired ? "Strict ZDR enforced" : "Standard retention"}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {slideIndex === 2 && (
              <div className="space-y-6 rounded-2xl border border-border bg-card p-6 sm:p-10">
                <div>
                  <p className="eyebrow mb-2">Slide 03 · Verified Telemetry &amp; GreenOps</p>
                  <h2 className="m-0 text-3xl font-bold tracking-tight">
                    Local Usage Evidence &amp; Footprint
                  </h2>
                </div>
                {tracker.runs > 0 ? (
                  <div className="grid grid-cols-2 gap-4 lg:grid-cols-4 tabular-nums">
                    <div className="rounded-xl border border-border bg-surface-1 p-5">
                      <span className="text-xs text-muted-foreground">Imported Runs</span>
                      <strong className="mt-2 block font-mono text-3xl font-bold">
                        {tracker.runs}
                      </strong>
                    </div>
                    <div className="rounded-xl border border-border bg-surface-1 p-5">
                      <span className="text-xs text-muted-foreground">Actual Spend</span>
                      <strong className="mt-2 block font-mono text-3xl font-bold">
                        {formatMoney(tracker.actualCostUsd, { applyDiscount: false })}
                      </strong>
                    </div>
                    <div className="rounded-xl border border-saving/40 bg-saving/10 p-5">
                      <span className="text-xs text-saving">Verified Savings</span>
                      <strong className="mt-2 block font-mono text-3xl font-bold text-saving">
                        {formatMoney(tracker.savingsUsd, { applyDiscount: false })}
                      </strong>
                    </div>
                    <div className="rounded-xl border border-border bg-surface-1 p-5">
                      <span className="text-xs text-muted-foreground">Est. Carbon</span>
                      <strong className="mt-2 block font-mono text-2xl font-bold">
                        {greenOps.kgCo2ePerMonth.toFixed(1)} kg CO₂e
                      </strong>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl border border-border bg-surface-1 p-6 text-base text-muted-foreground">
                    No local tracker runs imported yet. Load the sample dataset or drop an
                    OpenAI/Anthropic/LiteLLM export in Token Tracker to populate live evidence.
                  </div>
                )}
              </div>
            )}

            {slideIndex === 3 && (
              <div className="space-y-6 rounded-2xl border border-border bg-card p-6 sm:p-10">
                <div>
                  <p className="eyebrow mb-2">Slide 04 · Closed-Loop FinOps</p>
                  <h2 className="m-0 text-3xl font-bold tracking-tight">
                    Projected vs Realized ROI
                  </h2>
                </div>
                {roi.totalInitiatives > 0 ? (
                  <div className="space-y-5">
                    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 tabular-nums">
                      <div className="rounded-xl border border-border bg-surface-1 p-4">
                        <span className="text-xs text-muted-foreground">Projected / mo</span>
                        <strong className="mt-1 block font-mono text-2xl font-bold">
                          {formatMoney(roi.totalProjectedMonthlyUsd, { maximumFractionDigits: 0 })}
                        </strong>
                      </div>
                      <div className="rounded-xl border border-saving/40 bg-saving/10 p-4">
                        <span className="text-xs text-saving">Realized Savings</span>
                        <strong className="mt-1 block font-mono text-2xl font-bold text-saving">
                          {formatMoney(roi.totalRealizedSavingsUsd, { maximumFractionDigits: 0 })}
                        </strong>
                      </div>
                      <div className="rounded-xl border border-border bg-surface-1 p-4">
                        <span className="text-xs text-muted-foreground">Realization Rate</span>
                        <strong className="mt-1 block font-mono text-2xl font-bold text-money-text">
                          {roi.portfolioRealizationPct !== null
                            ? `${roi.portfolioRealizationPct.toFixed(1)}%`
                            : "—"}
                        </strong>
                      </div>
                      <div className="rounded-xl border border-border bg-surface-1 p-4">
                        <span className="text-xs text-muted-foreground">Linked Initiatives</span>
                        <strong className="mt-1 block font-mono text-2xl font-bold">
                          {roi.trackedInitiatives}/{roi.totalInitiatives}
                        </strong>
                      </div>
                    </div>
                    <div className="h-[220px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={roiChartData} margin={{ top: 8, right: 8, bottom: 16 }}>
                          <CartesianGrid stroke={t.grid} vertical={false} />
                          <XAxis
                            dataKey="name"
                            stroke={t.axis}
                            tick={{ fill: t.axis, fontFamily: t.mono, fontSize: 11 }}
                          />
                          <YAxis
                            stroke={t.axis}
                            tick={{ fill: t.axis, fontFamily: t.mono, fontSize: 11 }}
                          />
                          <Tooltip contentStyle={t.tooltip} />
                          <Legend />
                          <Bar
                            dataKey="projected"
                            name={`Projected (${profile.currency})`}
                            fill={t.baseline}
                            radius={[4, 4, 0, 0]}
                          />
                          <Bar
                            dataKey="realized"
                            name={`Realized (${profile.currency})`}
                            fill={t.saving}
                            radius={[4, 4, 0, 0]}
                          />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl border border-border bg-surface-1 p-6 text-base text-muted-foreground">
                    No Business Case Tray initiatives added yet. Add initiatives from Calculators or
                    Ops Studio and link Token Tracker runs to display realized savings here.
                  </div>
                )}
              </div>
            )}

            {slideIndex === 4 && (
              <div className="space-y-6 rounded-2xl border border-border bg-card p-6 sm:p-10">
                <div>
                  <p className="eyebrow mb-2">Slide 05 · Next-Quarter Actions</p>
                  <h2 className="m-0 text-3xl font-bold tracking-tight">
                    Top 3 Remediation Priorities
                  </h2>
                </div>
                <ol className="space-y-4">
                  {maturity.topGaps.slice(0, 3).map((gap, index) => (
                    <li key={gap.id} className="rounded-xl border border-border bg-surface-1 p-5">
                      <div className="font-mono text-xs font-semibold text-primary">
                        Priority 0{index + 1} · Current score {gap.score}/5
                      </div>
                      <div className="mt-1 text-xl font-semibold text-foreground">{gap.title}</div>
                      <p className="mt-1.5 m-0 text-sm text-muted-foreground">{gap.remediation}</p>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </div>

          <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4 border-t border-border pt-4">
            <button
              type="button"
              disabled={slideIndex === 0}
              onClick={() => setSlideIndex((prev) => Math.max(0, prev - 1))}
              className="secondary-action min-h-11 px-4 text-sm disabled:opacity-40"
            >
              <ChevronLeft size={16} aria-hidden="true" />
              <span>Previous</span>
            </button>
            <div className="flex items-center gap-2" role="tablist" aria-label="Slide selector">
              {Array.from({ length: TOTAL_SLIDES }).map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  role="tab"
                  aria-selected={slideIndex === idx}
                  aria-label={`Go to slide ${idx + 1}`}
                  onClick={() => setSlideIndex(idx)}
                  className={`min-h-9 rounded-md border px-2.5 font-mono text-xs font-semibold ${
                    slideIndex === idx
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-card text-muted-foreground"
                  }`}
                >
                  {idx + 1}
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={slideIndex === TOTAL_SLIDES - 1}
              onClick={() => setSlideIndex((prev) => Math.min(TOTAL_SLIDES - 1, prev + 1))}
              className="primary-action button-action min-h-11 px-4 text-sm disabled:opacity-40"
            >
              <span>Next</span>
              <ChevronRight size={16} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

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

        {/* Slide 4 — Projected vs Realized ROI */}
        <section className="rounded-xl border border-border bg-card p-6 break-inside-avoid">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <p className="eyebrow mb-0.5">Slide 04 · Closed-Loop FinOps</p>
              <h3 className="m-0 text-lg font-semibold">
                Projected vs Realized ROI (Case Tray vs Tracker)
              </h3>
            </div>
            {roi.totalInitiatives > 0 && (
              <p className="m-0 text-xs text-muted-foreground tabular-nums">
                {roi.trackedInitiatives}/{roi.totalInitiatives} initiatives linked ·{" "}
                {roi.unlinkedRunsCount} unlinked runs
              </p>
            )}
          </div>
          {roi.totalInitiatives > 0 ? (
            <div className="mt-4 space-y-4">
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 tabular-nums">
                <div className="rounded-lg border border-border bg-surface-1 p-3">
                  <p className="m-0 text-xs text-muted-foreground">Projected monthly</p>
                  <p className="mt-1 m-0 font-mono text-lg font-bold">
                    {formatMoney(roi.totalProjectedMonthlyUsd, { maximumFractionDigits: 2 })}
                  </p>
                </div>
                <div className="rounded-lg border border-saving/40 bg-saving/10 p-3">
                  <p className="m-0 text-xs text-saving">Realized savings</p>
                  <p className="mt-1 m-0 font-mono text-lg font-bold text-saving">
                    {formatMoney(roi.totalRealizedSavingsUsd, { maximumFractionDigits: 2 })}
                  </p>
                </div>
                <div className="rounded-lg border border-border bg-surface-1 p-3">
                  <p className="m-0 text-xs text-muted-foreground">Realization rate</p>
                  <p className="mt-1 m-0 font-mono text-lg font-bold text-money-text">
                    {roi.portfolioRealizationPct !== null
                      ? `${roi.portfolioRealizationPct.toFixed(1)}%`
                      : "—"}
                  </p>
                </div>
                <div className="rounded-lg border border-border bg-surface-1 p-3">
                  <p className="m-0 text-xs text-muted-foreground">Variance vs plan</p>
                  <p className="mt-1 m-0 font-mono text-lg font-bold">
                    {formatMoney(roi.totalVarianceUsd, { maximumFractionDigits: 0 })}
                  </p>
                </div>
              </div>
              <div className="h-[220px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={roiChartData} margin={{ top: 8, right: 8, bottom: 16 }}>
                    <CartesianGrid stroke={t.grid} vertical={false} />
                    <XAxis
                      dataKey="name"
                      stroke={t.axis}
                      tick={{ fill: t.axis, fontFamily: t.mono, fontSize: 11 }}
                    />
                    <YAxis
                      stroke={t.axis}
                      tick={{ fill: t.axis, fontFamily: t.mono, fontSize: 11 }}
                    />
                    <Tooltip contentStyle={t.tooltip} />
                    <Legend />
                    <Bar
                      dataKey="projected"
                      name={`Projected (${profile.currency})`}
                      fill={t.baseline}
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      dataKey="realized"
                      name={`Realized (${profile.currency})`}
                      fill={t.saving}
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[540px] border-collapse text-left text-xs tabular-nums">
                  <thead>
                    <tr className="border-b border-border text-muted-foreground">
                      <th className="py-1.5 pr-3 font-semibold">Initiative</th>
                      <th className="py-1.5 px-3 font-semibold">Projected / mo</th>
                      <th className="py-1.5 px-3 font-semibold">Realized</th>
                      <th className="py-1.5 px-3 font-semibold">Runs</th>
                      <th className="py-1.5 pl-3 font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {roi.initiatives.map((row) => (
                      <tr key={row.initiative.id} className="border-b border-border/60">
                        <td className="py-2 pr-3 font-medium text-foreground">
                          {row.initiative.title}
                        </td>
                        <td className="py-2 px-3 font-mono">
                          {formatMoney(row.projectedMonthlyUsd, { maximumFractionDigits: 2 })}
                        </td>
                        <td
                          className={`py-2 px-3 font-mono font-semibold ${
                            row.realizedSavingsUsd < 0
                              ? "text-risk"
                              : row.realizedSavingsUsd > 0
                                ? "text-saving"
                                : "text-muted-foreground"
                          }`}
                        >
                          {formatMoney(row.realizedSavingsUsd, { maximumFractionDigits: 2 })}
                        </td>
                        <td className="py-2 px-3 font-mono text-muted-foreground">
                          {row.linkedRunsCount}
                        </td>
                        <td className="py-2 pl-3 font-medium text-foreground">
                          {realizationStatusLabel(row.status)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <p className="mt-3 m-0 text-sm text-muted-foreground">
              No Business Case Tray initiatives added yet. Add initiatives from Calculators or Ops
              Studio and link Token Tracker runs to include ROI realization in your QBR pack.
            </p>
          )}
        </section>
      </article>
    </div>
  );
}
