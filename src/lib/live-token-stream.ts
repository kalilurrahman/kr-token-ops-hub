/**
 * Browser-safe Live Simulated Token Telemetry & Real-Time Circuit Breaker Stream Engine.
 * Produces deterministic-stepped streaming LLM call ticks for Dashboard incident monitoring
 * and breaker verification without external telemetry or network calls.
 */

export type StreamTrafficProfile = "calm" | "peak" | "retry-storm";

export interface LiveTokenEvent {
  id: string;
  seq: number;
  timeLabel: string;
  tenant: string;
  workload: string;
  model: string;
  inputTokens: number;
  cachedTokens: number;
  outputTokens: number;
  baselineCostUsd: number;
  billedCostUsd: number;
  savedUsd: number;
  latencyMs: number;
  status: "nominal" | "cache-hit" | "fallback" | "breaker-tripped";
}

export interface LiveStreamWindowSummary {
  eventCount: number;
  totalTokens: number;
  tokensPerSec: number;
  burnRateUsdPerMin: number;
  cacheHitPct: number;
  breakerTrips: number;
  fallbackCount: number;
  windowSavedUsd: number;
}

const TENANTS = [
  "Apex Copilot",
  "Northstar Analytics",
  "Vanguard Code",
  "Meridian Support",
  "Sentinel Triage",
  "Atlas Automation",
] as const;

const WORKLOADS = [
  "Support RAG",
  "PR Code Agent",
  "Doc Extraction",
  "Research Swarm",
  "SQL Analyst",
] as const;

export function createLiveTokenTick(args: {
  seq: number;
  profile: StreamTrafficProfile;
  breakerThresholdUsdPerMin: number;
  autoFallbackEnabled: boolean;
  timestampMs?: number;
}): LiveTokenEvent {
  const { seq, profile, breakerThresholdUsdPerMin, autoFallbackEnabled } = args;
  // Deterministic pseudo-random hash from sequence number
  const h1 = ((seq * 1103515245 + 12345) >>> 16) & 0x7fff;
  const h2 = ((seq * 214013 + 2531011) >>> 16) & 0x7fff;

  const tenant = TENANTS[h1 % TENANTS.length];
  const workload = WORKLOADS[h2 % WORKLOADS.length];

  const loadMult = profile === "retry-storm" ? 3.2 : profile === "peak" ? 1.85 : 1.0;
  const inputTokens = Math.round((4_200 + (h1 % 14_000)) * loadMult);
  const outputTokens = Math.round((320 + (h2 % 1_100)) * (profile === "retry-storm" ? 1.7 : 1.0));

  const cacheHitRatio =
    profile === "retry-storm"
      ? 0.12 + (h2 % 20) / 100
      : profile === "peak"
        ? 0.48 + (h2 % 30) / 100
        : 0.62 + (h2 % 28) / 100;
  const cachedTokens = Math.round(inputTokens * Math.min(0.92, cacheHitRatio));
  const uncachedTokens = Math.max(0, inputTokens - cachedTokens);

  // Frontier baseline rate: $3.00/M in, $0.30/M cached, $15.00/M out
  const baselineCostUsd =
    (uncachedTokens / 1_000_000) * 3.0 +
    (cachedTokens / 1_000_000) * 0.3 +
    (outputTokens / 1_000_000) * 15.0;

  // Projected tenant per-minute burn assuming 14 req/min bursts during spikes
  const projectedMinBurnUsd =
    baselineCostUsd * (profile === "retry-storm" ? 26 : profile === "peak" ? 16 : 9);
  const exceedsBreaker = projectedMinBurnUsd > Math.max(0.05, breakerThresholdUsdPerMin);

  let model = "Claude Sonnet 4.6";
  let billedCostUsd = baselineCostUsd;
  let status: LiveTokenEvent["status"] = cacheHitRatio >= 0.55 ? "cache-hit" : "nominal";
  let latencyMs = 520 + (h1 % 880);

  if (exceedsBreaker) {
    if (autoFallbackEnabled) {
      model = "GPT-5.4 Mini (Fallback)";
      status = "fallback";
      billedCostUsd =
        (uncachedTokens / 1_000_000) * 0.75 +
        (cachedTokens / 1_000_000) * 0.075 +
        (outputTokens / 1_000_000) * 4.5;
      latencyMs = 240 + (h2 % 320);
    } else {
      model = "Throttled (429 Guard)";
      status = "breaker-tripped";
      billedCostUsd = baselineCostUsd * 0.25;
      latencyMs = 95 + (h2 % 120);
    }
  }

  const now = new Date(args.timestampMs ?? Date.now());
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  const ss = String(now.getSeconds()).padStart(2, "0");

  return {
    id: `tick-${seq}`,
    seq,
    timeLabel: `${hh}:${mm}:${ss}`,
    tenant,
    workload,
    model,
    inputTokens,
    cachedTokens,
    outputTokens,
    baselineCostUsd,
    billedCostUsd,
    savedUsd: Math.max(0, baselineCostUsd - billedCostUsd),
    latencyMs,
    status,
  };
}

export function summarizeLiveStreamWindow(
  events: readonly LiveTokenEvent[],
  windowSeconds = 12,
): LiveStreamWindowSummary {
  if (events.length === 0) {
    return {
      eventCount: 0,
      totalTokens: 0,
      tokensPerSec: 0,
      burnRateUsdPerMin: 0,
      cacheHitPct: 0,
      breakerTrips: 0,
      fallbackCount: 0,
      windowSavedUsd: 0,
    };
  }

  let totalInput = 0;
  let totalCached = 0;
  let totalOutput = 0;
  let totalBilled = 0;
  let windowSavedUsd = 0;
  let breakerTrips = 0;
  let fallbackCount = 0;

  for (const ev of events) {
    totalInput += ev.inputTokens;
    totalCached += ev.cachedTokens;
    totalOutput += ev.outputTokens;
    totalBilled += ev.billedCostUsd;
    windowSavedUsd += ev.savedUsd;
    if (ev.status === "breaker-tripped") breakerTrips += 1;
    if (ev.status === "fallback") {
      breakerTrips += 1;
      fallbackCount += 1;
    }
  }

  const totalTokens = totalInput + totalOutput;
  const safeSecs = Math.max(1, windowSeconds);

  return {
    eventCount: events.length,
    totalTokens,
    tokensPerSec: Math.round(totalTokens / safeSecs),
    burnRateUsdPerMin: (totalBilled / safeSecs) * 60,
    cacheHitPct: totalInput > 0 ? (totalCached / totalInput) * 100 : 0,
    breakerTrips,
    fallbackCount,
    windowSavedUsd,
  };
}
