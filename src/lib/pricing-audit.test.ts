import assert from "node:assert/strict";
import test from "node:test";
import { modelCatalogue, pricingReviewedDate } from "@/tokenops/data";
import { auditPricingDataset } from "./pricing-audit";

test("auditPricingDataset validates live data/pricing.json invariants cleanly", () => {
  const audit = auditPricingDataset(modelCatalogue, pricingReviewedDate);
  assert.equal(audit.totalModels, modelCatalogue.length);
  assert.equal(audit.openWeightNullCompliantCount, audit.openModelCount);
  assert.ok(audit.cachingEnabledCount > 0);
  assert.ok(audit.zdrEligibleCount > 0);
  assert.ok(audit.rows.every((r) => r.openWeightPolicyCompliant));
});

test("auditPricingDataset detects expired promos and stale verification dates", () => {
  const sample = modelCatalogue.slice(0, 2).map((m, idx) => ({
    ...m,
    verifiedDate: idx === 0 ? "2026-06-01" : pricingReviewedDate,
    promoExpires: idx === 1 ? "2026-12-01" : null,
  }));
  const audit = auditPricingDataset(sample, pricingReviewedDate, "2026-12-22");
  assert.equal(audit.staleCount, 1);
  assert.equal(audit.promoWatchCount, 1);
  assert.equal(audit.rows[0].severity, "action");
});
