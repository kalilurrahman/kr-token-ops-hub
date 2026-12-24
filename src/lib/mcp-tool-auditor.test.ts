import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  MCP_SERVER_PRESETS,
  auditMcpToolSchemas,
  estimateSchemaTokens,
  parseMcpToolJson,
} from "./mcp-tool-auditor";

describe("mcp-tool-auditor", () => {
  it("parses OpenAI function tool arrays and standard MCP tool arrays", () => {
    const raw = JSON.stringify([
      {
        type: "function",
        function: {
          name: "search_docs",
          description: "Search internal docs.",
          parameters: { type: "object", properties: { q: { type: "string" } } },
        },
      },
      {
        name: "create_ticket",
        server: "Jira",
        description: "Open a support ticket.",
        inputSchema: { type: "object", properties: { title: { type: "string" } } },
      },
    ]);
    const parsed = parseMcpToolJson(raw);
    assert.equal(parsed.error, null);
    assert.equal(parsed.tools.length, 2);
    assert.equal(parsed.tools[0].name, "search_docs");
    assert.equal(parsed.tools[1].server, "Jira");
  });

  it("returns an error message for invalid JSON", () => {
    const parsed = parseMcpToolJson("{not valid json");
    assert.equal(parsed.tools.length, 0);
    assert.ok(parsed.error && parsed.error.includes("Invalid JSON"));
  });

  it("reduces tokens when pruning verbose presets and prices deferred mode below naive mode", () => {
    const tools = MCP_SERVER_PRESETS.flatMap((preset) => preset.tools);
    const result = auditMcpToolSchemas({
      tools,
      turnsPerSession: 12,
      monthlySessions: 25_000,
      inputPricePerMtok: 2.0,
      cachedInputPricePerMtok: 0.2,
      cacheWritePricePerMtok: 2.5,
      cacheHitRatePct: 80,
      deferredActiveTools: 3,
      toolSearchIndexTokens: 160,
    });

    assert.equal(result.totalTools, tools.length);
    assert.ok(result.totalRawTokens > result.totalCompactedTokens);
    assert.ok(result.pruningSavingsPct > 15);
    assert.ok(result.deferredTokensPerTurn < result.totalCompactedTokens);
    assert.ok(result.cachedPrefixMonthlyUsd < result.naiveMonthlyUsd);
    assert.ok(result.deferredPrunedMonthlyUsd < result.cachedPrefixMonthlyUsd);
    assert.ok(result.servers.length === MCP_SERVER_PRESETS.length);
    assert.ok(estimateSchemaTokens(result.compactedTools) > 0);
  });
});
