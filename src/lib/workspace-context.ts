import type { DataSensitivity, LatencySla, PrimaryWorkload, SpendBand } from "@/lib/roadmap-wizard";
import {
  DEFAULT_MATURITY_SCORES,
  sanitizeMaturityScores,
  type MaturityScores,
} from "@/lib/maturity-scorecard";
import {
  DEFAULT_TEAM_BUDGET_CAPS,
  sanitizeTeamBudgets,
  type TeamBudgetCap,
} from "@/lib/team-budgets";

export type WorkspaceCurrency = "USD" | "EUR" | "GBP" | "INR" | "JPY";

export interface CurrencyConfig {
  code: WorkspaceCurrency;
  symbol: string;
  label: string;
  /** Indicative units per 1 USD (editable by the user via customFxRate if needed). */
  defaultRateFromUsd: number;
  decimals: number;
}

export const CURRENCY_CONFIGS: Record<WorkspaceCurrency, CurrencyConfig> = {
  USD: { code: "USD", symbol: "$", label: "US Dollar (USD)", defaultRateFromUsd: 1, decimals: 2 },
  EUR: { code: "EUR", symbol: "€", label: "Euro (EUR)", defaultRateFromUsd: 0.92, decimals: 2 },
  GBP: {
    code: "GBP",
    symbol: "£",
    label: "British Pound (GBP)",
    defaultRateFromUsd: 0.79,
    decimals: 2,
  },
  INR: {
    code: "INR",
    symbol: "₹",
    label: "Indian Rupee (INR)",
    defaultRateFromUsd: 84.5,
    decimals: 0,
  },
  JPY: {
    code: "JPY",
    symbol: "¥",
    label: "Japanese Yen (JPY)",
    defaultRateFromUsd: 152,
    decimals: 0,
  },
};

export interface WorkspaceProfile {
  orgName: string;
  currency: WorkspaceCurrency;
  /** Optional custom exchange rate (units per 1 USD) when currency !== "USD". */
  customFxRate: number | null;
  /** Custom negotiated committed-spend / EDP discount applied to list pricing (0–60%). */
  enterpriseDiscountPct: number;
  monthlyAiSpendUsd: number;
  monthlyAiBudgetUsd: number;
  cacheHitRatePct: number;
  primaryWorkload: PrimaryWorkload;
  spendBand: SpendBand;
  latencySla: LatencySla;
  dataSensitivity: DataSensitivity;
  zdrRequired: boolean;
  /** 5-pillar TokenOps Maturity Scorecard ratings (1–5 each). */
  maturityScores: MaturityScores;
  /** IDs of optimization patterns marked as adopted locally. */
  adoptedPatternIds: string[];
  /** Best score percentage (0–100) per offline incident drill ID. */
  drillBestScores: Record<string, number>;
  /** Keys of interactive checklist items checked on /prompt-templates. */
  checkedTemplateItems: string[];
  /** Currently applied one-click Industry Blueprint ID, if any. */
  activeBlueprintId: string | null;
  /** Reader document keys marked as read locally on this device. */
  readBriefingFiles: string[];
  /** Saved Vendor RFQ criterion weights (included in Unified Local Backup). */
  vendorRfqWeights: Record<string, number> | null;
  /** Saved Vendor RFQ scores keyed by vendorId -> criterionKey -> 0..5. */
  vendorRfqScores: Record<string, Record<string, number>>;
  /** Keys of interactive checklist items checked on /optimize and /techniques. */
  checkedPlaybookItems: string[];
  /** Per-team/workload monthly budget caps and alert thresholds. */
  teamBudgets: TeamBudgetCap[];
  /** Private device-local margin notes keyed by Reader document path. */
  readerNotes: Record<string, string>;
  /** Glossary terms answered correctly during self-quizzes. */
  glossaryMasteredTerms: string[];
  /** Glossary terms missed during self-quizzes and queued for targeted review. */
  glossaryMissedTerms: string[];
  /** Best consecutive glossary quiz streak recorded locally. */
  glossaryBestStreak: number;
  /** Calculator section IDs pinned on /calculator for quick focus. */
  pinnedCalculators: string[];
}

