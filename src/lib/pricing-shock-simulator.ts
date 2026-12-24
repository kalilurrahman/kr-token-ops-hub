/**
 * Browser-safe Provider Pricing Shock & Promo-Expiry Impact Simulator.
 * Scans data/pricing.json catalogue entries for dated promo expirations, applies
 * user-defined provider price shocks (-50% to +150%) against live Tracker runs or
 * Workspace spend mix, and recommends lower-cost swap models.
 */

import type { ModelCatalogueEntry } from "@/types/model-economics.types";
import type { TokenRun } from "@/types/token-tracker.types";

export interface PromoExpiryWatchItem {
  modelId: string;
  modelName: string;
  provider: string;
  promoExpires: string;
  currentInputPrice: number;
  currentOutputPrice: number;
  expectedShockPct: number;
  notes: string;
}

export interface ProviderShockConfig {
  openaiPct: number;
  anthropicPct: number;
  googlePct: number;
  customPct: number;
  applyKnownPromoExpiries: boolean;
}

export interface PricingShockExposureRow {
  modelName: string;
  provider: string;
  baselineMonthlyUsd: number;
  postShockMonthlyUsd: number;
  deltaMonthlyUsd: number;
  deltaPct: number;
  swapCandidateName: string | null;
  swapMonthlyUsd: number | null;
  swapSavingsVsShockUsd: number;
}

export interface PricingShockSummary {
  sourceMode: "tracker" | "workspace-mix";
  promoWatchlist: PromoExpiryWatchItem[];
  baselineMonthlyUsd: number;
  postShockMonthlyUsd: number;
  netMonthlyShockUsd: number;
  netAnnualShockUsd: number;
  netShockPct: number;
  totalSwapMitigationMonthlyUsd: number;
  rows: PricingShockExposureRow[];
}

export function extractPromoExpiryWatchlist(
  catalogue: readonly ModelCatalogueEntry[],
): PromoExpiryWatchItem[] {
  return catalogue
    .filter((m) => m.promoExpires !== null && m.inputPrice !== null && m.outputPrice !== null)
    .map((m) => {
      const notesLower = m.notes.toLowerCase();
      // Detect explicit "doubles" / "2x" / "1.25x" hints in verified pricing notes
      let expectedShockPct = 25;
      if (notesLower.includes("double") || notesLower.includes("2×") || notesLower.includes("2x")) {
        expectedShockPct = 100;
      } else if (notesLower.includes("1.25")) {
        expectedShockPct = 25;
      }
      return {
        modelId: m.id,
        modelName: m.name,
        provider: m.provider,
        promoExpires: m.promoExpires ?? "",
        currentInputPrice: m.inputPrice ?? 0,
        currentOutputPrice: m.outputPrice ?? 0,
        expectedShockPct,
        notes: m.notes,
      };
    })
    .sort((a, b) => a.promoExpires.localeCompare(b.promoExpires));
}

function providerShockForName(provider: string, config: ProviderShockConfig): number {
  const lower = provider.toLowerCase();
  if (lower.includes("openai")) return config.openaiPct;
  if (lower.includes("anthropic") || lower.includes("claude")) return config.anthropicPct;
  if (lower.includes("google") || lower.includes("gemini")) return config.googlePct;
  return config.customPct;
}

function inferProviderFromModelName(name: string): string {
  const lower = name.toLowerCase();
  if (lower.includes("gpt") || lower.includes("o3") || lower.includes("o4")) return "OpenAI";
  if (
    lower.includes("claude") ||
    lower.includes("opus") ||
    lower.includes("sonnet") ||
    lower.includes("haiku")
  ) {
    return "Anthropic";
  }
  if (lower.includes("gemini")) return "Google";
  return "Custom";
}

