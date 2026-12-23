import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import {
  BookOpen,
  Calculator,
  Coins,
  Cpu,
  Download,
  FileText,
  Keyboard,
  Layers,
  Leaf,
  Printer,
  Scale,
  Search,
  ShieldCheck,
  Terminal,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  GLOBAL_CALCULATORS,
  GLOBAL_LIBRARY_DOCS,
  GLOBAL_MODELS,
  GLOBAL_STUDIO_MODULES,
} from "@/lib/global-search-index";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { INDUSTRY_BLUEPRINTS } from "@/lib/industry-blueprints";
import { exportFullBackupFile } from "@/lib/unified-backup";
import type { NavGroup, NavItem } from "@/components/SiteHeader";
import type { WorkspaceCurrency } from "@/lib/workspace-context";

/** ⌘K / Ctrl+K global launcher with quick-actions, routes, calculators, Studio, models, and docs. */
export function GlobalSearchCommand({
  navGroups,
  navByGroup,
  totalRoutes,
}: {
  navGroups: readonly NavGroup[];
  navByGroup: (group: NavGroup) => readonly NavItem[];
  totalRoutes: number;
}) {
  const { profile, updateProfile } = useWorkspace();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const navigate = useNavigate();

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((value) => !value);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const hasQuery = query.trim().length > 0;
  const totalIndexed =
    totalRoutes +
    GLOBAL_CALCULATORS.length +
    GLOBAL_STUDIO_MODULES.length +
    GLOBAL_MODELS.length +
    GLOBAL_LIBRARY_DOCS.length;

  const setCurrency = (currency: WorkspaceCurrency) => {
    updateProfile({ currency });
    setOpen(false);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setQuery("");
      }}
    >
      <DialogTrigger asChild>
        <button
          type="button"
          className="to-search-trigger"
          aria-haspopup="dialog"
          aria-label="Search Atlas"
          title="Search actions, sections, calculators, models, Studio, and library (⌘K)"
          aria-keyshortcuts="Meta+K Control+K"
        >
          <Search size={16} strokeWidth={1.75} aria-hidden="true" />
          <span className="to-search-label" aria-hidden="true">
            Search Atlas
          </span>
          <kbd className="to-kbd" aria-hidden="true">
            ⌘K
          </kbd>
        </button>
      </DialogTrigger>
      <DialogContent className="to-command overflow-hidden p-0">
        <DialogTitle className="sr-only">Search TokenOps Atlas</DialogTitle>
        <DialogDescription className="sr-only">
          Run quick actions or search across {totalIndexed} routes, calculators, Ops Studio modules,
          models, and library guides.
        </DialogDescription>
        <Command>
          <CommandInput
            value={query}
            onValueChange={setQuery}
            placeholder="Run action or search routes, calculators, models, docs..."
          />
          <CommandList>
            <CommandEmpty>No matching action, route, calculator, model, or guide.</CommandEmpty>

            <CommandGroup heading="Quick Actions">
              <CommandItem
                value="export full backup json workspace reading lists snapshots"
                onSelect={() => {
                  setOpen(false);
                  void exportFullBackupFile(profile);
                }}
              >
                <Download strokeWidth={1.75} aria-hidden="true" />
                <span>Export full backup (Workspace + Lists + Snapshots + Runs)</span>
              </CommandItem>
              <CommandItem
                value="keyboard shortcuts help modal ?"
                onSelect={() => {
                  setOpen(false);
                  window.dispatchEvent(new Event("tokenops-open-shortcuts"));
                }}
              >
                <Keyboard strokeWidth={1.75} aria-hidden="true" />
                <span>Show keyboard shortcuts (?)</span>
              </CommandItem>
              <CommandItem
                value="print save pdf current page qbr report"
                onSelect={() => {
                  setOpen(false);
                  setTimeout(() => window.print(), 100);
                }}
              >
                <Printer strokeWidth={1.75} aria-hidden="true" />
                <span>Print / Save current page as PDF</span>
              </CommandItem>
              <CommandItem
                value="open executive qbr deck board brief governance tab"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/governance", search: { tab: "qbr" } });
                }}
              >
                <FileText strokeWidth={1.75} aria-hidden="true" />
                <span>Governance → Executive QBR Deck</span>
              </CommandItem>
              <CommandItem
                value="open provider invoice vs token tracker reconciler audit"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/token-tracker", hash: "invoice-reconciler" });
                }}
              >
                <Scale strokeWidth={1.75} aria-hidden="true" />
                <span>Tracker → Provider Invoice vs. Token Tracker Reconciler</span>
              </CommandItem>
              <CommandItem
                value="open month-end finops close pack dashboard exporter"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/dashboard", hash: "month-end-close-pack" });
                }}
              >
                <FileText strokeWidth={1.75} aria-hidden="true" />
                <span>Dashboard → Month-End FinOps Close Pack Exporter</span>
              </CommandItem>
              <CommandItem
                value="open central reader margin notes hub reading lists"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/reading-lists", hash: "margin-notes-hub" });
                }}
              >
                <BookOpen strokeWidth={1.75} aria-hidden="true" />
                <span>Reading Lists → Central Reader Margin Notes Hub</span>
              </CommandItem>
              <CommandItem
                value="open vendor rfq scorecard procurement governance tab"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/governance", search: { tab: "rfq" } });
                }}
              >
                <Scale strokeWidth={1.75} aria-hidden="true" />
                <span>Governance → Weighted Vendor RFQ Scorecard</span>
              </CommandItem>
              <CommandItem
                value="open prompt mcp token linter cache prefix governance tab"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/governance", search: { tab: "linter" } });
                }}
              >
                <Terminal strokeWidth={1.75} aria-hidden="true" />
                <span>Governance → Prompt &amp; MCP Token Linter</span>
              </CommandItem>
              <CommandItem
                value="open pr prompt schema cost diff gate ci github governance tab"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/governance", search: { tab: "pr-gate" } });
                }}
              >
                <ShieldCheck strokeWidth={1.75} aria-hidden="true" />
                <span>Governance → PR Prompt &amp; Schema Cost Diff Gate</span>
              </CommandItem>
              <CommandItem
                value="open glossary missed terms review quiz drill"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/glossary", search: { mode: "missed" } });
                }}
              >
                <BookOpen strokeWidth={1.75} aria-hidden="true" />
                <span>Glossary → Missed-Terms Review</span>
              </CommandItem>
              <CommandItem
                value="open model migration edp ptu burndown simulator models tab"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/models", search: { tab: "migration" } });
                }}
              >
                <Scale strokeWidth={1.75} aria-hidden="true" />
                <span>Models → Migration &amp; EDP/PTU Planner</span>
              </CommandItem>
              <CommandItem
                value="open pricing freshness audit promo expiry warning models tab"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/models", search: { tab: "audit" } });
                }}
              >
                <ShieldCheck strokeWidth={1.75} aria-hidden="true" />
                <span>Models → Pricing.json Freshness &amp; Promo Audit</span>
              </CommandItem>
              <CommandItem
                value="open 5-min vs 1-hr cache ttl break even lab tool guides"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/tool-guides", hash: "cache-ttl-heading" });
                }}
              >
                <Calculator strokeWidth={1.75} aria-hidden="true" />
                <span>Tool Guides → 5-min vs 1-hr Cache TTL Lab</span>
              </CommandItem>
              <CommandItem
                value="open dashboard greenops carbon emissions estimator"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/dashboard", hash: "greenops-emissions" });
                }}
              >
                <Leaf strokeWidth={1.75} aria-hidden="true" />
                <span>Dashboard → GreenOps Carbon Estimator</span>
              </CommandItem>
              <CommandItem
                value="open dashboard team budget caps variance alerts"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/dashboard", hash: "team-budgets-heading" });
                }}
              >
                <Coins strokeWidth={1.75} aria-hidden="true" />
                <span>Dashboard → Team Budget Caps &amp; Variance</span>
              </CommandItem>
              <CommandItem
                value="open focus 1.2 chargeback csv json export token tracker"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/token-tracker", hash: "focus-chargeback-heading" });
                }}
              >
                <Download strokeWidth={1.75} aria-hidden="true" />
                <span>Tracker → FOCUS 1.2 Chargeback Export</span>
              </CommandItem>
              <CommandItem
                value="open offline incident drills training certification"
                onSelect={() => {
                  setOpen(false);
                  void navigate({
                    to: "/training",
                    search: { course: undefined, module: undefined },
                  });
                }}
              >
                <ShieldCheck strokeWidth={1.75} aria-hidden="true" />
                <span>Run Offline Incident Drills</span>
              </CommandItem>
              {(["USD", "EUR", "GBP"] as const).map((currency) => (
                <CommandItem
                  key={currency}
                  value={`switch currency ${currency.toLowerCase()} fx`}
                  onSelect={() => setCurrency(currency)}
                >
                  <Coins strokeWidth={1.75} aria-hidden="true" />
                  <span>
                    Switch currency to {currency}
                    {profile.currency === currency ? " (active)" : ""}
                  </span>
                </CommandItem>
              ))}
              {INDUSTRY_BLUEPRINTS.map((bp) => (
                <CommandItem
                  key={bp.id}
                  value={`apply blueprint ${bp.label} ${bp.summary}`}
                  onSelect={() => {
                    updateProfile({ ...bp.profilePatch, activeBlueprintId: bp.id });
                    setOpen(false);
                  }}
                >
                  <Layers strokeWidth={1.75} aria-hidden="true" />
                  <span>
                    Apply blueprint: {bp.label}
                    {profile.activeBlueprintId === bp.id ? " (active)" : ""}
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>

            <CommandGroup heading="Calculators & Simulators">
              {GLOBAL_CALCULATORS.map((calc) => (
                <CommandItem
                  key={calc.id}
                  value={`${calc.label} ${calc.keywords} calculator`}
                  onSelect={() => {
                    setOpen(false);
                    void navigate({ to: "/calculator", hash: calc.hash });
                  }}
                >
                  <Calculator strokeWidth={1.75} aria-hidden="true" />
                  <span>{calc.label}</span>
                </CommandItem>
              ))}
            </CommandGroup>

            {navGroups.map((group) => (
              <CommandGroup key={group} heading={`Sections · ${group}`}>
                {navByGroup(group).map((item) => (
                  <CommandItem
                    key={item.to}
                    value={`${item.label} ${group}`}
                    onSelect={() => {
                      setOpen(false);
                      void navigate({ to: item.to });
                    }}
                  >
                    <item.icon strokeWidth={1.75} aria-hidden="true" />
                    <span>{item.label}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}

            <CommandGroup heading="Ops Studio Modules (40)">
              {(hasQuery ? GLOBAL_STUDIO_MODULES : GLOBAL_STUDIO_MODULES.slice(0, 6)).map((mod) => (
                <CommandItem
                  key={mod.section}
                  value={`${mod.label} ${mod.category} studio ops`}
                  onSelect={() => {
                    setOpen(false);
                    void navigate({ to: "/studio", search: { section: mod.section } });
                  }}
                >
                  <Cpu strokeWidth={1.75} aria-hidden="true" />
                  <span>
                    {mod.label} <span className="text-muted-foreground">· {mod.category}</span>
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>

            {hasQuery && (
              <CommandGroup heading="Models & Multimodal Catalog">
                {GLOBAL_MODELS.map((model) => (
                  <CommandItem
                    key={model.id}
                    value={`${model.label} ${model.subtitle} model pricing`}
                    onSelect={() => {
                      setOpen(false);
                      void navigate({ to: "/models" });
                    }}
                  >
                    <Scale strokeWidth={1.75} aria-hidden="true" />
                    <span>
                      {model.label}{" "}
                      <span className="text-muted-foreground">· {model.subtitle}</span>
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}

            {hasQuery && (
              <CommandGroup heading="Library Guides & Templates">
                {GLOBAL_LIBRARY_DOCS.map((doc) => (
                  <CommandItem
                    key={doc.readPath}
                    value={`${doc.title} ${doc.category} ${doc.desc}`}
                    onSelect={() => {
                      setOpen(false);
                      void navigate({ to: "/read/$", params: { _splat: doc.readPath } });
                    }}
                  >
                    <BookOpen strokeWidth={1.75} aria-hidden="true" />
                    <span>
                      {doc.title} <span className="text-muted-foreground">· {doc.category}</span>
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