export const DEFAULT_WORKSPACE_PROFILE: WorkspaceProfile = {
  orgName: "Acme AI Platform",
  currency: "USD",
  customFxRate: null,
  enterpriseDiscountPct: 0,
  monthlyAiSpendUsd: 78_500,
  monthlyAiBudgetUsd: 75_000,
  cacheHitRatePct: 64,
  primaryWorkload: "coding-mcp-agents",
  spendBand: "50k-250k",
  latencySla: "interactive-5s",
  dataSensitivity: "zdr-enterprise",
  zdrRequired: true,
  maturityScores: { ...DEFAULT_MATURITY_SCORES },
  adoptedPatternIds: ["prompt-caching-prefix", "output-schema-caps"],
  drillBestScores: {},
  checkedTemplateItems: [],
  activeBlueprintId: null,
  readBriefingFiles: [],
  vendorRfqWeights: null,
  vendorRfqScores: {},
  checkedPlaybookItems: [],
  teamBudgets: DEFAULT_TEAM_BUDGET_CAPS.map((item) => ({ ...item })),
  readerNotes: {},
  glossaryMasteredTerms: [],
  glossaryMissedTerms: [],
  glossaryBestStreak: 0,
  pinnedCalculators: [],
};

export const WORKSPACE_STORAGE_KEY = "tokenops.workspace.v1";

export function clampDiscountPct(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(60, Math.max(0, value));
}

export function applyEnterpriseDiscount(usdAmount: number, discountPct: number): number {
  const safeAmount = Number.isFinite(usdAmount) ? usdAmount : 0;
  const factor = 1 - clampDiscountPct(discountPct) / 100;
  return safeAmount * factor;
}

export function resolveEffectiveFxRate(
  currency: WorkspaceCurrency,
  customFxRate?: number | null,
): number {
  if (currency === "USD") return 1;
  if (typeof customFxRate === "number" && Number.isFinite(customFxRate) && customFxRate > 0) {
    return customFxRate;
  }
  const cfg = CURRENCY_CONFIGS[currency] ?? CURRENCY_CONFIGS.USD;
  return cfg.defaultRateFromUsd;
}

export function convertFromUsd(
  usdAmount: number,
  currency: WorkspaceCurrency,
  customFxRate?: number | null,
): number {
  const safeAmount = Number.isFinite(usdAmount) ? usdAmount : 0;
  return safeAmount * resolveEffectiveFxRate(currency, customFxRate);
}

export interface FormatMoneyOptions {
  applyDiscount?: boolean;
  maximumFractionDigits?: number;
  minimumFractionDigits?: number;
}

/**
 * Formats a USD base figure into the active workspace currency, optionally applying
 * the negotiated enterprise discount percentage and custom FX override.
 */
export function formatWorkspaceMoney(
  usdAmount: number,
  profile: Pick<WorkspaceProfile, "currency" | "enterpriseDiscountPct"> & {
    customFxRate?: number | null;
  },
  options: FormatMoneyOptions = {},
): string {
  const cfg = CURRENCY_CONFIGS[profile.currency] ?? CURRENCY_CONFIGS.USD;
  const discountedUsd = options.applyDiscount
    ? applyEnterpriseDiscount(usdAmount, profile.enterpriseDiscountPct)
    : usdAmount;
  const converted = convertFromUsd(discountedUsd, profile.currency, profile.customFxRate);
  const abs = Math.abs(converted);
  const sign = converted < 0 ? "-" : "";
  const maxDigits =
    options.maximumFractionDigits !== undefined
      ? options.maximumFractionDigits
      : abs >= 100
        ? 0
        : cfg.decimals;
  const minDigits =
    options.minimumFractionDigits !== undefined
      ? Math.min(options.minimumFractionDigits, maxDigits)
      : 0;
  const formatted = abs.toLocaleString("en-US", {
    minimumFractionDigits: minDigits,
    maximumFractionDigits: maxDigits,
  });
  return `${sign}${cfg.symbol}${formatted}`;
}

