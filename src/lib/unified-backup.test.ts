import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_WORKSPACE_PROFILE } from "./workspace-context";
import { parseUnifiedBackup, serializeUnifiedBackup } from "./unified-backup";

test("serializeUnifiedBackup and parseUnifiedBackup round-trip workspace, reading lists, and snapshots", () => {
  const json = serializeUnifiedBackup(
    {
      ...DEFAULT_WORKSPACE_PROFILE,
      orgName: "Unified Ops Team",
      currency: "GBP",
      customFxRate: 0.81,
      readBriefingFiles: ["models/december-2026-model-refresh.md"],
      readerNotes: { "models/december-2026-model-refresh.md": "Key CFO note" },
      glossaryMissedTerms: ["KV Cache"],
      pinnedCalculators: ["cascade-tuner"],
      teamBudgets: [{ id: "tb-rag", teamSlug: "rag-search", monthlyCapUsd: 9500, warnAtPct: 80 }],
      circuitBreakerRules: [
        {
          id: "cb-custom-burn",
          name: "Custom burn cap",
          metric: "cost_per_min_usd",
          operator: "gt",
          threshold: 3.25,
          action: "halt_circuit",
          webhookFormat: "pagerduty",
          webhookTargetLabel: "FinOps P1",
          enabled: true,
        },
      ],
    },
    [
      {
        id: "col-1",
        name: "Core Briefings",
        createdAt: "2026-12-01T00:00:00.000Z",
        items: [
          {
            file: "models/december-2026-model-refresh.md",
            title: "Dec 2026 Refresh",
            category: "Models",
            description: "Model notes",
            savedAt: "2026-12-01T00:00:00.000Z",
          },
        ],
      },
    ],
    [
      {
        id: "snap-1",
        name: "Baseline Q4",
        calculator: "Blended savings",
        inputs: [["Requests", "1000000"]],
        results: [["Monthly spend", "$42,000"]],
      },
    ],
    [
      {
        id: "run-1",
        name: "Support triage v1",
        workload: "Support",
        runDate: "2026-12-20",
        model: "Claude Sonnet 4.6",
        actual: { input: 10000, cachedInput: 6000, output: 1200 },
        baseline: { input: 10000, cachedInput: 0, output: 1800 },
        actualCostUsd: 0.04,
        baselineCostUsd: 0.07,
        baselineMode: "per-run",
        controls: "Prompt caching",
        findings: "Stable prefix cut input bill.",
        source: "manual",
        createdAt: "2026-12-20T00:00:00.000Z",
        updatedAt: "2026-12-20T00:00:00.000Z",
      },
    ],
  );

  const parsed = parseUnifiedBackup(json);
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.payload.workspace.orgName, "Unified Ops Team");
    assert.equal(parsed.payload.workspace.customFxRate, 0.81);
    assert.equal(
      parsed.payload.workspace.readerNotes["models/december-2026-model-refresh.md"],
      "Key CFO note",
    );
    assert.deepEqual(parsed.payload.workspace.glossaryMissedTerms, ["KV Cache"]);
    assert.deepEqual(parsed.payload.workspace.pinnedCalculators, ["cascade-tuner"]);
    assert.deepEqual(parsed.payload.workspace.readBriefingFiles, [
      "models/december-2026-model-refresh.md",
    ]);
    assert.equal(parsed.payload.workspace.teamBudgets[0].teamSlug, "rag-search");
    assert.equal(parsed.payload.workspace.circuitBreakerRules.length, 1);
    assert.equal(parsed.payload.workspace.circuitBreakerRules[0].id, "cb-custom-burn");
    assert.equal(parsed.payload.workspace.circuitBreakerRules[0].threshold, 3.25);
    assert.equal(parsed.payload.readingCollections.length, 1);
    assert.equal(parsed.payload.scenarioSnapshots.length, 1);
    assert.equal(parsed.payload.tokenRuns.length, 1);
    assert.equal(parsed.payload.tokenRuns[0].id, "run-1");
  }

  const bad = parseUnifiedBackup("{broken");
  assert.equal(bad.ok, false);
});
