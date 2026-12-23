import React, { useMemo, useState } from "react";
import { Check, Copy, Lock, Shield } from "lucide-react";
import { ECOSYSTEM_PLAYBOOKS, SAMPLE_PII_PAYLOADS } from "../data/mockData";
import { EcosystemPlaybook, FeaturePolicy, NavSection } from "../types/tokenops";
import { computeFeatureCost, formatCurrency } from "../utils/costCalculator";

interface TrustDeploymentHubProps {
  companyName: string;
  features: FeaturePolicy[];
  blockedLoopTotalUsd: number;
  onDeployPlaybook: (playbook: EcosystemPlaybook) => void;
  onNavigate: (section: NavSection) => void;
}

export const TrustDeploymentHub: React.FC<TrustDeploymentHubProps> = ({
  companyName,
  features,
  blockedLoopTotalUsd,
  onDeployPlaybook,
  onNavigate,
}) => {
  // PII Redaction Controls
  const [rawPayload, setRawPayload] = useState(SAMPLE_PII_PAYLOADS[0].text);
  const [redactEmails, setRedactEmails] = useState(true);
  const [redactSsnTax, setRedactSsnTax] = useState(true);
  const [redactCards, setRedactCards] = useState(true);
  const [redactApiKeys, setRedactApiKeys] = useState(true);
  const [zeroRetentionMode, setZeroRetentionMode] = useState(true);

  const [deployedPlaybookIds, setDeployedPlaybookIds] = useState<string[]>([]);
  const [copiedDocker, setCopiedDocker] = useState(false);
  const [copiedReport, setCopiedReport] = useState(false);

  const redactionResult = useMemo(() => {
    let text = rawPayload;
    let count = 0;

    const replaceAndCount = (pattern: RegExp, token: string) => {
      const matches = text.match(pattern);
      if (matches) count += matches.length;
      text = text.replace(pattern, token);
    };

    if (redactApiKeys) {
      replaceAndCount(/sk-[a-zA-Z0-9_-]{10,}/g, "[REDACTED_API_KEY]");
    }
    if (redactCards) {
      replaceAndCount(/\b\d{4}[-\s]?\d{4}[-\s]?\d{4}[-\s]?\d{4}\b/g, "[REDACTED_CARD]");
    }
    if (redactSsnTax) {
      replaceAndCount(/\b\d{3}-\d{2}-\d{4}\b/g, "[REDACTED_SSN]");
      replaceAndCount(/\b\d{2}-\d{7}\b/g, "[REDACTED_TAX_ID]");
    }
    if (redactEmails) {
      replaceAndCount(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, "[REDACTED_EMAIL]");
    }

    return { scrubbedText: text, redactedCount: count };
  }, [rawPayload, redactEmails, redactSsnTax, redactCards, redactApiKeys]);

  const dockerSnippet = `services:
  tokenops-gateway:
    image: ghcr.io/tokenops-atlas/edge-gateway:latest
    ports:
      - "8080:8080"
    environment:
      TOKENOPS_CONTROL_PLANE: "https://tokenops.kalilurrahman.com"
      TOKENOPS_ZERO_RETENTION: "${zeroRetentionMode}"
      TOKENOPS_PII_REDACTION: "${redactEmails || redactCards || redactApiKeys}"
      REDIS_URL: "redis://redis:6379"`;

  const executiveDigest = useMemo(() => {
    const totals = features.reduce(
      (acc, f) => {
        const c = computeFeatureCost(f);
        acc.baseline += c.baselineUsd;
        acc.optimized += c.optimizedUsd;
        acc.savings += c.totalSavingsUsd;
        return acc;
      },
      { baseline: 0, optimized: 0, savings: 0 },
    );
    const totalImpact = totals.savings + blockedLoopTotalUsd;
    const roiMultiple = totalImpact / 299;

    return {
      ...totals,
      totalImpact,
      roiMultiple,
      digestText: `Monthly TokenOps ROI Digest — ${companyName}
• Unoptimized Baseline Spend: ${formatCurrency(totals.baseline)}
• Net Optimized Spend: ${formatCurrency(totals.optimized)}
• Routing & Cache Savings: ${formatCurrency(totals.savings)}
• Blocked Runaway Loop Waste: ${formatCurrency(blockedLoopTotalUsd)}
• Total Value Delivered: ${formatCurrency(totalImpact)} (${roiMultiple.toFixed(1)}x ROI on Growth $299/mo)`,
    };
  }, [companyName, features, blockedLoopTotalUsd]);

  const handleDeployPlaybook = (pb: EcosystemPlaybook) => {
    onDeployPlaybook(pb);
    setDeployedPlaybookIds((prev) => (prev.includes(pb.id) ? prev : [...prev, pb.id]));
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-5">
        <p className="text-xs font-medium text-slate-500">
          Enterprise-Lite Governance &amp; Cross-Sell <span aria-hidden="true">·</span> PII Proxy,
          BYO-VPC &amp; Ecosystem Playbooks
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
          Trust Proxy, Self-Hosting &amp; Ecosystem Playbooks
        </h1>
      </div>

      {/* Live PII Redaction Tester + Self-Hosted Gateway */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-teal-700" />
              <h2 className="text-base font-semibold text-slate-900">
                Edge PII &amp; Secret Redaction Middleware
              </h2>
            </div>
            <span className="font-mono text-xs font-medium text-teal-700 tabular-nums">
              {redactionResult.redactedCount} entities scrubbed
            </span>
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            {SAMPLE_PII_PAYLOADS.map((sample) => (
              <button
                key={sample.label}
                type="button"
                onClick={() => setRawPayload(sample.text)}
                className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0"
              >
                {sample.label}
              </button>
            ))}
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            {[
              { label: "Emails", active: redactEmails, toggle: () => setRedactEmails((v) => !v) },
              {
                label: "SSN / Tax ID",
                active: redactSsnTax,
                toggle: () => setRedactSsnTax((v) => !v),
              },
              {
                label: "Payment Cards",
                active: redactCards,
                toggle: () => setRedactCards((v) => !v),
              },
              {
                label: "API Keys",
                active: redactApiKeys,
                toggle: () => setRedactApiKeys((v) => !v),
              },
            ].map((rule) => (
              <button
                key={rule.label}
                type="button"
                onClick={rule.toggle}
                className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 ${
                  rule.active
                    ? "bg-slate-900 text-white"
                    : "border border-slate-200 bg-white text-slate-600"
                }`}
              >
                {rule.label}: {rule.active ? "Scrubbed" : "Off"}
              </button>
            ))}
          </div>

          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="raw-pii" className="text-xs font-medium text-slate-500">
                Inbound Application Payload
              </label>
              <textarea
                id="raw-pii"
                rows={4}
                value={rawPayload}
                onChange={(e) => setRawPayload(e.target.value)}
                className="mt-1.5 w-full rounded-md border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-800 focus:border-teal-600 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <p className="text-xs font-medium text-teal-700">
                Sanitized Upstream Provider Payload
              </p>
              <div className="mt-1.5 min-h-[106px] rounded-md border border-teal-200 bg-teal-50/30 p-3 font-mono text-xs leading-relaxed text-slate-900">
                {redactionResult.scrubbedText}
              </div>
            </div>
          </div>
        </div>

        {/* Self-Hosted Docker Gateway + Zero Retention */}
        <div className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-5">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Lock className="h-4 w-4 text-slate-700" />
              <h2 className="text-base font-semibold text-slate-900">BYO-VPC Docker Gateway</h2>
            </div>
            <button
              type="button"
              onClick={() => setZeroRetentionMode((v) => !v)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 ${
                zeroRetentionMode
                  ? "bg-teal-700 text-white"
                  : "border border-slate-200 bg-white text-slate-600"
              }`}
            >
              Zero-Retention: {zeroRetentionMode ? "On" : "Off"}
            </button>
          </div>

          <p className="mt-3 text-xs text-slate-500">
            Run the stateless proxy inside your own AWS/GCP VPC while streaming only anonymized
            token &amp; cost telemetry to TokenOps Atlas.
          </p>

          <pre className="mt-3 overflow-x-auto rounded-md border border-slate-200 bg-slate-950 p-3.5 font-mono text-xs leading-relaxed text-slate-100">
            <code>{dockerSnippet}</code>
          </pre>

          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(dockerSnippet);
              setCopiedDocker(true);
              setTimeout(() => setCopiedDocker(false), 1800);
            }}
            className="mt-3 inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            {copiedDocker ? (
              <Check className="h-3.5 w-3.5 text-emerald-600" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            {copiedDocker ? "Copied Docker Compose" : "Copy docker-compose.yml"}
          </button>
        </div>
      </div>

      {/* Ecosystem Cross-Sell Playbooks + Monthly Executive ROI Digest */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-7">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Portfolio Ecosystem Policy Playbooks
              </h2>
              <p className="text-xs text-slate-500">
                1-click optimization kits bridging FINPROMPT, Claudiator, and Agent Weaver into
                TokenOps Atlas
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("router")}
              className="text-xs font-medium text-teal-700 hover:underline whitespace-nowrap shrink-0"
            >
              Open Router Matrix
            </button>
          </div>

          <div className="mt-4 divide-y divide-slate-100">
            {ECOSYSTEM_PLAYBOOKS.map((pb) => {
              const isDeployed = deployedPlaybookIds.includes(pb.id);
              return (
                <div
                  key={pb.id}
                  className="flex flex-col gap-3 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <p className="text-xs font-medium text-slate-500">
                      {pb.sourceProduct} <span aria-hidden="true">·</span> {pb.targetWorkflow}{" "}
                      <span aria-hidden="true">·</span>{" "}
                      <span className="text-teal-700">{pb.estimatedSavingsPct}</span>
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-slate-900">{pb.title}</p>
                    <p className="mt-0.5 text-xs text-slate-600">{pb.summary}</p>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleDeployPlaybook(pb)}
                    className={`rounded-lg px-3.5 py-2 text-xs font-medium whitespace-nowrap shrink-0 ${
                      isDeployed
                        ? "bg-emerald-700 text-white"
                        : "bg-slate-900 text-white hover:bg-slate-800"
                    }`}
                  >
                    {isDeployed ? "Deployed to Router" : "Deploy Playbook"}
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Automated Monthly Executive ROI Digest */}
        <div className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-5">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="text-base font-semibold text-slate-900">
              Automated Executive ROI Report
            </h2>
            <p className="text-xs text-slate-500">
              Monthly proof-of-value digest sent to CFO / VP Engineering to drive expansion
            </p>
          </div>

          <pre className="mt-3 rounded-md border border-slate-200 bg-slate-50 p-4 font-mono text-xs leading-relaxed text-slate-800 whitespace-pre-wrap">
            {executiveDigest.digestText}
          </pre>

          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(executiveDigest.digestText);
              setCopiedReport(true);
              setTimeout(() => setCopiedReport(false), 1800);
            }}
            className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800 whitespace-nowrap shrink-0"
          >
            {copiedReport ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copiedReport ? "Copied Executive Digest" : "Copy Slack / Board Digest"}
          </button>
        </div>
      </div>
    </div>
  );
};
