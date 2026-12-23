import { useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Plus, RotateCcw, Trash2 } from "lucide-react";
import { useWorkspace } from "@/components/WorkspaceProvider";
import {
  DEFAULT_TEAM_BUDGET_CAPS,
  evaluateTeamBudgets,
  type TeamBudgetCap,
} from "@/lib/team-budgets";
import type { TokenRun } from "@/types/token-tracker.types";
import { cn } from "@/lib/utils";

export function TeamBudgetsPanel({
  runs,
  fallbackMonthlySpendUsd,
}: {
  runs: readonly TokenRun[];
  fallbackMonthlySpendUsd: number;
}) {
  const { profile, updateProfile, formatMoney } = useWorkspace();
  const [newSlug, setNewSlug] = useState("");
  const [newCapUsd, setNewCapUsd] = useState(10_000);
  const [newWarnPct, setNewWarnPct] = useState(80);

  const summary = useMemo(
    () =>
      evaluateTeamBudgets({
        caps: profile.teamBudgets,
        runs,
        fallbackMonthlySpendUsd,
      }),
    [profile.teamBudgets, runs, fallbackMonthlySpendUsd],
  );

  const updateCap = (id: string, patch: Partial<TeamBudgetCap>) => {
    updateProfile({
      teamBudgets: profile.teamBudgets.map((item) =>
        item.id === id ? { ...item, ...patch } : item,
      ),
    });
  };

  const addTeamBudget = () => {
    const cleanSlug = newSlug.trim().toLowerCase().replace(/\s+/g, "-");
    if (!cleanSlug) return;
    if (profile.teamBudgets.some((b) => b.teamSlug.toLowerCase() === cleanSlug)) return;
    const entry: TeamBudgetCap = {
      id: `tb-${Date.now().toString(36)}`,
      teamSlug: cleanSlug,
      monthlyCapUsd: Math.max(100, Math.round(newCapUsd)),
      warnAtPct: Math.min(99, Math.max(20, Math.round(newWarnPct))),
    };
    updateProfile({ teamBudgets: [...profile.teamBudgets, entry] });
    setNewSlug("");
  };

  const removeTeamBudget = (id: string) => {
    updateProfile({
      teamBudgets: profile.teamBudgets.filter((b) => b.id !== id),
    });
  };

  const resetDefaults = () => {
    updateProfile({
      teamBudgets: DEFAULT_TEAM_BUDGET_CAPS.map((item) => ({ ...item })),
    });
  };

  return (
    <section className="stack" aria-labelledby="team-budgets-heading">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow mb-1">Showback Guardrails · Synced to Policy &amp; Backup</p>
          <h2 id="team-budgets-heading" className="m-0 text-2xl font-semibold">
            Team budget caps &amp; variance alerts
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {runs.length > 0
              ? `Matching live Token Tracker runs across ${profile.teamBudgets.length} workload budgets. Updates export to LiteLLM/Portkey policies and Unified Backup.`
              : "Assign monthly spend limits per team/workload slug. Add Tracker runs to switch variance from Workspace estimates to live telemetry."}
          </p>
        </div>

        <button
          type="button"
          onClick={resetDefaults}
          className="secondary-action whitespace-nowrap text-xs"
        >
          <RotateCcw size={14} aria-hidden="true" />
          <span>Reset default teams</span>
        </button>
      </div>

      <div className="grid gap-3 rounded-xl border border-border bg-card p-4 tabular-nums sm:grid-cols-3">
        <div>
          <div className="text-xs text-muted-foreground">
            Total allocated cap ({profile.currency})
          </div>
          <div className="mt-1 font-mono text-xl font-semibold text-foreground">
            {formatMoney(summary.totalCapUsd, { applyDiscount: false })}
          </div>
        </div>
        <div>
          <div className="text-xs text-muted-foreground">
            {runs.length > 0 ? "Tracked spend matched" : "Estimated workload burn"}
          </div>
          <div className="mt-1 font-mono text-xl font-semibold text-foreground">
            {formatMoney(summary.totalAllocatedSpendUsd, { applyDiscount: false })}
          </div>
        </div>
        <div>
          <div className="text-xs text-muted-foreground">Active variance status</div>
          <div
            className={cn(
              "mt-1 text-base font-semibold",
              summary.overBudgetCount > 0
                ? "text-risk"
                : summary.watchCount > 0
                  ? "text-money-text"
                  : "text-saving",
            )}
          >
            {summary.overBudgetCount > 0
              ? `${summary.overBudgetCount} over budget · ${summary.watchCount} watch`
              : summary.watchCount > 0
                ? `${summary.watchCount} approaching threshold`
                : "All teams within cap"}
          </div>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <table className="w-full min-w-[740px] border-collapse text-left text-sm tabular-nums">
          <thead>
            <tr className="border-b border-border text-xs text-muted-foreground">
              <th className="p-3.5 font-semibold text-foreground">Team / Workload slug</th>
              <th className="p-3.5 font-semibold text-foreground">Monthly Cap ($)</th>
              <th className="p-3.5 font-semibold text-foreground">Warn @ (%)</th>
              <th className="p-3.5 font-semibold text-foreground">Observed Spend</th>
              <th className="p-3.5 font-semibold text-foreground">Utilization</th>
              <th className="p-3.5 font-semibold text-foreground">Status</th>
              <th className="p-3.5 text-right font-semibold text-foreground">Action</th>
            </tr>
          </thead>
          <tbody>
            {summary.evaluations.map((row) => {
              const clampedPct = Math.min(100, Math.max(0, row.utilizationPct));
              return (
                <tr key={row.cap.id} className="border-b border-border last:border-b-0">
                  <td className="p-3.5 font-mono text-xs font-semibold text-foreground">
                    {row.cap.teamSlug}
                  </td>
                  <td className="p-3.5">
                    <input
                      type="number"
                      min={100}
                      step={500}
                      aria-label={`Monthly cap for ${row.cap.teamSlug}`}
                      value={row.cap.monthlyCapUsd}
                      onChange={(e) =>
                        updateCap(row.cap.id, {
                          monthlyCapUsd: Math.max(100, Number(e.target.value) || 100),
                        })
                      }
                      className="w-28 rounded-md border border-border bg-surface-1 px-2.5 py-1 font-mono text-xs text-foreground"
                    />
                  </td>
                  <td className="p-3.5">
                    <input
                      type="number"
                      min={20}
                      max={99}
                      aria-label={`Warning threshold for ${row.cap.teamSlug}`}
                      value={row.cap.warnAtPct}
                      onChange={(e) =>
                        updateCap(row.cap.id, {
                          warnAtPct: Math.min(99, Math.max(20, Number(e.target.value) || 80)),
                        })
                      }
                      className="w-20 rounded-md border border-border bg-surface-1 px-2.5 py-1 font-mono text-xs text-foreground"
                    />
                  </td>
                  <td className="p-3.5 font-mono text-xs text-foreground">
                    {formatMoney(row.actualSpendUsd, { applyDiscount: false })}
                  </td>
                  <td className="p-3.5">
                    <div className="flex items-center gap-2">
                      <svg
                        viewBox="0 0 100 8"
                        className="h-2 w-24 shrink-0 overflow-hidden rounded-full bg-surface-3"
                        aria-hidden="true"
                      >
                        <rect
                          x={0}
                          y={0}
                          width={clampedPct}
                          height={8}
                          rx={4}
                          className={
                            row.status === "over-budget"
                              ? "fill-risk"
                              : row.status === "watch"
                                ? "fill-money"
                                : "fill-saving"
                          }
                        />
                      </svg>
                      <span className="font-mono text-xs text-muted-foreground">
                        {row.utilizationPct.toFixed(0)}%
                      </span>
                    </div>
                  </td>
                  <td className="p-3.5 text-xs font-semibold">
                    <span
                      className={cn(
                        "inline-flex items-center gap-1",
                        row.status === "over-budget"
                          ? "text-risk"
                          : row.status === "watch"
                            ? "text-money-text"
                            : "text-saving",
                      )}
                    >
                      {row.status === "ok" ? (
                        <CheckCircle2 size={13} aria-hidden="true" />
                      ) : (
                        <AlertTriangle size={13} aria-hidden="true" />
                      )}
                      {row.status === "over-budget"
                        ? "Over budget"
                        : row.status === "watch"
                          ? "Watch"
                          : "On track"}
                    </span>
                  </td>
                  <td className="p-3.5 text-right">
                    <button
                      type="button"
                      onClick={() => removeTeamBudget(row.cap.id)}
                      aria-label={`Remove ${row.cap.teamSlug} budget`}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-surface-2 hover:text-risk"
                    >
                      <Trash2 size={14} aria-hidden="true" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        <div className="flex flex-wrap items-end gap-3 border-t border-border bg-surface-1 p-4">
          <label className="grid gap-1 text-xs text-muted-foreground">
            Team / workload slug
            <input
              type="text"
              value={newSlug}
              onChange={(e) => setNewSlug(e.target.value)}
              placeholder="e.g. rag-search"
              className="w-44 rounded-md border border-border bg-card px-2.5 py-1.5 font-mono text-xs text-foreground"
            />
          </label>
          <label className="grid gap-1 text-xs text-muted-foreground">
            Cap (USD)
            <input
              type="number"
              min={100}
              step={500}
              value={newCapUsd}
              onChange={(e) => setNewCapUsd(Math.max(100, Number(e.target.value) || 1000))}
              className="w-28 rounded-md border border-border bg-card px-2.5 py-1.5 font-mono text-xs text-foreground"
            />
          </label>
          <label className="grid gap-1 text-xs text-muted-foreground">
            Warn (%)
            <input
              type="number"
              min={20}
              max={99}
              value={newWarnPct}
              onChange={(e) =>
                setNewWarnPct(Math.min(99, Math.max(20, Number(e.target.value) || 80)))
              }
              className="w-20 rounded-md border border-border bg-card px-2.5 py-1.5 font-mono text-xs text-foreground"
            />
          </label>
          <button
            type="button"
            onClick={addTeamBudget}
            className="primary-action button-action whitespace-nowrap !py-1.5 !px-3 text-xs"
          >
            <Plus size={14} aria-hidden="true" />
            <span>Add team budget</span>
          </button>
        </div>
      </div>
    </section>
  );
}
