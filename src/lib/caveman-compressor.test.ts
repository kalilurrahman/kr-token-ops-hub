import assert from "node:assert/strict";
import test from "node:test";
import { CAVEMAN_PRESETS, compressCavemanPrompt } from "@/lib/caveman-compressor";

test("compressCavemanPrompt reduces tokens monotonically from light to balanced to caveman", () => {
  const sample = CAVEMAN_PRESETS.systemPrompt.prompt;
  const light = compressCavemanPrompt(sample, "light");
  const balanced = compressCavemanPrompt(sample, "balanced");
  const caveman = compressCavemanPrompt(sample, "caveman");

  assert.ok(light.tokensSaved > 0);
  assert.ok(balanced.compressedTokens <= light.compressedTokens);
  assert.ok(caveman.compressedTokens <= balanced.compressedTokens);
  assert.ok(caveman.savingsPct >= 25);
  assert.match(caveman.compressed, /summary/i);
  assert.match(caveman.compressed, /next_steps/i);
});

test("compressCavemanPrompt handles empty input cleanly", () => {
  const empty = compressCavemanPrompt("   ", "caveman");
  assert.equal(empty.originalTokens, 0);
  assert.equal(empty.compressedTokens, 0);
  assert.equal(empty.savingsPct, 0);
});
