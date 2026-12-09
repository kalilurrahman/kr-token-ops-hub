import { Fragment, useEffect, useState } from "react";
import { Moon, Sparkles, Sun } from "lucide-react";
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
} from "@/lib/theme";

export function ThemeToggle() {
  // SSR always renders the default; the head script has already painted the stored palette.
  const [theme, setTheme] = useState<ThemeChoice>(DEFAULT_THEME);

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

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="theme-toggle inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] border"
        aria-label={`Theme: ${current.label} (${current.subtitle}). Change theme`}
        title={`Theme: ${current.label}`}
      >
        <CurrentIcon size={18} strokeWidth={1.75} aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        sideOffset={8}
        className="to-theme-menu w-[308px] max-h-[min(74vh,520px)] overflow-y-auto p-1.5"
      >
        <div className="to-theme-menu-head">
          <span className="to-eyebrow">Theme palettes</span>
          <span className="to-theme-menu-count">{THEME_CATALOG.length}</span>
        </div>
        <DropdownMenuRadioGroup value={theme} onValueChange={choose}>
          {THEME_GROUPS.map((group, groupIndex) => {
            const items = THEME_CATALOG.filter((item) => item.group === group.id);
            return (
              <Fragment key={group.id}>
                {groupIndex > 0 && <DropdownMenuSeparator className="my-1.5" />}
                <DropdownMenuLabel className="to-theme-group-label">
                  <span>{group.label}</span>
                  <span className="to-theme-group-count">{items.length}</span>
                </DropdownMenuLabel>
                {items.map((item) => (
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
            );
          })}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
