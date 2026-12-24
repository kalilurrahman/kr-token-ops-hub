import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type ReactNode,
} from "react";
import {
  Compass,
  Download,
  HardDrive,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  Upload,
} from "lucide-react";
import {
  CURRENCY_CONFIGS,
  DEFAULT_WORKSPACE_PROFILE,
  WORKSPACE_STORAGE_KEY,
  clampDiscountPct,
  formatTokenRate,
  formatWorkspaceMoney,
  parseStoredWorkspace,
  type BusinessCaseItem,
  type CustomModelSku,
  type FormatMoneyOptions,
  type WorkspaceCurrency,
  type WorkspaceProfile,
} from "@/lib/workspace-context";
import { hostedModelOptions } from "@/tokenops/data";
import type { ModelCatalogueEntry } from "@/types/model-economics.types";
import { exportFullBackupFile, parseUnifiedBackup, restoreFullBackup } from "@/lib/unified-backup";
import {
  buildStorageFootprintReport,
  collectIndexedDbFootprint,
  formatBytesCompact,
  resetSelectiveStorageModule,
  type IndexedDbFootprintStats,
  type StorageModuleId,
} from "@/lib/local-storage-inspector";
import { dispatchOpenOnboardingTour } from "@/components/OnboardingTourModal";
import type { PrimaryWorkload, SpendBand } from "@/lib/roadmap-wizard";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

export type PricedModelOption = ModelCatalogueEntry & {
  inputPrice: number;
  outputPrice: number;
  isCustomSku?: boolean;
};

export function customSkuToModelOption(sku: CustomModelSku): PricedModelOption {
  return {
    id: sku.id,
    provider: sku.provider,
    name: sku.name,
    inputPrice: sku.inputPrice,
    cachedInputPrice: sku.cachedInputPrice,
    cacheWriteShortPrice: null,
    cacheWriteLongPrice: null,
    cacheWriteShortLabel: null,
    cacheWriteLongLabel: null,
    outputPrice: sku.outputPrice,
    contextTokens: sku.contextTokens,
    longContextThreshold: null,
    longContextInputPrice: null,
    longContextOutputPrice: null,
    thinkingAlwaysOn: false,
    zdrEligible: sku.zdrEligible,
    promoExpires: null,
    serverlessHostRange: null,
    tier: "custom",
    accessModel: "proprietary",
    deployment: "Private / Negotiated SKU",
    license: "Enterprise Contract",
    verifiedDate: "Custom",
    verifiedUrl: "",
    notes: sku.notes || "Local custom private model SKU override.",
    isCustomSku: true,
  };
}

