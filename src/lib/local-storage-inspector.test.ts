import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_WORKSPACE_PROFILE } from "./workspace-context";
import {
  buildSelectiveResetPatch,
  buildStorageFootprintReport,
  formatBytesCompact,
  utf8ByteSize,
} from "./local-storage-inspector";

test("utf8ByteSize and formatBytesCompact format bytes, KB, and MB cleanly", () => {
  assert.equal(formatBytesCompact(512), "512 B");
  assert.equal(formatBytesCompact(2048), "2.0 KB");
  assert.equal(formatBytesCompact(2 * 1024 * 1024), "2.00 MB");
  assert.ok(utf8ByteSize({ hello: "world" }) > 10);
});

test("buildStorageFootprintReport aggregates localStorage and IndexedDB footprint accurately", () => {
  const report = buildStorageFootprintReport(
    {
      ...DEFAULT_WORKSPACE_PROFILE,
      readerNotes: {
        "models/overview.md": "Reviewed batch pricing discount for Q4 backlog.",
      },
      businessCaseItems: [
        {
          id: "bc-1",
          title: "Cache Optimization",
          sourceTool: "Cache Simulator",
          sourcePath: "/calculator#cache-sim",
          monthlyImpactUsd: 3500,
          implementationCostUsd: 500,
          category: "savings",
          notes: "Prefix cache pinning",
          addedAt: "2026-12-23",
        },
      ],
    },
    {
      runsCount: 4,
      runsBytes: 2400,
      collectionsCount: 2,
      readingItemsCount: 5,
      snapshotsCount: 3,
      readingAndSnapshotsBytes: 3600,
    },
  );

  assert.equal(report.modules.length, 8);
  assert.equal(report.indexedDbBytes, 6000);
  assert.ok(report.localStorageBytes > 400);
  assert.equal(report.totalBytes, report.localStorageBytes + report.indexedDbBytes);
  assert.ok(report.localStorageQuotaUsedPct > 0 && report.localStorageQuotaUsedPct < 10);

  const scenariosBucket = report.modules.find((m) => m.id === "scenarios-tray");
  assert.ok(scenariosBucket && scenariosBucket.itemCount >= 1 && scenariosBucket.hasData);

  const runsBucket = report.modules.find((m) => m.id === "tracker-runs-idb");
  assert.ok(runsBucket && runsBucket.itemCount === 4 && runsBucket.bytes === 2400);
});

test("buildSelectiveResetPatch returns targeted patches without affecting unrelated modules", () => {
  const patch = buildSelectiveResetPatch("scenarios-tray");
  assert.deepEqual(patch, {
    businessCaseItems: [],
    savedScenarios: [],
    customModels: [],
  });

  const notesPatch = buildSelectiveResetPatch("learning-notes");
  assert.deepEqual(notesPatch, {
    readerNotes: {},
    readBriefingFiles: [],
    glossaryMasteredTerms: [],
    glossaryMissedTerms: [],
    glossaryBestStreak: 0,
  });

  assert.equal(buildSelectiveResetPatch("tracker-runs-idb"), null);
});
