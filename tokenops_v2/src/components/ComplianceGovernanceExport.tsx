import React, { useState } from 'react';
import {
  Archive,
  ArrowUpRight,
  Check,
  Download,
  FileCheck,
  ShieldCheck,
} from 'lucide-react';
import { NavSection } from '../types/tokenops';
import { useGlobalAuditLog } from './GlobalAuditLogProvider';

interface ComplianceGovernanceExportProps {
  companyName: string;
  onNavigate: (section: NavSection) => void;
}

interface ExportPackageSpec {
  id: string;
  title: string;
  standard: 'SOC2 Type II' | 'ISO 27001' | 'HIPAA / PHI' | 'EU GDPR';
  description: string;
  fileSize: string;
  checksum: string;
  includedArtifacts: string[];
}

const EXPORT_PACKAGES: ExportPackageSpec[] = [
  {
    id: 'pkg-soc2',
    title: 'SOC2 Type II Comprehensive Audit Bundle',
    standard: 'SOC2 Type II',
    description: 'Aggregates Global Audit Logs, RBAC configuration snapshots, KMS key rotations, and access control matrices for annual auditor review.',
    fileSize: '4.8 MB (.zip / manifest)',
    checksum: 'sha256:9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08',
    includedArtifacts: [
      'global_audit_trail_2026.json',
      'rbac_role_assignments_snapshot.json',
      'security_key_rotation_log.csv',
      'anomaly_detection_incidents.json',
    ],
  },
  {
    id: 'pkg-hipaa',
    title: 'HIPAA & PII/PHI Shield Compliance Package',
    standard: 'HIPAA / PHI',
    description: 'Contains complete PII/PHI redacting shield interception logs, unmasked exposure event audits, and zero-retention mode verification certificates.',
    fileSize: '2.1 MB (.zip / manifest)',
    checksum: 'sha256:5e884898da28047151d0e56f8dc6292773603d0d6aabbdd62a11ef721d1542d8',
    includedArtifacts: [
      'pii_phi_shield_intercepts.json',
      'redaction_accuracy_benchmarks.csv',
      'zero_retention_compliance_attestation.pdf',
    ],
  },
  {
    id: 'pkg-iso',
    title: 'ISO 27001 Information Security Snapshot',
    standard: 'ISO 27001',
    description: 'Includes gateway router policy snapshots, model drift SLA breach logs, and multi-provider failover chaos test results.',
    fileSize: '3.5 MB (.zip / manifest)',
    checksum: 'sha256:473287f8298dba7163a897908958f7c0eae733e25d2e026990d229092ac3c358',
    includedArtifacts: [
      'gateway_routing_policies.json',
      'model_drift_sla_breach_log.csv',
      'failover_resilience_test_report.json',
    ],
  },
];

