import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  Briefcase,
  Calculator,
  Check,
  Gauge,
  Link2,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { spendToBand } from "@/lib/workspace-context";
import {
  DEFAULT_FINOPS_DIAGNOSTIC_INPUT,
  runFinOpsDiagnostic,
  type DiagnosticWorkloadType,
  type FinOpsDiagnosticInput,
} from "@/lib/finops-roi-diagnostic";
import { buildShareableToolUrl, readScenarioFromWindow } from "@/lib/url-scenario-state";

const WORKLOAD_OPTIONS: readonly { id: DiagnosticWorkloadType; label: string }[] = [
  { id: "rag-support", label: "RAG Support" },
  { id: "coding-agents", label: "Coding Agents" },
  { id: "doc-extraction", label: "Doc Extraction" },
  { id: "multi-agent-workflows", label: "Multi-Agent" },
];

const VALID_WORKLOADS = new Set<string>(WORKLOAD_OPTIONS.map((w) => w.id));

export function HomeFinOpsDiagnostic() {
  const { profile, updateProfile, formatMoney, addBusinessCaseItem } = useWorkspace();
  const [input, setInput] = useState<FinOpsDiagnosticInput>(() => ({
    ...DEFAULT_FINOPS_DIAGNOSTIC_INPUT,
    monthlyAiSpendUsd:
      profile.monthlyAiSpendUsd >= 500
        ? profile.monthlyAiSpendUsd
        : DEFAULT_FINOPS_DIAGNOSTIC_INPUT.monthlyAiSpendUsd,
    currentCacheHitPct: profile.cacheHitRatePct,
  }));
  const [synced, setSynced] = useState(false);
  const [addedToTray, setAddedToTray] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [loadedFromShare, setLoadedFromShare] = useState(false);

  useEffect(() => {
    const shared = readScenarioFromWindow("diag", (raw) => {
      const patch: Partial<FinOpsDiagnosticInput> = {};
      if (typeof raw.s === "number" && Number.isFinite(raw.s)) {
        patch.monthlyAiSpendUsd = Math.max(500, Math.min(5_000_000, Math.round(raw.s)));
      }
      if (typeof raw.w === "string" && VALID_WORKLOADS.has(raw.w)) {
        patch.workload = raw.w as DiagnosticWorkloadType;
      }
      if (typeof raw.c === "number" && Number.isFinite(raw.c)) {
        patch.currentCacheHitPct = Math.max(0, Math.min(95, Math.round(raw.c)));
      }
      if (typeof raw.t === "number" && Number.isFinite(raw.t)) {
        patch.cheapTierSharePct = Math.max(0, Math.min(95, Math.round(raw.t)));
      }
      if (typeof raw.b === "boolean") {
        patch.hasCircuitBreakers = raw.b;
      }
      return Object.keys(patch).length > 0 ? patch : null;
    });
    if (shared) {
      setInput((prev) => ({ ...prev, ...shared }));
      setLoadedFromShare(true);
    }
  }, []);

  const result = useMemo(() => runFinOpsDiagnostic(input), [input]);

  const totalLeverSum = Math.max(
    1,
    result.levers.cachingUsd +
      result.levers.tieringUsd +
      result.levers.batchAndCompactionUsd +
      result.levers.breakerRiskAvoidanceUsd,
  );

  const leverRows = [
    { label: "Prompt Caching Lift", usd: result.levers.cachingUsd },
    { label: "Model Cascade & Tiering", usd: result.levers.tieringUsd },
    { label: "Batch & Payload Compaction", usd: result.levers.batchAndCompactionUsd },
    { label: "Circuit-Breaker Risk Guard", usd: result.levers.breakerRiskAvoidanceUsd },
  ];

  const handleSyncWorkspace = () => {
    const cleanSpend = Math.max(500, Math.round(input.monthlyAiSpendUsd));
    updateProfile({
      monthlyAiSpendUsd: cleanSpend,
      monthlyAiBudgetUsd: Math.round(cleanSpend * 1.1),
      cacheHitRatePct: input.currentCacheHitPct,
      spendBand: spendToBand(cleanSpend),
    });
    setSynced(true);
    window.setTimeout(() => setSynced(false), 1800);
  };

  const handleAddToTray = () => {
    if (result.conservativeMonthlySavingsUsd <= 0) return;
    addBusinessCaseItem({
      id: `home-finops-diagnostic-${input.workload}`,
      title: `30-Second FinOps ROI Diagnostic (${WORKLOAD_OPTIONS.find((w) => w.id === input.workload)?.label ?? input.workload})`,
      sourceTool: "Home FinOps Diagnostic",
      sourcePath: "/#finops-diagnostic",
      monthlyImpactUsd: result.conservativeMonthlySavingsUsd,
      implementationCostUsd: Math.round(
        Math.max(2_500, Math.min(18_000, input.monthlyAiSpendUsd * 0.18)),
      ),
      category: "savings",
      notes: `Conservative ${result.savingsPct.toFixed(1)}% cut with 22% overlap haircut (~${result.paybackWeeks} wk payback).`,
    });
    setAddedToTray(true);
    window.setTimeout(() => setAddedToTray(false), 1800);
  };

  const handleCopyShareLink = async () => {
    const url = buildShareableToolUrl({
      origin: window.location.origin,
      pathname: "/",
      hash: "finops-diagnostic",
      paramKey: "diag",
      payload: {
        s: input.monthlyAiSpendUsd,
        w: input.workload,
        c: input.currentCacheHitPct,
        t: input.cheapTierSharePct,
        b: input.hasCircuitBreakers,
      },
    });
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // Clipboard blocked in sandboxed iframe
    }
  };

  return (
    <section
      id="finops-diagnostic"
      className="stack rounded-xl border border-border bg-card p-4 sm:p-6"
      aria-labelledby="finops-diagnostic-heading"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
        <div className="max-w-2xl">
          <div className="flex items-center gap-1.5 font-mono text-xs font-semibold text-saving">
            <Gauge size={13} aria-hidden="true" />
            <span>30-Second FinOps ROI Diagnostic</span>
          </div>
          <h2 id="finops-diagnostic-heading" className="mt-1 text-xl font-semibold text-foreground">
            Size Your Recoverable AI Spend Before Opening a Spreadsheet
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Dial in your monthly API bill and current cache/tier posture. Estimates apply a
            CFO-defensible 22% overlap haircut and route directly to the highest-impact Atlas tools.
          </p>
          {loadedFromShare && (
            <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-saving">
              <Link2 size={12} aria-hidden="true" />
              <span>Loaded from shared ROI diagnostic link — edits remain local.</span>
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleCopyShareLink()}
            className="secondary-action min-h-11 whitespace-nowrap text-xs"
          >
            {copiedLink ? (
              <Check size={14} className="text-saving" aria-hidden="true" />
            ) : (
              <Link2 size={14} aria-hidden="true" />
            )}
            <span>{copiedLink ? "Link Copied" : "Share Link"}</span>
          </button>
          <button
            type="button"
            onClick={handleSyncWorkspace}
            className="secondary-action min-h-11 whitespace-nowrap text-xs"
          >
            {synced ? (
              <Check size={14} className="text-saving" aria-hidden="true" />
            ) : (
              <RefreshCw size={14} aria-hidden="true" />
            )}
            <span>{synced ? "Synced to Workspace" : "Sync Spend"}</span>
          </button>
          <Link
            to="/calculator"
            search={{
              cache: Math.min(95, Math.max(input.currentCacheHitPct, 45)),
              cheap: Math.min(95, Math.max(input.cheapTierSharePct, 55)),
              goal: "cut-bill",
            }}
            className="secondary-action min-h-11 whitespace-nowrap text-xs"
          >
            <Calculator size={14} aria-hidden="true" />
            <span>Open Calculator</span>
          </Link>
          <button
            type="button"
            onClick={handleAddToTray}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90 whitespace-nowrap"
          >
            {addedToTray ? (
              <Check size={14} aria-hidden="true" />
            ) : (
              <Briefcase size={14} aria-hidden="true" />
            )}
            <span>{addedToTray ? "Added to Case Tray" : "Add to Business Case"}</span>
          </button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="grid content-start gap-4 rounded-lg border border-border bg-surface-1 p-4 lg:col-span-5">
          <div className="grid gap-1.5">
            <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
              <label htmlFor="diag-monthly-spend">Monthly AI Spend (USD)</label>
              <span className="font-mono text-sm font-semibold text-foreground tabular-nums">
                {formatMoney(input.monthlyAiSpendUsd)}
              </span>
            </div>
            <input
              id="diag-monthly-spend"
              type="range"
              min={1000}
              max={250000}
              step={1000}
              value={Math.min(250000, input.monthlyAiSpendUsd)}
              onChange={(e) =>
                setInput((prev) => ({
                  ...prev,
                  monthlyAiSpendUsd: Math.max(500, Number(e.target.value) || 500),
                }))
              }
              className="h-2 w-full cursor-pointer accent-primary"
            />
            <input
              type="number"
              min={500}
              step={1000}
              aria-label="Exact monthly AI spend in USD"
              value={input.monthlyAiSpendUsd}
              onChange={(e) =>
                setInput((prev) => ({
                  ...prev,
                  monthlyAiSpendUsd: Math.max(500, Number(e.target.value) || 500),
                }))
              }
              className="min-h-11 rounded-md border border-border bg-card px-2.5 font-mono text-sm text-foreground"
            />
          </div>

          <div className="grid gap-1.5">
            <span className="text-xs font-medium text-muted-foreground">Primary Workload</span>
            <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Primary workload">
              {WORKLOAD_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={input.workload === opt.id}
                  onClick={() => setInput((prev) => ({ ...prev, workload: opt.id }))}
                  className={`min-h-11 rounded-md border px-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    input.workload === opt.id
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-card text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="grid gap-1 text-xs font-medium text-muted-foreground">
              Cache Hit Rate (%)
              <input
                type="number"
                min={0}
                max={95}
                value={input.currentCacheHitPct}
                onChange={(e) =>
                  setInput((prev) => ({
                    ...prev,
                    currentCacheHitPct: Math.min(95, Math.max(0, Number(e.target.value) || 0)),
                  }))
                }
                className="min-h-11 rounded-md border border-border bg-card px-2.5 font-mono text-sm text-foreground"
              />
            </label>
            <label className="grid gap-1 text-xs font-medium text-muted-foreground">
              Small/Mini Share (%)
              <input
                type="number"
                min={0}
                max={95}
                value={input.cheapTierSharePct}
                onChange={(e) =>
                  setInput((prev) => ({
                    ...prev,
                    cheapTierSharePct: Math.min(95, Math.max(0, Number(e.target.value) || 0)),
                  }))
                }
                className="min-h-11 rounded-md border border-border bg-card px-2.5 font-mono text-sm text-foreground"
              />
            </label>
          </div>

          <label className="inline-flex min-h-11 cursor-pointer items-center gap-2.5 rounded-md border border-border bg-card px-3 text-xs font-medium text-foreground">
            <input
              type="checkbox"
              checked={input.hasCircuitBreakers}
              onChange={(e) =>
                setInput((prev) => ({ ...prev, hasCircuitBreakers: e.target.checked }))
              }
              className="h-4 w-4 rounded border-border text-primary"
            />
            <span>Gateway per-minute budget circuit breakers already deployed</span>
          </label>
        </div>

        <div className="grid content-start gap-4 lg:col-span-7">
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 tabular-nums">
            <div className="rounded-lg border border-saving/40 bg-saving/10 p-3">
              <div className="text-[11px] font-medium text-saving">Est. Monthly Savings</div>
              <div className="mt-1 font-mono text-lg font-semibold text-saving sm:text-xl">
                {formatMoney(result.conservativeMonthlySavingsUsd)}
              </div>
              <div className="mt-0.5 text-[11px] text-saving">
                -{result.savingsPct.toFixed(1)}% net cut
              </div>
            </div>
            <div className="rounded-lg border border-border bg-surface-1 p-3">
              <div className="text-[11px] font-medium text-muted-foreground">Annualized Impact</div>
              <div className="mt-1 font-mono text-lg font-semibold text-money-text sm:text-xl">
                {formatMoney(result.conservativeAnnualSavingsUsd)}
              </div>
              <div className="mt-0.5 text-[11px] text-muted-foreground">12-month run-rate</div>
            </div>
            <div className="rounded-lg border border-border bg-surface-1 p-3">
              <div className="text-[11px] font-medium text-muted-foreground">Posture</div>
              <div
                className={`mt-1 text-base font-semibold sm:text-lg ${
                  result.postureLabel === "High Leakage"
                    ? "text-risk"
                    : result.postureLabel === "Optimization Ready"
                      ? "text-money-text"
                      : "text-saving"
                }`}
              >
                {result.postureLabel}
              </div>
              <div className="mt-0.5 text-[11px] text-muted-foreground">
                Target {formatMoney(result.optimizedMonthlySpendUsd)}/mo
              </div>
            </div>
            <div className="rounded-lg border border-border bg-surface-1 p-3">
              <div className="text-[11px] font-medium text-muted-foreground">Est. Payback</div>
              <div className="mt-1 font-mono text-lg font-semibold text-foreground sm:text-xl">
                {result.paybackWeeks} wks
              </div>
              <div className="mt-0.5 text-[11px] text-muted-foreground">eng sprint recovery</div>
            </div>
          </div>

          <div className="grid gap-2.5 rounded-lg border border-border bg-surface-1 p-3.5">
            <div className="flex items-center justify-between text-xs font-semibold text-foreground">
              <span>Savings Lever Attribution (Pre-Haircut Gross)</span>
              <span className="font-mono text-[11px] font-normal text-muted-foreground">
                22% overlap haircut applied to total
              </span>
            </div>
            <div className="grid gap-2 tabular-nums">
              {leverRows.map((row) => {
                const pct = Math.min(100, Math.round((row.usd / totalLeverSum) * 100));
                return (
                  <div key={row.label} className="grid gap-1 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">{row.label}</span>
                      <span className="font-mono font-semibold text-foreground">
                        {formatMoney(row.usd)}/mo
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-border/60">
                      <div
                        className="h-full rounded-full bg-saving transition-all"
                        style={{ width: `${Math.max(4, pct)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid gap-2 sm:grid-cols-3">
            {result.topActions.map((action) => (
              <Link
                key={action.title}
                to={action.to}
                hash={action.hash}
                search={action.search}
                className="group flex min-h-11 flex-col justify-between gap-2 rounded-lg border border-border bg-surface-1 p-3 text-xs transition-colors hover:border-primary/60 hover:bg-card"
              >
                <div>
                  <div className="flex items-center justify-between gap-1 font-mono text-[11px] font-semibold text-saving tabular-nums">
                    <span>+{formatMoney(action.impactUsdPerMonth)}/mo</span>
                    <ShieldCheck size={12} aria-hidden="true" />
                  </div>
                  <div className="mt-1 font-semibold text-foreground">{action.title}</div>
                  <p className="mt-1 m-0 text-[11px] leading-snug text-muted-foreground">
                    {action.detail}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 font-semibold text-primary group-hover:underline">
                  <span>Open tool</span>
                  <ArrowRight size={12} aria-hidden="true" />
                </span>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
