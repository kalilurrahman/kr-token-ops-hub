import { useEffect, useState } from "react";
import { Keyboard } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

const SHORTCUTS = [
  {
    keys: ["⌘K", "Ctrl K"],
    label: "Open Command Launcher",
    detail: "Search routes, tabs, calculators, models, Studio modules, and quick actions.",
  },
  {
    keys: ["?"],
    label: "Keyboard Shortcuts Help",
    detail: "Open or close this shortcuts reference from any page.",
  },
  {
    keys: ["Esc"],
    label: "Close Active Modal",
    detail: "Dismiss Search Launcher, Workspace Settings, or this dialog.",
  },
  {
    keys: ["⌘P", "Ctrl P"],
    label: "Print / Export PDF",
    detail: "Clean print layout for QBR Deck, Executive Briefs, Roadmap, and Reader articles.",
  },
] as const;

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  return target.isContentEditable;
}

export function KeyboardShortcutsDialog() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "?" && !event.metaKey && !event.ctrlKey && !event.altKey) {
        if (isEditableTarget(event.target)) return;
        event.preventDefault();
        setOpen((prev) => !prev);
      }
    };
    const onCustomOpen = () => setOpen(true);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("tokenops-open-shortcuts", onCustomOpen);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("tokenops-open-shortcuts", onCustomOpen);
    };
  }, []);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-md border border-border bg-card p-6 text-foreground">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-saving">
          <Keyboard size={14} aria-hidden="true" />
          <span>Navigation &amp; Productivity</span>
        </div>
        <DialogTitle className="mt-1 text-lg font-semibold text-foreground">
          Keyboard Shortcuts
        </DialogTitle>
        <DialogDescription className="text-xs text-muted-foreground">
          Jump straight to Governance tabs, Model labs, Calculators, and exports without leaving the
          keyboard.
        </DialogDescription>

        <div className="mt-4 divide-y divide-border border-y border-border">
          {SHORTCUTS.map((item) => (
            <div key={item.label} className="flex items-start justify-between gap-4 py-3 text-xs">
              <div>
                <div className="font-semibold text-foreground">{item.label}</div>
                <div className="mt-0.5 text-muted-foreground">{item.detail}</div>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                {item.keys.map((keyLabel) => (
                  <kbd
                    key={keyLabel}
                    className="rounded border border-border bg-surface-1 px-2 py-0.5 font-mono text-[11px] font-medium text-foreground"
                  >
                    {keyLabel}
                  </kbd>
                ))}
              </div>
            </div>
          ))}
        </div>

        <p className="mt-3 mb-0 text-[11px] text-muted-foreground">
          Tip: Inside <code className="font-mono text-foreground">⌘K</code>, try typing{" "}
          <span className="text-foreground">RFQ</span>,{" "}
          <span className="text-foreground">GreenOps</span>,{" "}
          <span className="text-foreground">FOCUS</span>,{" "}
          <span className="text-foreground">TTL</span>, or{" "}
          <span className="text-foreground">Freshness Audit</span>.
        </p>
      </DialogContent>
    </Dialog>
  );
}
