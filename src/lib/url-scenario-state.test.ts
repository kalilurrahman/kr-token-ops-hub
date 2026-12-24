import assert from "node:assert/strict";
import test from "node:test";
import {
  buildShareableToolUrl,
  decodeScenarioPayload,
  encodeScenarioPayload,
} from "./url-scenario-state";

test("encodeScenarioPayload and decodeScenarioPayload round-trip structured scenario state", () => {
  const input = {
    tenantsCount: 16,
    rpm: 140,
    threshold: 0.65,
    autoFallback: true,
  };
  const encoded = encodeScenarioPayload(input);
  assert.ok(encoded.length > 0);

  const decoded = decodeScenarioPayload(encoded, (raw) => {
    if (typeof raw.tenantsCount !== "number") return null;
    return {
      tenantsCount: raw.tenantsCount,
      rpm: Number(raw.rpm ?? 0),
      threshold: Number(raw.threshold ?? 0.5),
      autoFallback: Boolean(raw.autoFallback),
    };
  });
  assert.deepEqual(decoded, input);
});

test("decodeScenarioPayload rejects malformed or tampered payloads safely", () => {
  const invalid = decodeScenarioPayload("%%%not-valid-base64%%%", () => ({ ok: true }));
  assert.equal(invalid, null);

  const rejected = decodeScenarioPayload(encodeScenarioPayload({ bad: "data" }), (raw) =>
    typeof raw.expectedNum === "number" ? { expectedNum: raw.expectedNum } : null,
  );
  assert.equal(rejected, null);
});

test("buildShareableToolUrl preserves query params, scenario token, and hash", () => {
  const link = buildShareableToolUrl({
    origin: "https://tokenops.example",
    pathname: "/governance",
    query: { tab: "gateway" },
    hash: "agentic-gateway",
    paramKey: "gw",
    payload: { tenantsCount: 20, threshold: 0.4 },
  });
  const parsed = new URL(link);
  assert.equal(parsed.pathname, "/governance");
  assert.equal(parsed.searchParams.get("tab"), "gateway");
  assert.ok(parsed.searchParams.get("gw"));
  assert.equal(parsed.hash, "#agentic-gateway");
});
