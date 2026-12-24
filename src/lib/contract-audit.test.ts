import assert from "node:assert/strict";
import test from "node:test";
import {
  CONTRACT_CLAUSES,
  CONTRACT_PRESETS,
  buildContractRedlineMarkdown,
  evaluateContractAudit,
} from "./contract-audit";

test("evaluateContractAudit scores negotiated enterprise MSA higher than standard API ToS", () => {
  const enterprise = evaluateContractAudit(CONTRACT_PRESETS["enterprise-negotiated"].statuses);
  const standard = evaluateContractAudit(CONTRACT_PRESETS["standard-api-tos"].statuses);

  assert.equal(CONTRACT_CLAUSES.length, 14);
  assert.ok(enterprise.readinessScorePct > standard.readinessScorePct);
  assert.ok(standard.openHighRiskClauses.length > enterprise.openHighRiskClauses.length);

  const md = buildContractRedlineMarkdown({
    orgName: "Acme AI",
    vendorName: "Frontier Corp",
    statuses: CONTRACT_PRESETS["standard-api-tos"].statuses,
    summary: standard,
  });
  assert.match(md, /Frontier Corp/);
  assert.match(md, /Zero Data Retention/);
});
