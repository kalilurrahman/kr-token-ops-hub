import { CheckSquare, Printer, RotateCcw, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useWorkspace } from "@/components/WorkspaceProvider";

export interface RoadmapPhaseTask {
  id: string;
  phaseId: "30" | "60" | "90";
  phaseTitle: string;
  title: string;
  detail: string;
  impactWeight: number;
}

export const ROADMAP_PROGRESS_TASKS: readonly RoadmapPhaseTask[] = [
  {
    id: "rm-30-1",
    phaseId: "30",
    phaseTitle: "Days 1–30: Discover & Baseline",
    title: "Deploy OTel GenAI telemetry & FOCUS 1.2 tags",
    detail: "Capture tenant, environment, workflow, and caching metadata on every gateway call.",
    impactWeight: 15,
  },
  {
    id: "rm-30-2",
    phaseId: "30",
    phaseTitle: "Days 1–30: Discover & Baseline",
    title: "Establish baseline run-rate and unit economics",
    detail: "Calculate cost per 1M tokens and establish cost per accepted business outcome.",
    impactWeight: 15,
  },
  {
    id: "rm-60-1",
    phaseId: "60",
    phaseTitle: "Days 31–60: Measure & Govern",
    title: "Set team budget caps & circuit-breaker rules",
    detail: "Enforce soft alerts at 80% and hard blocks at 100% of team token quotas.",
    impactWeight: 20,
  },
  {
    id: "rm-60-2",
    phaseId: "60",
    phaseTitle: "Days 61–90: Optimize & Scale",
    title: "Implement deterministic prompt prefix caching",
    detail:
      "Freeze static instructions and tool schemas at the prompt head to capture ~90% read discounts.",
    impactWeight: 25,
  },
  {
    id: "rm-90-1",
    phaseId: "90",
    phaseTitle: "Days 61–90: Optimize & Scale",
    title: "Deploy two-tier model cascade & batch arbitrage",
    detail:
      "Shift 70% of extraction and classification to utility models or 50%-discounted Batch APIs.",
    impactWeight: 25,
  },
];

export function computeRoadmapProgress(checkedIds: readonly string[]) {
  const checkedSet = new Set(checkedIds);
  const totalWeight = ROADMAP_PROGRESS_TASKS.reduce((sum, t) => sum + t.impactWeight, 0);
  const earnedWeight = ROADMAP_PROGRESS_TASKS.reduce(
    (sum, t) => sum + (checkedSet.has(t.id) ? t.impactWeight : 0),
    0,
  );
  const completedCount = ROADMAP_PROGRESS_TASKS.filter((t) => checkedSet.has(t.id)).length;
  const pct = totalWeight > 0 ? Math.round((earnedWeight / totalWeight) * 100) : 0;
  const stage =
    pct >= 80
      ? "Scaling & Review"
      : pct >= 50
        ? "Optimization Active"
        : pct >= 20
          ? "Baseline Built"
          : "Charter & Align";
  return { earnedWeight, totalWeight, completedCount, pct, stage };
}

export function RoadmapProgressTracker() {
  const { profile, updateProfile } = useWorkspace();
  const checkedSet = new Set(profile.checkedPlaybookItems);
  const progress = computeRoadmapProgress(profile.checkedPlaybookItems);

  const toggleTask = (id: string) => {
    const next = new Set(profile.checkedPlaybookItems);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    updateProfile({ checkedPlaybookItems: Array.from(next) });
  };

  const resetProgress = () => {
    const ids = new Set(ROADMAP_PROGRESS_TASKS.map((t) => t.id));
    updateProfile({
      checkedPlaybookItems: profile.checkedPlaybookItems.filter((id) => !ids.has(id)),
    });
  };

  return (
    <section
      id="roadmap-progress-tracker"
      aria-labelledby="roadmap-progress-heading"
      className="rounded-2xl border border-border bg-card p-5 sm:p-6 print-keep"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
        <div>
          <p className="eyebrow mb-1 inline-flex items-center gap-1.5">
            <CheckSquare size={13} className="text-saving" aria-hidden="true" />
            Saved locally &amp; in Unified Backup
          </p>
          <h2
            id="roadmap-progress-heading"
            className="m-0 flex items-center gap-2 text-xl font-semibold text-foreground"
          >
            <Sparkles size={18} className="text-primary" aria-hidden="true" />
            <span>Interactive Roadmap Progress &amp; Milestone Tracker</span>
          </h2>
          <p className="mt-1 m-0 text-xs text-muted-foreground">
            Check off key execution milestones across your 30/60/90-day plan to track operational
            progress in real time.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="min-h-10 whitespace-nowrap"
            onClick={() => window.print()}
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            <span>Print Progress</span>
          </Button>
          {progress.completedCount > 0 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-10 whitespace-nowrap"
              onClick={resetProgress}
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>Reset</span>
            </Button>
          )}
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2.5 lg:grid-cols-4 tabular-nums">
        <div className="rounded-lg border border-border bg-surface-1 p-3">
          <div className="text-[11px] font-medium text-muted-foreground">Execution Progress</div>
          <div className="mt-0.5 font-mono text-lg font-bold text-saving">{progress.pct}%</div>
        </div>
        <div className="rounded-lg border border-border bg-surface-1 p-3">
          <div className="text-[11px] font-medium text-muted-foreground">Current Stage</div>
          <div className="mt-0.5 text-sm font-bold text-foreground">{progress.stage}</div>
        </div>
        <div className="rounded-lg border border-border bg-surface-1 p-3">
          <div className="text-[11px] font-medium text-muted-foreground">Milestones Met</div>
          <div className="mt-0.5 font-mono text-lg font-bold text-foreground">
            {progress.completedCount}/{ROADMAP_PROGRESS_TASKS.length}
          </div>
        </div>
        <div className="rounded-lg border border-border bg-surface-1 p-3">
          <div className="text-[11px] font-medium text-muted-foreground">Impact Weight</div>
          <div className="mt-0.5 font-mono text-lg font-bold text-money-text">
            {progress.earnedWeight}/{progress.totalWeight} pts
          </div>
        </div>
      </div>

      <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
        <svg viewBox="0 0 100 8" preserveAspectRatio="none" className="h-2 w-full">
          <rect
            x={0}
            y={0}
            width={Math.min(100, Math.max(0, progress.pct))}
            height={8}
            rx={4}
            className="fill-saving"
          />
        </svg>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {ROADMAP_PROGRESS_TASKS.map((task) => {
          const isChecked = checkedSet.has(task.id);
          return (
            <label
              key={task.id}
              className={`flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border p-3.5 text-sm transition-colors print-keep ${
                isChecked
                  ? "border-saving/50 bg-saving-fill"
                  : "border-border bg-surface-1 hover:border-primary/40"
              }`}
            >
              <input
                type="checkbox"
                checked={isChecked}
                onChange={() => toggleTask(task.id)}
                className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
              />
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="font-mono text-[11px] text-muted-foreground">
                    {task.phaseTitle.split(":")[0]}
                  </span>
                  <span className="shrink-0 font-mono text-[11px] font-semibold text-money-text tabular-nums">
                    +{task.impactWeight} pts
                  </span>
                </span>
                <span
                  className={`mt-1 block font-medium ${
                    isChecked ? "text-muted-foreground line-through" : "text-foreground"
                  }`}
                >
                  {task.title}
                </span>
                <span className="mt-0.5 block text-xs text-muted-foreground">{task.detail}</span>
              </span>
            </label>
          );
        })}
      </div>
    </section>
  );
}
