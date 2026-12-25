import { useMemo } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { renderAdviceMarkdown } from "@/lib/advice-markdown";
import { totalTokens } from "@/lib/token-tracker";
import type { TokenRun } from "@/types/token-tracker.types";

const money = (value: number) =>
  `$${value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 6 })}`;

export function TokenRunHistory({
  runs,
  onEdit,
  onDelete,
}: {
  runs: TokenRun[];
  onEdit: (run: TokenRun) => void;
  onDelete: (run: TokenRun) => void;
}) {
  const { profile } = useWorkspace();
  const initiativeMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of profile.businessCaseItems) {
      map.set(item.id, item.title);
    }
    return map;
  }, [profile.businessCaseItems]);

  return (
    <section className="grid gap-4" aria-labelledby="run-history-title">
      <div>
        <p className="eyebrow">Audit trail</p>
        <h2 id="run-history-title" className="m-0">
          Logged runs
        </h2>
      </div>
      {runs.length === 0 ? (
        <p className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-5 text-[var(--muted)]">
          No runs match these filters.
        </p>
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-2">
          {runs.map((run) => {
            const tokenSavings = totalTokens(run.baseline) - totalTokens(run.actual);
            const costSavings = run.baselineCostUsd - run.actualCostUsd;
            const linkedTitle = run.initiativeId ? initiativeMap.get(run.initiativeId) : undefined;
            return (
              <article className="resource-card min-w-0 break-words" key={run.id}>
                <header className="flex items-start justify-between gap-3">
                  <div>
                    <p className="eyebrow">
                      {run.runDate} · {run.workload}
                    </p>
                    <h3>{run.name}</h3>
                    <p className="m-0 text-sm text-[var(--muted)]">
                      {run.model || "Model not recorded"} ·{" "}
                      {run.source === "trace-adviser" ? "Trace adviser" : "Manual entry"} ·{" "}
                      {run.baselineMode === "previous-run"
                        ? "Previous-run baseline"
                        : run.baselineMode === "workload"
                          ? "Fixed workload baseline"
                          : "Custom baseline"}
                    </p>
                    {run.initiativeId && (
                      <p className="mt-1 m-0 text-xs text-money-text">
                        Initiative: {linkedTitle ?? "Removed from Case Tray"}
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Edit ${run.name}`}
                      title="Edit run"
                      onClick={() => onEdit(run)}
                    >
                      <Pencil />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Delete ${run.name}`}
                      title="Delete run"
                      onClick={() => onDelete(run)}
                    >
                      <Trash2 />
                    </Button>
                  </div>
                </header>
                <dl className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <dt className="text-sm text-[var(--muted)]">Actual / baseline tokens</dt>
                    <dd className="to-metric">
                      {totalTokens(run.actual).toLocaleString()} /{" "}
                      {totalTokens(run.baseline).toLocaleString()}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-sm text-[var(--muted)]">Actual / baseline cost</dt>
                    <dd className="to-metric">
                      {money(run.actualCostUsd)} / {money(run.baselineCostUsd)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-sm text-[var(--muted)]">Tokens avoided</dt>
                    <dd className={`to-metric ${tokenSavings >= 0 ? "text-saving" : "text-risk"}`}>
                      {tokenSavings.toLocaleString()}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-sm text-[var(--muted)]">Cost savings</dt>
                    <dd className={`to-metric ${costSavings >= 0 ? "text-saving" : "text-risk"}`}>
                      {money(costSavings)}
                    </dd>
                  </div>
                </dl>
                {run.controls && (
                  <p className="text-sm">
                    <strong>Controls:</strong> {run.controls}
                  </p>
                )}
                {run.findings && (
                  <details>
                    <summary className="cursor-pointer font-semibold">Findings and notes</summary>
                    {run.source === "trace-adviser" ? (
                      <div
                        className="guide advice-output mt-3"
                        dangerouslySetInnerHTML={{ __html: renderAdviceMarkdown(run.findings) }}
                      />
                    ) : (
                      <p className="mt-3 whitespace-pre-wrap text-sm text-[var(--muted)]">
                        {run.findings}
                      </p>
                    )}
                  </details>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
