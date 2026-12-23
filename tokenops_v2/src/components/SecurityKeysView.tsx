import React, { useState } from "react";
import { Check, Copy, Key, RefreshCw, Trash2 } from "lucide-react";
import { useGlobalAuditLog } from "./GlobalAuditLogProvider";

interface SecurityKeyRecord {
  id: string;
  keyName: string;
  keyMasked: string;
  createdAt: string;
  lastUsed: string;
  status: "Active" | "Revoked";
}

interface SecurityKeysViewProps {
  companyName: string;
}

export const SecurityKeysView: React.FC<SecurityKeysViewProps> = ({ companyName }) => {
  const { recordAuditEvent } = useGlobalAuditLog();
  const [keys, setKeys] = useState<SecurityKeyRecord[]>([
    {
      id: "key-1",
      keyName: "Production Gateway Key (Vercel API)",
      keyMasked: "tok_live_9f82...a104",
      createdAt: "2026-10-14",
      lastUsed: "2 mins ago",
      status: "Active",
    },
    {
      id: "key-2",
      keyName: "Staging Evaluation Pipeline",
      keyMasked: "tok_live_3b11...e882",
      createdAt: "2026-11-02",
      lastUsed: "4 hours ago",
      status: "Active",
    },
    {
      id: "key-3",
      keyName: "Legacy Python Script (Deprecated)",
      keyMasked: "tok_live_104a...c991",
      createdAt: "2026-08-19",
      lastUsed: "42 days ago",
      status: "Revoked",
    },
  ]);

  const [newKeyName, setNewKeyName] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [auditEvents, setAuditEvents] = useState([
    {
      id: "aud-1",
      time: "Today 20:14 UTC",
      event: "Key created: Production Gateway Key",
      ip: "192.168.1.42",
    },
    {
      id: "aud-2",
      time: "Today 18:22 UTC",
      event: "Key rotated: Staging Evaluation Pipeline",
      ip: "10.0.4.12",
    },
    {
      id: "aud-3",
      time: "Yesterday 09:11 UTC",
      event: "Key revoked: Legacy Python Script",
      ip: "192.168.1.18",
    },
  ]);

  const handleGenerateKey = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newKeyName.trim()) return;

    const randomSuffix = Math.random().toString(36).substring(2, 6);
    const newRecord: SecurityKeyRecord = {
      id: `key-${Date.now()}`,
      keyName: newKeyName.trim(),
      keyMasked: `tok_live_${randomSuffix}...${Math.random().toString(36).substring(2, 6)}`,
      createdAt: "Just now",
      lastUsed: "Never",
      status: "Active",
    };

    setKeys((prev) => [newRecord, ...prev]);
    setAuditEvents((prev) => [
      {
        id: `aud-${Date.now()}`,
        time: "Just now",
        event: `Key generated: ${newKeyName.trim()}`,
        ip: "127.0.0.1",
      },
      ...prev,
    ]);
    recordAuditEvent({
      category: "API Key Usage",
      severity: "Info",
      sourceModule: "Security Keys",
      action: "Generated Virtual API Key",
      resource: `${newRecord.keyName} (${newRecord.keyMasked})`,
      sourceIp: "192.168.1.42",
      details: `Issued KMS-encrypted TokenOps Gateway virtual key for ${companyName}.`,
    });
    setNewKeyName("");
  };

  const handleRotate = (id: string) => {
    const target = keys.find((k) => k.id === id);
    const newMask = `tok_live_${Math.random().toString(36).substring(2, 6)}...${Math.random().toString(36).substring(2, 6)}`;
    setKeys((prev) =>
      prev.map((k) =>
        k.id === id
          ? {
              ...k,
              keyMasked: newMask,
              lastUsed: "Just now",
            }
          : k,
      ),
    );
    setAuditEvents((prev) => [
      {
        id: `aud-${Date.now()}`,
        time: "Just now",
        event: `Key rotated for ID ${id}`,
        ip: "127.0.0.1",
      },
      ...prev,
    ]);
    recordAuditEvent({
      category: "API Key Usage",
      severity: "Warning",
      sourceModule: "Security Keys",
      action: "Rotated Virtual API Key",
      resource: target ? `${target.keyName} (${newMask})` : id,
      sourceIp: "192.168.1.42",
      details: `Rotated gateway virtual key secret; previous secret invalidated immediately.`,
    });
  };

  const handleRevoke = (id: string) => {
    const target = keys.find((k) => k.id === id);
    setKeys((prev) => prev.map((k) => (k.id === id ? { ...k, status: "Revoked" } : k)));
    setAuditEvents((prev) => [
      {
        id: `aud-${Date.now()}`,
        time: "Just now",
        event: `Key revoked for ID ${id}`,
        ip: "127.0.0.1",
      },
      ...prev,
    ]);
    recordAuditEvent({
      category: "API Key Usage",
      severity: "Critical",
      sourceModule: "Security Keys",
      action: "Revoked Virtual API Key",
      resource: target ? `${target.keyName} (${target.keyMasked})` : id,
      sourceIp: "192.168.1.42",
      details: `Permanent key revocation enforced across all gateway edge nodes.`,
    });
  };

  const handleCopyKey = (id: string, masked: string) => {
    navigator.clipboard?.writeText(masked);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Security &amp; GTM <span aria-hidden="true">·</span> KMS Encrypted TokenOps Gateway
            Virtual Keys
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            Security Keys &amp; Gateway Access Management
          </h1>
        </div>
      </div>

      {/* Generate Key Form + Active Keys Table */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-5">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <Key className="h-4 w-4 text-teal-700" />
            <h2 className="text-base font-semibold text-slate-900">Generate New Gateway Key</h2>
          </div>
          <p className="mt-3 text-xs text-slate-500">
            Virtual keys (`tok_live_...`) authenticate requests passing through your
            OpenAI-compatible TokenOps Gateway proxy for {companyName}.
          </p>

          <form onSubmit={handleGenerateKey} className="mt-4 space-y-3">
            <div>
              <label htmlFor="key-name" className="block text-xs font-medium text-slate-700">
                Key Identifier / Service Name
              </label>
              <input
                id="key-name"
                type="text"
                placeholder="e.g. Mobile App Backend Service"
                value={newKeyName}
                onChange={(e) => setNewKeyName(e.target.value)}
                className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
            >
              <Key className="h-3.5 w-3.5" />
              Generate Virtual API Key
            </button>
          </form>
        </div>

        {/* Keys Table */}
        <div className="rounded-lg border border-slate-200 bg-white lg:col-span-7">
          <div className="border-b border-slate-200 px-5 py-4">
            <h2 className="text-base font-semibold text-slate-900">Active Virtual Keys</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                  <th className="px-5 py-2.5 font-medium">Identifier</th>
                  <th className="px-4 py-2.5 font-medium">Key Secret</th>
                  <th className="px-3 py-2.5 font-medium">Status</th>
                  <th className="px-5 py-2.5 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {keys.map((k) => {
                  const isCopied = copiedId === k.id;
                  return (
                    <tr key={k.id} className="hover:bg-slate-50">
                      <td className="px-5 py-3 font-medium text-slate-900">
                        {k.keyName}
                        <div className="text-[11px] text-slate-400">Created: {k.createdAt}</div>
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-700 tabular-nums">
                        {k.keyMasked}
                      </td>
                      <td className="px-3 py-3">
                        <span
                          className={`inline-block rounded px-2 py-0.5 text-[11px] font-medium ${
                            k.status === "Active"
                              ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                              : "bg-slate-100 text-slate-500"
                          }`}
                        >
                          {k.status}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => handleCopyKey(k.id, k.keyMasked)}
                            className="rounded p-1 text-slate-600 hover:bg-slate-100"
                            title="Copy masked key"
                          >
                            {isCopied ? (
                              <Check className="h-3.5 w-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                          {k.status === "Active" && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleRotate(k.id)}
                                className="rounded p-1 text-slate-600 hover:bg-slate-100"
                                title="Rotate key"
                              >
                                <RefreshCw className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRevoke(k.id)}
                                className="rounded p-1 text-red-600 hover:bg-red-50"
                                title="Revoke key"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Security & Key Usage Audit Log */}
      <div className="rounded-lg border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">
            Security &amp; Key Usage Audit Log
          </h2>
        </div>
        <div className="divide-y divide-slate-100 p-5">
          {auditEvents.map((ev) => (
            <div
              key={ev.id}
              className="flex items-center justify-between py-2.5 text-xs first:pt-0 last:pb-0"
            >
              <div className="flex items-center gap-3">
                <span className="font-mono text-slate-400 tabular-nums">{ev.time}</span>
                <span className="font-medium text-slate-900">{ev.event}</span>
              </div>
              <span className="font-mono text-slate-500 tabular-nums">IP: {ev.ip}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
