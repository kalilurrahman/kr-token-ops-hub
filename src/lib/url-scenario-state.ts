/**
 * Browser-safe URL scenario encoder/decoder for one-click shareable state across
 * Multi-Agent DAG Modeler, Counterfactual Replay, and Agentic Gateway Simulator.
 * Runs 100% locally via URL query params; never stores or uploads scenario data remotely.
 */

const MAX_ENCODED_LEN = 3200;

function toBase64Url(input: string): string {
  if (typeof globalThis.btoa === "function") {
    const bytes = new TextEncoder().encode(input);
    let bin = "";
    for (const b of bytes) bin += String.fromCharCode(b);
    return globalThis.btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  return Buffer.from(input, "utf8").toString("base64url");
}

function fromBase64Url(encoded: string): string | null {
  if (!encoded || encoded.length > MAX_ENCODED_LEN) return null;
  try {
    if (typeof globalThis.atob === "function") {
      const padded =
        encoded.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((encoded.length + 3) % 4);
      const bin = globalThis.atob(padded);
      const bytes = Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
      return new TextDecoder().decode(bytes);
    }
    return Buffer.from(encoded, "base64url").toString("utf8");
  } catch {
    return null;
  }
}

export function encodeScenarioPayload<T extends Record<string, unknown>>(payload: T): string {
  const json = JSON.stringify(payload);
  const encoded = toBase64Url(json);
  return encoded.length <= MAX_ENCODED_LEN ? encoded : "";
}

export function decodeScenarioPayload<T>(
  encoded: string | null | undefined,
  validate: (raw: Record<string, unknown>) => T | null,
): T | null {
  if (!encoded) return null;
  const json = fromBase64Url(encoded);
  if (!json) return null;
  try {
    const parsed: unknown = JSON.parse(json);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    return validate(parsed as Record<string, unknown>);
  } catch {
    return null;
  }
}

export function buildShareableToolUrl<T extends Record<string, unknown>>(args: {
  origin: string;
  pathname: string;
  query?: Record<string, string | undefined>;
  hash?: string;
  paramKey: string;
  payload: T;
}): string {
  const url = new URL(args.pathname, args.origin);
  if (args.query) {
    for (const [k, v] of Object.entries(args.query)) {
      if (v) url.searchParams.set(k, v);
    }
  }
  const encoded = encodeScenarioPayload(args.payload);
  if (encoded) url.searchParams.set(args.paramKey, encoded);
  if (args.hash) url.hash = args.hash;
  return url.toString();
}

export function readScenarioFromWindow<T>(
  paramKey: string,
  validate: (raw: Record<string, unknown>) => T | null,
): T | null {
  if (typeof window === "undefined") return null;
  try {
    const params = new URLSearchParams(window.location.search);
    return decodeScenarioPayload(params.get(paramKey), validate);
  } catch {
    return null;
  }
}