export function simulatePricingShock(args: {
  catalogue: readonly ModelCatalogueEntry[];
  runs: readonly TokenRun[];
  fallbackMonthlySpendUsd: number;
  shock: ProviderShockConfig;
}): PricingShockSummary {
  const { catalogue, runs, fallbackMonthlySpendUsd, shock } = args;
  const promoWatchlist = extractPromoExpiryWatchlist(catalogue);
  const priced = catalogue.filter(
    (m): m is ModelCatalogueEntry & { inputPrice: number; outputPrice: number } =>
      m.inputPrice !== null && m.outputPrice !== null && m.inputPrice > 0,
  );

  // Build baseline spend buckets by model from live Tracker runs or representative Workspace mix
  const buckets: {
    modelName: string;
    provider: string;
    baselineMonthlyUsd: number;
    promoShockPct: number;
  }[] = [];
  const sourceMode: "tracker" | "workspace-mix" = runs.length > 0 ? "tracker" : "workspace-mix";

  if (runs.length > 0) {
    const map = new Map<string, number>();
    for (const run of runs) {
      const key = run.model.trim() || "Unknown Model";
      map.set(key, (map.get(key) ?? 0) + Math.max(0, run.actualCostUsd));
    }
    for (const [modelName, spend] of map.entries()) {
      const matched = priced.find(
        (m) =>
          m.name.toLowerCase() === modelName.toLowerCase() ||
          modelName.toLowerCase().includes(m.name.toLowerCase()),
      );
      const promo = promoWatchlist.find(
        (p) => p.modelName.toLowerCase() === (matched?.name ?? modelName).toLowerCase(),
      );
      buckets.push({
        modelName: matched?.name ?? modelName,
        provider: matched?.provider ?? inferProviderFromModelName(modelName),
        baselineMonthlyUsd: spend,
        promoShockPct: promo?.expectedShockPct ?? 0,
      });
    }
  } else {
    const baseTotal = Math.max(100, fallbackMonthlySpendUsd);
    const defaultMix = [
      { match: "sonnet", share: 0.34, fallbackName: "Claude Sonnet 5.6", provider: "Anthropic" },
      { match: "astra", share: 0.26, fallbackName: "GPT-6.3 Astra", provider: "OpenAI" },
      { match: "flash", share: 0.22, fallbackName: "Gemini 3.8 Flash", provider: "Google" },
      { match: "luna", share: 0.18, fallbackName: "GPT-6 Luna", provider: "OpenAI" },
    ];
    for (const item of defaultMix) {
      const matched = priced.find((m) => m.name.toLowerCase().includes(item.match));
      const modelName = matched?.name ?? item.fallbackName;
      const promo = promoWatchlist.find(
        (p) => p.modelName.toLowerCase() === modelName.toLowerCase(),
      );
      buckets.push({
        modelName,
        provider: matched?.provider ?? item.provider,
        baselineMonthlyUsd: baseTotal * item.share,
        promoShockPct: promo?.expectedShockPct ?? 0,
      });
    }
  }

  // Cheapest viable swap candidate per blended rate (80% input / 20% output)
  const sortedByBlended = [...priced].sort(
    (a, b) => a.inputPrice * 0.8 + a.outputPrice * 0.2 - (b.inputPrice * 0.8 + b.outputPrice * 0.2),
  );

  const rows: PricingShockExposureRow[] = buckets.map((b) => {
    const providerDeltaPct = providerShockForName(b.provider, shock);
    const promoAddPct = shock.applyKnownPromoExpiries ? b.promoShockPct : 0;
    // Combine multiplicatively: (1 + providerShock) * (1 + promoExpiry) - 1
    const multiplier = Math.max(0.1, (1 + providerDeltaPct / 100) * (1 + promoAddPct / 100));
    const postShockMonthlyUsd = b.baselineMonthlyUsd * multiplier;
    const deltaMonthlyUsd = postShockMonthlyUsd - b.baselineMonthlyUsd;
    const deltaPct = b.baselineMonthlyUsd > 0 ? (deltaMonthlyUsd / b.baselineMonthlyUsd) * 100 : 0;

    // Recommend a lower-cost model (different provider if current provider spiked > 0)
    const currentEntry = priced.find((m) => m.name.toLowerCase() === b.modelName.toLowerCase());
    const currentBlended = currentEntry
      ? currentEntry.inputPrice * 0.8 + currentEntry.outputPrice * 0.2
      : 3.6;
    const shockedCurrentBlended = currentBlended * multiplier;

    const swap = sortedByBlended.find((cand) => {
      if (cand.name.toLowerCase() === b.modelName.toLowerCase()) return false;
      const candBlended = cand.inputPrice * 0.8 + cand.outputPrice * 0.2;
      const candMult = 1 + providerShockForName(cand.provider, shock) / 100;
      return (
        candBlended * candMult < shockedCurrentBlended * 0.78 &&
        candBlended >= currentBlended * 0.12
      );
    });

    const swapRatio = swap
      ? ((swap.inputPrice * 0.8 + swap.outputPrice * 0.2) *
          Math.max(0.1, 1 + providerShockForName(swap.provider, shock) / 100)) /
        Math.max(0.01, shockedCurrentBlended)
      : null;

    const swapMonthlyUsd = swapRatio !== null ? postShockMonthlyUsd * swapRatio : null;
    const swapSavingsVsShockUsd =
      swapMonthlyUsd !== null ? Math.max(0, postShockMonthlyUsd - swapMonthlyUsd) : 0;

    return {
      modelName: b.modelName,
      provider: b.provider,
      baselineMonthlyUsd: b.baselineMonthlyUsd,
      postShockMonthlyUsd,
      deltaMonthlyUsd,
      deltaPct,
      swapCandidateName: swap?.name ?? null,
      swapMonthlyUsd,
      swapSavingsVsShockUsd,
    };
  });

  rows.sort((a, b) => b.deltaMonthlyUsd - a.deltaMonthlyUsd);

  const baselineMonthlyUsd = rows.reduce((sum, r) => sum + r.baselineMonthlyUsd, 0);
  const postShockMonthlyUsd = rows.reduce((sum, r) => sum + r.postShockMonthlyUsd, 0);
  const netMonthlyShockUsd = postShockMonthlyUsd - baselineMonthlyUsd;
  const netShockPct = baselineMonthlyUsd > 0 ? (netMonthlyShockUsd / baselineMonthlyUsd) * 100 : 0;
  const totalSwapMitigationMonthlyUsd = rows.reduce((sum, r) => sum + r.swapSavingsVsShockUsd, 0);

  return {
    sourceMode,
    promoWatchlist,
    baselineMonthlyUsd,
    postShockMonthlyUsd,
    netMonthlyShockUsd,
    netAnnualShockUsd: netMonthlyShockUsd * 12,
    netShockPct,
    totalSwapMitigationMonthlyUsd,
    rows,
  };
}
