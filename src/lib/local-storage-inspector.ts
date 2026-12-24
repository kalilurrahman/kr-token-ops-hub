import { DEFAULT_WORKSPACE_PROFILE, type WorkspaceProfile } from "@/lib/workspace-context";
import { getReadingCollections, resetAllReadingCollections } from "@/lib/reading-lists";
import { clearTokenRunsAndBaselines, listTokenRuns } from "@/lib/token-tracker-storage";
import { clearScenarioSnapshots, getScenarioSnapshots } from "@/lib/unified-backup";

export type StorageModuleId =
  | "patterns-drills"
  | "scenarios-tray"
  | "governance-audit"
  | "budgets-breakers"
  | "learning-notes"
  | "ui-preferences"
  | "tracker-runs-idb"
  | "reading-lists-idb";

export type StorageBacking = "localStorage" | "IndexedDB";

export interface StorageModuleSnapshot {
  id: StorageModuleId;
  label: string;
  description: string;
  backing: StorageBacking;
  itemCount: number;
  bytes: number;
  sharePct: number;
  hasData: boolean;
}

export interface IndexedDbFootprintStats {
  runsCount: number;
  runsBytes: number;
  collectionsCount: number;
  readingItemsCount: number;
  snapshotsCount: number;
  readingAndSnapshotsBytes: number;
}

export interface StorageFootprintReport {
  modules: StorageModuleSnapshot[];
  localStorageBytes: number;
  indexedDbBytes: number;
  totalBytes: number;
  localStorageQuotaBytes: number;
  localStorageQuotaUsedPct: number;
  totalItemsCount: number;
}

const LOCAL_STORAGE_SOFT_QUOTA_BYTES = 5 * 1024 * 1024;
const encoder = new TextEncoder();

export function utf8ByteSize(value: unknown): number {
  try {
    return encoder.encode(JSON.stringify(value)).length;
  } catch {
    return 0;
  }
}

