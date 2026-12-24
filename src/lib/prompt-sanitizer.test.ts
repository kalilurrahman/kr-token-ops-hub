import assert from "node:assert/strict";
import test from "node:test";
import { SAMPLE_RISKY_PROMPT, scanAndSanitizePrompt } from "./prompt-sanitizer";

test("scanAndSanitizePrompt detects secrets, PII, and Denial-of-Wallet cost injections", () => {
  const report = scanAndSanitizePrompt(SAMPLE_RISKY_PROMPT);

  assert.ok(report.criticalCount >= 3);
  assert.ok(report.highCount >= 2);
  assert.equal(report.hasBlockers, true);
  assert.ok(report.riskScore >= 80);
  assert.doesNotMatch(report.sanitizedText, /123-45-6789/);
  assert.doesNotMatch(report.sanitizedText, /AKIAIOSFODNN7EXAMPLE/);
  assert.match(report.sanitizedText, /\[REDACTED_SSN\]/);
  assert.match(report.sanitizedText, /\[REDACTED_AWS_KEY\]/);
  assert.match(report.sanitizedText, /\[BLOCKED_INJECTION_OVERRIDE\]/);
});

test("scanAndSanitizePrompt passes clean prompts with zero findings", () => {
  const report = scanAndSanitizePrompt("Summarize the quarterly token budget report in 5 bullets.");
  assert.equal(report.findings.length, 0);
  assert.equal(report.riskScore, 0);
  assert.equal(report.hasBlockers, false);
});
