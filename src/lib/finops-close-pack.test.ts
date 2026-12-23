import assert from "node:assert/strict";
import test from "node:test";
import { SAMPLE_FOCUS_RUNS } from "./focus-chargeback";
import { generateFinopsClosePack } from "./finops-close-pack";
import { DEFAULT_WORKSPACE_PROFILE } from "./workspace-context";

test("generateFinopsClosePack combines live Tracker runs, custom FX, Team Budgets, and Maturity", () => {
  const pack = generateFinopsClosePack({
    profile: {
      ...DEFAULT_WORKSPACE_PROFILE,
      orgName: "FinOps Treasury",
      currency: "EUR",
      customFxRate: 0.95,
      enterpriseDiscountPct: 10,
      zdrRequired: true,
    },
    runs: SAMPLE_FOCUS_RUNS,
    closingPeriod: "2026-12",
    financeOwner: "VP Infrastructure",
    invoiceVarianceUsd: 12.5,
  });

  assert.equal(pack.isLiveTelemetry, true);
  assert.equal(pack.fxRate, 0.95);
  assert.ok(pack.closeReadinessScore >= 80);
  assert.match(pack.closeMarkdown, /Month-End AI FinOps Close Pack — 2026-12/);
  assert.match(pack.closeMarkdown, /FinOps Treasury/);
  assert.match(pack.closeMarkdown, /VP Infrastructure/);
  const parsed = JSON.parse(pack.closeJson) as { schema: string; focusRows: unknown[] };
  assert.equal(parsed.schema, "tokenops-finops-close-pack/v1");
  assert.equal(parsed.focusRows.length, 3);
});
