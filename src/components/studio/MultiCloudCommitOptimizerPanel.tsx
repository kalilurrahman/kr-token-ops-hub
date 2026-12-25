import { useMemo, useState } from "react";
import { Briefcase, Check, Copy, FileText, ShieldCheck } from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { useChartTheme } from "@/lib/chart-theme";
import {
  buildCommitmentBriefMarkdown,
  calculateMultiCloudCommitments,
  type CommitTermYears,
} from "@/lib/studio-labs-economics";

const TERM_OPTIONS: readonly CommitTermYears[] = [1, 2, 3];

export function MultiCloudCommitOptimizerPanel() {
  const { profile, formatMoney, addBusinessCaseItem } = useWorkspace();
  const t = useChartTheme();

  const [monthlySpendUsd, setMonthlySpendUsd] = useState(() =>
    Math.max(
      10_000,
      Math.min(250_000, Math.round(profile.monthlyAiSpendUsd / 5_000) * 5_000 || 45_000),
    ),
  );
  const [anthropicSharePct, setAnthropicSharePct] = useState(35);
  const [openaiSharePct, setOpenaiSharePct] = useState(35);
  const [googleSharePct, setGoogleSharePct] = useState(15);
  const [utilizationPct, setUtilizationPct] = useState(90);
  const [termYears, setTermYears] = useState<CommitTermYears>(2);
  const [showBrief, setShowBrief] = useState(false);
  const [copiedBrief, setCopiedBrief] = useState(false);
  const [addedTray, setAddedTray] = useState(false);

  const input = useMemo(
    () => ({
      monthlyUncommittedSpendUsd: monthlySpendUsd,
      anthropicSharePct,
      openaiSharePct,
      googleSharePct,
      utilizationPct,
      termYears,
    }),
    [monthlySpendUsd, anthropicSharePct, openaiSharePct, googleSharePct, utilizationPct, termYears],
  );

  const result = useMemo(() => calculateMultiCloudCommitments(input), [input]);
  const briefMarkdown = useMemo(() => buildCommitmentBriefMarkdown(input, result), [input, result]);
  const rawSplitSum = anthropicSharePct + openaiSharePct + googleSharePct;

  const handleCopyBrief = async () => {
    try {
      await navigator.clipboard.writeText(briefMarkdown);
      setCopiedBrief(true);
      window.setTimeout(() => setCopiedBrief(false), 1800);
    } catch {
      setShowBrief(true);
    }
  };

  const handlePushToTray = () => {
    const impact = Math.max(0, Math.round(result.monthlyNetSavingsUsd));
    addBusinessCaseItem({
      id: `multicloud-commit-${termYears}yr-${result.totalAllocatedPct}pct`,
      title: `Multi-Cloud ${termYears}-Yr Commit Pool (${result.blendedDiscountPct}% net discount)`,
      sourceTool: "Ops Studio Multi-Cloud Commits",
      sourcePath: "/studio?view=commitments",
      monthlyImpactUsd: impact,
      implementationCostUsd: 5_000,
      category: "savings",
      notes: `${result.totalAllocatedPct}% committed across providers with ${result.onDemandSpilloverPct}% on-demand spillover at ${utilizationPct}% utilization (breakage exposure ${formatMoney(result.breakagePenaltyAnnualUsd, { maximumFractionDigits: 0 })}/yr).`,
    });
    setAddedTray(true);
    window.setTimeout(() => setAddedTray(false), 1800);
  };

  return (
    <section className="space-y-6">
      <div className="rounded-xl border border-border bg-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
          <div className="min-w-0">
            <p className="m-0 text-xs text-muted-foreground">
              <span>Ops Studio</span>
              <span className="mx-1.5" aria-hidden="true">
                ·
              </span>
              <span>Multi-Cloud Commitment Pool &amp; Amortization</span>
              <span className="mx-1.5" aria-hidden="true">
                ·
              </span>
              <span className="font-mono">{profile.currency} workspace</span>
            </p>
            <h2 className="mt-1 m-0 text-xl font-bold tracking-tight text-foreground">
              Multi-Cloud Token Commitment Pool &amp; Amortized Discount Optimizer
            </h2>
            <p className="mt-1 m-0 max-w-2xl text-sm text-muted-foreground">
              Balance annual Anthropic PTU, OpenAI EDP, and Google Vertex CUD commitments against an
              on-demand burst buffer while explicitly modeling under-utilization breakage risk.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowBrief((v) => !v)}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-border bg-surface-1 px-3.5 text-xs font-semibold text-foreground whitespace-nowrap transition-colors hover:border-primary/50"
            >
              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{showBrief ? "Hide Brief" : "Preview Negotiation Brief"}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleCopyBrief()}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-border bg-surface-1 px-3.5 text-xs font-semibold text-foreground whitespace-nowrap transition-colors hover:border-primary/50"
            >
              {copiedBrief ? (
                <Check className="h-3.5 w-3.5 text-saving" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{copiedBrief ? "Copied Brief" : "Copy Brief (.md)"}</span>
            </button>
            <button
              type="button"
              onClick={handlePushToTray}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs font-semibold text-primary-foreground whitespace-nowrap transition-colors hover:bg-primary/90"
            >
              {addedTray ? (
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Briefcase className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{addedTray ? "Pushed to Tray" : "Push to Case Tray"}</span>
            </button>
          </div>
        </div>

        {/* 2x2 Mobile / 4-col Desktop KPI Strip */}
        <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4 tabular-nums">
          <div className="rounded-lg border border-border bg-surface-1 p-3.5">
            <div className="text-xs text-muted-foreground">Annual Net Savings</div>
            <div
              className={`mt-1 font-mono text-xl font-bold ${
                result.annualNetSavingsUsd >= 0 ? "text-saving" : "text-risk"
              }`}
            >
              {formatMoney(result.annualNetSavingsUsd, { maximumFractionDigits: 0 })}
            </div>
            <div className="mt-0.5 font-mono text-[11px] text-muted-foreground">
              {formatMoney(result.monthlyNetSavingsUsd, { maximumFractionDigits: 0 })}/mo amortized
            </div>
          </div>

          <div className="rounded-lg border border-border bg-surface-1 p-3.5">
            <div className="text-xs text-muted-foreground">Net Blended Discount</div>
            <div className="mt-1 font-mono text-xl font-bold text-foreground">
              {result.blendedDiscountPct}%
            </div>
            <div className="mt-0.5 text-[11px] text-muted-foreground">
              {termYears}-year term · {utilizationPct}% utilization
            </div>
          </div>

          <div className="rounded-lg border border-border bg-surface-1 p-3.5">
            <div className="text-xs text-muted-foreground">Committed vs. Spillover</div>
            <div className="mt-1 font-mono text-xl font-bold text-foreground">
              {result.totalAllocatedPct}% / {result.onDemandSpilloverPct}%
            </div>
            <div className="mt-0.5 text-[11px] text-muted-foreground">
              {result.onDemandSpilloverPct >= 10
                ? "Healthy burst spillover buffer"
                : "Tight spillover (<10% buffer)"}
            </div>
          </div>

          <div className="rounded-lg border border-border bg-surface-1 p-3.5">
            <div className="text-xs text-muted-foreground">Unused Breakage Exposure</div>
            <div
              className={`mt-1 font-mono text-xl font-bold ${
                result.breakagePenaltyAnnualUsd > 0 ? "text-money-text" : "text-saving"
              }`}
            >
              {formatMoney(result.breakagePenaltyAnnualUsd, { maximumFractionDigits: 0 })}
            </div>
            <div className="mt-0.5 text-[11px] text-muted-foreground">
              Annual unconsumed commit drag
            </div>
          </div>
        </div>
      </div>

      {/* Allocation Sliders + 12-Month Amortization Curve */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-border bg-card p-5 space-y-4 lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="m-0 text-sm font-semibold text-foreground">
              Spend Pool &amp; Term Controls
            </h3>
            <div className="flex items-center gap-1 rounded-lg border border-border bg-surface-1 p-0.5">
              {TERM_OPTIONS.map((yr) => (
                <button
                  key={yr}
                  type="button"
                  onClick={() => setTermYears(yr)}
                  className={`min-h-8 rounded-md px-2.5 text-xs font-medium whitespace-nowrap transition-colors ${
                    termYears === yr
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {yr}Y Term
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-1 flex justify-between text-xs">
              <span className="text-muted-foreground">Monthly Uncommitted Run-Rate</span>
              <span className="font-mono font-semibold text-foreground tabular-nums">
                {formatMoney(monthlySpendUsd, { maximumFractionDigits: 0 })}/mo
              </span>
            </div>
            <input
              type="range"
              min={5_000}
              max={250_000}
              step={5_000}
              value={monthlySpendUsd}
              onChange={(e) => setMonthlySpendUsd(Number(e.target.value))}
              className="w-full accent-primary cursor-pointer"
            />
          </div>

          <div>
            <div className="mb-1 flex justify-between text-xs">
              <span className="text-muted-foreground">Expected Commit Utilization</span>
              <span className="font-mono font-semibold text-foreground tabular-nums">
                {utilizationPct}%
              </span>
            </div>
            <input
              type="range"
              min={60}
              max={100}
              step={5}
              value={utilizationPct}
              onChange={(e) => setUtilizationPct(Number(e.target.value))}
              className="w-full accent-primary cursor-pointer"
            />
          </div>

          <div className="space-y-3 border-t border-border pt-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-foreground">Provider Pool Allocation</span>
              <span
                className={`font-mono tabular-nums ${
                  rawSplitSum > 100 ? "text-money-text" : "text-muted-foreground"
                }`}
              >
                {rawSplitSum > 100
                  ? `Auto-normalized from ${rawSplitSum}%`
                  : `${result.onDemandSpilloverPct}% on-demand buffer`}
              </span>
            </div>

            <div>
              <div className="mb-1 flex justify-between text-xs">
                <span className="text-muted-foreground">Anthropic PTU / Commit</span>
                <span className="font-mono font-semibold text-foreground tabular-nums">
                  {anthropicSharePct}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={anthropicSharePct}
                onChange={(e) => setAnthropicSharePct(Number(e.target.value))}
                className="w-full accent-primary cursor-pointer"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between text-xs">
                <span className="text-muted-foreground">OpenAI Enterprise EDP</span>
                <span className="font-mono font-semibold text-foreground tabular-nums">
                  {openaiSharePct}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={openaiSharePct}
                onChange={(e) => setOpenaiSharePct(Number(e.target.value))}
                className="w-full accent-primary cursor-pointer"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between text-xs">
                <span className="text-muted-foreground">Google Vertex CUD / Flex</span>
                <span className="font-mono font-semibold text-foreground tabular-nums">
                  {googleSharePct}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={googleSharePct}
                onChange={(e) => setGoogleSharePct(Number(e.target.value))}
                className="w-full accent-primary cursor-pointer"
              />
            </div>
          </div>

          <p className="m-0 flex items-center gap-2 rounded-lg border border-border bg-surface-1 p-3 text-xs text-muted-foreground">
            <ShieldCheck className="h-4 w-4 shrink-0 text-saving" aria-hidden="true" />
            <span>
              Keep 10–15% on-demand spillover to absorb seasonal spikes without over-committing.
            </span>
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 space-y-5 lg:col-span-7">
          <div>
            <h3 className="m-0 text-sm font-semibold text-foreground">
              12-Month Cumulative Spend Amortization
            </h3>
            <p className="mt-0.5 m-0 text-xs text-muted-foreground">
              Uncommitted pay-as-you-go trajectory vs. blended multi-cloud commitment pool
            </p>
          </div>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={result.amortizationCurve} margin={{ left: 10, right: 12 }}>
                <CartesianGrid stroke={t.grid} vertical={false} />
                <XAxis
                  dataKey="month"
                  stroke={t.axis}
                  tick={{ fontFamily: t.mono, fontSize: 11 }}
                />
                <YAxis
                  stroke={t.axis}
                  tick={{ fontFamily: t.mono, fontSize: 11 }}
                  tickFormatter={(v) => formatMoney(v, { maximumFractionDigits: 0 })}
                />
                <Tooltip
                  contentStyle={t.tooltip}
                  formatter={(value: number, name: string) => [
                    formatMoney(value, { maximumFractionDigits: 0 }),
                    name === "uncommittedCumulativeUsd" ? "Uncommitted" : "Committed Effective",
                  ]}
                />
                <Area
                  type="monotone"
                  dataKey="uncommittedCumulativeUsd"
                  stroke={t.baseline}
                  fill={t.baselineFill}
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="committedCumulativeUsd"
                  stroke={t.saving}
                  fill={t.savingFill}
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div className="overflow-x-auto border-t border-border pt-3">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-border text-muted-foreground">
                  <th className="py-2 pr-3 font-medium">Provider Pool</th>
                  <th className="py-2 px-2 text-right font-medium">Share</th>
                  <th className="py-2 px-2 text-right font-medium">Tier Discount</th>
                  <th className="py-2 px-2 text-right font-medium">Effective / Mo</th>
                  <th className="py-2 pl-2 text-right font-medium">Annual Savings</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {result.providers.map((p) => (
                  <tr key={p.provider}>
                    <td className="py-2 pr-3">
                      <div className="font-semibold text-foreground">{p.provider}</div>
                      <div className="text-[11px] text-muted-foreground">{p.poolLabel}</div>
                    </td>
                    <td className="py-2 px-2 text-right font-mono tabular-nums text-foreground">
                      {p.sharePct}%
                    </td>
                    <td className="py-2 px-2 text-right font-mono tabular-nums text-money-text">
                      {p.discountPct > 0 ? `-${p.discountPct}%` : "List"}
                    </td>
                    <td className="py-2 px-2 text-right font-mono tabular-nums text-foreground">
                      {formatMoney(p.effectiveMonthlyCostUsd, { maximumFractionDigits: 0 })}
                    </td>
                    <td className="py-2 pl-2 text-right font-mono tabular-nums font-semibold text-saving">
                      {formatMoney(p.annualSavingsUsd, { maximumFractionDigits: 0 })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {showBrief && (
        <div className="rounded-xl border border-border bg-card p-5">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold text-foreground">
              Procurement &amp; CFO Negotiation Brief (Markdown)
            </span>
            <button
              type="button"
              onClick={() => void handleCopyBrief()}
              className="inline-flex min-h-8 items-center gap-1 rounded-md border border-border px-2.5 text-xs font-medium text-foreground hover:border-primary/50"
            >
              {copiedBrief ? (
                <Check className="h-3.5 w-3.5 text-saving" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              <span>{copiedBrief ? "Copied" : "Copy"}</span>
            </button>
          </div>
          <pre className="m-0 overflow-x-auto rounded-lg border border-border bg-surface-1 p-3.5 font-mono text-xs text-foreground">
            {briefMarkdown}
          </pre>
        </div>
      )}
    </section>
  );
}
