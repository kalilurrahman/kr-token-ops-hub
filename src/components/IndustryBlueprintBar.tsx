import { useWorkspace } from "@/components/WorkspaceProvider";
import { INDUSTRY_BLUEPRINTS, type IndustryBlueprint } from "@/lib/industry-blueprints";

export function IndustryBlueprintBar({
  compact = false,
  onApplied,
}: {
  compact?: boolean;
  onApplied?: (blueprint: IndustryBlueprint) => void;
}) {
  const { profile, updateProfile } = useWorkspace();

  const applyBlueprint = (bp: IndustryBlueprint) => {
    updateProfile({
      ...bp.profilePatch,
      activeBlueprintId: bp.id,
    });
    onApplied?.(bp);
  };

  return (
    <section
      aria-label="One-click Industry Blueprints"
      className={
        compact
          ? "flex flex-wrap items-center justify-between gap-2 text-xs"
          : "rounded-xl border border-border bg-card p-4"
      }
    >
      <div className={compact ? "flex flex-wrap items-center gap-2" : "mb-3"}>
        <span
          className={
            compact ? "font-semibold text-foreground" : "text-sm font-semibold text-foreground"
          }
        >
          Industry Blueprints
        </span>
        {!compact && (
          <p className="mt-0.5 m-0 text-xs text-muted-foreground">
            Load a realistic workload preset to seed your spend, ZDR policy, maturity baseline, and
            adopted patterns across Atlas in one click.
          </p>
        )}
      </div>

      <div
        className={
          compact
            ? "flex flex-wrap items-center gap-1.5"
            : "grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4"
        }
        role="group"
        aria-label="Load industry blueprint preset"
      >
        {INDUSTRY_BLUEPRINTS.map((bp) => {
          const active = profile.activeBlueprintId === bp.id;
          if (compact) {
            return (
              <button
                key={bp.id}
                type="button"
                aria-pressed={active}
                onClick={() => applyBlueprint(bp)}
                className={`rounded-md border px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                  active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card text-muted-foreground hover:text-foreground"
                }`}
              >
                {bp.label}
              </button>
            );
          }
          return (
            <button
              key={bp.id}
              type="button"
              aria-pressed={active}
              onClick={() => applyBlueprint(bp)}
              className={`flex flex-col items-start gap-1 rounded-lg border p-3 text-left transition-colors ${
                active
                  ? "border-primary bg-surface-2"
                  : "border-border bg-surface-1 hover:bg-surface-2"
              }`}
            >
              <div className="flex w-full items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-foreground">{bp.label}</span>
                {active && <span className="font-mono text-saving">Active</span>}
              </div>
              <span className="text-xs leading-5 text-muted-foreground tabular-nums">
                {bp.summary}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
