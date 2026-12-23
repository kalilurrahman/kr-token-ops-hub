import type { ModelCatalogueEntry } from "@/types/model-economics.types";

export type PricingAuditSeverity = "action" | "watch" | "ok";

export interface ModelPricingAuditRow {
  id: string;
  name: string;
  provider: string;
  accessModel: ModelCatalogueEntry["accessModel"];
  verifiedDate: string;
  ageDays: number;
  promoExpires: string | null;
  promoDaysRemaining: number | null;
  hasCaching: boolean;
  zdrEligible: boolean;
  longContextMultiplier: number | null;
  openWeightPolicyCompliant: boolean;
  severity: PricingAuditSeverity;
  finding: string;
}

export interface PricingAuditSummary {
  reviewedDate: string;
  totalModels: number;
  proprietaryCount: number;
  openModelCount: number;
  openWeightNullCompliantCount: number;
  cachingEnabledCount: number;
  zdrEligibleCount: number;
  promoWatchCount: number;
  staleCount: number;
  oldestVerifiedDate: string;
  rows: ModelPricingAuditRow[];
}

function daysBetween(fromIso: string, toIso: string): number {
  const a = Date.parse(`${fromIso}T00:00:00Z`);
  const b = Date.parse(`${toIso}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  return Math.round((b - a) / 86_400_000);
}

export function auditPricingDataset(
  catalogue: readonly ModelCatalogueEntry[],
  reviewedDate: string,
  referenceDate: string = reviewedDate,
): PricingAuditSummary {
  let proprietaryCount = 0;
  let openModelCount = 0;
  let openWeightNullCompliantCount = 0;
  let cachingEnabledCount = 0;
  let zdrEligibleCount = 0;
  let promoWatchCount = 0;
  let staleCount = 0;
  let oldestVerifiedDate = reviewedDate;

  const rows: ModelPricingAuditRow[] = catalogue.map((model) => {
    const isOpen = model.accessModel !== "proprietary";
    if (isOpen) openModelCount += 1;
    else proprietaryCount += 1;

    const openWeightPolicyCompliant =
      !isOpen || (model.inputPrice === null && model.outputPrice === null);
    if (isOpen && openWeightPolicyCompliant) openWeightNullCompliantCount += 1;

    const hasCaching = model.cachedInputPrice !== null;
    if (hasCaching) cachingEnabledCount += 1;
    if (model.zdrEligible) zdrEligibleCount += 1;

    if (model.verifiedDate && model.verifiedDate < oldestVerifiedDate) {
      oldestVerifiedDate = model.verifiedDate;
    }

    const ageDays = Math.max(0, daysBetween(model.verifiedDate, referenceDate));
    const promoDaysRemaining = model.promoExpires
      ? daysBetween(referenceDate, model.promoExpires)
      : null;

    const longContextMultiplier =
      model.inputPrice && model.longContextInputPrice && model.inputPrice > 0
        ? Number((model.longContextInputPrice / model.inputPrice).toFixed(2))
        : null;

    let severity: PricingAuditSeverity = "ok";
    let finding = `Verified ${ageDays === 0 ? "on dataset date" : `${ageDays}d before snapshot`}.`;

    if (!openWeightPolicyCompliant) {
      severity = "action";
      finding = "Open model carries non-null hosted price; enforce null self-hosted invariant.";
    } else if (promoDaysRemaining !== null && promoDaysRemaining <= 0) {
      severity = "action";
      promoWatchCount += 1;
      finding = `Intro/promo window ended (${model.promoExpires}); verify standard list tier.`;
    } else if (promoDaysRemaining !== null && promoDaysRemaining <= 45) {
      severity = "watch";
      promoWatchCount += 1;
      finding = `Promo pricing expires in ${promoDaysRemaining}d (${model.promoExpires}).`;
    } else if (ageDays > 60) {
      severity = "watch";
      staleCount += 1;
      finding = `Verification date is ${ageDays}d older than ${referenceDate}; re-check vendor tariff.`;
    } else if (model.thinkingAlwaysOn) {
      finding = "Always-on reasoning bills at output rate; enforce thinking budget caps.";
    }

    return {
      id: model.id,
      name: model.name,
      provider: model.provider,
      accessModel: model.accessModel,
      verifiedDate: model.verifiedDate,
      ageDays,
      promoExpires: model.promoExpires,
      promoDaysRemaining,
      hasCaching,
      zdrEligible: model.zdrEligible,
      longContextMultiplier,
      openWeightPolicyCompliant,
      severity,
      finding,
    };
  });

  const severityOrder: Record<PricingAuditSeverity, number> = {
    action: 0,
    watch: 1,
    ok: 2,
  };
  rows.sort(
    (a, b) =>
      severityOrder[a.severity] - severityOrder[b.severity] ||
      b.ageDays - a.ageDays ||
      a.name.localeCompare(b.name),
  );

  return {
    reviewedDate,
    totalModels: catalogue.length,
    proprietaryCount,
    openModelCount,
    openWeightNullCompliantCount,
    cachingEnabledCount,
    zdrEligibleCount,
    promoWatchCount,
    staleCount,
    oldestVerifiedDate,
    rows,
  };
}
