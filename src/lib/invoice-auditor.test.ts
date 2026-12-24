import test from "node:test";
import assert from "node:assert/strict";
import {
  SAMPLE_INVOICE_LINE_ITEMS,
  auditInvoiceLineItems,
  parseInvoiceInput,
} from "./invoice-auditor";

test("auditInvoiceLineItems flags billing traps and caps recoverable waste conservatively", () => {
  const report = auditInvoiceLineItems(SAMPLE_INVOICE_LINE_ITEMS);
  assert.equal(report.lineItemCount, SAMPLE_INVOICE_LINE_ITEMS.length);
  assert.ok(report.totalBilledUsd > 0);
  assert.ok(report.totalRecoverableUsd > 0);
  assert.ok(report.recoverablePct <= 72);
  assert.ok(report.findings.some((f) => f.trapType === "long-context-cliff"));
  assert.ok(report.findings.some((f) => f.trapType === "cache-write-churn"));
  assert.ok(report.findings.some((f) => f.trapType === "batch-eligible-sync"));
  assert.ok(report.findings.some((f) => f.trapType === "reasoning-tax"));
});

test("parseInvoiceInput parses CSV and JSON payloads safely", () => {
  const csv = [
    "workload,provider,model,requests,input_tokens,cached_input_tokens,cache_write_tokens,output_tokens,reasoning_tokens,billed_usd,async",
    "Batch Summarizer,OpenAI,GPT-6 Luna,5000,120000000,12000000,0,10000000,0,2400,true",
  ].join("\n");
  const fromCsv = parseInvoiceInput(csv);
  assert.equal(fromCsv.error, undefined);
  assert.equal(fromCsv.items.length, 1);
  assert.equal(fromCsv.items[0].isAsyncEligible, true);

  const fromJson = parseInvoiceInput(
    JSON.stringify([{ workload: "RAG", model: "Gemini Helium", billedUsd: 1500 }]),
  );
  assert.equal(fromJson.error, undefined);
  assert.equal(fromJson.items[0].billedUsd, 1500);

  const bad = parseInvoiceInput("not valid data");
  assert.ok(typeof bad.error === "string");
});
