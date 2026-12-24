import assert from "node:assert/strict";
import test from "node:test";
import { INCIDENT_ARCHETYPES, buildIncidentRcaReport } from "./incident-rca-builder";

test("buildIncidentRcaReport calculates blast radius, MTTR, and renders Markdown + Jira outputs", () => {
  const report = buildIncidentRcaReport(
    {
      incidentId: "INC-2026-1204",
      orgName: "Acme AI Platform",
      archetypeId: "agent-infinite-loop",
      severity: "SEV-1",
      serviceName: "coding-agent-prod",
      affectedModel: "Claude Opus 5.1",
      incidentDate: "2026-12-18",
      baselineHourlyUsd: 50,
      peakHourlyUsd: 550,
      durationHours: 4,
      detectionMinutes: 35,
      mitigationMinutes: 25,
      summary: "",
      rootCause: "",
      expectedRecurrencePerYear: 4,
    },
    (usd) => `$${usd.toLocaleString("en-US")}`,
  );

  // Baseline = $200, Actual = $2200 => Excess blast radius = $2000
  assert.equal(report.baselineExpectedUsd, 200);
  assert.equal(report.actualBurnUsd, 2200);
  assert.equal(report.excessBlastRadiusUsd, 2000);
  assert.equal(report.burnMultiplier, 11);
  assert.equal(report.annualizedRiskPreventedUsd, 8000);
  assert.equal(report.mttrMinutes, 60);
  assert.equal(report.archetype.id, "agent-infinite-loop");
  assert.match(report.markdown, /INC-2026-1204/);
  assert.match(report.markdown, /\$2,000/);
  assert.match(report.jiraDescription, /h2\. \[SEV-1\]/);
});

test("all 5 incident archetypes define actionable prevention guardrails", () => {
  assert.equal(INCIDENT_ARCHETYPES.length, 5);
  for (const arch of INCIDENT_ARCHETYPES) {
    assert.ok(arch.preventionGuardrails.length >= 2);
    assert.ok(arch.defaultPeakHourlyUsd > arch.defaultBaselineHourlyUsd);
  }
});
