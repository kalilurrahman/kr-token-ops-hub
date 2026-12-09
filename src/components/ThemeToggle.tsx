import { Fragment, useEffect, useState } from "react";
import { ChevronDown, Moon, Palette, Sparkles, Sun } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  DEFAULT_THEME,
  THEME_BY_ID,
  THEME_CATALOG,
  THEME_GROUPS,
  applyTheme,
  isThemeChoice,
  persistTheme,
  readStoredTheme,
  type ThemeChoice,
  type ThemeMode,
} from "@/lib/theme";

type ModeFilter = "all" | ThemeMode;

const DARK_COUNT = THEME_CATALOG.filter((item) => item.mode === "dark").length;
const LIGHT_COUNT = THEME_CATALOG.filter((item) => item.mode === "light").length;

export function ThemeToggle() {
  // SSR always renders the default; the head script has already painted the stored palette.
  const [theme, setTheme] = useState<ThemeChoice>(DEFAULT_THEME);
  const [modeFilter, setModeFilter] = useState<ModeFilter>("all");

  useEffect(() => {
    const stored = readStoredTheme();
    setTheme(stored);
    applyTheme(stored);
  }, []);

  const choose = (value: string) => {
    if (!isThemeChoice(value)) return;
    setTheme(value);
    applyTheme(value);
    persistTheme(value);
  };

  const current = THEME_BY_ID[theme] ?? THEME_BY_ID[DEFAULT_THEME];
  const CurrentIcon = current.value === "bright" ? Sparkles : current.mode === "dark" ? Moon : Sun;

  const visibleGroups = THEME_GROUPS.map((group) => ({
    ...group,
    items: THEME_CATALOG.filter(
      (item) => item.group === group.id && (modeFilter === "all" || item.mode === modeFilter),
    ),
  })).filter((group) => group.items.length > 0);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="theme-toggle theme-toggle-selector inline-flex h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-[10px] border px-2.5 sm:px-3"
        aria-label={`Theme palette: ${current.label} (${current.subtitle}). Choose from ${THEME_CATALOG.length} dark and executive light palettes`}
        title={`Theme palette: ${current.label} (${THEME_CATALOG.length} palettes)`}
      >
        <span
          className="to-theme-trigger-swatch"
          data-theme={current.mode}
          data-palette={current.palette}
          aria-hidden="true"
        >
          <CurrentIcon size={14} strokeWidth={1.9} />
        </span>
        <span className="to-theme-trigger-label hidden sm:inline">{current.label}</span>
        <ChevronDown
          size={14}
          strokeWidth={1.8}
          className="to-theme-trigger-chevron"
          aria-hidden="true"
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        sideOffset={8}
        className="to-theme-menu w-[316px] max-h-[min(74vh,540px)] overflow-y-auto p-1.5"
      >
        <div className="to-theme-menu-head">
          <span className="to-theme-menu-title">
            <Palette size={13} strokeWidth={1.8} aria-hidden="true" />
            <span className="to-eyebrow">Theme &amp; Palette</span>
          </span>
          <span className="to-theme-menu-count">{THEME_CATALOG.length}</span>
        </div>

        <div className="to-theme-filter-bar" role="group" aria-label="Filter palettes by mode">
          {(
            [
              { id: "all", label: `All (${THEME_CATALOG.length})` },
              { id: "dark", label: `Dark (${DARK_COUNT})` },
              { id: "light", label: `Light (${LIGHT_COUNT})` },
            ] as { id: ModeFilter; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                setModeFilter(tab.id);
              }}
              aria-pressed={modeFilter === tab.id}
              className="to-theme-filter-btn"
              data-active={modeFilter === tab.id ? "true" : undefined}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <DropdownMenuRadioGroup value={theme} onValueChange={choose}>
          {visibleGroups.map((group, groupIndex) => (
            <Fragment key={group.id}>
              {groupIndex > 0 && <DropdownMenuSeparator className="my-1.5" />}
              <DropdownMenuLabel className="to-theme-group-label">
                <span>{group.label}</span>
                <span className="to-theme-group-count">{group.items.length}</span>
              </DropdownMenuLabel>
              {group.items.map((item) => (
                <DropdownMenuRadioItem
                  key={item.value}
                  value={item.value}
                  className="to-theme-item min-h-[42px] gap-2.5 py-1.5"
                >
                  <span className="to-theme-item-copy">
                    <span className="to-theme-item-title">{item.label}</span>
                    <span className="to-theme-item-sub">{item.subtitle}</span>
                  </span>
                  <span
                    className="to-theme-swatch"
                    data-theme={item.mode}
                    data-palette={item.palette}
                    aria-hidden="true"
                  >
                    <span className="to-theme-swatch-bg" />
                    <span className="to-theme-swatch-primary" />
                    <span className="to-theme-swatch-accent" />
                  </span>
                </DropdownMenuRadioItem>
              ))}
            </Fragment>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
