import assert from "node:assert/strict";
import test from "node:test";
import {
  SAMPLE_FOCUS_RUNS,
  buildFocusChargebackRows,
  focusRowsToCsv,
  focusRowsToJson,
  inferFocusProvider,
  summarizeFocusRows,
} from "./focus-chargeback";

test("inferFocusProvider detects major vendors and open-weight models", () => {
  assert.equal(inferFocusProvider("Claude Sonnet 4.6"), "Anthropic");
  assert.equal(inferFocusProvider("GPT-4.1 mini"), "OpenAI");
  assert.equal(inferFocusProvider("Gemini 2.5 Flash"), "Google");
  assert.equal(inferFocusProvider("DeepSeek R1"), "Open-Weight / Self-Hosted");
});

test("buildFocusChargebackRows applies FX and enterprise discount accurately", () => {
  const rows = buildFocusChargebackRows(SAMPLE_FOCUS_RUNS, {
    currency: "EUR",
    fxRate: 0.9,
    enterpriseDiscountPct: 10,
  });
  assert.equal(rows.length, 3);
  assert.equal(rows[0].BillingCurrency, "EUR");
  assert.equal(rows[0].BillingPeriodStart, "2026-12-01T00:00:00Z");
  assert.equal(rows[0].BillingPeriodEnd, "2027-01-01T00:00:00Z");
  assert.ok(Math.abs(rows[0].BilledCost - 48.2 * 0.9) < 0.001);
  assert.ok(Math.abs(rows[0].EffectiveCost - 48.2 * 0.9 * 0.9) < 0.001);

  const summary = summarizeFocusRows(rows);
  assert.equal(summary.providers.length, 3);
  assert.ok(summary.baselineSavings > 0);

  const csv = focusRowsToCsv(rows);
  assert.ok(csv.startsWith("BillingPeriodStart,BillingPeriodEnd,ProviderName"));
  const json = JSON.parse(focusRowsToJson(rows)) as { schema: string; rows: unknown[] };
  assert.equal(json.schema, "FOCUS-1.2-TokenOps-Chargeback");
  assert.equal(json.rows.length, 3);
});
