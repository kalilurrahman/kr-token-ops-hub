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
import {
  DEFAULT_CIRCUIT_BREAKER_RULES,
  sanitizeCircuitBreakerRules,
  type CircuitBreakerRule,
} from "@/lib/circuit-breaker-rules";
import type { ContractClauseStatus } from "@/lib/contract-audit";
import { DEFAULT_FAVORITE_TOOL_IDS } from "@/lib/favorite-tools";

export type WorkspaceLens = "all" | "cfo" | "engineer" | "finops";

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
  /** Device-local automated circuit-breaker & webhook alert rules. */
  circuitBreakerRules: CircuitBreakerRule[];
  /** Custom private / negotiated enterprise model SKU rate overrides across calculators. */
  customModels: CustomModelSku[];
  /** Persistent cross-tool Business Case Tray items bundling savings initiatives. */
  businessCaseItems: BusinessCaseItem[];
  /** Active role-based UI lens highlighting relevant workflows across Atlas. */
  activeLens: WorkspaceLens;
  /** Enterprise AI contract clause & SLA audit statuses persisted locally. */
  contractAudit: Record<string, ContractClauseStatus>;
  /** Saved named workspace scenario snapshots for side-by-side comparison and diffing. */
  savedScenarios: WorkspaceScenarioSnapshot[];
  /** Pinned tool IDs shown in the cross-app Favorites Quick-Launch Bar. */
  favoriteTools: string[];
  /** Whether the user has completed or skipped the interactive first-run onboarding tour. */
  onboardingCompleted: boolean;
}

export interface WorkspaceScenarioSnapshot {
  id: string;
  name: string;
  savedAt: string;
  orgName: string;
  currency: WorkspaceCurrency;
  enterpriseDiscountPct: number;
  monthlyAiSpendUsd: number;
  monthlyAiBudgetUsd: number;
  cacheHitRatePct: number;
  zdrRequired: boolean;
  primaryWorkload: PrimaryWorkload;
  activeLens: WorkspaceLens;
  businessCaseCount: number;
  customModelCount: number;
}

export interface CustomModelSku {
  id: string;
  name: string;
  provider: string;
  inputPrice: number;
  cachedInputPrice: number | null;
  outputPrice: number;
  contextTokens: number;
  zdrEligible: boolean;
  notes: string;
}

