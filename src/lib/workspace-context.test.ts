import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_WORKSPACE_PROFILE,
  applyEnterpriseDiscount,
  formatTokenRate,
  formatWorkspaceMoney,
  parseStoredWorkspace,
  parseWorkspaceBackup,
  serializeWorkspaceBackup,
  spendToBand,
} from "./workspace-context";

test("applyEnterpriseDiscount clamps discounts between 0 and 60 percent", () => {
  assert.equal(applyEnterpriseDiscount(100, 20), 80);
  assert.equal(applyEnterpriseDiscount(100, 95), 40);
  assert.equal(applyEnterpriseDiscount(100, -10), 100);
});

test("formatWorkspaceMoney and formatTokenRate apply currency conversion and enterprise discounts", () => {
  const eurDiscounted = { currency: "EUR" as const, enterpriseDiscountPct: 25 };
  // $100 * 0.75 = $75 * 0.92 = €69
  assert.equal(formatWorkspaceMoney(100, eurDiscounted, { applyDiscount: true }), "€69");
  // $8/M * 0.75 = $6 * 0.92 = €5.52
  assert.equal(formatTokenRate(8, eurDiscounted, true), "€5.52");
  // Without discount: $8 * 0.92 = €7.36
  assert.equal(formatTokenRate(8, eurDiscounted, false), "€7.36");
});

test("parseStoredWorkspace safely recovers defaults on invalid JSON and preserves valid fields", () => {
  assert.deepEqual(parseStoredWorkspace("{bad-json"), DEFAULT_WORKSPACE_PROFILE);

  const parsed = parseStoredWorkspace(
    JSON.stringify({
      orgName: "FinOps Guild",
      currency: "GBP",
      enterpriseDiscountPct: 18,
      zdrRequired: false,
    }),
  );
  assert.equal(parsed.orgName, "FinOps Guild");
  assert.equal(parsed.currency, "GBP");
  assert.equal(parsed.enterpriseDiscountPct, 18);
  assert.equal(parsed.zdrRequired, false);
  assert.equal(spendToBand(180_000), "50k-250k");
});

test("serializeWorkspaceBackup and parseWorkspaceBackup round-trip maturity scores and adopted patterns", () => {
  const json = serializeWorkspaceBackup({
    ...DEFAULT_WORKSPACE_PROFILE,
    orgName: "Platform Guild",
    currency: "EUR",
    enterpriseDiscountPct: 15,
    maturityScores: { visibility: 4, caching: 5, routing: 3, governance: 4, economics: 3 },
    adoptedPatternIds: ["prompt-caching-prefix", "lazy-mcp-discovery", "hybrid-ocr-vision"],
    drillBestScores: { "cache-miss-storm": 100, "reasoning-token-spike": 50 },
    checkedTemplateItems: ["preflight:0", "production:2"],
    activeBlueprintId: "saas-copilot",
    teamBudgets: [{ id: "tb-ops", teamSlug: "ops-copilot", monthlyCapUsd: 14500, warnAtPct: 75 }],
  });

  const restored = parseWorkspaceBackup(json);
  assert.equal(restored.ok, true);
  if (restored.ok) {
    assert.equal(restored.profile.orgName, "Platform Guild");
    assert.equal(restored.profile.currency, "EUR");
    assert.equal(restored.profile.maturityScores.caching, 5);
    assert.deepEqual(restored.profile.adoptedPatternIds, [
      "prompt-caching-prefix",
      "lazy-mcp-discovery",
      "hybrid-ocr-vision",
    ]);
    assert.deepEqual(restored.profile.drillBestScores, {
      "cache-miss-storm": 100,
      "reasoning-token-spike": 50,
    });
    assert.deepEqual(restored.profile.checkedTemplateItems, ["preflight:0", "production:2"]);
    assert.equal(restored.profile.activeBlueprintId, "saas-copilot");
    assert.equal(restored.profile.teamBudgets.length, 1);
    assert.equal(restored.profile.teamBudgets[0].teamSlug, "ops-copilot");
  }

  const invalid = parseWorkspaceBackup("{invalid");
  assert.equal(invalid.ok, false);
});

test("customFxRate overrides non-USD conversion while USD stays locked at 1", () => {
  const eurCustom = { currency: "EUR" as const, enterpriseDiscountPct: 0, customFxRate: 1.05 };
  assert.equal(formatWorkspaceMoney(100, eurCustom), "€105");
  assert.equal(formatTokenRate(2, eurCustom, false), "€2.10");

  const usdIgnored = { currency: "USD" as const, enterpriseDiscountPct: 0, customFxRate: 2.5 };
  assert.equal(formatWorkspaceMoney(100, usdIgnored), "$100");
});

test("readerNotes, glossary mastery, and pinnedCalculators survive workspace backup round-trip", () => {
  const json = serializeWorkspaceBackup({
    ...DEFAULT_WORKSPACE_PROFILE,
    currency: "EUR",
    customFxRate: 0.95,
    readerNotes: {
      "models/december-2026-model-refresh.md": "Check batch API latency before migrating.",
      "empty-whitespace": "   ",
    },
    glossaryMasteredTerms: ["KV Cache", "TTFT"],
    glossaryMissedTerms: ["Speculative Decoding"],
    glossaryBestStreak: 9,
    pinnedCalculators: ["cascade-tuner", "gpu-break-even"],
  });

  const restored = parseWorkspaceBackup(json);
  assert.equal(restored.ok, true);
  if (restored.ok) {
    assert.equal(restored.profile.customFxRate, 0.95);
    assert.deepEqual(restored.profile.readerNotes, {
      "models/december-2026-model-refresh.md": "Check batch API latency before migrating.",
    });
    assert.deepEqual(restored.profile.glossaryMasteredTerms, ["KV Cache", "TTFT"]);
    assert.deepEqual(restored.profile.glossaryMissedTerms, ["Speculative Decoding"]);
    assert.equal(restored.profile.glossaryBestStreak, 9);
    assert.deepEqual(restored.profile.pinnedCalculators, ["cascade-tuner", "gpu-break-even"]);
  }
});