/** Formats per-million-token rates (keeps high precision for tiny $0.01–$0.40 rates). */
export function formatTokenRate(
  usdPerMtok: number,
  profile: Pick<WorkspaceProfile, "currency" | "enterpriseDiscountPct"> & {
    customFxRate?: number | null;
  },
  applyDiscount = true,
): string {
  const cfg = CURRENCY_CONFIGS[profile.currency] ?? CURRENCY_CONFIGS.USD;
  const netUsd = applyDiscount
    ? applyEnterpriseDiscount(usdPerMtok, profile.enterpriseDiscountPct)
    : usdPerMtok;
  const converted = convertFromUsd(netUsd, profile.currency, profile.customFxRate);
  const digits = converted < 0.1 ? 3 : converted < 10 ? 2 : cfg.decimals;
  return `${cfg.symbol}${converted.toLocaleString("en-US", {
    minimumFractionDigits: digits === 0 ? 0 : Math.min(2, digits),
    maximumFractionDigits: digits,
  })}`;
}

export function spendToBand(monthlyUsd: number): SpendBand {
  if (monthlyUsd < 10_000) return "under-10k";
  if (monthlyUsd < 50_000) return "10k-50k";
  if (monthlyUsd < 250_000) return "50k-250k";
  return "over-250k";
}

function sanitizeStringList(raw: unknown, fallback: string[]): string[] {
  if (!Array.isArray(raw)) return [...fallback];
  return Array.from(
    new Set(raw.filter((item): item is string => typeof item === "string" && item.length <= 96)),
  );
}

function sanitizeDrillScores(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const result: Record<string, number> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (key.length <= 64 && typeof value === "number" && Number.isFinite(value)) {
      result[key] = Math.min(100, Math.max(0, Math.round(value)));
    }
  }
  return result;
}

function sanitizeRfqWeights(raw: unknown): Record<string, number> | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const result: Record<string, number> = {};
  let hasAny = false;
  for (const [key, value] of Object.entries(raw)) {
    if (key.length <= 32 && typeof value === "number" && Number.isFinite(value)) {
      result[key] = Math.min(100, Math.max(0, value));
      hasAny = true;
    }
  }
  return hasAny ? result : null;
}

function sanitizeRfqScores(raw: unknown): Record<string, Record<string, number>> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const result: Record<string, Record<string, number>> = {};
  for (const [vendorId, scores] of Object.entries(raw)) {
    if (vendorId.length > 64 || !scores || typeof scores !== "object" || Array.isArray(scores)) {
      continue;
    }
    const cleanScores: Record<string, number> = {};
    for (const [crit, val] of Object.entries(scores as Record<string, unknown>)) {
      if (crit.length <= 32 && typeof val === "number" && Number.isFinite(val)) {
        cleanScores[crit] = Math.min(5, Math.max(0, val));
      }
    }
    result[vendorId] = cleanScores;
  }
  return result;
}

function sanitizeCustomFxRate(raw: unknown): number | null {
  if (typeof raw !== "number" || !Number.isFinite(raw) || raw <= 0 || raw > 100_000) {
    return null;
  }
  return Math.round(raw * 10_000) / 10_000;
}

function sanitizeReaderNotes(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const result: Record<string, string> = {};
  let count = 0;
  for (const [docKey, note] of Object.entries(raw)) {
    if (count >= 120) break;
    if (docKey.length <= 160 && typeof note === "string") {
      const bounded = note.slice(0, 4000);
      if (bounded.trim().length > 0) {
        result[docKey] = bounded;
        count += 1;
      }
    }
  }
  return result;
}

