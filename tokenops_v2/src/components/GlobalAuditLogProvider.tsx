import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useGlobalPiiShield } from "./GlobalPiiShieldProvider";
import { useGlobalTelemetry } from "./GlobalTelemetryProvider";

export type AuditCategory =
  "Configuration Change" | "API Key Usage" | "System Alert" | "Access & Identity";

export type AuditSeverity = "Info" | "Warning" | "Critical";

export interface GlobalAuditEvent {
  id: string;
  timestampIso: string;
  category: AuditCategory;
  severity: AuditSeverity;
  controlRef: string;
  actor: string;
  sourceModule: string;
  action: string;
  resource: string;
  sourceIp: string;
  checksumSha: string;
  details: string;
}

export interface NewAuditEventInput {
  category: AuditCategory;
  severity?: AuditSeverity;
  controlRef?: string;
  actor?: string;
  sourceModule: string;
  action: string;
  resource: string;
  sourceIp?: string;
  details: string;
}

interface GlobalAuditLogContextValue {
  events: GlobalAuditEvent[];
  recordAuditEvent: (input: NewAuditEventInput) => void;
}

const GlobalAuditLogContext = createContext<GlobalAuditLogContextValue | null>(null);

const DEFAULT_CONTROL_BY_CATEGORY: Record<AuditCategory, string> = {
  "Configuration Change": "SOC2 CC8.1 · ISO A.12.1.2",
  "API Key Usage": "SOC2 CC6.1 · ISO A.9.4.3",
  "System Alert": "SOC2 CC7.2 · ISO A.12.4.1",
  "Access & Identity": "SOC2 CC6.2 · ISO A.9.2.1",
};

function computeShortDigest(seed: string): string {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const hex = (hash >>> 0).toString(16).padStart(8, "0");
  const hex2 = ((hash ^ 0x9e3779b9) >>> 0).toString(16).padStart(8, "0");
  return `sha256:${hex}${hex2}`;
}

const SEEDED_EVENTS: GlobalAuditEvent[] = [
  {
    id: "AUD-9412",
    timestampIso: "2026-12-08T01:58:14Z",
    category: "API Key Usage",
    severity: "Info",
    controlRef: "SOC2 CC6.1 · ISO A.9.4.3",
    actor: "tok_live_9f82...a104",
    sourceModule: "Security Keys & Gateway",
    action: "Authenticated Virtual Gateway Key",
    resource: "Production Gateway Key (Vercel API)",
    sourceIp: "34.117.59.81",
    checksumSha: "sha256:4a91d20e7b1109c3",
    details:
      "4,210 completions routed via OpenAI-compatible SSE proxy (x-tokenops-feature=inbound_triage).",
  },
  {
    id: "AUD-9411",
    timestampIso: "2026-12-08T01:44:02Z",
    category: "Configuration Change",
    severity: "Info",
    controlRef: "SOC2 CC8.1 · ISO A.12.1.2",
    actor: "rahman.kalilur@gmail.com",
    sourceModule: "Gateway & Router",
    action: "Updated Smart Routing Target",
    resource: "Inbound Ticket Triage",
    sourceIp: "192.168.1.42",
    checksumSha: "sha256:88f103ac44d19e02",
    details:
      "Switched target model to Gemini 2.5 Flash with JSON schema escalation guardrail enabled.",
  },
  {
    id: "AUD-9410",
    timestampIso: "2026-12-08T01:31:49Z",
    category: "System Alert",
    severity: "Warning",
    controlRef: "SOC2 CC7.2 · ISO A.12.4.1",
    actor: "system/budget-alerts",
    sourceModule: "Budget Alerts",
    action: "Webhook Dispatched (200 OK)",
    resource: "$5,000/mo Slack Spend Threshold",
    sourceIp: "10.0.14.8",
    checksumSha: "sha256:c71920fa3b82d10a",
    details:
      "Monthly spend pace crossed $5,000 threshold; Slack webhook delivered to #finops-alerts.",
  },
  {
    id: "AUD-9409",
    timestampIso: "2026-12-08T01:19:22Z",
    category: "Access & Identity",
    severity: "Info",
    controlRef: "SOC2 CC6.2 · ISO A.9.2.1",
    actor: "rahman.kalilur@gmail.com",
    sourceModule: "Enterprise SSO & RBAC",
    action: "Verified SCIM 2.0 Directory Sync",
    resource: "Okta SAML 2.0 IdP",
    sourceIp: "192.168.1.42",
    checksumSha: "sha256:1b448e91a03c7d55",
    details:
      "Enforced SAML SSO requirement and confirmed JIT provisioning for 3 workspace members.",
  },
  {
    id: "AUD-9408",
    timestampIso: "2026-12-08T00:52:10Z",
    category: "API Key Usage",
    severity: "Warning",
    controlRef: "SOC2 CC6.1 · ISO A.9.4.3",
    actor: "sarah.chen@company.com",
    sourceModule: "Security Keys",
    action: "Rotated Virtual API Key",
    resource: "Staging Evaluation Pipeline",
    sourceIp: "10.0.4.12",
    checksumSha: "sha256:9e023d77c8124b11",
    details:
      "Previous key secret invalidated immediately; new KMS-encrypted virtual key issued (tok_live_3b11...e882).",
  },
  {
    id: "AUD-9407",
    timestampIso: "2026-12-08T00:34:05Z",
    category: "System Alert",
    severity: "Critical",
    controlRef: "SOC2 CC7.2 · ISO A.12.4.1",
    actor: "system/rate-limiter",
    sourceModule: "Rate Limiter Controller",
    action: "HTTP 429 Shedding Triggered",
    resource: "Brightleaf Retail Group · Pro ($299)",
    sourceIp: "52.84.19.104",
    checksumSha: "sha256:d30481bf61ea904c",
    details:
      "Distributed token bucket depleted (deficit 3,120 tokens); Retry-After: 3s enforced to protect SaaS margin.",
  },
  {
    id: "AUD-9406",
    timestampIso: "2026-12-07T23:18:44Z",
    category: "Configuration Change",
    severity: "Info",
    controlRef: "SOC2 CC8.1 · ISO A.12.1.2",
    actor: "m.patel@company.com",
    sourceModule: "Prompt Registry",
    action: "Promoted Prompt Canary Split",
    resource: "Inbound Ticket Triage (v1.5-prefix-opt)",
    sourceIp: "10.0.4.29",
    checksumSha: "sha256:6f18e239a9b0c412",
    details:
      "Canary PR #412 traffic allocation updated to 20% after 99.8% JSON schema pass validation.",
  },
  {
    id: "AUD-9405",
    timestampIso: "2026-12-07T21:11:09Z",
    category: "API Key Usage",
    severity: "Critical",
    controlRef: "SOC2 CC6.1 · ISO A.9.4.3",
    actor: "rahman.kalilur@gmail.com",
    sourceModule: "Security Keys",
    action: "Revoked Legacy Virtual Key",
    resource: "Legacy Python Script (Deprecated)",
    sourceIp: "192.168.1.18",
    checksumSha: "sha256:2c7710a59f3e881b",
    details:
      "Permanent revocation executed on tok_live_104a...c991; zero residual gateway sessions permitted.",
  },
];

