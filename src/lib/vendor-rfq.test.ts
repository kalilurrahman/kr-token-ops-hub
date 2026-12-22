import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_RFQ_WEIGHTS,
  buildDefaultRfqVendors,
  buildRfqMarkdown,
  normalizeRfqWeights,
  scoreVendorRfq,
} from "./vendor-rfq";

test("normalizeRfqWeights always sums to 1", () => {
  const norm = normalizeRfqWeights({
    cost: 60,
    caching: 40,
    compliance: 0,
    latency: 0,
    context: 0,
    edp: 0,
  });
  const sum = Object.values(norm).reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(sum - 1) < 1e-9);
  assert.ok(Math.abs(norm.cost - 0.6) < 1e-9);
});

test("scoreVendorRfq ranks highest weighted score first and keeps open-weight prices null", () => {
  const vendors = buildDefaultRfqVendors([]);
  const ranked = scoreVendorRfq(vendors, DEFAULT_RFQ_WEIGHTS);
  assert.equal(ranked.length, 4);
  assert.equal(ranked[0].rank, 1);
  assert.ok(ranked[0].weightedScore >= ranked[1].weightedScore);
  const selfHost = ranked.find((v) => v.id === "rfq-self-hosted")!;
  assert.equal(selfHost.inputPerMtok, null);
  assert.equal(selfHost.blendedPerMtok, null);

  const md = buildRfqMarkdown(ranked, DEFAULT_RFQ_WEIGHTS, "Acme FinOps");
  assert.ok(md.includes("Acme FinOps"));
  assert.ok(md.includes("Self-hosted (N/A)"));
});
