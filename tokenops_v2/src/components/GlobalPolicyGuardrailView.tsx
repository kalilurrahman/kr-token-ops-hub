import React, { useState } from "react";
import { AlertTriangle, CheckCircle2, Plus, Shield, ShieldAlert, Trash2 } from "lucide-react";
import { FeaturePolicy, NavSection } from "../types/tokenops";
import { useGlobalAuditLog } from "./GlobalAuditLogProvider";

interface GlobalPolicyGuardrailViewProps {
  companyName: string;
  features: FeaturePolicy[];
  onNavigate?: (section: NavSection) => void;
}

interface OrgPolicyRule {
  id: string;
  ruleName: string;
  category: "Temperature Ceiling" | "Endpoint Denylist" | "PII Mandate" | "Max Output Cap";
  parameterValue: string;
  enforcement: "Strict Block" | "Auto-Override" | "Warning Log";
  environments: ("production" | "staging")[];
  enabled: boolean;
}

const INITIAL_ORG_RULES: OrgPolicyRule[] = [
  {
    id: "rule-1",
    ruleName: "Max Production Temperature Ceiling",
    category: "Temperature Ceiling",
    parameterValue: "Temperature <= 0.45",
    enforcement: "Auto-Override",
    environments: ["production"],
    enabled: true,
  },
  {
    id: "rule-2",
    ruleName: "Forbidden Legacy Endpoints",
    category: "Endpoint Denylist",
    parameterValue: "Deny gpt-3.5-turbo-instruct, claude-1",
    enforcement: "Strict Block",
    environments: ["production", "staging"],
    enabled: true,
  },
  {
    id: "rule-3",
    ruleName: "Mandatory Global PII Masking",
    category: "PII Mandate",
    parameterValue: "Redact SSN, Credit Cards, HIPAA PHI",
    enforcement: "Strict Block",
    environments: ["production"],
    enabled: true,
  },
  {
    id: "rule-4",
    ruleName: "Max Output Token Safeguard",
    category: "Max Output Cap",
    parameterValue: "Max 4,096 tokens per completion",
    enforcement: "Auto-Override",
    environments: ["production"],
    enabled: true,
  },
];