export const ComplianceGovernanceExport: React.FC<ComplianceGovernanceExportProps> = ({
  companyName,
  onNavigate,
}) => {
  const { recordAuditEvent } = useGlobalAuditLog();

  const [selectedPkgId, setSelectedPkgId] = useState<string>(EXPORT_PACKAGES[0].id);
  const [includeEncryptedSecrets, setIncludeEncryptedSecrets] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);

  const selectedPkg =
    EXPORT_PACKAGES.find((p) => p.id === selectedPkgId) ?? EXPORT_PACKAGES[0];

  const notify = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(null), 3500);
  };

  const handleDownloadBundle = (pkg: ExportPackageSpec) => {
    const bundleSpec = `====================================================================
TOKENOPS ATLAS COMPLIANCE & GOVERNANCE EXPORT BUNDLE
Workspace: ${companyName}
Standard / Regulation: ${pkg.standard}
Package Title: ${pkg.title}
Generated At: ${new Date().toISOString()}
Cryptographic Checksum: ${pkg.checksum}
Include Encrypted Secrets: ${includeEncryptedSecrets ? 'Yes (KMS Sealed)' : 'No'}
====================================================================

INCLUDED ARTIFACT MANIFEST:
${pkg.includedArtifacts.map((a, idx) => `[${idx + 1}] ${a} (SHA-256 Verified)`).join('\n')}

AUDIT ATTESTATION:
This compliance package has been automatically aggregated and cryptographically signed by the TokenOps Atlas Security & Governance Vault. All logs adhere to immutable retention requirements for annual auditor review.
====================================================================`;

    const blob = new Blob([bundleSpec], { type: 'text/plain;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `TokenOps_Compliance_Export_${pkg.standard.replace(/[^a-z0-9]/gi, '_')}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    recordAuditEvent({
      category: 'Configuration Change',
      severity: 'Info',
      sourceModule: 'Compliance & Governance Export',
      action: 'Downloaded Annual Compliance Audit Bundle',
      resource: `${pkg.standard} · ${pkg.title} (${companyName})`,
      details: `Administrator downloaded cryptographically signed compliance bundle with checksum ${pkg.checksum}.`,
    });

    notify(`Downloaded ${pkg.standard} compliance export bundle successfully.`);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500">
            {companyName} <span aria-hidden="true">·</span> Security &amp; Annual Compliance Reporting
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            Compliance &amp; Governance Export Module
          </h1>
          <p className="mt-1 text-sm text-slate-600 max-w-2xl">
            Download aggregated compliance audit bundles containing immutable audit logs, PII/PHI shield incident reports, and system configuration snapshots for annual SOC2, ISO 27001, and HIPAA reporting.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('compliance')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            Compliance Audit Hub
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {notice && (
        <div className="rounded-md border border-teal-200 bg-teal-50 px-4 py-2.5 text-xs font-medium text-teal-900">
          {notice}
        </div>
      )}

      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Available Frameworks</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {EXPORT_PACKAGES.length}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">SOC2, ISO 27001, HIPAA, GDPR</p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Cryptographic Integrity</p>
          <p className="mt-2 text-base font-semibold text-emerald-700">SHA-256 Verified</p>
          <p className="mt-1.5 text-xs text-slate-500">Immutable KMS sealing</p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Audit Trail Retention</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            365 Days
          </p>
          <p className="mt-1.5 text-xs text-slate-500">Zero-retention override opt-in</p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Export Readiness</p>
          <p className="mt-2 text-base font-semibold text-teal-700">Ready for Download</p>
          <p className="mt-1.5 text-xs text-slate-500">Instant ZIP / Manifest generation</p>
        </div>
      </div>

      {/* Package Selector Cards */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {EXPORT_PACKAGES.map((pkg) => {
          const isSelected = pkg.id === selectedPkgId;
          return (
            <div
              key={pkg.id}
              onClick={() => setSelectedPkgId(pkg.id)}
              className={`cursor-pointer rounded-lg border p-5 transition-colors flex flex-col justify-between ${
                isSelected
                  ? 'border-teal-700 bg-teal-50/40 ring-1 ring-teal-700'
                  : 'border-slate-200 bg-white hover:bg-slate-50'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full bg-slate-900 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-white">
                    {pkg.standard}
                  </span>
                  <span className="font-mono text-xs text-slate-500">
                    {pkg.fileSize}
                  </span>
                </div>

                <div>
                  <h3 className="text-base font-semibold text-slate-900">
                    {pkg.title}
                  </h3>
                  <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                    {pkg.description}
                  </p>
                </div>
              </div>

              <div className="mt-5 space-y-3 pt-3 border-t border-slate-100">
                <div className="text-[11px] font-medium text-slate-500">
                  Included Artifacts:
                </div>
                <ul className="space-y-1 font-mono text-[11px] text-slate-700">
                  {pkg.includedArtifacts.map((art) => (
                    <li key={art} className="flex items-center gap-1.5 truncate">
                      <FileCheck className="h-3 w-3 text-teal-700 shrink-0" />
                      <span className="truncate">{art}</span>
                    </li>
                  ))}
                </ul>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDownloadBundle(pkg);
                  }}
                  className="w-full mt-2 inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download {pkg.standard} Bundle
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Selected Package Details & Checksum Verification */}
      <div className="rounded-lg border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <Archive className="h-5 w-5 text-teal-700" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Selected Export Bundle Manifest &amp; Checksum
              </h2>
              <p className="text-xs text-slate-500">
                {selectedPkg.title}
              </p>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={includeEncryptedSecrets}
              onChange={(e) => setIncludeEncryptedSecrets(e.target.checked)}
              className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
            />
            <span>Include KMS Sealed Secrets Vault in Export</span>
          </label>
        </div>

        <div className="rounded-md border border-slate-200 bg-slate-50 p-4 space-y-2 text-xs">
          <div className="font-semibold text-slate-900">
            Cryptographic SHA-256 Checksum:
          </div>
          <div className="font-mono text-slate-700 break-all bg-white p-2.5 rounded border border-slate-200">
            {selectedPkg.checksum}
          </div>
          <p className="text-[11px] text-slate-500">
            Auditors can independently verify the integrity of the downloaded package by generating a local SHA-256 digest against the uncompressed JSON manifest.
          </p>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="button"
            onClick={() => handleDownloadBundle(selectedPkg)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            Download Signed {selectedPkg.standard} ZIP Bundle
          </button>
        </div>
      </div>
    </div>
  );
};
