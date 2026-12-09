/**
 * Palette selection for TokenOps Atlas (Design System v2 + DataViz Atlas 22-palette library).
 *
 *   TokenOps Signature:
 *     dark   → Ledger Dark  (default)        html[data-theme="dark"]
 *     light  → Paper Light                   html[data-theme="light"]
 *     bright → Bright Pro (vivid light)      html[data-theme="light"][data-palette="bright"]
 *
 *   DataViz Atlas Editions (22 palettes):
 *     6 Dark Editions                        html[data-theme="dark"][data-palette="<id>"]
 *     10 Editorial & Executive Light         html[data-theme="light"][data-palette="<id>"]
 *     6 Botanical & Chromatic Light          html[data-theme="light"][data-palette="<id>"]
 *
 * The same logic runs twice: inline in <head> before first paint (THEME_HEAD_SCRIPT,
 * so there is no flash of the wrong palette) and from ThemeToggle via applyTheme().
 */
export type ThemeChoice =
  | "dark"
  | "light"
  | "bright"
  | "bloomberg-amber"
  | "obsidian-focus"
  | "quantum-horizon"
  | "aurora-prism"
  | "night-edition"
  | "midnight-neon"
  | "lavender-press"
  | "heritage-ledger"
  | "boardroom-navy"
  | "nordic-slate"
  | "electric-cobalt"
  | "citrus-cobalt"
  | "newsprint"
  | "gazette-mono"
  | "swiss-poster"
  | "solarized-brutalist"
  | "matcha-studio"
  | "viridian-gold"
  | "forest-ochre"
  | "coral-lagoon"
  | "jaipur-indigo"
  | "riso-pastel";

export type ThemeMode = "dark" | "light";

export type ThemeGroupId = "signature" | "dark-editions" | "editorial" | "botanical";

export interface ThemeMeta {
  value: ThemeChoice;
  label: string;
  subtitle: string;
  mode: ThemeMode;
  group: ThemeGroupId;
  /** Value for `data-palette` attribute, omitted for the two base palettes (`dark` and `light`). */
  palette?: Exclude<ThemeChoice, "dark" | "light">;
  /** Browser chrome colour (meta theme-color) — mirrors `--to-bg` in `src/styles.css`. */
  themeColor: string;
}

export const THEME_GROUPS: { id: ThemeGroupId; label: string }[] = [
  { id: "signature", label: "TokenOps Signature" },
  { id: "dark-editions", label: "Dark Editions" },
  { id: "editorial", label: "Editorial & Executive" },
  { id: "botanical", label: "Botanical & Chromatic" },
];

