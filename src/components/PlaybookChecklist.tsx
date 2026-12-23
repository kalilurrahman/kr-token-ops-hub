import { CheckSquare, RotateCcw } from "lucide-react";
import { useWorkspace } from "@/components/WorkspaceProvider";

export interface PlaybookChecklistItem {
  id: string;
  label: string;
  detail: string;
  impact?: string;
}

interface PlaybookChecklistProps {
  title: string;
  subtitle: string;
  items: readonly PlaybookChecklistItem[];
}

export function PlaybookChecklist({ title, subtitle, items }: PlaybookChecklistProps) {
  const { profile, updateProfile } = useWorkspace();
  const checkedSet = new Set(profile.checkedPlaybookItems);
  const doneCount = items.filter((item) => checkedSet.has(item.id)).length;
  const pct = items.length > 0 ? Math.round((doneCount / items.length) * 100) : 0;

  const toggle = (id: string) => {
    const next = new Set(profile.checkedPlaybookItems);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    updateProfile({ checkedPlaybookItems: Array.from(next) });
  };

  const resetGroup = () => {
    const ids = new Set(items.map((i) => i.id));
    updateProfile({
      checkedPlaybookItems: profile.checkedPlaybookItems.filter((id) => !ids.has(id)),
    });
  };

  return (
    <section aria-label={title} className="mt-10 rounded-xl border border-border bg-card p-6">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
        <div>
          <p className="eyebrow mb-1 inline-flex items-center gap-1.5">
            <CheckSquare size={13} className="text-saving" aria-hidden="true" />
            Saved locally &amp; in Unified Backup
          </p>
          <h2 className="m-0 text-xl font-semibold text-foreground">{title}</h2>
          <p className="mt-1 mb-0 text-xs text-muted-foreground">{subtitle}</p>
        </div>
        <div className="flex items-center gap-3 text-xs tabular-nums">
          <span className="font-mono font-semibold text-money-text">
            {doneCount}/{items.length} ({pct}%)
          </span>
          {doneCount > 0 && (
            <button
              type="button"
              onClick={resetGroup}
              className="inline-flex items-center gap-1 text-muted-foreground transition-colors hover:text-foreground"
            >
              <RotateCcw size={12} aria-hidden="true" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
        {items.map((item) => {
          const isChecked = checkedSet.has(item.id);
          return (
            <label
              key={item.id}
              className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm transition-colors ${
                isChecked
                  ? "border-saving/50 bg-saving-fill"
                  : "border-border bg-surface-1 hover:border-border/80"
              }`}
            >
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 shrink-0"
                checked={isChecked}
                onChange={() => toggle(item.id)}
              />
              <span className="min-w-0">
                <span
                  className={`block font-medium ${
                    isChecked ? "line-through text-muted-foreground" : "text-foreground"
                  }`}
                >
                  {item.label}
                </span>
                <span className="mt-0.5 block text-xs text-muted-foreground">{item.detail}</span>
                {item.impact && (
                  <span className="mt-1 block font-mono text-[11px] text-saving">
                    Typical lever: {item.impact}
                  </span>
                )}
              </span>
            </label>
          );
        })}
      </div>
    </section>
  );
}
