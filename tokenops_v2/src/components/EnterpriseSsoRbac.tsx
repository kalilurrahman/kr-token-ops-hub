import React, { useState } from "react";
import { Check, Shield, UserPlus, Users } from "lucide-react";
import { useGlobalAuditLog } from "./GlobalAuditLogProvider";

interface EnterpriseSsoRbacProps {
  companyName: string;
}

interface TeamMember {
  id: string;
  name: string;
  email: string;
  role: "Workspace Owner" | "AI Platform Engineer" | "Product Manager" | "Finance / FinOps";
  mfaEnabled: boolean;
  status: "Active" | "Pending SSO Invite";
}

export const EnterpriseSsoRbac: React.FC<EnterpriseSsoRbacProps> = ({ companyName }) => {
  const { recordAuditEvent } = useGlobalAuditLog();
  const [ssoProvider, setSsoProvider] = useState<
    "Okta SAML 2.0" | "Azure AD / Entra ID" | "Google Workspace SAML"
  >("Okta SAML 2.0");
  const [ssoEnforced, setSsoEnforced] = useState(true);
  const [jitProvisioning, setJitProvisioning] = useState(true);
  const [scimSync, setScimSync] = useState(true);

  const [members, setMembers] = useState<TeamMember[]>([
    {
      id: "m-1",
      name: "Kalilur Rahman",
      email: "rahman.kalilur@gmail.com",
      role: "Workspace Owner",
      mfaEnabled: true,
      status: "Active",
    },
    {
      id: "m-2",
      name: "Sarah Chen",
      email: "sarah.chen@company.com",
      role: "AI Platform Engineer",
      mfaEnabled: true,
      status: "Active",
    },
    {
      id: "m-3",
      name: "Marcus Patel",
      email: "m.patel@company.com",
      role: "Finance / FinOps",
      mfaEnabled: false,
      status: "Pending SSO Invite",
    },
  ]);

  const [newMemberEmail, setNewMemberEmail] = useState("");
  const [newMemberRole, setNewMemberRole] = useState<TeamMember["role"]>("Product Manager");
  const [notice, setNotice] = useState<string | null>(null);

  const handleInvite = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMemberEmail.trim()) return;

    const newRec: TeamMember = {
      id: `m-${Date.now()}`,
      name: newMemberEmail.split("@")[0],
      email: newMemberEmail.trim(),
      role: newMemberRole,
      mfaEnabled: true,
      status: "Pending SSO Invite",
    };

    setMembers((prev) => [...prev, newRec]);
    recordAuditEvent({
      category: "Access & Identity",
      severity: "Info",
      sourceModule: "Enterprise SSO & RBAC",
      action: "Provisioned RBAC Member via SCIM",
      resource: `${newRec.email} (${newRec.role})`,
      details: `Dispatched SSO invitation via ${ssoProvider} for ${companyName}.`,
    });
    setNewMemberEmail("");
    setNotice(`Successfully dispatched SCIM / SSO invitation to ${newRec.email}.`);
    setTimeout(() => setNotice(null), 3000);
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-5">
        <p className="text-xs font-medium text-slate-500">
          Enterprise Security <span aria-hidden="true">·</span> SAML/SSO, SCIM Provisioning &amp;
          Role-Based Access Control
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
          Enterprise SSO &amp; RBAC Governance ({companyName})
        </h1>
      </div>

      {notice && (
        <div className="rounded-lg border border-teal-200 bg-teal-50 px-4 py-3 text-xs font-medium text-teal-900">
          {notice}
        </div>
      )}

      {/* SSO Configuration Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-6">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <Shield className="h-4 w-4 text-teal-700" />
            <h2 className="text-base font-semibold text-slate-900">
              Identity Provider (IdP) &amp; SAML 2.0
            </h2>
          </div>

          <div className="mt-4 space-y-4">
            <div>
              <label htmlFor="idp-prov" className="block text-xs font-medium text-slate-700">
                Active SSO Provider
              </label>
              <select
                id="idp-prov"
                value={ssoProvider}
                onChange={(e) => {
                  const next = e.target.value as
                    "Okta SAML 2.0" | "Azure AD / Entra ID" | "Google Workspace SAML";
                  setSsoProvider(next);
                  recordAuditEvent({
                    category: "Access & Identity",
                    severity: "Warning",
                    sourceModule: "Enterprise SSO & RBAC",
                    action: "Changed SAML Identity Provider",
                    resource: next,
                    details: `Updated active IdP binding for ${companyName}.`,
                  });
                }}
                className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-teal-600 focus:outline-none"
              >
                <option value="Okta SAML 2.0">Okta SAML 2.0</option>
                <option value="Azure AD / Entra ID">Azure AD / Entra ID</option>
                <option value="Google Workspace SAML">Google Workspace SAML</option>
              </select>
            </div>

            <div className="space-y-2.5 pt-1 text-xs">
              <label className="flex items-center justify-between rounded-md border border-slate-100 bg-slate-50 p-2.5">
                <span className="font-medium text-slate-800">Enforce SSO for All Org Users</span>
                <input
                  type="checkbox"
                  checked={ssoEnforced}
                  onChange={(e) => {
                    setSsoEnforced(e.target.checked);
                    recordAuditEvent({
                      category: "Access & Identity",
                      severity: e.target.checked ? "Info" : "Critical",
                      sourceModule: "Enterprise SSO & RBAC",
                      action: e.target.checked ? "Enforced Mandatory SSO" : "Relaxed Mandatory SSO",
                      resource: ssoProvider,
                      details: `SSO enforcement policy updated for ${companyName}.`,
                    });
                  }}
                  className="accent-teal-700 h-4 w-4"
                />
              </label>
              <label className="flex items-center justify-between rounded-md border border-slate-100 bg-slate-50 p-2.5">
                <span className="font-medium text-slate-800">
                  Just-In-Time (JIT) User Provisioning
                </span>
                <input
                  type="checkbox"
                  checked={jitProvisioning}
                  onChange={(e) => {
                    setJitProvisioning(e.target.checked);
                    recordAuditEvent({
                      category: "Configuration Change",
                      severity: "Info",
                      sourceModule: "Enterprise SSO & RBAC",
                      action: e.target.checked
                        ? "Enabled JIT Provisioning"
                        : "Disabled JIT Provisioning",
                      resource: ssoProvider,
                      details: `Just-In-Time provisioning toggle updated.`,
                    });
                  }}
                  className="accent-teal-700 h-4 w-4"
                />
              </label>
              <label className="flex items-center justify-between rounded-md border border-slate-100 bg-slate-50 p-2.5">
                <span className="font-medium text-slate-800">SCIM 2.0 Directory Sync</span>
                <input
                  type="checkbox"
                  checked={scimSync}
                  onChange={(e) => {
                    setScimSync(e.target.checked);
                    recordAuditEvent({
                      category: "Configuration Change",
                      severity: "Info",
                      sourceModule: "Enterprise SSO & RBAC",
                      action: e.target.checked ? "Enabled SCIM 2.0 Sync" : "Paused SCIM 2.0 Sync",
                      resource: ssoProvider,
                      details: `SCIM directory synchronization state updated.`,
                    });
                  }}
                  className="accent-teal-700 h-4 w-4"
                />
              </label>
            </div>
          </div>
        </div>

        {/* Invite Member Form */}
        <div className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-6">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <UserPlus className="h-4 w-4 text-slate-700" />
            <h2 className="text-base font-semibold text-slate-900">
              Provision Team Member via SSO
            </h2>
          </div>
          <p className="mt-3 text-xs text-slate-500">
            Invite engineers or finance leads to {companyName} with granular role-based permissions.
          </p>

          <form onSubmit={handleInvite} className="mt-4 space-y-3">
            <div>
              <label htmlFor="invite-email" className="block text-xs font-medium text-slate-700">
                Corporate Email Address
              </label>
              <input
                id="invite-email"
                type="email"
                required
                placeholder="colleague@company.com"
                value={newMemberEmail}
                onChange={(e) => setNewMemberEmail(e.target.value)}
                className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="invite-role" className="block text-xs font-medium text-slate-700">
                Assigned Role (RBAC)
              </label>
              <select
                id="invite-role"
                value={newMemberRole}
                onChange={(e) => setNewMemberRole(e.target.value as any)}
                className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-teal-600 focus:outline-none"
              >
                <option value="AI Platform Engineer">AI Platform Engineer</option>
                <option value="Product Manager">Product Manager</option>
                <option value="Finance / FinOps">Finance / FinOps</option>
                <option value="Workspace Owner">Workspace Owner</option>
              </select>
            </div>

            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
            >
              <UserPlus className="h-3.5 w-3.5" />
              Send SSO Provisioning Invite
            </button>
          </form>
        </div>
      </div>

      {/* Team Roster & RBAC Table */}
      <div className="rounded-lg border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-slate-700" />
            <h2 className="text-base font-semibold text-slate-900">
              Org Member Roster &amp; RBAC Access Matrix
            </h2>
          </div>
          <span className="font-mono text-xs text-slate-500 tabular-nums">
            {members.length} members provisioned
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                <th className="px-5 py-2.5 font-medium">Name &amp; Email</th>
                <th className="px-4 py-2.5 font-medium">Role (RBAC)</th>
                <th className="px-3 py-2.5 font-medium">MFA Status</th>
                <th className="px-5 py-2.5 text-right font-medium">Directory Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {members.map((m) => (
                <tr key={m.id} className="hover:bg-slate-50">
                  <td className="px-5 py-3">
                    <div className="font-medium text-slate-900">{m.name}</div>
                    <div className="text-slate-500">{m.email}</div>
                  </td>
                  <td className="px-4 py-3 text-slate-700 font-medium">{m.role}</td>
                  <td className="px-3 py-3">
                    {m.mfaEnabled ? (
                      <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                        <Check className="h-3.5 w-3.5" /> Enforced (FIDO2)
                      </span>
                    ) : (
                      <span className="text-amber-700 font-medium">Pending Setup</span>
                    )}
                  </td>
                  <td className="px-5 py-3 text-right">
                    <span
                      className={`inline-block rounded px-2 py-0.5 text-[11px] font-medium ${
                        m.status === "Active"
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          : "bg-amber-50 text-amber-700 border border-amber-200"
                      }`}
                    >
                      {m.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