export const THEME_CATALOG: readonly ThemeMeta[] = [
  // TokenOps Signature (3)
  {
    value: "dark",
    label: "Ledger Dark",
    subtitle: "Default · warm gold",
    mode: "dark",
    group: "signature",
    themeColor: "#070A10",
  },
  {
    value: "light",
    label: "Paper Light",
    subtitle: "Warm paper · ink & gold",
    mode: "light",
    group: "signature",
    themeColor: "#F7F5F0",
  },
  {
    value: "bright",
    label: "Bright Pro",
    subtitle: "Crisp white · vivid cobalt",
    mode: "light",
    group: "signature",
    palette: "bright",
    themeColor: "#F5F7FC",
  },

  // Dark Editions (6 — reused from dataviz.kalilurrahman.com)
  {
    value: "bloomberg-amber",
    label: "Bloomberg Amber",
    subtitle: "Terminal slate · amber",
    mode: "dark",
    group: "dark-editions",
    palette: "bloomberg-amber",
    themeColor: "#0F1217",
  },
  {
    value: "obsidian-focus",
    label: "Obsidian Focus",
    subtitle: "Quiet charcoal · indigo",
    mode: "dark",
    group: "dark-editions",
    palette: "obsidian-focus",
    themeColor: "#101216",
  },
  {
    value: "quantum-horizon",
    label: "Quantum Horizon",
    subtitle: "Deep navy · sky cyan",
    mode: "dark",
    group: "dark-editions",
    palette: "quantum-horizon",
    themeColor: "#0B1120",
  },
  {
    value: "aurora-prism",
    label: "Aurora Prism",
    subtitle: "Midnight blue · iris",
    mode: "dark",
    group: "dark-editions",
    palette: "aurora-prism",
    themeColor: "#0E1420",
  },
  {
    value: "night-edition",
    label: "Night Edition",
    subtitle: "Editorial dark · periwinkle",
    mode: "dark",
    group: "dark-editions",
    palette: "night-edition",
    themeColor: "#121318",
  },
  {
    value: "midnight-neon",
    label: "Midnight Neon",
    subtitle: "Pitch obsidian · neon cyan",
    mode: "dark",
    group: "dark-editions",
    palette: "midnight-neon",
    themeColor: "#090A0F",
  },

  // Editorial & Executive Light (10 — reused from dataviz.kalilurrahman.com)
  {
    value: "lavender-press",
    label: "Lavender Press",
    subtitle: "Tinted stock · deep violet",
    mode: "light",
    group: "editorial",
    palette: "lavender-press",
    themeColor: "#E8E6EF",
  },
  {
    value: "heritage-ledger",
    label: "Heritage Ledger",
    subtitle: "Warm cream · banker navy",
    mode: "light",
    group: "editorial",
    palette: "heritage-ledger",
    themeColor: "#F6F3EB",
  },
  {
    value: "boardroom-navy",
    label: "Boardroom Navy",
    subtitle: "Cool mist · executive blue",
    mode: "light",
    group: "editorial",
    palette: "boardroom-navy",
    themeColor: "#EFF3F8",
  },
  {
    value: "nordic-slate",
    label: "Nordic Slate",
    subtitle: "Fjord grey · crisp blue",
    mode: "light",
    group: "editorial",
    palette: "nordic-slate",
    themeColor: "#EDF1F4",
  },
  {
    value: "electric-cobalt",
    label: "Electric Cobalt",
    subtitle: "Cool paper · vivid cobalt",
    mode: "light",
    group: "editorial",
    palette: "electric-cobalt",
    themeColor: "#F3F5FA",
  },
  {
    value: "citrus-cobalt",
    label: "Citrus Cobalt",
    subtitle: "Bright slate · royal blue",
    mode: "light",
    group: "editorial",
    palette: "citrus-cobalt",
    themeColor: "#F4F7FB",
  },
  {
    value: "newsprint",
    label: "Newsprint",
    subtitle: "Broadsheet · steel ink",
    mode: "light",
    group: "editorial",
    palette: "newsprint",
    themeColor: "#F0EADB",
  },
  {
    value: "gazette-mono",
    label: "Gazette Mono",
    subtitle: "Pure white · monochrome",
    mode: "light",
    group: "editorial",
    palette: "gazette-mono",
    themeColor: "#FFFFFF",
  },
  {
    value: "swiss-poster",
    label: "Swiss Poster",
    subtitle: "Gallery stone · signal red",
    mode: "light",
    group: "editorial",
    palette: "swiss-poster",
    themeColor: "#F3F1EC",
  },
  {
    value: "solarized-brutalist",
    label: "Solarized Brutalist",
    subtitle: "Sand paper · burnt ochre",
    mode: "light",
    group: "editorial",
    palette: "solarized-brutalist",
    themeColor: "#F2EADA",
  },

  // Botanical & Chromatic Light (6 — reused from dataviz.kalilurrahman.com)
  {
    value: "matcha-studio",
    label: "Matcha Studio",
    subtitle: "Soft sage · matcha green",
    mode: "light",
    group: "botanical",
    palette: "matcha-studio",
    themeColor: "#EFF3EC",
  },
  {
    value: "viridian-gold",
    label: "Viridian Gold",
    subtitle: "Botanical mist · viridian",
    mode: "light",
    group: "botanical",
    palette: "viridian-gold",
    themeColor: "#EEF3EC",
  },
  {
    value: "forest-ochre",
    label: "Forest Ochre",
    subtitle: "Parchment · pine & ochre",
    mode: "light",
    group: "botanical",
    palette: "forest-ochre",
    themeColor: "#EAE6D6",
  },
  {
    value: "coral-lagoon",
    label: "Coral Lagoon",
    subtitle: "Seafoam · deep lagoon",
    mode: "light",
    group: "botanical",
    palette: "coral-lagoon",
    themeColor: "#F2F7F6",
  },
  {
    value: "jaipur-indigo",
    label: "Jaipur Indigo",
    subtitle: "Sandstone · royal indigo",
    mode: "light",
    group: "botanical",
    palette: "jaipur-indigo",
    themeColor: "#F6F0E4",
  },
  {
    value: "riso-pastel",
    label: "Riso Pastel",
    subtitle: "Cream stock · riso cyan",
    mode: "light",
    group: "botanical",
    palette: "riso-pastel",
    themeColor: "#F7F2E8",
  },
] as const;

