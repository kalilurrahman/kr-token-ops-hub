import assert from "node:assert/strict";
import test from "node:test";
import {
  INCIDENT_DRILLS,
  scoreDrillAttempt,
  summarizeDrillCertification,
} from "@/lib/incident-drills";

test("scoreDrillAttempt marks 100% optimal answers as passed and partial as not passed", () => {
  const drill = INCIDENT_DRILLS[0]!;
  const perfect = Object.fromEntries(
    drill.questions.map((q) => [q.id, q.options.find((o) => o.isOptimal)!.id]),
  );
  const passResult = scoreDrillAttempt(drill, perfect);
  assert.equal(passResult.passed, true);
  assert.equal(passResult.scorePct, 100);
  assert.equal(passResult.correct, drill.questions.length);

  const partial = { ...perfect, [drill.questions[0]!.id]: "a" };
  const failResult = scoreDrillAttempt(drill, partial);
  assert.equal(failResult.passed, false);
  assert.ok(failResult.scorePct < 100);
});

test("summarizeDrillCertification awards Incident Commander when all drills pass", () => {
  const allPerfect = Object.fromEntries(INCIDENT_DRILLS.map((d) => [d.id, 100]));
  const summary = summarizeDrillCertification(allPerfect);
  assert.equal(summary.passedCount, INCIDENT_DRILLS.length);
  assert.equal(summary.averageScorePct, 100);
  assert.equal(summary.badgeLabel, "Certified TokenOps Incident Commander");
});
