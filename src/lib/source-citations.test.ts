import assert from "node:assert/strict";
import test from "node:test";
import {
  categorizeSources,
  classifySourceCategory,
  formatSourcesBibtex,
  formatSourcesMarkdown,
} from "./source-citations.ts";

test("classifySourceCategory groups pricing, standards, tooling, and research", () => {
  assert.equal(
    classifySourceCategory("Anthropic Claude API Pricing — https://anthropic.com/pricing"),
    "Vendor Docs & Pricing",
  );
  assert.equal(
    classifySourceCategory("FinOps Foundation FOCUS 1.2 Specification"),
    "Standards & FinOps",
  );
  assert.equal(
    classifySourceCategory("OpenTelemetry GenAI Semantic Conventions"),
    "Tooling & Telemetry",
  );
  assert.equal(
    classifySourceCategory("FrugalGPT: Adaptive LLM Cascading Paper"),
    "Research & Benchmarks",
  );
});

test("formatSourcesBibtex and formatSourcesMarkdown format citations cleanly", () => {
  const items = categorizeSources([
    "OpenAI API Pricing — https://openai.com/api/pricing/",
    "FinOps Framework",
  ]);
  const bib = formatSourcesBibtex(items);
  const md = formatSourcesMarkdown(items);

  assert.match(bib, /@misc\{tokenops_/);
  assert.match(bib, /url = \{https:\/\/openai\.com\/api\/pricing\/\}/);
  assert.match(md, /\[OpenAI API Pricing\]\(https:\/\/openai\.com\/api\/pricing\/\)/);
  assert.match(md, /FinOps Framework/);
});