export interface BusinessCaseItem {
  id: string;
  title: string;
  sourceTool: string;
  sourcePath: string;
  monthlyImpactUsd: number;
  implementationCostUsd: number;
  category: "savings" | "risk-avoidance" | "margin-lift";
  notes: string;
  addedAt: string;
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
  circuitBreakerRules: DEFAULT_CIRCUIT_BREAKER_RULES.map((rule) => ({ ...rule })),
  customModels: [],
  businessCaseItems: [],
  activeLens: "all",
  contractAudit: {},
  savedScenarios: [],
  favoriteTools: [...DEFAULT_FAVORITE_TOOL_IDS],
  onboardingCompleted: false,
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

export function sanitizeCustomModels(raw: unknown): CustomModelSku[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: CustomModelSku[] = [];
  for (const item of raw) {
    if (out.length >= 24) break;
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const obj = item as Partial<CustomModelSku>;
    const id = typeof obj.id === "string" && obj.id.trim() ? obj.id.trim().slice(0, 64) : "";
    const name =
      typeof obj.name === "string" && obj.name.trim() ? obj.name.trim().slice(0, 80) : "";
    if (!id || !name || seen.has(id)) continue;
    seen.add(id);
    const inputPrice =
      typeof obj.inputPrice === "number" && Number.isFinite(obj.inputPrice)
        ? Math.min(500, Math.max(0, obj.inputPrice))
        : 0;
    const outputPrice =
      typeof obj.outputPrice === "number" && Number.isFinite(obj.outputPrice)
        ? Math.min(2_000, Math.max(0, obj.outputPrice))
        : 0;
    const cachedInputPrice =
      typeof obj.cachedInputPrice === "number" && Number.isFinite(obj.cachedInputPrice)
        ? Math.min(500, Math.max(0, obj.cachedInputPrice))
        : null;
    const contextTokens =
      typeof obj.contextTokens === "number" && Number.isFinite(obj.contextTokens)
        ? Math.min(10_000_000, Math.max(4_096, Math.round(obj.contextTokens)))
        : 128_000;
    out.push({
      id,
      name,
      provider:
        typeof obj.provider === "string" && obj.provider.trim()
          ? obj.provider.trim().slice(0, 48)
          : "Private Enterprise",
      inputPrice,
      cachedInputPrice,
      outputPrice,
      contextTokens,
      zdrEligible: typeof obj.zdrEligible === "boolean" ? obj.zdrEligible : true,
      notes: typeof obj.notes === "string" ? obj.notes.slice(0, 240) : "",
    });
  }
  return out;
}

export function sanitizeBusinessCaseItems(raw: unknown): BusinessCaseItem[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: BusinessCaseItem[] = [];
  for (const item of raw) {
    if (out.length >= 30) break;
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const obj = item as Partial<BusinessCaseItem>;
    const id = typeof obj.id === "string" && obj.id.trim() ? obj.id.trim().slice(0, 64) : "";
    const title =
      typeof obj.title === "string" && obj.title.trim() ? obj.title.trim().slice(0, 120) : "";
    if (!id || !title || seen.has(id)) continue;
    seen.add(id);
    const category =
      obj.category === "risk-avoidance" || obj.category === "margin-lift"
        ? obj.category
        : "savings";
    out.push({
      id,
      title,
      sourceTool:
        typeof obj.sourceTool === "string" && obj.sourceTool.trim()
          ? obj.sourceTool.trim().slice(0, 64)
          : "Atlas Tool",
      sourcePath:
        typeof obj.sourcePath === "string" && obj.sourcePath.startsWith("/")
          ? obj.sourcePath.slice(0, 96)
          : "/calculator",
      monthlyImpactUsd:
        typeof obj.monthlyImpactUsd === "number" && Number.isFinite(obj.monthlyImpactUsd)
          ? Math.max(0, Math.min(100_000_000, obj.monthlyImpactUsd))
          : 0,
      implementationCostUsd:
        typeof obj.implementationCostUsd === "number" && Number.isFinite(obj.implementationCostUsd)
          ? Math.max(0, Math.min(100_000_000, obj.implementationCostUsd))
          : 0,
      category,
      notes: typeof obj.notes === "string" ? obj.notes.slice(0, 280) : "",
      addedAt:
        typeof obj.addedAt === "string" && obj.addedAt.length <= 40
          ? obj.addedAt
          : new Date().toISOString().slice(0, 10),
    });
  }
  return out;
}

export function sanitizeContractAudit(raw: unknown): Record<string, ContractClauseStatus> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const result: Record<string, ContractClauseStatus> = {};
  for (const [key, val] of Object.entries(raw)) {
    if (
      key.length <= 64 &&
      (val === "verified" || val === "partial" || val === "missing" || val === "na")
    ) {
      result[key] = val;
    }
  }
  return result;
}

