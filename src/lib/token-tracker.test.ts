import { test } from "node:test";
import { strict as assert } from "node:assert";
import {
  buildTokenRunTrend,
  createEmptyTokenRun,
  previousRunBaseline,
  summarizeTokenRuns,
  tokenRunsToCsv,
  totalTokens,
} from "./token-tracker";
import type { TokenRun } from "@/types/token-tracker.types";

function run(overrides: Partial<TokenRun>): TokenRun {
  return {
    ...createEmptyTokenRun(),
    id: crypto.randomUUID(),
    name: "Run",
    workload: "Support",
    ...overrides,
  };
}

test("cached input is a subset of input, not an extra token charge", () => {
  assert.equal(totalTokens({ input: 1000, cachedInput: 800, output: 200 }), 1200);
});

test("summary preserves negative savings and reports a real baseline percentage", () => {
  const summary = summarizeTokenRuns([
    run({
      actual: { input: 600, cachedInput: 100, output: 100 },
      baseline: { input: 1000, cachedInput: 0, output: 200 },
      actualCostUsd: 2,
      baselineCostUsd: 5,
    }),
    run({ actualCostUsd: 4, baselineCostUsd: 3 }),
  ]);
  assert.equal(summary.actualTokens, 700);
  assert.equal(summary.baselineTokens, 1200);
  assert.equal(summary.savedTokens, 500);
  assert.equal(summary.savingsUsd, 2);
  assert.equal(summary.savingsPercent, 25);
});

test("previous-run mode compares with the earlier actual run, not its historical baseline", () => {
  const previous = run({
    id: "previous-actual",
    actual: { input: 900, cachedInput: 200, output: 90 },
    baseline: { input: 2000, cachedInput: 0, output: 200 },
    actualCostUsd: 0.15,
    baselineCostUsd: 0.4,
  });
  assert.deepEqual(previousRunBaseline(previous), {
    baselineMode: "previous-run",
    baseline: { input: 900, cachedInput: 200, output: 90 },
    baselineCostUsd: 0.15,
    baselineReference: "previous-actual",
  });
});

test("trend accumulates savings in run-date order", () => {
  const trend = buildTokenRunTrend([
    run({ runDate: "2026-12-12", actualCostUsd: 4, baselineCostUsd: 10 }),
    run({ runDate: "2026-12-10", actualCostUsd: 3, baselineCostUsd: 5 }),
  ]);
  assert.equal(trend[0]?.cumulativeSavingsUsd, 2);
  assert.equal(trend[1]?.cumulativeSavingsUsd, 8);
});

test("CSV quotes line breaks and doubles embedded quotes", () => {
  const csv = tokenRunsToCsv([run({ name: 'Support "canary"', findings: "Line one\nLine two" })]);
  assert.match(csv, /"Support ""canary"""/);
  assert.match(csv, /"Line one\nLine two"/);
  assert.match(csv, /Cost savings USD/);
});

test("CSV neutralizes spreadsheet formulas in user-authored text", () => {
  const csv = tokenRunsToCsv([run({ name: '=HYPERLINK("https://example.test")' })]);
  assert.match(csv, /"'=HYPERLINK/);
});