export function parseStoredWorkspace(raw: string | null): WorkspaceProfile {
  if (!raw) return DEFAULT_WORKSPACE_PROFILE;
  try {
    const parsed = JSON.parse(raw) as Partial<WorkspaceProfile>;
    const currency: WorkspaceCurrency =
      parsed.currency && parsed.currency in CURRENCY_CONFIGS ? parsed.currency : "USD";
    return {
      ...DEFAULT_WORKSPACE_PROFILE,
      ...parsed,
      currency,
      customFxRate: sanitizeCustomFxRate(parsed.customFxRate),
      enterpriseDiscountPct: clampDiscountPct(
        typeof parsed.enterpriseDiscountPct === "number" ? parsed.enterpriseDiscountPct : 0,
      ),
      monthlyAiSpendUsd:
        typeof parsed.monthlyAiSpendUsd === "number" && Number.isFinite(parsed.monthlyAiSpendUsd)
          ? Math.max(0, parsed.monthlyAiSpendUsd)
          : DEFAULT_WORKSPACE_PROFILE.monthlyAiSpendUsd,
      monthlyAiBudgetUsd:
        typeof parsed.monthlyAiBudgetUsd === "number" && Number.isFinite(parsed.monthlyAiBudgetUsd)
          ? Math.max(1, parsed.monthlyAiBudgetUsd)
          : DEFAULT_WORKSPACE_PROFILE.monthlyAiBudgetUsd,
      cacheHitRatePct:
        typeof parsed.cacheHitRatePct === "number" && Number.isFinite(parsed.cacheHitRatePct)
          ? Math.min(100, Math.max(0, parsed.cacheHitRatePct))
          : DEFAULT_WORKSPACE_PROFILE.cacheHitRatePct,
      zdrRequired:
        typeof parsed.zdrRequired === "boolean"
          ? parsed.zdrRequired
          : DEFAULT_WORKSPACE_PROFILE.zdrRequired,
      maturityScores: sanitizeMaturityScores(parsed.maturityScores),
      adoptedPatternIds: sanitizeStringList(
        parsed.adoptedPatternIds,
        DEFAULT_WORKSPACE_PROFILE.adoptedPatternIds,
      ),
      drillBestScores: sanitizeDrillScores(parsed.drillBestScores),
      checkedTemplateItems: sanitizeStringList(parsed.checkedTemplateItems, []),
      activeBlueprintId:
        typeof parsed.activeBlueprintId === "string" && parsed.activeBlueprintId.length <= 64
          ? parsed.activeBlueprintId
          : null,
      readBriefingFiles: sanitizeStringList(parsed.readBriefingFiles, []),
      vendorRfqWeights: sanitizeRfqWeights(parsed.vendorRfqWeights),
      vendorRfqScores: sanitizeRfqScores(parsed.vendorRfqScores),
      checkedPlaybookItems: sanitizeStringList(parsed.checkedPlaybookItems, []),
      teamBudgets: sanitizeTeamBudgets(parsed.teamBudgets),
      readerNotes: sanitizeReaderNotes(parsed.readerNotes),
      glossaryMasteredTerms: sanitizeStringList(parsed.glossaryMasteredTerms, []),
      glossaryMissedTerms: sanitizeStringList(parsed.glossaryMissedTerms, []),
      glossaryBestStreak:
        typeof parsed.glossaryBestStreak === "number" && Number.isFinite(parsed.glossaryBestStreak)
          ? Math.min(10_000, Math.max(0, Math.round(parsed.glossaryBestStreak)))
          : 0,
      pinnedCalculators: sanitizeStringList(parsed.pinnedCalculators, []),
    };
  } catch {
    return DEFAULT_WORKSPACE_PROFILE;
  }
}

export interface WorkspaceBackupEnvelope {
  schema: "tokenops-atlas-workspace/v1";
  exportedAt: string;
  profile: WorkspaceProfile;
}

export function serializeWorkspaceBackup(profile: WorkspaceProfile): string {
  const envelope: WorkspaceBackupEnvelope = {
    schema: "tokenops-atlas-workspace/v1",
    exportedAt: new Date().toISOString(),
    profile,
  };
  return JSON.stringify(envelope, null, 2);
}

export function parseWorkspaceBackup(
  raw: string,
): { ok: true; profile: WorkspaceProfile } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(raw) as Partial<WorkspaceBackupEnvelope> & Partial<WorkspaceProfile>;
    if (!parsed || typeof parsed !== "object") {
      return { ok: false, error: "File does not contain a valid JSON object." };
    }
    const candidate =
      parsed.schema === "tokenops-atlas-workspace/v1" && parsed.profile ? parsed.profile : parsed;
    if (
      typeof candidate.orgName !== "string" &&
      typeof candidate.currency !== "string" &&
      typeof candidate.monthlyAiSpendUsd !== "number"
    ) {
      return {
        ok: false,
        error: "Unrecognized JSON format. Export a TokenOps Atlas workspace backup first.",
      };
    }
    return { ok: true, profile: parseStoredWorkspace(JSON.stringify(candidate)) };
  } catch {
    return { ok: false, error: "Invalid JSON syntax — unable to parse workspace backup." };
  }
}
