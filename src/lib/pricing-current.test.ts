import assert from "node:assert/strict";
import test from "node:test";
import pricing from "../../data/pricing.json";

test("Gemini 4 Argon uses recurring rates after the introductory period", () => {
  const argon = pricing.providers.google.models["gemini-4-argon"];
  assert.equal(argon.input_per_mtok, 4);
  assert.equal(argon.output_per_mtok, 20);
  assert.equal(argon.cached_input_per_mtok, 0.2);
  assert.match(argon.notes, /effective 01\/12\/2026/);
});
