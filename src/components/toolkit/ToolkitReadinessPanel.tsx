import { CheckSquare, Printer, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useWorkspace } from "@/components/WorkspaceProvider";

export interface ToolkitReadinessItem {
  id: string;
  pillar: "Instrumentation" | "Caching" | "Routing" | "Guardrails";
  title: string;
  detail: string;
  points: number;
}

export const TOOLKIT_READINESS_ITEMS: readonly ToolkitReadinessItem[] = [
  {
    id: "tk-otel-tags",
    pillar: "Instrumentation",
    title: "OTel GenAI & FOCUS tags active on gateway",
    detail: "Every API call emits tenant, feature, environment, and model SKU metadata.",
    points: 15,
  },
  {
    id: "tk-reasoning-meter",
    pillar: "Instrumentation",
    title: "Hidden reasoning & retry tokens metered",
    detail: "Separate visible output tokens from internal thinking tokens and retry spend.",
    points: 10,
  },
  {
    id: "tk-prefix-stable",
    pillar: "Caching",
    title: "Static system prompt & tool schema head",
    detail: "Dynamic timestamps, UUIDs, and retrieved chunks live strictly at the prompt tail.",
    points: 15,
  },
  {
    id: "tk-cache-ttl",
    pillar: "Caching",
    title: "Cache-write TTL matched to traffic cadence",
    detail: "5-minute vs. 1-hour cache windows verified for net-positive break-even.",
    points: 10,
  },
  {
    id: "tk-two-tier-routing",
    pillar: "Routing",
    title: "Two-tier utility / frontier model cascade",
    detail: "Routine extraction, classification, and triage bypass flagship pricing tiers.",
    points: 15,
  },
  {
    id: "tk-batch-offload",
    pillar: "Routing",
    title: "Async Batch API for non-interactive jobs",
    detail: "Evaluations, enrichment, and backfills run on 50%-discounted batch queues.",
    points: 10,
  },
  {
    id: "tk-hard-budget-cap",
    pillar: "Guardrails",
    title: "Soft (80%) and hard (100%) budget caps",
    detail: "Gateway blocks runaway retry loops with graceful fallback model policies.",
    points: 15,
  },
  {
    id: "tk-pr-cost-gate",
    pillar: "Guardrails",
    title: "Prompt & schema cost diff check in CI",
    detail: "Flag token-count regressions or broken cache prefixes before merge.",
    points: 10,
  },
];

export function computeToolkitReadinessScore(checkedIds: readonly string[]) {
  const checkedSet = new Set(checkedIds);
  const totalPoints = TOOLKIT_READINESS_ITEMS.reduce((sum, item) => sum + item.points, 0);
  const earnedPoints = TOOLKIT_READINESS_ITEMS.reduce(
    (sum, item) => sum + (checkedSet.has(item.id) ? item.points : 0),
    0,
  );
  const completedCount = TOOLKIT_READINESS_ITEMS.filter((item) => checkedSet.has(item.id)).length;
  const pct = totalPoints > 0 ? Math.round((earnedPoints / totalPoints) * 100) : 0;
  const tier =
    pct >= 85
      ? "Production-Ready"
      : pct >= 60
        ? "Optimized"
        : pct >= 30
          ? "Instrumented"
          : "Foundation";
  return { earnedPoints, totalPoints, completedCount, pct, tier };
}

export function ToolkitReadinessPanel() {
  const { profile, updateProfile } = useWorkspace();
  const checkedSet = new Set(profile.checkedPlaybookItems);
  const score = computeToolkitReadinessScore(profile.checkedPlaybookItems);

  const toggleItem = (id: string) => {
    const next = new Set(profile.checkedPlaybookItems);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    updateProfile({ checkedPlaybookItems: Array.from(next) });
  };

  const resetChecklist = () => {
    const ids = new Set(TOOLKIT_READINESS_ITEMS.map((item) => item.id));
    updateProfile({
      checkedPlaybookItems: profile.checkedPlaybookItems.filter((id) => !ids.has(id)),
    });
  };

  return (
    <section
      id="readiness-checklist"
      aria-labelledby="toolkit-readiness-heading"
      className="rounded-xl border border-border bg-card p-5 print-keep"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
        <div>
          <p className="eyebrow mb-1 inline-flex items-center gap-1.5">
            <CheckSquare size={13} className="text-saving" aria-hidden="true" />
            Saved locally &amp; in Unified Backup
          </p>
          <h2 id="toolkit-readiness-heading" className="m-0 text-lg font-semibold text-foreground">
            TokenOps Toolkit Readiness Checklist
          </h2>
          <p className="mt-1 m-0 text-xs text-muted-foreground">
            Verify core instrumentation, caching, routing, and guardrail controls before scaling
            production workloads.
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
            <span>Print Checklist</span>
          </Button>
          {score.completedCount > 0 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-10 whitespace-nowrap"
              onClick={resetChecklist}
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>Reset</span>
            </Button>
          )}
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2.5 lg:grid-cols-4 tabular-nums">
        <div className="rounded-lg border border-border bg-surface-1 p-3">
          <div className="text-[11px] font-medium text-muted-foreground">Readiness Score</div>
          <div className="mt-0.5 font-mono text-lg font-bold text-saving">{score.pct}%</div>
        </div>
        <div className="rounded-lg border border-border bg-surface-1 p-3">
          <div className="text-[11px] font-medium text-muted-foreground">Maturity Tier</div>
          <div className="mt-0.5 text-sm font-bold text-foreground">{score.tier}</div>
        </div>
        <div className="rounded-lg border border-border bg-surface-1 p-3">
          <div className="text-[11px] font-medium text-muted-foreground">Controls Verified</div>
          <div className="mt-0.5 font-mono text-lg font-bold text-foreground">
            {score.completedCount}/{TOOLKIT_READINESS_ITEMS.length}
          </div>
        </div>
        <div className="rounded-lg border border-border bg-surface-1 p-3">
          <div className="text-[11px] font-medium text-muted-foreground">Points Earned</div>
          <div className="mt-0.5 font-mono text-lg font-bold text-money-text">
            {score.earnedPoints}/{score.totalPoints}
          </div>
        </div>
      </div>

      <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
        <svg viewBox="0 0 100 8" preserveAspectRatio="none" className="h-2 w-full">
          <rect
            x={0}
            y={0}
            width={Math.min(100, Math.max(0, score.pct))}
            height={8}
            rx={4}
            className="fill-saving"
          />
        </svg>
      </div>

      <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
        {TOOLKIT_READINESS_ITEMS.map((item) => {
          const isChecked = checkedSet.has(item.id);
          return (
            <label
              key={item.id}
              className={`flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm transition-colors print-keep ${
                isChecked
                  ? "border-saving/50 bg-saving-fill"
                  : "border-border bg-surface-1 hover:border-primary/40"
              }`}
            >
              <input
                type="checkbox"
                checked={isChecked}
                onChange={() => toggleItem(item.id)}
                className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
              />
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                  <span
                    className={`font-medium ${
                      isChecked ? "text-muted-foreground line-through" : "text-foreground"
                    }`}
                  >
                    {item.title}
                  </span>
                  <span className="shrink-0 font-mono text-[11px] font-semibold text-money-text tabular-nums">
                    +{item.points}
                  </span>
                </span>
                <span className="mt-0.5 block text-xs text-muted-foreground">
                  {item.pillar} · {item.detail}
                </span>
              </span>
            </label>
          );
        })}
      </div>
    </section>
  );
}
