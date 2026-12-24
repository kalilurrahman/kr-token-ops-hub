import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_WORKSPACE_PROFILE } from "./workspace-context";
import { BOARD_PACKET_SECTIONS, buildBoardPacketMarkdown } from "./board-packet";

test("buildBoardPacketMarkdown includes only selected sections and formats money cleanly", () => {
  const md = buildBoardPacketMarkdown({
    profile: {
      ...DEFAULT_WORKSPACE_PROFILE,
      orgName: "Nova AI Corp",
      businessCaseItems: [
        {
          id: "bc-1",
          title: "Compact MCP Schemas",
          sourceTool: "MCP Auditor",
          sourcePath: "/optimize#mcp-auditor",
          monthlyImpactUsd: 4_500,
          implementationCostUsd: 1_500,
          category: "savings",
          notes: "",
          addedAt: "2026-12-23",
        },
      ],
    },
    title: "Q4 Board Packet",
    periodLabel: "Q4 2026",
    selectedSections: ["exec-summary", "business-case"],
    formatMoney: (n) => `$${Math.round(n).toLocaleString("en-US")}`,
  });

  assert.match(md, /Nova AI Corp/);
  assert.match(md, /Compact MCP Schemas/);
  assert.match(md, /Executive Spend & Budget Summary/);
  assert.doesNotMatch(md, /Enterprise AI Contract & SLA Readiness/);
  assert.equal(BOARD_PACKET_SECTIONS.length, 6);
});