interface WorkspaceContextValue {
  profile: WorkspaceProfile;
  updateProfile: (patch: Partial<WorkspaceProfile>) => void;
  resetProfile: () => void;
  formatMoney: (usdAmount: number, options?: FormatMoneyOptions) => string;
  formatRate: (usdPerMtok: number, applyDiscount?: boolean) => string;
  allPricedModels: PricedModelOption[];
  addBusinessCaseItem: (item: Omit<BusinessCaseItem, "id" | "addedAt"> & { id?: string }) => void;
  removeBusinessCaseItem: (id: string) => void;
  clearBusinessCaseItems: () => void;
  businessCaseTrayOpen: boolean;
  setBusinessCaseTrayOpen: (open: boolean) => void;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<WorkspaceProfile>(DEFAULT_WORKSPACE_PROFILE);
  const [businessCaseTrayOpen, setBusinessCaseTrayOpen] = useState(false);

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(WORKSPACE_STORAGE_KEY);
      if (stored) {
        setProfile(parseStoredWorkspace(stored));
      }
    } catch {
      // localStorage may be restricted in private frames; fall back to defaults.
    }
  }, []);

  const persist = useCallback((next: WorkspaceProfile) => {
    try {
      window.localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota/storage errors.
    }
  }, []);

  const updateProfile = useCallback(
    (patch: Partial<WorkspaceProfile>) => {
      setProfile((prev) => {
        const next: WorkspaceProfile = {
          ...prev,
          ...patch,
          enterpriseDiscountPct:
            patch.enterpriseDiscountPct !== undefined
              ? clampDiscountPct(patch.enterpriseDiscountPct)
              : prev.enterpriseDiscountPct,
        };
        persist(next);
        return next;
      });
    },
    [persist],
  );

  const resetProfile = useCallback(() => {
    setProfile(DEFAULT_WORKSPACE_PROFILE);
    persist(DEFAULT_WORKSPACE_PROFILE);
  }, [persist]);

  const addBusinessCaseItem = useCallback(
    (item: Omit<BusinessCaseItem, "id" | "addedAt"> & { id?: string }) => {
      setProfile((prev) => {
        const id =
          item.id ?? `bc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
        const entry: BusinessCaseItem = {
          ...item,
          id,
          addedAt: new Date().toISOString().slice(0, 10),
        };
        const filtered = prev.businessCaseItems.filter((existing) => existing.id !== id);
        const next: WorkspaceProfile = {
          ...prev,
          businessCaseItems: [entry, ...filtered].slice(0, 30),
        };
        persist(next);
        return next;
      });
      setBusinessCaseTrayOpen(true);
    },
    [persist],
  );

  const removeBusinessCaseItem = useCallback(
    (id: string) => {
      setProfile((prev) => {
        const next: WorkspaceProfile = {
          ...prev,
          businessCaseItems: prev.businessCaseItems.filter((item) => item.id !== id),
        };
        persist(next);
        return next;
      });
    },
    [persist],
  );

  const clearBusinessCaseItems = useCallback(() => {
    setProfile((prev) => {
      const next: WorkspaceProfile = { ...prev, businessCaseItems: [] };
      persist(next);
      return next;
    });
  }, [persist]);

  const allPricedModels = useMemo<PricedModelOption[]>(
    () => [...profile.customModels.map(customSkuToModelOption), ...hostedModelOptions],
    [profile.customModels],
  );

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      profile,
      updateProfile,
      resetProfile,
      formatMoney: (usdAmount, options) => formatWorkspaceMoney(usdAmount, profile, options),
      formatRate: (usdPerMtok, applyDiscount = true) =>
        formatTokenRate(usdPerMtok, profile, applyDiscount),
      allPricedModels,
      addBusinessCaseItem,
      removeBusinessCaseItem,
      clearBusinessCaseItems,
      businessCaseTrayOpen,
      setBusinessCaseTrayOpen,
    }),
    [
      profile,
      updateProfile,
      resetProfile,
      allPricedModels,
      addBusinessCaseItem,
      removeBusinessCaseItem,
      clearBusinessCaseItems,
      businessCaseTrayOpen,
    ],
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (ctx) return ctx;
  return {
    profile: DEFAULT_WORKSPACE_PROFILE,
    updateProfile: () => {},
    resetProfile: () => {},
    formatMoney: (usdAmount, options) =>
      formatWorkspaceMoney(usdAmount, DEFAULT_WORKSPACE_PROFILE, options),
    formatRate: (usdPerMtok, applyDiscount = true) =>
      formatTokenRate(usdPerMtok, DEFAULT_WORKSPACE_PROFILE, applyDiscount),
    allPricedModels: hostedModelOptions,
    addBusinessCaseItem: () => {},
    removeBusinessCaseItem: () => {},
    clearBusinessCaseItems: () => {},
    businessCaseTrayOpen: false,
    setBusinessCaseTrayOpen: () => {},
  };
}

export function WorkspaceSettingsButton() {
  const { profile, updateProfile, resetProfile } = useWorkspace();
  const [open, setOpen] = useState(false);
  const [importStatus, setImportStatus] = useState<{ kind: "ok" | "error"; text: string } | null>(
    null,
  );
  const [idbStats, setIdbStats] = useState<IndexedDbFootprintStats>({
    runsCount: 0,
    runsBytes: 0,
    collectionsCount: 0,
    readingItemsCount: 0,
    snapshotsCount: 0,
    readingAndSnapshotsBytes: 0,
  });
  const [inspecting, setInspecting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const refreshFootprint = useCallback(async () => {
    setInspecting(true);
    try {
      const stats = await collectIndexedDbFootprint();
      setIdbStats(stats);
    } finally {
      setInspecting(false);
    }
  }, []);

  useEffect(() => {
    if (open) {
      void refreshFootprint();
    }
  }, [open, refreshFootprint]);

  const storageReport = useMemo(
    () => buildStorageFootprintReport(profile, idbStats),
    [profile, idbStats],
  );

  const handleSelectiveReset = async (moduleId: StorageModuleId, label: string) => {
    await resetSelectiveStorageModule(moduleId, updateProfile);
    await refreshFootprint();
    setImportStatus({
      kind: "ok",
      text: `Cleared "${label}" cleanly while leaving unrelated modules untouched.`,
    });
  };

  const hasOverride =
    profile.currency !== "USD" ||
    profile.enterpriseDiscountPct > 0 ||
    profile.customFxRate !== null;
  const currencyCfg = CURRENCY_CONFIGS[profile.currency] ?? CURRENCY_CONFIGS.USD;

  const handleExportJson = async () => {
    try {
      const counts = await exportFullBackupFile(profile);
      setImportStatus({
        kind: "ok",
        text: `Exported full backup (Workspace + ${counts.collectionsCount} list${counts.collectionsCount === 1 ? "" : "s"} + ${counts.snapshotsCount} snapshot${counts.snapshotsCount === 1 ? "" : "s"} + ${counts.runsCount} tracker run${counts.runsCount === 1 ? "" : "s"}).`,
      });
    } catch {
      setImportStatus({ kind: "error", text: "Unable to create full backup JSON." });
    }
  };

  const handleImportFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseUnifiedBackup(text);
      if (!parsed.ok) {
        setImportStatus({ kind: "error", text: parsed.error });
        return;
      }
      updateProfile(parsed.payload.workspace);
      const restored = await restoreFullBackup(parsed.payload);
      setImportStatus({
        kind: "ok",
        text: `Restored "${parsed.payload.workspace.orgName}" (${parsed.payload.workspace.adoptedPatternIds.length} patterns, ${restored.collectionsMerged} list updates, ${restored.snapshotsRestored} snapshots, ${restored.runsRestored} tracker runs).`,
      });
    } catch {
      setImportStatus({ kind: "error", text: "Unable to read the selected JSON file." });
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button
          type="button"
          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-mono text-xs font-medium whitespace-nowrap transition-colors ${
            hasOverride
              ? "border-money/60 bg-money-fill text-money-text"
              : "border-border bg-surface-1 text-muted-foreground hover:text-foreground"
          }`}
          title="Workspace currency, custom FX rate, enterprise discount, and shared defaults"
        >
          <SlidersHorizontal size={13} aria-hidden="true" />
          <span>{profile.currency}</span>
          {profile.enterpriseDiscountPct > 0 && <span>-{profile.enterpriseDiscountPct}%</span>}
        </button>
      </DialogTrigger>
      <DialogContent className="max-h-[86vh] max-w-2xl overflow-y-auto border border-border bg-card p-6 text-foreground">
        <DialogTitle className="text-lg font-semibold text-foreground">
          Local Workspace Profile &amp; Pricing Overrides
        </DialogTitle>
        <DialogDescription className="text-xs text-muted-foreground">
          Saved only in this browser. Shared automatically across Models, Calculators, Tracker,
          Dashboard, Governance Brief, and Roadmap Builder.
        </DialogDescription>

        <div className="mt-4 grid gap-4 text-sm">
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="grid gap-1 text-xs font-medium text-muted-foreground">
              Display currency
              <select
                value={profile.currency}
                onChange={(e) =>
                  updateProfile({
                    currency: e.target.value as WorkspaceCurrency,
                    customFxRate: null,
                  })
                }
                className="rounded-lg border border-border bg-surface-1 px-3 py-2 text-sm text-foreground"
              >
                {Object.values(CURRENCY_CONFIGS).map((cfg) => (
                  <option key={cfg.code} value={cfg.code}>
                    {cfg.symbol} {cfg.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="grid gap-1 text-xs font-medium text-muted-foreground">
              FX rate (per 1 USD)
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={0.01}
                  max={100000}
                  step="any"
                  disabled={profile.currency === "USD"}
                  value={
                    profile.currency === "USD"
                      ? 1
                      : (profile.customFxRate ?? currencyCfg.defaultRateFromUsd)
                  }
                  onChange={(e) => {
                    const nextVal = Number(e.target.value);
                    updateProfile({
                      customFxRate: Number.isFinite(nextVal) && nextVal > 0 ? nextVal : null,
                    });
                  }}
                  aria-label="Custom FX exchange rate per 1 USD"
                  className="w-full rounded-lg border border-border bg-surface-1 px-2.5 py-2 font-mono text-sm text-foreground disabled:opacity-60"
                />
                {profile.currency !== "USD" && profile.customFxRate !== null && (
                  <button
                    type="button"
                    onClick={() => updateProfile({ customFxRate: null })}
                    title={`Reset to default (${currencyCfg.defaultRateFromUsd})`}
                    className="rounded-md border border-border bg-surface-1 px-2 py-2 text-xs text-muted-foreground hover:text-foreground"
                  >
                    <RotateCcw size={12} aria-hidden="true" />
                  </button>
                )}
              </div>
            </label>

            <label className="grid gap-1 text-xs font-medium text-muted-foreground">
              Enterprise / EDP discount (%)
              <input
                type="number"
                min={0}
                max={60}
                value={profile.enterpriseDiscountPct}
                onChange={(e) =>
                  updateProfile({ enterpriseDiscountPct: clampDiscountPct(Number(e.target.value)) })
                }
                className="rounded-lg border border-border bg-surface-1 px-3 py-2 font-mono text-sm text-foreground"
              />
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1 text-xs font-medium text-muted-foreground">
              Organization / platform slug
              <input
                type="text"
                value={profile.orgName}
                onChange={(e) => updateProfile({ orgName: e.target.value })}
                className="rounded-lg border border-border bg-surface-1 px-3 py-2 text-sm text-foreground"
              />
            </label>

            <label className="grid gap-1 text-xs font-medium text-muted-foreground">
              Primary workload
              <select
                value={profile.primaryWorkload}
                onChange={(e) =>
                  updateProfile({ primaryWorkload: e.target.value as PrimaryWorkload })
                }
                className="rounded-lg border border-border bg-surface-1 px-3 py-2 text-sm text-foreground"
              >
                <option value="coding-mcp-agents">Coding &amp; MCP Agents</option>
                <option value="saas-copilot">SaaS Copilot (Seat-Priced)</option>
                <option value="rag-retrieval">Enterprise RAG &amp; Search</option>
                <option value="batch-extraction">Batch &amp; Document Extraction</option>
              </select>
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <label className="grid gap-1 text-xs font-medium text-muted-foreground">
              Monthly AI spend (USD)
              <input
                type="number"
                min={0}
                value={profile.monthlyAiSpendUsd}
                onChange={(e) =>
                  updateProfile({ monthlyAiSpendUsd: Math.max(0, Number(e.target.value)) })
                }
                className="rounded-lg border border-border bg-surface-1 px-3 py-2 font-mono text-sm text-foreground"
              />
            </label>
            <label className="grid gap-1 text-xs font-medium text-muted-foreground">
              Monthly budget (USD)
              <input
                type="number"
                min={1}
                value={profile.monthlyAiBudgetUsd}
                onChange={(e) =>
                  updateProfile({ monthlyAiBudgetUsd: Math.max(1, Number(e.target.value)) })
                }
                className="rounded-lg border border-border bg-surface-1 px-3 py-2 font-mono text-sm text-foreground"
              />
            </label>
            <label className="grid gap-1 text-xs font-medium text-muted-foreground">
              Spend band
              <select
                value={profile.spendBand}
                onChange={(e) => updateProfile({ spendBand: e.target.value as SpendBand })}
                className="rounded-lg border border-border bg-surface-1 px-3 py-2 text-sm text-foreground"
              >
                <option value="under-10k">&lt;$10K/mo</option>
                <option value="10k-50k">$10K–$50K/mo</option>
                <option value="50k-250k">$50K–$250K/mo</option>
                <option value="over-250k">$250K+/mo</option>
              </select>
            </label>
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-foreground">
            <input
              type="checkbox"
              className="h-4 w-4"
              checked={profile.zdrRequired}
              onChange={(e) =>
                updateProfile({
                  zdrRequired: e.target.checked,
                  dataSensitivity: e.target.checked ? "zdr-enterprise" : "standard",
                })
              }
            />
            <span>Enforce Zero Data Retention (ZDR) across wizards, policies, and briefs</span>
          </label>

          <div className="rounded-lg border border-border bg-surface-1 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <div className="font-semibold text-foreground">Unified Local Backup (JSON)</div>
                <div className="text-muted-foreground">
                  Exports &amp; restores Workspace, custom FX rate, Reader margin notes, glossary
                  mastery, pinned calculators, patterns, drills, reading lists, snapshots, and Token
                  Tracker runs.
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleExportJson()}
                  className="secondary-action whitespace-nowrap text-xs"
                >
                  <Download size={13} aria-hidden="true" />
                  <span>Export Full JSON</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="secondary-action whitespace-nowrap text-xs"
                >
                  <Upload size={13} aria-hidden="true" />
                  <span>Import JSON</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={(e) => void handleImportFile(e)}
                />
              </div>
            </div>
            {importStatus && (
              <p
                role="status"
                className={`mt-2 m-0 text-xs ${
                  importStatus.kind === "error" ? "text-risk" : "text-saving"
                }`}
              >
                {importStatus.text}
              </p>
            )}
          </div>

          <div className="rounded-lg border border-border bg-surface-1 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <HardDrive size={14} className="text-primary" aria-hidden="true" />
                <div>
                  <div className="font-semibold text-foreground">
                    Browser Storage Footprint Inspector
                  </div>
                  <div className="text-muted-foreground tabular-nums">
                    Total {formatBytesCompact(storageReport.totalBytes)} (
                    {formatBytesCompact(storageReport.localStorageBytes)} localStorage ·{" "}
                    {storageReport.localStorageQuotaUsedPct.toFixed(2)}% of 5 MB quota +{" "}
                    {formatBytesCompact(storageReport.indexedDbBytes)} IndexedDB)
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void refreshFootprint()}
                disabled={inspecting}
                className="secondary-action whitespace-nowrap text-xs"
              >
                <RefreshCw
                  size={12}
                  className={inspecting ? "animate-spin" : ""}
                  aria-hidden="true"
                />
                <span>Refresh</span>
              </button>
            </div>

            <div className="mt-3 grid gap-1.5">
              {storageReport.modules.map((mod) => (
                <div
                  key={mod.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-card px-2.5 py-1.5 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-medium text-foreground">{mod.label}</span>
                      <span className="rounded border border-border bg-surface-1 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                        {mod.backing}
                      </span>
                    </div>
                    <div className="truncate text-[11px] text-muted-foreground">
                      {mod.itemCount} items · {mod.sharePct.toFixed(1)}% of Atlas footprint
                    </div>
                  </div>
                  <div className="flex items-center gap-2 tabular-nums">
                    <span className="font-mono text-xs text-foreground">
                      {formatBytesCompact(mod.bytes)}
                    </span>
                    <button
                      type="button"
                      disabled={!mod.hasData}
                      onClick={() => void handleSelectiveReset(mod.id, mod.label)}
                      className="inline-flex items-center gap-1 rounded border border-border bg-surface-1 px-2 py-1 text-[11px] text-muted-foreground transition-colors hover:border-risk/50 hover:text-risk disabled:opacity-40"
                      title={`Clear only ${mod.label}`}
                    >
                      <Trash2 size={11} aria-hidden="true" />
                      <span>Reset</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  resetProfile();
                  setImportStatus({ kind: "ok", text: "Workspace reset to defaults." });
                }}
                className="inline-flex items-center gap-1.5 text-muted-foreground transition-colors hover:text-foreground"
              >
                <RotateCcw size={13} aria-hidden="true" />
                <span>Reset all settings</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  dispatchOpenOnboardingTour();
                }}
                className="inline-flex items-center gap-1.5 text-primary transition-colors hover:underline"
              >
                <Compass size={13} aria-hidden="true" />
                <span>Replay Onboarding Tour</span>
              </button>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="primary-action button-action text-xs"
            >
              Apply across Atlas
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