export function sanitizeSavedScenarios(raw: unknown): WorkspaceScenarioSnapshot[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: WorkspaceScenarioSnapshot[] = [];
  for (const item of raw) {
    if (out.length >= 16) break;
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const obj = item as Partial<WorkspaceScenarioSnapshot>;
    const id = typeof obj.id === "string" && obj.id.trim() ? obj.id.trim().slice(0, 64) : "";
    const name =
      typeof obj.name === "string" && obj.name.trim() ? obj.name.trim().slice(0, 80) : "";
    if (!id || !name || seen.has(id)) continue;
    seen.add(id);
    const currency: WorkspaceCurrency =
      obj.currency && obj.currency in CURRENCY_CONFIGS ? obj.currency : "USD";
    const activeLens: WorkspaceLens =
      obj.activeLens === "cfo" || obj.activeLens === "engineer" || obj.activeLens === "finops"
        ? obj.activeLens
        : "all";
    out.push({
      id,
      name,
      savedAt:
        typeof obj.savedAt === "string" && obj.savedAt.length <= 40
          ? obj.savedAt
          : new Date().toISOString().slice(0, 10),
      orgName:
        typeof obj.orgName === "string" && obj.orgName.trim()
          ? obj.orgName.trim().slice(0, 80)
          : DEFAULT_WORKSPACE_PROFILE.orgName,
      currency,
      enterpriseDiscountPct: clampDiscountPct(
        typeof obj.enterpriseDiscountPct === "number" ? obj.enterpriseDiscountPct : 0,
      ),
      monthlyAiSpendUsd:
        typeof obj.monthlyAiSpendUsd === "number" && Number.isFinite(obj.monthlyAiSpendUsd)
          ? Math.max(0, obj.monthlyAiSpendUsd)
          : 0,
      monthlyAiBudgetUsd:
        typeof obj.monthlyAiBudgetUsd === "number" && Number.isFinite(obj.monthlyAiBudgetUsd)
          ? Math.max(1, obj.monthlyAiBudgetUsd)
          : DEFAULT_WORKSPACE_PROFILE.monthlyAiBudgetUsd,
      cacheHitRatePct:
        typeof obj.cacheHitRatePct === "number" && Number.isFinite(obj.cacheHitRatePct)
          ? Math.min(100, Math.max(0, obj.cacheHitRatePct))
          : 0,
      zdrRequired: typeof obj.zdrRequired === "boolean" ? obj.zdrRequired : true,
      primaryWorkload:
        typeof obj.primaryWorkload === "string"
          ? (obj.primaryWorkload as PrimaryWorkload)
          : DEFAULT_WORKSPACE_PROFILE.primaryWorkload,
      activeLens,
      businessCaseCount:
        typeof obj.businessCaseCount === "number" && Number.isFinite(obj.businessCaseCount)
          ? Math.max(0, Math.round(obj.businessCaseCount))
          : 0,
      customModelCount:
        typeof obj.customModelCount === "number" && Number.isFinite(obj.customModelCount)
          ? Math.max(0, Math.round(obj.customModelCount))
          : 0,
    });
  }
  return out;
}

export function summarizeBusinessCaseTray(
  items: readonly BusinessCaseItem[],
  overlapHaircutPct = 15,
): {
  count: number;
  grossMonthlyUsd: number;
  netMonthlyUsd: number;
  netAnnualUsd: number;
  totalImplementationUsd: number;
  paybackMonths: number | null;
} {
  const haircut = Math.min(60, Math.max(0, overlapHaircutPct)) / 100;
  const grossMonthlyUsd = items.reduce((sum, i) => sum + Math.max(0, i.monthlyImpactUsd), 0);
  // Apply overlap haircut only when bundling 2+ initiatives so single items stay exact
  const netMonthlyUsd = items.length >= 2 ? grossMonthlyUsd * (1 - haircut) : grossMonthlyUsd;
  const totalImplementationUsd = items.reduce(
    (sum, i) => sum + Math.max(0, i.implementationCostUsd),
    0,
  );
  const paybackMonths =
    netMonthlyUsd > 0 && totalImplementationUsd > 0 ? totalImplementationUsd / netMonthlyUsd : null;

  return {
    count: items.length,
    grossMonthlyUsd,
    netMonthlyUsd,
    netAnnualUsd: netMonthlyUsd * 12,
    totalImplementationUsd,
    paybackMonths,
  };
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
      circuitBreakerRules: sanitizeCircuitBreakerRules(parsed.circuitBreakerRules),
      customModels: sanitizeCustomModels(parsed.customModels),
      businessCaseItems: sanitizeBusinessCaseItems(parsed.businessCaseItems),
      activeLens:
        parsed.activeLens === "cfo" ||
        parsed.activeLens === "engineer" ||
        parsed.activeLens === "finops"
          ? parsed.activeLens
          : "all",
      contractAudit: sanitizeContractAudit(parsed.contractAudit),
      savedScenarios: sanitizeSavedScenarios(parsed.savedScenarios),
      favoriteTools: sanitizeStringList(parsed.favoriteTools, [...DEFAULT_FAVORITE_TOOL_IDS]),
      onboardingCompleted:
        typeof parsed.onboardingCompleted === "boolean" ? parsed.onboardingCompleted : false,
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