export const GlobalPolicyGuardrailView: React.FC<GlobalPolicyGuardrailViewProps> = ({
  companyName,
  features,
  onNavigate,
}) => {
  const { recordAuditEvent } = useGlobalAuditLog();
  const [rules, setRules] = useState<OrgPolicyRule[]>(INITIAL_ORG_RULES);

  const [ruleName, setRuleName] = useState("");
  const [category, setCategory] = useState<OrgPolicyRule["category"]>("Temperature Ceiling");
  const [paramValue, setParamValue] = useState("Temperature <= 0.50");
  const [enforcement, setEnforcement] = useState<OrgPolicyRule["enforcement"]>("Auto-Override");
  const [successNotice, setSuccessNotice] = useState<string | null>(null);

  const notify = (msg: string) => {
    setSuccessNotice(msg);
    window.setTimeout(() => setSuccessNotice(null), 3500);
  };

  const handleToggleRule = (id: string) => {
    const target = rules.find((r) => r.id === id);
    setRules((prev) => prev.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r)));
    if (target) {
      recordAuditEvent({
        category: "Configuration Change",
        severity: "Info",
        sourceModule: "Global Policy Guardrails",
        action: target.enabled ? "Disabled Org Safety Rule" : "Enabled Org Safety Rule",
        resource: target.ruleName,
        details: `Organization-wide override policy toggled (${target.enforcement}).`,
      });
      notify(`Toggled guardrail rule "${target.ruleName}".`);
    }
  };

  const handleDeleteRule = (id: string) => {
    const target = rules.find((r) => r.id === id);
    setRules((prev) => prev.filter((r) => r.id !== id));
    if (target) {
      recordAuditEvent({
        category: "Configuration Change",
        severity: "Warning",
        sourceModule: "Global Policy Guardrails",
        action: "Deleted Org Safety Rule",
        resource: target.ruleName,
        details: `Removed organization-wide safety override.`,
      });
      notify(`Deleted guardrail rule "${target.ruleName}".`);
    }
  };

  const handleAddRule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ruleName.trim()) return;
    const newRule: OrgPolicyRule = {
      id: `rule-${Date.now()}`,
      ruleName: ruleName.trim(),
      category,
      parameterValue: paramValue.trim() || "Custom override parameter",
      enforcement,
      environments: ["production"],
      enabled: true,
    };
    setRules((prev) => [newRule, ...prev]);
    recordAuditEvent({
      category: "Configuration Change",
      severity: "Info",
      sourceModule: "Global Policy Guardrails",
      action: "Created Org Safety Rule",
      resource: newRule.ruleName,
      details: `Enforced organization-wide override rule (${newRule.enforcement}) across production features.`,
    });
    setRuleName("");
    notify(`Created global safety guardrail "${newRule.ruleName}".`);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500">
            {companyName} <span aria-hidden="true">·</span> Governance &amp; Security Overrides
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            Global Policy Guardrails
          </h1>
          <p className="mt-1 text-sm text-slate-600 max-w-2xl">
            Define organization-wide safety rules (maximum temperature limits, endpoint denylists,
            mandatory PII redaction) that automatically override individual feature policies in
            production.
          </p>
        </div>

        {onNavigate && (
          <button
            type="button"
            onClick={() => onNavigate("piishield")}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Shield className="h-3.5 w-3.5" />
            View PII/PHI Shield
          </button>
        )}
      </div>

      {successNotice && (
        <div className="rounded-md border border-teal-200 bg-teal-50 px-4 py-2.5 text-xs font-medium text-teal-900">
          {successNotice}
        </div>
      )}

      {/* KPI Summary */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Active Global Guardrails</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900">
            {rules.filter((r) => r.enabled).length}{" "}
            <span className="text-xs font-normal text-slate-500">enforced</span>
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            Overriding {features.length} feature policies
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Production Enforcement Mode</p>
          <p className="mt-2 font-mono text-xl font-semibold text-teal-700">
            Strict Override Active
          </p>
          <p className="mt-1.5 text-xs text-slate-500">Zero policy drift tolerated</p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Blocked Policy Violations (24h)</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">14</p>
          <p className="mt-1.5 text-xs text-emerald-700">All safely mitigated</p>
        </div>
      </div>

      {/* Main Content Split: Rules Table + Add Rule Form */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Rules Table */}
        <div className="rounded-lg border border-slate-200 bg-white lg:col-span-7">
          <div className="border-b border-slate-200 px-5 py-4">
            <h2 className="text-base font-semibold text-slate-900">
              Organization-Wide Safety Overrides
            </h2>
            <p className="text-xs text-slate-500">
              Active rules enforced across all production endpoints
            </p>
          </div>
          <div className="divide-y divide-slate-100">
            {rules.map((rule) => (
              <div
                key={rule.id}
                className="p-4 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-900 text-xs">{rule.ruleName}</span>
                    <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[10px] text-slate-600">
                      {rule.category}
                    </span>
                  </div>
                  <div className="font-mono text-[11px] text-slate-600">
                    {rule.parameterValue} ·{" "}
                    <span className="font-semibold text-teal-700">{rule.enforcement}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleToggleRule(rule.id)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                      rule.enabled
                        ? "bg-teal-700 text-white"
                        : "border border-slate-200 bg-white text-slate-600"
                    }`}
                  >
                    {rule.enabled ? "Enforcing" : "Muted"}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteRule(rule.id)}
                    className="p-1 text-slate-400 hover:text-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Add Guardrail Form */}
        <div className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-5 flex flex-col">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
            Define Global Policy Rule
          </h3>
          <form
            onSubmit={handleAddRule}
            className="mt-3 space-y-3 flex-1 flex flex-col justify-between"
          >
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-600">Rule Name</label>
                <input
                  type="text"
                  placeholder="e.g. Maximum Allowed Temperature"
                  value={ruleName}
                  onChange={(e) => setRuleName(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as OrgPolicyRule["category"])}
                  className="mt-1 w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
                >
                  <option value="Temperature Ceiling">Temperature Ceiling</option>
                  <option value="Endpoint Denylist">Endpoint Denylist</option>
                  <option value="PII Mandate">PII Mandate</option>
                  <option value="Max Output Cap">Max Output Cap</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600">
                  Parameter / Condition
                </label>
                <input
                  type="text"
                  value={paramValue}
                  onChange={(e) => setParamValue(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-mono text-slate-900 focus:border-teal-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600">
                  Enforcement Action
                </label>
                <select
                  value={enforcement}
                  onChange={(e) => setEnforcement(e.target.value as OrgPolicyRule["enforcement"])}
                  className="mt-1 w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
                >
                  <option value="Strict Block">Strict Block (Reject Request)</option>
                  <option value="Auto-Override">Auto-Override (Normalize &amp; Pass)</option>
                  <option value="Warning Log">Warning Log Only</option>
                </select>
              </div>
            </div>

            <button
              type="submit"
              className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
            >
              <Plus className="h-3.5 w-3.5" />
              Enforce Global Guardrail
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
