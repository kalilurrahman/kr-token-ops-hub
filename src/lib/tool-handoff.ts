/**
 * Lightweight browser-local cross-tool handoff payloads for one-click chaining
 * between Governance, Tracker, Optimize, and Dashboard workflows.
 * Stored only in sessionStorage; never leaves the device.
 */

export type DeployConfigSubTab = "gateway" | "ci-gate" | "otel-sdk";

export interface DeployConfigHandoffPayload {
  subTab?: DeployConfigSubTab;
  sourceLabel: string;
  primaryModelId?: string;
  fallbackModelId?: string;
  breakerUsdPerMin?: number;
  maxRpmPerTenant?: number;
  monthlyHardCapUsd?: number;
  targetCacheHitPct?: number;
  maxAgentTurns?: number;
  ciMaxDeltaPct?: number;
  ciMaxMonthlyDeltaUsd?: number;
  ciMonthlyRequests?: number;
  requiredFocusTags?: string[];
  autoFallbackOnTrip?: boolean;
  createdAt: string;
}

export interface GatewaySimHandoffPayload {
  sourceLabel: string;
  avgInputTokensPerReq?: number;
  avgOutputTokensPerReq?: number;
  circuitBreakerThresholdUsdPerMinute?: number;
  tenantsCount?: number;
  createdAt: string;
}

const DEPLOY_CONFIG_KEY = "tokenops.handoff.deploy_config.v1";
const GATEWAY_SIM_KEY = "tokenops.handoff.gateway_sim.v1";

export const TOOL_HANDOFF_EVENT = "tokenops:tool-handoff";

export function saveDeployConfigHandoff(
  payload: Omit<DeployConfigHandoffPayload, "createdAt">,
): void {
  if (typeof window === "undefined") return;
  const full: DeployConfigHandoffPayload = {
    ...payload,
    createdAt: new Date().toISOString(),
  };
  try {
    window.sessionStorage.setItem(DEPLOY_CONFIG_KEY, JSON.stringify(full));
    window.dispatchEvent(
      new CustomEvent(TOOL_HANDOFF_EVENT, { detail: { target: "deploy-config" } }),
    );
  } catch {
    // Ignore restricted sessionStorage contexts
  }
}

export function consumeDeployConfigHandoff(): DeployConfigHandoffPayload | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(DEPLOY_CONFIG_KEY);
    if (!raw) return null;
    window.sessionStorage.removeItem(DEPLOY_CONFIG_KEY);
    const parsed = JSON.parse(raw) as DeployConfigHandoffPayload;
    return parsed && typeof parsed.sourceLabel === "string" ? parsed : null;
  } catch {
    return null;
  }
}

export function saveGatewaySimHandoff(payload: Omit<GatewaySimHandoffPayload, "createdAt">): void {
  if (typeof window === "undefined") return;
  const full: GatewaySimHandoffPayload = {
    ...payload,
    createdAt: new Date().toISOString(),
  };
  try {
    window.sessionStorage.setItem(GATEWAY_SIM_KEY, JSON.stringify(full));
    window.dispatchEvent(
      new CustomEvent(TOOL_HANDOFF_EVENT, { detail: { target: "gateway-sim" } }),
    );
  } catch {
    // Ignore restricted sessionStorage contexts
  }
}

export function consumeGatewaySimHandoff(): GatewaySimHandoffPayload | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(GATEWAY_SIM_KEY);
    if (!raw) return null;
    window.sessionStorage.removeItem(GATEWAY_SIM_KEY);
    const parsed = JSON.parse(raw) as GatewaySimHandoffPayload;
    return parsed && typeof parsed.sourceLabel === "string" ? parsed : null;
  } catch {
    return null;
  }
}
