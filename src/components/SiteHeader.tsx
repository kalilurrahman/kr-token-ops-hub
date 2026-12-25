import { useMemo, useState, type ReactNode } from "react";
import { Link, useLocation } from "@tanstack/react-router";
import * as NavigationMenu from "@radix-ui/react-navigation-menu";
import {
  Menu,
  Search,
  BookOpen,
  Gauge,
  Calculator,
  ChevronDown,
  Zap,
  FolderDown,
  FileText,
  Layers,
  Info,
  Github,
  Library,
  Sparkles,
  BookMarked,
  Map as MapIcon,
  Wrench,
  ClipboardList,
  Scale,
  GraduationCap,
  CalendarCheck,
  Cpu,
  ShieldCheck,
  TrendingUp,
  GitCompareArrows,
  Compass,
  Briefcase,
  Eye,
  Star,
} from "lucide-react";
import { FAVORITE_TOOL_CATALOG } from "@/lib/favorite-tools";
import { ReviewCta } from "@/components/ReviewCta";
import { TokenOpsLogo } from "@/components/TokenOpsLogo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { WorkspaceSettingsButton, useWorkspace } from "@/components/WorkspaceProvider";
import { RoleLensSwitcher, WORKSPACE_LENS_OPTIONS } from "@/components/RoleLensBar";
import { dispatchOpenScenarioCompare } from "@/components/WorkspaceScenarioCompareModal";
import { dispatchOpenOnboardingTour } from "@/components/OnboardingTourModal";
import { GlobalSearchCommand } from "@/components/GlobalSearchCommand";
import { SwipeableMobileTabDrawer } from "@/components/SwipeableMobileTabDrawer";
import type { WorkspaceLens } from "@/lib/workspace-context";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

export const NAV_GROUPS = ["Benchmark", "Simulate", "Govern", "Library"] as const;
export type NavGroup = (typeof NAV_GROUPS)[number];

/** Every route in the app (26). Header, search, mobile "All" sheet and tab bar derive from it. */
export const FULL_NAV = [
  { to: "/", label: "Home", icon: Gauge, group: "Benchmark" },
  { to: "/models", label: "Models & Traps", icon: Scale, group: "Benchmark" },
  { to: "/hub", label: "Hub", icon: Sparkles, group: "Benchmark" },
  { to: "/guide", label: "Operating Manual", icon: BookOpen, group: "Benchmark" },
  { to: "/sample-chapter", label: "Free Chapter", icon: BookMarked, group: "Benchmark" },
  { to: "/about", label: "About", icon: Info, group: "Benchmark" },
  { to: "/calculator", label: "Calculators (38)", icon: Calculator, group: "Simulate" },
  { to: "/optimize", label: "Optimize Playbook", icon: Sparkles, group: "Simulate" },
  { to: "/techniques", label: "Techniques", icon: Layers, group: "Simulate" },
  { to: "/tool-guides", label: "Tool Guides", icon: Wrench, group: "Simulate" },
  { to: "/caveman", label: "Caveman Compression", icon: Zap, group: "Simulate" },
  { to: "/prompt-templates", label: "Prompt Templates", icon: ClipboardList, group: "Simulate" },
  { to: "/patterns", label: "Patterns", icon: Layers, group: "Simulate" },
  { to: "/governance", label: "Policy & Prompt Linter", icon: ShieldCheck, group: "Govern" },
  { to: "/roadmap", label: "90-Day Roadmap", icon: MapIcon, group: "Govern" },
  { to: "/token-tracker", label: "Run Tracker", icon: TrendingUp, group: "Govern" },
  { to: "/dashboard", label: "Dashboard", icon: Gauge, group: "Govern" },
  { to: "/toolkit", label: "Toolkit", icon: Zap, group: "Govern" },
  { to: "/studio", label: "Ops Studio", icon: Cpu, group: "Govern" },
  { to: "/library", label: "Library", icon: Library, group: "Library" },
  { to: "/reading-lists", label: "Reading Lists", icon: BookMarked, group: "Library" },
  { to: "/templates", label: "Templates", icon: FileText, group: "Library" },
  { to: "/resources", label: "Resources", icon: FolderDown, group: "Library" },
  { to: "/glossary", label: "Glossary", icon: BookMarked, group: "Library" },
  { to: "/sources", label: "Sources", icon: Github, group: "Library" },
  { to: "/training", label: "Training", icon: GraduationCap, group: "Library" },
] as const satisfies readonly {
  to: string;
  label: string;
  icon: unknown;
  group: NavGroup;
}[];

