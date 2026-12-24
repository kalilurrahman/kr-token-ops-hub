import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_SHOWBACK_TEAMS,
  buildShowbackStatementMarkdown,
  computeShowbackAllocation,
} from "./showback-allocation";

test("computeShowbackAllocation reconciles shared overhead exactly across all 3 methods", () => {
  const overhead = 14_000;
  for (const method of ["proportional", "equal", "peak-weighted"] as const) {
    const res = computeShowbackAllocation({
      teams: DEFAULT_SHOWBACK_TEAMS,
      sharedOverheadUsd: overhead,
      method,
    });
    const sumOverhead = res.rows.reduce((s, r) => s + r.allocatedOverheadUsd, 0);
    assert.ok(Math.abs(sumOverhead - overhead) < 1e-6);
    assert.ok(Math.abs(res.grandTotalShowbackUsd - (res.totalDirectSpendUsd + overhead)) < 1e-6);
  }
});

test("equal split assigns identical overhead to every team and builds markdown memo", () => {
  const res = computeShowbackAllocation({
    teams: DEFAULT_SHOWBACK_TEAMS,
    sharedOverheadUsd: 8_000,
    method: "equal",
  });
  assert.ok(res.rows.every((r) => Math.abs(r.allocatedOverheadUsd - 2_000) < 1e-6));

  const md = buildShowbackStatementMarkdown({
    orgName: "Acme AI",
    periodLabel: "Dec 2026",
    result: res,
    formatMoney: (n) => `$${Math.round(n).toLocaleString("en-US")}`,
  });
  assert.match(md, /Acme AI/);
  assert.match(md, /Equal Split/);
});
