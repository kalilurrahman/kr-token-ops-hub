import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "@tanstack/react-router";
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
} from "lucide-react";
import { ReviewCta } from "@/components/ReviewCta";
import { TokenOpsLogo } from "@/components/TokenOpsLogo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { WorkspaceSettingsButton } from "@/components/WorkspaceProvider";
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
  { to: "/calculator", label: "Calculators (19)", icon: Calculator, group: "Simulate" },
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
          <NavSearch />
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

/** ⌘K / Ctrl+K command palette listing every route. */
function NavSearch() {
  const [open, setOpen] = useState(false);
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

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button
          type="button"
          className="to-search-trigger"
          aria-haspopup="dialog"
          aria-label="Search sections"
          title="Search sections (⌘K)"
          aria-keyshortcuts="Meta+K Control+K"
        >
          <Search size={16} strokeWidth={1.75} aria-hidden="true" />
          <span className="to-search-label" aria-hidden="true">
            Search sections
          </span>
          <kbd className="to-kbd" aria-hidden="true">
            ⌘K
          </kbd>
        </button>
      </DialogTrigger>
      <DialogContent className="to-command overflow-hidden p-0">
        <DialogTitle className="sr-only">Search sections</DialogTitle>
        <DialogDescription className="sr-only">
          Type to filter all {FULL_NAV.length} sections, then press Enter to open one.
        </DialogDescription>
        <Command>
          <CommandInput placeholder={`Search ${FULL_NAV.length} sections`} />
          <CommandList>
            <CommandEmpty>No matching section.</CommandEmpty>
            {NAV_GROUPS.map((group) => (
              <CommandGroup key={group} heading={group}>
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
                    {item.label}
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  );
}

/** All 25 routes by group with a filter. Tablet menu (right) and mobile "All" tab (bottom). */
export function AllSectionsSheet({
  side,
  trigger,
}: {
  side: "right" | "bottom";
  trigger: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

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
        <SheetTitle className="to-sheet-title">All sections</SheetTitle>
        <SheetDescription className="sr-only">
          Every section of TokenOps Atlas, grouped. Type to filter.
        </SheetDescription>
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
          {groups.map(({ group, items }) => (
            <section key={group} aria-label={group}>
              <p className="to-eyebrow">{group}</p>
              <div className="to-sheet-chips">
                {items.map((item) => (
                  <Link
                    key={item.to}
                    to={item.to}
                    className="to-sheet-chip"
                    activeOptions={NAV_ACTIVE_OPTIONS}
                    onClick={() => setOpen(false)}
                  >
                    {item.label}
                  </Link>
                ))}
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
