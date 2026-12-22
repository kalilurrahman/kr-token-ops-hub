import assert from "node:assert/strict";
import test from "node:test";
import { evaluateMaturityScorecard, sanitizeMaturityScores } from "@/lib/maturity-scorecard";

test("evaluateMaturityScorecard maps low scores to ad-hoc roadmap track and ranks weakest pillars first", () => {
  const result = evaluateMaturityScorecard(
    {
      visibility: 1,
      caching: 2,
      routing: 1,
      governance: 3,
      economics: 2,
    },
    "Acme Platform",
  );

  assert.equal(result.averageScore, 1.8);
  assert.equal(result.levelNumber, 2);
  assert.equal(result.roadmapMaturityLevel, "ad-hoc");
  assert.equal(result.topGaps.length, 3);
  assert.equal(result.topGaps[0]?.score, 1);
  assert.match(result.markdown, /Acme Platform — TokenOps Maturity Scorecard/);
  assert.equal(result.filename, "acme-platform-tokenops-maturity-scorecard.md");
});

test("evaluateMaturityScorecard maps high scores to governed track and clamps out-of-range inputs", () => {
  const sanitized = sanitizeMaturityScores({
    visibility: 9,
    caching: 4,
    routing: 4,
    governance: 5,
    economics: 4,
  });
  assert.equal(sanitized.visibility, 5);

  const result = evaluateMaturityScorecard(sanitized, "Scale Corp");
  assert.equal(result.levelNumber, 5);
  assert.equal(result.roadmapMaturityLevel, "governed");
});
