import assert from "node:assert/strict";
import test from "node:test";
import { SAMPLE_FOCUS_RUNS } from "./focus-chargeback";
import { SAMPLE_VENDOR_INVOICE_CSV, reconcileInvoiceAgainstTracker } from "./invoice-reconciler";

test("reconcileInvoiceAgainstTracker flags overbilled lines and untracked shadow spend", () => {
  const report = reconcileInvoiceAgainstTracker({
    rawInvoiceText: SAMPLE_VENDOR_INVOICE_CSV,
    runs: SAMPLE_FOCUS_RUNS,
    enterpriseDiscountPct: 0,
    tolerancePct: 5,
  });

  assert.equal(report.lines.length, 4);
  assert.equal(report.parseWarnings.length, 0);

  const support = report.lines.find((l) => l.workload === "Customer Support");
  assert.equal(support?.status, "overbill");
  assert.ok((support?.varianceUsd ?? 0) > 8);

  const search = report.lines.find((l) => l.workload === "Knowledge Search");
  assert.equal(search?.status, "matched");

  const shadow = report.lines.find((l) => l.workload === "Shadow Prototype");
  assert.equal(shadow?.status, "shadow-untracked");
  assert.equal(report.shadowSpendUsd, 28.9);
  assert.match(report.auditMarkdown, /TokenOps Vendor Invoice Reconciliation Report/);
  assert.match(report.auditCsv, /Shadow Prototype/);
});

test("reconcileInvoiceAgainstTracker detects missing contracted EDP discount", () => {
  const csv = [
    "provider,model,workload,billed_input_tokens,billed_cached_tokens,billed_output_tokens,billed_usd",
    "Anthropic,Claude Opus 5,Legal Agent,10000000,0,1000000,75.00",
  ].join("\n");

  const report = reconcileInvoiceAgainstTracker({
    rawInvoiceText: csv,
    runs: [
      {
        ...SAMPLE_FOCUS_RUNS[0],
        id: "legal-1",
        model: "Claude Opus 5",
        workload: "Legal Agent",
        actualCostUsd: 60,
      },
    ],
    enterpriseDiscountPct: 20,
    tolerancePct: 5,
  });

  assert.equal(report.lines[0].status, "edp-gap");
  assert.ok(report.potentialEdpCreditUsd > 10);
});

test("unavailable catalogue pricing stays unknown rather than a zero estimate", () => {
  const report = reconcileInvoiceAgainstTracker({
    rawInvoiceText: [
      "provider,model,workload,billed_input_tokens,billed_cached_tokens,billed_output_tokens,billed_usd",
      "Local,Unlisted self-hosted model,Research,1000000,0,100000,12",
    ].join("\n"),
    runs: [],
    enterpriseDiscountPct: 20,
  });

  assert.equal(report.lines[0]?.catalogueListEstimateUsd, null);
  assert.equal(report.lines[0]?.catalogueEdpEstimateUsd, null);
  assert.equal(report.potentialEdpCreditUsd, 0);
});
