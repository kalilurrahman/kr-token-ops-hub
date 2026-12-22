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

test("December 2026 flagships carry their verified list prices", () => {
  const { openai, anthropic, google } = pricing.providers;
  const expected = [
    [openai.models["gpt-6-3-astra"], 8, 40, 0.4],
    [openai.models["gpt-6-luna"], 0.1, 0.5, 0.01],
    [anthropic.models["claude-opus-5-6"], 4, 20, 0.2],
    [anthropic.models["claude-sonnet-5-6"], 2, 10, 0.1],
    [anthropic.models["claude-fable-5-2"], 8, 40, 0.2],
    [google.models["gemini-helium"], 1.5, 7.5, 0.075],
    [google.models["gemini-4-carbon"], 4, 20, 0.2],
  ] as const;
  for (const [model, input, output, cached] of expected) {
    assert.equal(model.input_per_mtok, input, model.display_name);
    assert.equal(model.output_per_mtok, output, model.display_name);
    assert.equal(model.cached_input_per_mtok, cached, model.display_name);
  }
});

test("GPT-5.6 Sol uses its list price after the promotion ended", () => {
  const sol = pricing.providers.openai.models["gpt-5-6-sol"];
  assert.equal(sol.input_per_mtok, 5);
  assert.equal(sol.output_per_mtok, 30);
});

test("every calculator preset points at a priced model in the dataset", () => {
  const providers: Record<string, { models: Record<string, { input_per_mtok: number | null }> }> =
    pricing.providers;
  for (const preset of Object.values(pricing.presets)) {
    for (const id of [preset.premium_model, preset.cheap_model]) {
      const [provider = "", model = ""] = id.split("/");
      assert.ok((providers[provider]?.models[model]?.input_per_mtok ?? 0) > 0, id);
    }
  }
});

test("open-weight models keep null universal token prices while providing indicative serverless host ranges", () => {
  const openModels = [
    pricing.providers.deepseek.models["deepseek-v4-pro"],
    pricing.providers.deepseek.models["deepseek-v4-flash"],
    pricing.providers.meta.models["llama-4-scout"],
    pricing.providers.meta.models["llama-4-maverick"],
    pricing.providers.qwen.models["qwen3-8-flash-next"],
    pricing.providers.mistral.models["ministral-8b"],
  ];

  for (const model of openModels) {
    assert.equal(model.input_per_mtok, null, model.display_name);
    assert.equal(model.output_per_mtok, null, model.display_name);
    assert.ok(model.serverless_host_range.input_min > 0, model.display_name);
    assert.ok(
      model.serverless_host_range.input_max >= model.serverless_host_range.input_min,
      model.display_name,
    );
  }
});

test("embeddings_and_rerankers, grounding_and_tools, and multimodal_rates catalogs are populated", () => {
  assert.ok(pricing.embeddings_and_rerankers.length >= 5);
  assert.ok(pricing.grounding_and_tools.length >= 5);
  assert.ok(pricing.multimodal_rates.length >= 8);
  assert.ok(pricing.embeddings_and_rerankers.some((entry) => entry.category === "reranker"));
  assert.ok(pricing.grounding_and_tools.some((tool) => tool.id === "google/search-grounding"));
  assert.ok(pricing.multimodal_rates.some((m) => m.modality === "voice-realtime"));
  assert.ok(pricing.multimodal_rates.some((m) => m.modality === "vision-pdf"));
});