export type NavItem = (typeof FULL_NAV)[number];

const byTo = (to: NavItem["to"]) => FULL_NAV.find((item) => item.to === to)!;
export const navByGroup = (group: NavGroup) => FULL_NAV.filter((item) => item.group === group);

/** Laptop: Benchmark, Simulate, Govern, Library dropdowns + direct Ops Studio link. */
const DROPDOWN_GROUPS: NavGroup[] = ["Benchmark", "Simulate", "Govern", "Library"];
/** Tablet: labelled primary links. Mobile tab bar uses the same four. */
export const PRIMARY_LINKS = (["/", "/models", "/calculator", "/governance"] as const).map(byTo);

/** Exact-path matching so Home is not "current" on every page; TanStack sets aria-current. */
export const NAV_ACTIVE_OPTIONS = { exact: true, includeSearch: false } as const;

export function SiteHeader() {
  const { pathname } = useLocation();

  return (
    <header className="site-header">
      <div className="site-header-inner">
        <TokenOpsLogo size={30} showWordmark showTagline={false} className="site-header-logo" />

        {/* Laptop ≥1280: unified Benchmark → Simulate → Govern → Library + Ops Studio */}
        <NavigationMenu.Root className="site-nav site-nav-laptop" aria-label="Primary">
          <NavigationMenu.List className="site-nav-list">
            {DROPDOWN_GROUPS.map((group) => {
              const items = navByGroup(group);
              const containsCurrent = items.some((item) => item.to !== "/" && item.to === pathname);
              return (
                <NavigationMenu.Item key={group} className="site-nav-item">
                  <NavigationMenu.Trigger
                    className="nav-link site-nav-trigger whitespace-nowrap"
                    data-current={containsCurrent ? "true" : undefined}
                  >
                    {group}
                    <ChevronDown size={14} strokeWidth={1.75} aria-hidden="true" />
                  </NavigationMenu.Trigger>
                  <NavigationMenu.Content className="to-mega">
                    {items.map((item) => (
                      <NavigationMenu.Link key={item.to} asChild active={pathname === item.to}>
                        <Link to={item.to} activeOptions={NAV_ACTIVE_OPTIONS}>
                          <item.icon size={18} strokeWidth={1.75} aria-hidden="true" />
                          <span>{item.label}</span>
                        </Link>
                      </NavigationMenu.Link>
                    ))}
                  </NavigationMenu.Content>
                </NavigationMenu.Item>
              );
            })}
            <NavigationMenu.Item>
              <NavigationMenu.Link asChild active={pathname === "/studio"}>
                <Link
                  to="/studio"
                  search={{ section: undefined }}
                  className="nav-link whitespace-nowrap"
                  activeOptions={NAV_ACTIVE_OPTIONS}
                >
                  Ops Studio
                </Link>
              </NavigationMenu.Link>
            </NavigationMenu.Item>
          </NavigationMenu.List>
        </NavigationMenu.Root>

        {/* Tablet 768–1279: labelled primary links */}
        <nav className="site-nav site-nav-tablet" aria-label="Primary">
          {PRIMARY_LINKS.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className="nav-link"
              activeOptions={NAV_ACTIVE_OPTIONS}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="site-header-actions">
          <SwipeableMobileTabDrawer />
          <GlobalSearchCommand
            navGroups={NAV_GROUPS}
            navByGroup={navByGroup}
            totalRoutes={FULL_NAV.length}
          />
          <RoleLensSwitcher />
          <button
            type="button"
            onClick={dispatchOpenOnboardingTour}
            className="hidden h-8 w-8 items-center justify-center rounded-md border border-border bg-surface-1 text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground md:inline-flex"
            title="Start interactive workflow tour"
            aria-label="Start interactive workflow tour"
          >
            <Compass size={14} strokeWidth={1.75} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={dispatchOpenScenarioCompare}
            className="hidden h-8 w-8 items-center justify-center rounded-md border border-border bg-surface-1 text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground md:inline-flex"
            title="Compare saved workspace scenarios"
            aria-label="Compare saved workspace scenarios"
          >
            <GitCompareArrows size={14} strokeWidth={1.75} aria-hidden="true" />
          </button>
          <WorkspaceSettingsButton />
          <ThemeToggle />
          <ReviewCta
            className="to-btn-gold site-header-cta"
            before={<CalendarCheck size={16} strokeWidth={1.75} aria-hidden="true" />}
          />
          <AllSectionsSheet
            side="right"
            trigger={
              <button type="button" className="header-menu-button site-header-menu">
                <Menu size={18} strokeWidth={1.75} aria-hidden="true" />
                <span className="sr-only">All sections</span>
              </button>
            }
          />
        </div>
      </div>
    </header>
  );
}

const PINNED_ROUTES_KEY = "tokenops-pinned-routes/v1";

function readPinnedRoutes(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(PINNED_ROUTES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === "string") : [];
  } catch {
    return [];
  }
}

