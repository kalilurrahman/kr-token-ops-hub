import assert from "node:assert/strict";
import test from "node:test";
import { PAYLOAD_PRESETS, comparePayloadFormats } from "./payload-compaction";

test("comparePayloadFormats reduces tokens substantially with TOON/CSV vs Pretty JSON", () => {
  const report = comparePayloadFormats({
    rawJson: PAYLOAD_PRESETS.orders.json,
    monthlyCalls: 500_000,
    inputPricePerMtok: 3,
  });

  assert.equal(report.ok, true);
  assert.ok(report.bestFormat !== null);
  const pretty = report.formats.find((f) => f.id === "pretty-json")!;
  const toon = report.formats.find((f) => f.id === "toon-kv")!;
  assert.ok(toon.estimatedTokens < pretty.estimatedTokens);
  assert.ok(toon.savingsVsPrettyPct > 40);
});

test("comparePayloadFormats rejects invalid JSON gracefully", () => {
  const report = comparePayloadFormats({
    rawJson: "{bad",
    monthlyCalls: 1000,
    inputPricePerMtok: 3,
  });
  assert.equal(report.ok, false);
  assert.ok(report.error);
});