export function formatBytesCompact(bytes: number): string {
  const safe = Math.max(0, Math.round(bytes));
  if (safe < 1024) return `${safe} B`;
  const kb = safe / 1024;
  if (kb < 1024) return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(2)} MB`;
}

export function buildStorageFootprintReport(
  profile: WorkspaceProfile,
  idb: IndexedDbFootprintStats,
): StorageFootprintReport {
  const rawModules: Omit<StorageModuleSnapshot, "sharePct">[] = [
    {
      id: "patterns-drills",
      label: "Patterns, Drills & Playbooks",
      description: "Adopted patterns, drill scores, template checklists, and maturity scorecard",
      backing: "localStorage",
      itemCount:
        profile.adoptedPatternIds.length +
        Object.keys(profile.drillBestScores).length +
        profile.checkedTemplateItems.length +
        profile.checkedPlaybookItems.length +
        (profile.activeBlueprintId ? 1 : 0),
      bytes: utf8ByteSize({
        maturityScores: profile.maturityScores,
        adoptedPatternIds: profile.adoptedPatternIds,
        drillBestScores: profile.drillBestScores,
        checkedTemplateItems: profile.checkedTemplateItems,
        checkedPlaybookItems: profile.checkedPlaybookItems,
        activeBlueprintId: profile.activeBlueprintId,
      }),
      hasData:
        profile.adoptedPatternIds.length > 0 ||
        Object.keys(profile.drillBestScores).length > 0 ||
        profile.checkedTemplateItems.length > 0 ||
        profile.checkedPlaybookItems.length > 0 ||
        profile.activeBlueprintId !== null,
    },
    {
      id: "scenarios-tray",
      label: "Business Case, Scenarios & Custom SKUs",
      description: "Cross-tool Business Case Tray, saved workspace scenarios, and custom models",
      backing: "localStorage",
      itemCount:
        profile.businessCaseItems.length +
        profile.savedScenarios.length +
        profile.customModels.length,
      bytes: utf8ByteSize({
        businessCaseItems: profile.businessCaseItems,
        savedScenarios: profile.savedScenarios,
        customModels: profile.customModels,
      }),
      hasData:
        profile.businessCaseItems.length > 0 ||
        profile.savedScenarios.length > 0 ||
        profile.customModels.length > 0,
    },
    {
      id: "governance-audit",
      label: "Contract Audit & Vendor RFQ",
      description: "Enterprise contract clause statuses and Vendor RFQ weighted scores",
      backing: "localStorage",
      itemCount:
        Object.keys(profile.contractAudit).length + Object.keys(profile.vendorRfqScores).length,
      bytes: utf8ByteSize({
        contractAudit: profile.contractAudit,
        vendorRfqWeights: profile.vendorRfqWeights,
        vendorRfqScores: profile.vendorRfqScores,
      }),
      hasData:
        Object.keys(profile.contractAudit).length > 0 ||
        Object.keys(profile.vendorRfqScores).length > 0 ||
        profile.vendorRfqWeights !== null,
    },
    {
      id: "budgets-breakers",
      label: "Team Budgets & Circuit Breakers",
      description: "Per-team monthly spend caps and automated guardrail alert rules",
      backing: "localStorage",
      itemCount: profile.teamBudgets.length + profile.circuitBreakerRules.length,
      bytes: utf8ByteSize({
        teamBudgets: profile.teamBudgets,
        circuitBreakerRules: profile.circuitBreakerRules,
      }),
      hasData: profile.teamBudgets.length > 0 || profile.circuitBreakerRules.length > 0,
    },
    {
      id: "learning-notes",
      label: "Reader Notes & Glossary Progress",
      description: "Private margin notes, read briefings, and glossary mastery streaks",
      backing: "localStorage",
      itemCount:
        Object.keys(profile.readerNotes).length +
        profile.readBriefingFiles.length +
        profile.glossaryMasteredTerms.length +
        profile.glossaryMissedTerms.length,
      bytes: utf8ByteSize({
        readerNotes: profile.readerNotes,
        readBriefingFiles: profile.readBriefingFiles,
        glossaryMasteredTerms: profile.glossaryMasteredTerms,
        glossaryMissedTerms: profile.glossaryMissedTerms,
        glossaryBestStreak: profile.glossaryBestStreak,
      }),
      hasData:
        Object.keys(profile.readerNotes).length > 0 ||
        profile.readBriefingFiles.length > 0 ||
        profile.glossaryMasteredTerms.length > 0 ||
        profile.glossaryMissedTerms.length > 0 ||
        profile.glossaryBestStreak > 0,
    },
    {
      id: "ui-preferences",
      label: "Favorites, Pinned Calcs & Tour",
      description:
        "Quick-launch favorites, pinned calculators, active lens, and onboarding tour state",
      backing: "localStorage",
      itemCount: profile.favoriteTools.length + profile.pinnedCalculators.length + 1,
      bytes: utf8ByteSize({
        favoriteTools: profile.favoriteTools,
        pinnedCalculators: profile.pinnedCalculators,
        activeLens: profile.activeLens,
        onboardingCompleted: profile.onboardingCompleted,
      }),
      hasData:
        profile.pinnedCalculators.length > 0 ||
        profile.activeLens !== "all" ||
        profile.onboardingCompleted,
    },
    {
      id: "tracker-runs-idb",
      label: "Agent Run Tracker & Baselines",
      description: "Device-local token runs, trace handover drafts, and workload baselines",
      backing: "IndexedDB",
      itemCount: Math.max(0, idb.runsCount),
      bytes: Math.max(0, idb.runsBytes),
      hasData: idb.runsCount > 0 || idb.runsBytes > 0,
    },
    {
      id: "reading-lists-idb",
      label: "Reading Lists & Calc Snapshots",
      description: "Saved briefing collections and calculator comparison snapshots",
      backing: "IndexedDB",
      itemCount: Math.max(0, idb.readingItemsCount) + Math.max(0, idb.snapshotsCount),
      bytes: Math.max(0, idb.readingAndSnapshotsBytes),
      hasData:
        idb.readingItemsCount > 0 || idb.snapshotsCount > 0 || idb.readingAndSnapshotsBytes > 0,
    },
  ];

  const coreProfileBytes = utf8ByteSize({
    orgName: profile.orgName,
    currency: profile.currency,
    customFxRate: profile.customFxRate,
    enterpriseDiscountPct: profile.enterpriseDiscountPct,
    monthlyAiSpendUsd: profile.monthlyAiSpendUsd,
    monthlyAiBudgetUsd: profile.monthlyAiBudgetUsd,
    cacheHitRatePct: profile.cacheHitRatePct,
    primaryWorkload: profile.primaryWorkload,
    spendBand: profile.spendBand,
    latencySla: profile.latencySla,
    dataSensitivity: profile.dataSensitivity,
    zdrRequired: profile.zdrRequired,
  });

  const localStorageBytes =
    coreProfileBytes +
    rawModules.filter((m) => m.backing === "localStorage").reduce((sum, m) => sum + m.bytes, 0);
  const indexedDbBytes = rawModules
    .filter((m) => m.backing === "IndexedDB")
    .reduce((sum, m) => sum + m.bytes, 0);
  const totalBytes = Math.max(1, localStorageBytes + indexedDbBytes);

  const modules: StorageModuleSnapshot[] = rawModules
    .map((m) => ({
      ...m,
      sharePct: Math.round((m.bytes / totalBytes) * 1000) / 10,
    }))
    .sort((a, b) => b.bytes - a.bytes);

  const totalItemsCount = rawModules.reduce((sum, m) => sum + m.itemCount, 0);

  return {
    modules,
    localStorageBytes,
    indexedDbBytes,
    totalBytes: localStorageBytes + indexedDbBytes,
    localStorageQuotaBytes: LOCAL_STORAGE_SOFT_QUOTA_BYTES,
    localStorageQuotaUsedPct:
      Math.round((localStorageBytes / LOCAL_STORAGE_SOFT_QUOTA_BYTES) * 10_000) / 100,
    totalItemsCount,
  };
}

export async function collectIndexedDbFootprint(): Promise<IndexedDbFootprintStats> {
  if (typeof indexedDB === "undefined") {
    return {
      runsCount: 0,
      runsBytes: 0,
      collectionsCount: 0,
      readingItemsCount: 0,
      snapshotsCount: 0,
      readingAndSnapshotsBytes: 0,
    };
  }
  const [runs, collections, snapshots] = await Promise.all([
    listTokenRuns().catch(() => []),
    getReadingCollections().catch(() => []),
    getScenarioSnapshots().catch(() => []),
  ]);
  const readingItemsCount = collections.reduce((sum, col) => sum + col.items.length, 0);
  return {
    runsCount: runs.length,
    runsBytes: runs.length > 0 ? utf8ByteSize(runs) : 0,
    collectionsCount: collections.length,
    readingItemsCount,
    snapshotsCount: snapshots.length,
    readingAndSnapshotsBytes:
      readingItemsCount > 0 || snapshots.length > 0 ? utf8ByteSize({ collections, snapshots }) : 0,
  };
}

export function buildSelectiveResetPatch(
  moduleId: StorageModuleId,
): Partial<WorkspaceProfile> | null {
  switch (moduleId) {
    case "patterns-drills":
      return {
        maturityScores: { ...DEFAULT_WORKSPACE_PROFILE.maturityScores },
        adoptedPatternIds: [...DEFAULT_WORKSPACE_PROFILE.adoptedPatternIds],
        drillBestScores: {},
        checkedTemplateItems: [],
        checkedPlaybookItems: [],
        activeBlueprintId: null,
      };
    case "scenarios-tray":
      return {
        businessCaseItems: [],
        savedScenarios: [],
        customModels: [],
      };
    case "governance-audit":
      return {
        contractAudit: {},
        vendorRfqWeights: null,
        vendorRfqScores: {},
      };
    case "budgets-breakers":
      return {
        teamBudgets: DEFAULT_WORKSPACE_PROFILE.teamBudgets.map((b) => ({ ...b })),
        circuitBreakerRules: DEFAULT_WORKSPACE_PROFILE.circuitBreakerRules.map((r) => ({ ...r })),
      };
    case "learning-notes":
      return {
        readerNotes: {},
        readBriefingFiles: [],
        glossaryMasteredTerms: [],
        glossaryMissedTerms: [],
        glossaryBestStreak: 0,
      };
    case "ui-preferences":
      return {
        pinnedCalculators: [],
        favoriteTools: [...DEFAULT_WORKSPACE_PROFILE.favoriteTools],
        activeLens: "all",
        onboardingCompleted: false,
      };
    default:
      return null;
  }
}

export async function resetSelectiveStorageModule(
  moduleId: StorageModuleId,
  updateProfile: (patch: Partial<WorkspaceProfile>) => void,
): Promise<void> {
  if (moduleId === "tracker-runs-idb") {
    await clearTokenRunsAndBaselines();
    return;
  }
  if (moduleId === "reading-lists-idb") {
    await Promise.all([resetAllReadingCollections(), clearScenarioSnapshots()]);
    return;
  }
  const patch = buildSelectiveResetPatch(moduleId);
  if (patch) {
    updateProfile(patch);
  }
}