/** All 26 routes by group with a filter and pinned favorites. Tablet menu (right) and mobile "All" tab (bottom). */
export function AllSectionsSheet({
  side,
  trigger,
}: {
  side: "right" | "bottom";
  trigger: ReactNode;
}) {
  const { profile, updateProfile, setBusinessCaseTrayOpen } = useWorkspace();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [pinnedRoutes, setPinnedRoutes] = useState<string[]>(() => readPinnedRoutes());

  const togglePinRoute = (to: string) => {
    setPinnedRoutes((prev) => {
      const next = prev.includes(to) ? prev.filter((r) => r !== to) : [...prev, to];
      try {
        window.localStorage.setItem(PINNED_ROUTES_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  };

  const pinnedNavItems = useMemo(
    () => FULL_NAV.filter((item) => pinnedRoutes.includes(item.to)),
    [pinnedRoutes],
  );

  const favoriteToolItems = useMemo(
    () =>
      FAVORITE_TOOL_CATALOG.filter((tool) => profile.favoriteTools.includes(tool.id)).slice(0, 5),
    [profile.favoriteTools],
  );

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    return NAV_GROUPS.map((group) => ({
      group,
      items: navByGroup(group).filter(
        (item) => !q || item.label.toLowerCase().includes(q) || group.toLowerCase().includes(q),
      ),
    })).filter(({ items }) => items.length > 0);
  }, [query]);

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setQuery("");
      }}
    >
      <SheetTrigger asChild>{trigger}</SheetTrigger>
      <SheetContent side={side} className={`to-sheet sheet-${side}`}>
        {side === "bottom" && (
          <div
            aria-hidden="true"
            className="mx-auto -mt-1 mb-1 h-1.5 w-10 shrink-0 rounded-full bg-border"
          />
        )}
        <SheetTitle className="to-sheet-title">Navigation &amp; Quick Tools</SheetTitle>
        <SheetDescription className="sr-only">
          Every section of TokenOps Atlas, grouped, plus mobile role lens and quick actions.
        </SheetDescription>

        <div className="grid gap-2.5 rounded-xl border border-border bg-card p-3 md:hidden">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
              <Eye size={13} className="text-primary" aria-hidden="true" />
              Role Lens
            </span>
            <select
              aria-label="Mobile role lens selector"
              value={profile.activeLens}
              onChange={(event) =>
                updateProfile({ activeLens: event.target.value as WorkspaceLens })
              }
              className="min-h-10 rounded-lg border border-border bg-surface-1 px-2.5 text-xs font-medium text-foreground"
            >
              {WORKSPACE_LENS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setBusinessCaseTrayOpen(true);
              }}
              className="flex min-h-11 flex-col items-center justify-center gap-1 rounded-lg border border-border bg-surface-1 px-2 py-1.5 text-[11px] font-medium text-foreground"
            >
              <Briefcase size={15} className="text-saving" aria-hidden="true" />
              <span>Tray ({profile.businessCaseItems.length})</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                dispatchOpenScenarioCompare();
              }}
              className="flex min-h-11 flex-col items-center justify-center gap-1 rounded-lg border border-border bg-surface-1 px-2 py-1.5 text-[11px] font-medium text-foreground"
            >
              <GitCompareArrows size={15} className="text-primary" aria-hidden="true" />
              <span>Compare</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                dispatchOpenOnboardingTour();
              }}
              className="flex min-h-11 flex-col items-center justify-center gap-1 rounded-lg border border-border bg-surface-1 px-2 py-1.5 text-[11px] font-medium text-foreground"
            >
              <Compass size={15} className="text-money-text" aria-hidden="true" />
              <span>Tour</span>
            </button>
          </div>
        </div>

        <label className="to-sheet-search">
          <Search size={16} strokeWidth={1.75} aria-hidden="true" />
          <span className="sr-only">Filter sections</span>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={`Search ${FULL_NAV.length} sections`}
            autoComplete="off"
          />
        </label>
        <nav className="to-sheet-groups" aria-label="All sections">
          {!query && (pinnedNavItems.length > 0 || favoriteToolItems.length > 0) && (
            <section aria-label="Pinned favorites">
              <p className="to-eyebrow">Pinned Favorites</p>
              <div className="to-sheet-chips">
                {pinnedNavItems.map((item) => (
                  <Link
                    key={`pin-${item.to}`}
                    to={item.to}
                    className="to-sheet-chip inline-flex items-center gap-1 whitespace-nowrap"
                    onClick={() => setOpen(false)}
                  >
                    <Star size={11} className="fill-primary text-primary" aria-hidden="true" />
                    <span>{item.label}</span>
                  </Link>
                ))}
                {favoriteToolItems.map((tool) => (
                  <Link
                    key={`fav-${tool.id}`}
                    to={tool.to}
                    hash={tool.hash}
                    search={tool.search}
                    className="to-sheet-chip whitespace-nowrap"
                    onClick={() => setOpen(false)}
                  >
                    {tool.label}
                  </Link>
                ))}
              </div>
            </section>
          )}
          {!query && (
            <section aria-label="Featured workflows">
              <p className="to-eyebrow">Quick Launch</p>
              <div className="to-sheet-chips">
                <Link
                  to="/hub"
                  search={{ tab: "backup" }}
                  className="to-sheet-chip whitespace-nowrap"
                  onClick={() => setOpen(false)}
                >
                  Backup &amp; Health
                </Link>
                <Link
                  to="/hub"
                  search={{ tab: "report" }}
                  className="to-sheet-chip whitespace-nowrap"
                  onClick={() => setOpen(false)}
                >
                  Executive Report
                </Link>
                <Link
                  to="/hub"
                  search={{ tab: "stress" }}
                  className="to-sheet-chip whitespace-nowrap"
                  onClick={() => setOpen(false)}
                >
                  Price-Shock Test
                </Link>
                <Link
                  to="/glossary"
                  search={{ mode: "flashcards" }}
                  className="to-sheet-chip whitespace-nowrap"
                  onClick={() => setOpen(false)}
                >
                  Glossary Flashcards
                </Link>
              </div>
            </section>
          )}
          {groups.map(({ group, items }) => (
            <section key={group} aria-label={group}>
              <p className="to-eyebrow">{group}</p>
              <div className="to-sheet-chips">
                {items.map((item) => {
                  const isPinned = pinnedRoutes.includes(item.to);
                  return (
                    <span key={item.to} className="inline-flex items-center gap-0.5">
                      <Link
                        to={item.to}
                        className="to-sheet-chip whitespace-nowrap"
                        activeOptions={NAV_ACTIVE_OPTIONS}
                        onClick={() => setOpen(false)}
                      >
                        {item.label}
                      </Link>
                      <button
                        type="button"
                        aria-label={
                          isPinned ? `Unpin ${item.label}` : `Pin ${item.label} to favorites`
                        }
                        onClick={() => togglePinRoute(item.to)}
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-surface-2 hover:text-primary"
                      >
                        <Star
                          size={12}
                          className={isPinned ? "fill-primary text-primary" : ""}
                          aria-hidden="true"
                        />
                      </button>
                    </span>
                  );
                })}
              </div>
            </section>
          ))}
          {groups.length === 0 && <p className="to-sheet-empty">No matching section.</p>}
        </nav>
        <a
          href="https://kalilurrahman.lovable.app"
          target="_blank"
          rel="noopener noreferrer"
          className="to-sheet-external"
        >
          ↗ KR Home
        </a>
      </SheetContent>
    </Sheet>
  );
}