export const THEME_STORAGE_KEY = "tokenops-theme-v2";
export const DEFAULT_THEME: ThemeChoice = "dark";

export const THEME_BY_ID: Record<ThemeChoice, ThemeMeta> = Object.fromEntries(
  THEME_CATALOG.map((item) => [item.value, item]),
) as Record<ThemeChoice, ThemeMeta>;

/** Browser chrome colour (meta theme-color) per palette — mirrors --to-bg in styles.css. */
export const THEME_COLOR: Record<ThemeChoice, string> = Object.fromEntries(
  THEME_CATALOG.map((item) => [item.value, item.themeColor]),
) as Record<ThemeChoice, string>;

const DARK_THEME_IDS: readonly ThemeChoice[] = THEME_CATALOG.filter(
  (item) => item.mode === "dark",
).map((item) => item.value);

const DARK_THEME_SET = new Set<ThemeChoice>(DARK_THEME_IDS);

export function isThemeChoice(value: unknown): value is ThemeChoice {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(THEME_BY_ID, value);
}

export function isDarkTheme(choice: ThemeChoice): boolean {
  return DARK_THEME_SET.has(choice);
}

export function readStoredTheme(): ThemeChoice {
  if (typeof window === "undefined") return DEFAULT_THEME;
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    return isThemeChoice(stored) ? stored : DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
  }
}

export function applyTheme(choice: ThemeChoice) {
  const root = document.documentElement;
  const dark = isDarkTheme(choice);
  root.setAttribute("data-theme", dark ? "dark" : "light");
  if (choice === "dark" || choice === "light") {
    root.removeAttribute("data-palette");
  } else {
    root.setAttribute("data-palette", choice);
  }
  root.classList.toggle("dark", dark);
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", THEME_COLOR[choice]);
}

export function persistTheme(choice: ThemeChoice) {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, choice);
  } catch {
    /* storage blocked (private mode): the choice still applies for this page view */
  }
}

/** Inline, dependency-free copy of readStoredTheme + applyTheme for <head>. */
export const THEME_HEAD_SCRIPT = `(function(){var d=document.documentElement,c=${JSON.stringify(
  THEME_COLOR,
)},dk=${JSON.stringify(
  DARK_THEME_IDS,
)},t;try{t=localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});}catch(e){}if(!t||!Object.prototype.hasOwnProperty.call(c,t)){t=${JSON.stringify(
  DEFAULT_THEME,
)};}var isDark=dk.indexOf(t)!==-1;d.setAttribute('data-theme',isDark?'dark':'light');if(t==='dark'||t==='light'){d.removeAttribute('data-palette');}else{d.setAttribute('data-palette',t);}d.classList.toggle('dark',isDark);var m=document.querySelector('meta[name="theme-color"]');if(m){m.setAttribute('content',c[t]);}})();`;
