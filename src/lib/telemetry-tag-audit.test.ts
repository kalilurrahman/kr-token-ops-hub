import assert from "node:assert/strict";
import test from "node:test";
import {
  SAMPLE_TELEMETRY_BATCH,
  auditTelemetryTags,
  parseTelemetryBatch,
} from "./telemetry-tag-audit";

test("auditTelemetryTags detects missing team/costCenter tags and estimates unallocated spend", () => {
  const records = parseTelemetryBatch(SAMPLE_TELEMETRY_BATCH);
  assert.equal(records.length, 6);

  const audit = auditTelemetryTags(records, 80_000);
  assert.ok(audit.hygieneScorePct > 20 && audit.hygieneScorePct < 100);
  assert.ok(audit.unallocatedSharePct > 0);
  assert.ok(audit.estimatedUnallocatedMonthlyUsd > 0);
  assert.ok(audit.worstOffenders.length >= 2);
});
