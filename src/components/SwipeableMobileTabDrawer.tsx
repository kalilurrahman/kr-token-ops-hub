import { useState, useMemo } from "react";
import { Link } from "@tanstack/react-router";
import {
  Menu,
  X,
  Search,
  Compass,
  Layers,
  Calculator,
  Shield,
  BookOpen,
  ArrowRight,
} from "lucide-react";

interface NavItem {
  label: string;
  path: string;
  category: string;
  description: string;
}

const ALL_NAV_ITEMS: NavItem[] = [
  {
    label: "Dashboard",
    path: "/dashboard",
    category: "Core",
    description: "Real-time token telemetry & anomaly monitoring",
  },
  {
    label: "Ops Studio",
    path: "/studio",
    category: "Core",
    description: "40-module commercial TokenOps workbench",
  },
  {
    label: "Token Tracker",
    path: "/token-tracker",
    category: "Core",
    description: "Log and reconcile production LLM runs",
  },
  {
    label: "Workspace Hub",
    path: "/hub",
    category: "Hubs",
    description: "Backup health, executive reports & stress testing",
  },
  {
    label: "Model Ecosystem",
    path: "/models",
    category: "Hubs",
    description: "Pricing audit, migration & EDP comparison",
  },
  {
    label: "Optimization Lab",
    path: "/optimize",
    category: "Labs",
    description: "Prompt tokenization & compaction labs",
  },
  {
    label: "Governance Center",
    path: "/governance",
    category: "Gov",
    description: "Showback, PII shield & compliance guardrails",
  },
  {
    label: "Toolkit & Guides",
    path: "/toolkit",
    category: "Library",
    description: "Production readiness checklists & field guides",
  },
  {
    label: "Guide & Chapters",
    path: "/guide",
    category: "Library",
    description: "Complete TokenOps handbook & sample chapter",
  },
  {
    label: "Glossary",
    path: "/glossary",
    category: "Library",
    description: "Searchable December 2026 terminology deck",
  },
];

export function SwipeableMobileTabDrawer() {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    if (!query.trim()) return ALL_NAV_ITEMS;
    const q = query.toLowerCase();
    return ALL_NAV_ITEMS.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q),
    );
  }, [query]);

  return (
    <div className="md:hidden">
      <button
        onClick={() => setIsOpen(true)}
        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-card border border-border text-foreground text-xs font-semibold hover:bg-muted/50 transition"
        aria-label="Open mobile navigation drawer"
      >
        <Menu className="w-4 h-4" />
        <span>Menu</span>
      </button>

      {isOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex flex-col justify-end animate-in fade-in duration-200">
          <div className="bg-card w-full max-h-[85vh] rounded-t-2xl border-t border-border p-6 shadow-2xl flex flex-col space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-4">
              <div className="flex items-center gap-2">
                <Compass className="w-5 h-5 text-primary" />
                <span className="font-bold text-foreground text-base">
                  TokenOps Atlas Navigator
                </span>
              </div>
              <button
                onClick={() => setIsOpen(false)}
                className="w-8 h-8 rounded-full bg-muted flex items-center justify-center text-foreground hover:bg-muted/80 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-3" />
              <input
                type="text"
                placeholder="Search hubs, studios, calculators & labs..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="w-full rounded-xl border border-border bg-background pl-9 pr-4 py-2.5 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>

            <div className="overflow-y-auto space-y-2 max-h-[50vh] pr-1">
              {filtered.map((item) => (
                <Link
                  key={item.path}
                  to={item.path}
                  onClick={() => setIsOpen(false)}
                  className="flex items-center justify-between p-3 rounded-xl border border-border/60 bg-muted/20 hover:bg-primary/5 hover:border-primary/40 transition group"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-foreground text-sm group-hover:text-primary transition">
                        {item.label}
                      </span>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-muted text-muted-foreground">
                        {item.category}
                      </span>
                    </div>
                    <div className="text-xs text-muted-foreground mt-0.5">{item.description}</div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-muted-foreground group-hover:text-primary transition shrink-0" />
                </Link>
              ))}
              {filtered.length === 0 && (
                <div className="text-center py-8 text-sm text-muted-foreground">
                  No navigation targets found matching &ldquo;{query}&rdquo;.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
