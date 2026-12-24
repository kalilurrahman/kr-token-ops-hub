import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Pin, PinOff, Plus, X } from "lucide-react";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { FAVORITE_TOOL_CATALOG } from "@/lib/favorite-tools";

/**
 * Slim cross-app Pinned Favorites Quick-Launch Bar persisted in WorkspaceProfile.
 * Allows 1-click access to favorite TokenOps tools from any non-Studio route.
 */
export function FavoritesQuickBar() {
  const { profile, updateProfile } = useWorkspace();
  const [pickerOpen, setPickerOpen] = useState(false);

  const pinnedIds = profile.favoriteTools;
  const pinnedTools = pinnedIds
    .map((id) => FAVORITE_TOOL_CATALOG.find((t) => t.id === id))
    .filter((t): t is NonNullable<typeof t> => Boolean(t));

  const togglePin = (id: string) => {
    const next = pinnedIds.includes(id)
      ? pinnedIds.filter((item) => item !== id)
      : [...pinnedIds, id].slice(0, 10);
    updateProfile({ favoriteTools: next });
  };

  return (
    <div
      role="region"
      aria-label="Pinned favorite tools"
      className="mb-4 flex items-center gap-2 rounded-lg border border-border bg-card/80 px-3 py-1.5 text-xs"
    >
      <span className="inline-flex shrink-0 items-center gap-1 font-mono font-semibold text-muted-foreground uppercase">
        <Pin size={12} className="text-primary" aria-hidden="true" />
        <span className="hidden sm:inline">Pinned</span>
      </span>

      <div className="flex min-w-0 flex-1 flex-nowrap items-center gap-1.5 overflow-x-auto py-0.5 [scrollbar-width:none] sm:flex-wrap sm:overflow-visible">
        {pinnedTools.length === 0 ? (
          <span className="whitespace-nowrap text-muted-foreground">No pinned tools yet.</span>
        ) : (
          pinnedTools.map((tool) => (
            <span
              key={tool.id}
              className="group inline-flex shrink-0 items-center overflow-hidden rounded-md border border-border bg-surface-1 transition-colors hover:border-primary/50"
            >
              <Link
                to={tool.to}
                hash={tool.hash}
                search={tool.search}
                className="inline-flex min-h-8 items-center px-2.5 font-medium text-foreground hover:text-primary whitespace-nowrap sm:min-h-7 sm:px-2"
              >
                {tool.label}
              </Link>
              <button
                type="button"
                onClick={() => togglePin(tool.id)}
                className="inline-flex min-h-8 min-w-7 items-center justify-center border-l border-border px-1.5 text-muted-foreground hover:bg-risk/10 hover:text-risk sm:min-h-7 sm:min-w-6 sm:px-1"
                aria-label={`Unpin ${tool.label}`}
                title={`Unpin ${tool.label}`}
              >
                <X size={11} aria-hidden="true" />
              </button>
            </span>
          ))
        )}
      </div>

      <div className="relative shrink-0">
        <button
          type="button"
          onClick={() => setPickerOpen((prev) => !prev)}
          aria-expanded={pickerOpen}
          className="inline-flex min-h-8 items-center gap-1 rounded-md border border-border bg-surface-1 px-2.5 font-medium text-muted-foreground hover:border-primary/50 hover:text-foreground whitespace-nowrap sm:min-h-7 sm:px-2"
        >
          {pickerOpen ? (
            <PinOff size={11} aria-hidden="true" />
          ) : (
            <Plus size={11} aria-hidden="true" />
          )}
          <span>{pickerOpen ? "Done" : "Pin Tool"}</span>
        </button>

        {pickerOpen && (
          <div className="absolute right-0 z-40 mt-2 w-72 rounded-xl border border-border bg-card p-3 shadow-xl">
            <div className="mb-2 flex items-center justify-between text-xs font-semibold text-foreground">
              <span>Pin Favorites (up to 10)</span>
              <span className="font-mono text-muted-foreground">{pinnedIds.length}/10</span>
            </div>
            <div className="max-h-64 space-y-1 overflow-y-auto pr-1">
              {FAVORITE_TOOL_CATALOG.map((tool) => {
                const isPinned = pinnedIds.includes(tool.id);
                return (
                  <button
                    key={tool.id}
                    type="button"
                    onClick={() => togglePin(tool.id)}
                    className={`flex w-full items-center justify-between rounded-md border px-2.5 py-1.5 text-left text-xs transition-colors ${
                      isPinned
                        ? "border-primary/40 bg-primary/10 text-primary"
                        : "border-transparent bg-surface-1 text-foreground hover:border-border"
                    }`}
                  >
                    <span className="truncate font-medium">{tool.label}</span>
                    <span className="ml-2 shrink-0 text-[10px] text-muted-foreground uppercase">
                      {isPinned ? "Pinned" : tool.group}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