export const GlobalAuditLogProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [events, setEvents] = useState<GlobalAuditEvent[]>(SEEDED_EVENTS);
  const { events: telemetryEvents } = useGlobalTelemetry();
  const { events: piiEvents } = useGlobalPiiShield();

  const seenTelemetryIdsRef = useRef<Set<string>>(new Set());
  const seenPiiIdsRef = useRef<Set<string>>(new Set());

  const recordAuditEvent = useCallback((input: NewAuditEventInput) => {
    const timestampIso = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
    const id = `AUD-${Math.floor(1000 + Math.random() * 8999)}`;
    const controlRef = input.controlRef ?? DEFAULT_CONTROL_BY_CATEGORY[input.category];
    const checksumSha = computeShortDigest(
      `${id}|${timestampIso}|${input.action}|${input.resource}|${input.details}`,
    );

    const record: GlobalAuditEvent = {
      id,
      timestampIso,
      category: input.category,
      severity: input.severity ?? "Info",
      controlRef,
      actor: input.actor ?? "rahman.kalilur@gmail.com",
      sourceModule: input.sourceModule,
      action: input.action,
      resource: input.resource,
      sourceIp: input.sourceIp ?? "192.168.1.42",
      checksumSha,
      details: input.details,
    };

    setEvents((prev) => [record, ...prev.slice(0, 149)]);
  }, []);

  // Automatically aggregate exceptions & bottlenecks from GlobalTelemetryProvider
  useEffect(() => {
    for (const tel of telemetryEvents) {
      if (seenTelemetryIdsRef.current.has(tel.id)) continue;
      seenTelemetryIdsRef.current.add(tel.id);
      if (tel.category === "navigation") continue;

      recordAuditEvent({
        category: "System Alert",
        severity: tel.category === "exception" ? "Critical" : "Warning",
        actor: `system/telemetry (${tel.provider})`,
        sourceModule: "Global Telemetry & Error Boundary",
        action:
          tel.category === "exception"
            ? "Runtime Exception Captured"
            : "Performance Bottleneck Alert",
        resource: tel.metadata ?? "App Workspace",
        sourceIp: "client-edge",
        details: `${tel.message}${tel.durationMs ? ` (${tel.durationMs}ms)` : ""}`,
      });
    }
  }, [telemetryEvents, recordAuditEvent]);

  // Automatically aggregate PII/PHI interceptions from GlobalPiiShieldProvider
  useEffect(() => {
    for (const pii of piiEvents) {
      if (seenPiiIdsRef.current.has(pii.id)) continue;
      seenPiiIdsRef.current.add(pii.id);

      recordAuditEvent({
        category: "System Alert",
        severity: pii.action.includes("Blocked") ? "Critical" : "Warning",
        controlRef: "SOC2 CC6.7 · ISO A.18.1.4",
        actor: "system/pii-shield",
        sourceModule: "Global PII/PHI Shield",
        action: pii.action,
        resource: `${pii.streamSource} (${pii.modelTarget})`,
        sourceIp: "gateway-edge",
        details: `Detected [${pii.categories.join(", ")}]; ${pii.tokensMasked} sensitive tokens intercepted.`,
      });
    }
  }, [piiEvents, recordAuditEvent]);

  const value = useMemo(
    () => ({
      events,
      recordAuditEvent,
    }),
    [events, recordAuditEvent],
  );

  return <GlobalAuditLogContext.Provider value={value}>{children}</GlobalAuditLogContext.Provider>;
};

export function useGlobalAuditLog(): GlobalAuditLogContextValue {
  const ctx = useContext(GlobalAuditLogContext);
  if (!ctx) {
    throw new Error("useGlobalAuditLog must be used within GlobalAuditLogProvider");
  }
  return ctx;
}
