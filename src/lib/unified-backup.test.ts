import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_WORKSPACE_PROFILE } from "./workspace-context";
import { parseUnifiedBackup, serializeUnifiedBackup } from "./unified-backup";

test("serializeUnifiedBackup and parseUnifiedBackup round-trip workspace, reading lists, and snapshots", () => {
  const json = serializeUnifiedBackup(
    {
      ...DEFAULT_WORKSPACE_PROFILE,
      orgName: "Unified Ops Team",
      readBriefingFiles: ["models/december-2026-model-refresh.md"],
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
  );

  const parsed = parseUnifiedBackup(json);
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.payload.workspace.orgName, "Unified Ops Team");
    assert.deepEqual(parsed.payload.workspace.readBriefingFiles, [
      "models/december-2026-model-refresh.md",
    ]);
    assert.equal(parsed.payload.readingCollections.length, 1);
    assert.equal(parsed.payload.scenarioSnapshots.length, 1);
  }

  const bad = parseUnifiedBackup("{broken");
  assert.equal(bad.ok, false);
});
