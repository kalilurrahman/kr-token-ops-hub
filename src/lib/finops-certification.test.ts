import test from "node:test";
import assert from "node:assert/strict";
import { CERTIFICATION_QUESTIONS, gradeCertificationExam } from "./finops-certification.ts";

test("gradeCertificationExam awards TokenOps Architect tier for 100% score", () => {
  const answers: Record<string, number> = {};
  for (const q of CERTIFICATION_QUESTIONS) {
    answers[q.id] = q.correctIndex;
  }
  const res = gradeCertificationExam(answers, "Alex Rivera", "2026-12-24");
  assert.equal(res.score, CERTIFICATION_QUESTIONS.length);
  assert.equal(res.pct, 100);
  assert.equal(res.passed, true);
  assert.equal(res.tier, "TokenOps Architect");
  assert.match(res.certificateId, /^TOA-2026-[0-9A-F]{8}$/);
});

test("gradeCertificationExam marks In Progress below 70%", () => {
  const answers: Record<string, number> = {};
  for (const q of CERTIFICATION_QUESTIONS) {
    answers[q.id] = (q.correctIndex + 1) % 4;
  }
  const res = gradeCertificationExam(answers, "Alex Rivera", "2026-12-24");
  assert.equal(res.score, 0);
  assert.equal(res.passed, false);
  assert.equal(res.tier, "In Progress");
});
