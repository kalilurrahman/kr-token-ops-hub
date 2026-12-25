import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_WORKSPACE_PROFILE } from "./workspace-context";
import {
  computeBackupDiff,
  mergeUnifiedBackups,
  parseUnifiedBackup,
  serializeUnifiedBackup,
  type UnifiedBackupPayload,
} from "./unified-backup";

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

test("computeBackupDiff and mergeUnifiedBackups preview deltas and deep-merge without dropping local records", () => {
  const local: UnifiedBackupPayload = {
    schema: "tokenops-full-backup/v1",
    exportedAt: "2026-12-20T00:00:00.000Z",
    workspace: {
      ...DEFAULT_WORKSPACE_PROFILE,
      orgName: "Local Team",
      currency: "USD",
      adoptedPatternIds: ["pattern-caching", "pattern-cascade"],
      readerNotes: { "doc-a.md": "Local note A" },
      businessCaseItems: [
        {
          id: "bc-local",
          title: "Local Cache Win",
          sourceTool: "Calculator",
          sourcePath: "/calculator",
          monthlyImpactUsd: 4000,
          implementationCostUsd: 1000,
          category: "savings",
          notes: "",
        },
      ],
    },
    readingCollections: [],
    scenarioSnapshots: [
      { id: "snap-1", name: "Local Baseline", calculator: "Savings", inputs: [], results: [] },
    ],
    tokenRuns: [],
  };

  const incoming: UnifiedBackupPayload = {
    schema: "tokenops-full-backup/v1",
    exportedAt: "2026-12-24T00:00:00.000Z",
    workspace: {
      ...DEFAULT_WORKSPACE_PROFILE,
      orgName: "Incoming Team",
      currency: "EUR",
      adoptedPatternIds: ["pattern-cascade", "pattern-batch"],
      readerNotes: { "doc-b.md": "Incoming note B" },
      businessCaseItems: [
        {
          id: "bc-incoming",
          title: "Incoming Batch Win",
          sourceTool: "Studio",
          sourcePath: "/studio",
          monthlyImpactUsd: 6500,
          implementationCostUsd: 2000,
          category: "savings",
          notes: "",
        },
      ],
    },
    readingCollections: [],
    scenarioSnapshots: [
      { id: "snap-1", name: "Updated Baseline", calculator: "Savings", inputs: [], results: [] },
      { id: "snap-2", name: "New Target", calculator: "Savings", inputs: [], results: [] },
    ],
    tokenRuns: [],
  };

  const diff = computeBackupDiff(local, incoming);
  assert.ok(diff.profileFieldChanges.length >= 2);
  assert.equal(diff.totalNewRecords, 3); // +1 business case, +1 pattern, +1 snapshot
  assert.ok(diff.totalOverlapRecords >= 2);

  const merged = mergeUnifiedBackups(local, incoming, "merge");
  assert.equal(merged.workspace.businessCaseItems.length, 2);
  assert.deepEqual(merged.workspace.adoptedPatternIds.sort(), [
    "pattern-batch",
    "pattern-caching",
    "pattern-cascade",
  ]);
  assert.equal(merged.workspace.readerNotes["doc-a.md"], "Local note A");
  assert.equal(merged.workspace.readerNotes["doc-b.md"], "Incoming note B");
  assert.equal(merged.scenarioSnapshots.length, 2);

  const replaced = mergeUnifiedBackups(local, incoming, "replace");
  assert.equal(replaced.workspace.businessCaseItems.length, 1);
  assert.equal(replaced.workspace.businessCaseItems[0].id, "bc-incoming");
});
