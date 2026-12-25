import React, { useMemo, useState } from "react";
import {
  ArrowUpRight,
  Check,
  CheckSquare,
  Copy,
  Download,
  ShieldCheck,
  Square,
} from "lucide-react";
import { PROMPT_RECORDS } from "../data/mockData";
import { NavSection } from "../types/tokenops";
import { formatCurrency } from "../utils/costCalculator";
import { useGlobalPiiShield } from "./GlobalPiiShieldProvider";

interface ModelFineTuningPipelineProps {
  companyName: string;
  onNavigate: (section: NavSection) => void;
}

type ExportFormat = "openai-jsonl" | "vertex-jsonl" | "anthropic-jsonl" | "alpaca-json";
type TargetStudentModel = "gpt-4o-mini-sft" | "gemini-2.5-flash-sft" | "llama-3.3-70b-lora";

interface CuratedTrainingPair {
  id: string;
  promptRecordId: string;
  promptName: string;
  registryVersion: string;
  teacherModel: string;
  qualityScore: number;
  schemaValid: boolean;
  tokenCount: number;
  systemPrompt: string;
  userPrompt: string;
  assistantResponse: string;
  containsRawPii?: boolean;
}

const CURATED_PAIRS: CuratedTrainingPair[] = [
  {
    id: "pair-01",
    promptRecordId: "prompt-triage",
    promptName: "Inbound Ticket Triage",
    registryVersion: "v1.4",
    teacherModel: "GPT-6.2 Sol",
    qualityScore: 99.4,
    schemaValid: true,
    tokenCount: 412,
    systemPrompt:
      'Role: B2B SaaS Ticket Classifier. Output strict JSON only: {"category": enum, "priority": enum, "escalate": bool}.',
    userPrompt:
      "Ticket(TK-8812, Enterprise): Our Okta SAML assertions started failing across EU-West seats after certificate rotation. Contact ops@vanguard.io.",
    assistantResponse: '{"category":"sso_auth","priority":"urgent","escalate":true}',
    containsRawPii: true,
  },
  {
    id: "pair-02",
    promptRecordId: "prompt-triage",
    promptName: "Inbound Ticket Triage",
    registryVersion: "v1.4",
    teacherModel: "GPT-6.2 Sol",
    qualityScore: 98.8,
    schemaValid: true,
    tokenCount: 388,
    systemPrompt:
      'Role: B2B SaaS Ticket Classifier. Output strict JSON only: {"category": enum, "priority": enum, "escalate": bool}.',
    userPrompt:
      "Ticket(TK-8829, Pro): Can you resend our Q4 VAT receipt for invoice #INV-9921 so finance can close books?",
    assistantResponse: '{"category":"billing_invoice","priority":"normal","escalate":false}',
  },
  {
    id: "pair-03",
    promptRecordId: "prompt-rag",
    promptName: "Helpdesk Draft Copilot",
    registryVersion: "v2.1",
    teacherModel: "Claude 3.7 Sonnet",
    qualityScore: 98.9,
    schemaValid: true,
    tokenCount: 645,
    systemPrompt:
      "Role: Concise Helpdesk Copilot. Cite only verified KB steps. Max 140 words. Format: direct resolution + 1 verification link.",
    userPrompt:
      "CustomerTier=Business | Top4DedupedKB=[KB-204 Webhook Retries, KB-219 HMAC Signing] | Query=How do we verify webhook signatures on retries?",
    assistantResponse:
      "Compute an HMAC-SHA256 digest of the raw request body using your workspace signing secret and compare it against the X-TokenOps-Signature header in constant time. Retried deliveries retain the original X-Delivery-ID so your handler can remain idempotent. Reference: https://docs.tokenops.atlas/kb-219.",
  },
  {
    id: "pair-04",
    promptRecordId: "prompt-rag",
    promptName: "Helpdesk Draft Copilot",
    registryVersion: "v2.1",
    teacherModel: "Claude 3.7 Sonnet",
    qualityScore: 96.4,
    schemaValid: true,
    tokenCount: 590,
    systemPrompt:
      "Role: Concise Helpdesk Copilot. Cite only verified KB steps. Max 140 words. Format: direct resolution + 1 verification link.",
    userPrompt:
      "CustomerTier=Pro | Top4DedupedKB=[KB-118 SCIM Provisioning] | Query=Why did our deactivated Okta user retain dashboard access? Contact admin@brightleaf.com (+1-415-555-0142).",
    assistantResponse:
      "Confirm that SCIM 2.0 deprovisioning is enabled in Okta under Provisioning > To App > Deactivate Users and that your SCIM bearer token has not expired. Once re-synced, active sessions are revoked within 60 seconds. Reference: https://docs.tokenops.atlas/kb-118.",
    containsRawPii: true,
  },
  {
    id: "pair-05",
    promptRecordId: "prompt-extract",
    promptName: "Clause & Entity Extraction",
    registryVersion: "v3.0",
    teacherModel: "Claude 3.7 Sonnet",
    qualityScore: 99.6,
    schemaValid: true,
    tokenCount: 780,
    systemPrompt:
      "Role: Legal Clause Extractor. Emit compact JSON matching schema LegalClauseV3. Omit unchanged boilerplate.",
    userPrompt:
      'ContractBody="Section 9.2 Limitation of Liability: Except for IP indemnification, aggregate liability shall not exceed 12 months fees paid prior to the claim."',
    assistantResponse:
      '{"clause_type":"limitation_of_liability","cap_months":12,"carve_outs":["ip_indemnification"],"risk_level":"standard"}',
  },
  {
    id: "pair-06",
    promptRecordId: "prompt-extract",
    promptName: "Clause & Entity Extraction",
    registryVersion: "v3.0",
    teacherModel: "GPT-6.2 Sol",
    qualityScore: 94.1,
    schemaValid: true,
    tokenCount: 720,
    systemPrompt:
      "Role: Legal Clause Extractor. Emit compact JSON matching schema LegalClauseV3. Omit unchanged boilerplate.",
    userPrompt:
      'ContractBody="Section 11.4 Sub-processors: Vendor shall provide 30 days written notice before onboarding any new sub-processor handling personal data."',
    assistantResponse:
      '{"clause_type":"subprocessor_notice","notice_days":30,"carve_outs":[],"risk_level":"standard"}',
  },
];

const STUDENT_SPECS: Record<
  TargetStudentModel,
  {
    label: string;
    trainPer1MTokUsd: number;
    tunedInferPer1MUsd: number;
    teacherInferPer1MUsd: number;
  }
> = {
  "gpt-4o-mini-sft": {
    label: "GPT-6 Luna (OpenAI SFT)",
    trainPer1MTokUsd: 3.0,
    tunedInferPer1MUsd: 0.45,
    teacherInferPer1MUsd: 4.38,
  },
  "gemini-2.5-flash-sft": {
    label: "Gemini Helium (Vertex Tuning)",
    trainPer1MTokUsd: 2.2,
    tunedInferPer1MUsd: 0.34,
    teacherInferPer1MUsd: 4.38,
  },
  "llama-3.3-70b-lora": {
    label: "Llama 3.3 70B (LoRA Adapter)",
    trainPer1MTokUsd: 1.4,
    tunedInferPer1MUsd: 0.64,
    teacherInferPer1MUsd: 5.5,
  },
};

export const ModelFineTuningPipeline: React.FC<ModelFineTuningPipelineProps> = ({
  companyName,
  onNavigate,
}) => {
  const { enabled: piiShieldActive, interceptAndMask } = useGlobalPiiShield();

  const [promptFilter, setPromptFilter] = useState<string>("all");
  const [minQuality, setMinQuality] = useState<number>(95);
  const [epochs, setEpochs] = useState<number>(3);
  const [exportFormat, setExportFormat] = useState<ExportFormat>("openai-jsonl");
  const [targetStudent, setTargetStudent] = useState<TargetStudentModel>("gpt-4o-mini-sft");
  const [scrubWithShield, setScrubWithShield] = useState<boolean>(true);
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(CURATED_PAIRS.map((p) => [p.id, p.qualityScore >= 96])),
  );
  const [copiedDataset, setCopiedDataset] = useState(false);

  const filteredPairs = useMemo(() => {
    return CURATED_PAIRS.filter((p) => {
      if (promptFilter !== "all" && p.promptRecordId !== promptFilter) return false;
      if (p.qualityScore < minQuality) return false;
      return true;
    });
  }, [promptFilter, minQuality]);

  const selectedPairs = useMemo(
    () => filteredPairs.filter((p) => selectedIds[p.id]),
    [filteredPairs, selectedIds],
  );

  // Run selected pairs through Global PII/PHI Shield when scrubbing is active
  const sanitizedPairs = useMemo(() => {
    let totalRedactedTokens = 0;
    const processed = selectedPairs.map((p) => {
      if (!scrubWithShield || !piiShieldActive) {
        return { ...p, safeUserPrompt: p.userPrompt, safeAssistant: p.assistantResponse };
      }
      const userRes = interceptAndMask(p.userPrompt, "Fine-Tuning Pipeline", targetStudent, false);
      const asstRes = interceptAndMask(
        p.assistantResponse,
        "Fine-Tuning Pipeline",
        targetStudent,
        false,
      );
      totalRedactedTokens += userRes.tokensMasked + asstRes.tokensMasked;
      return {
        ...p,
        safeUserPrompt: userRes.sanitizedText,
        safeAssistant: asstRes.sanitizedText,
      };
    });
    return { processed, totalRedactedTokens };
  }, [selectedPairs, scrubWithShield, piiShieldActive, interceptAndMask, targetStudent]);

  const datasetPayload = useMemo(() => {
    const rows = sanitizedPairs.processed;
    if (rows.length === 0)
      return "// Select at least one Prompt Registry pair above to generate an export dataset.";

    if (exportFormat === "openai-jsonl") {
      return rows
        .map((r) =>
          JSON.stringify({
            messages: [
              { role: "system", content: r.systemPrompt },
              { role: "user", content: r.safeUserPrompt },
              { role: "assistant", content: r.safeAssistant },
            ],
          }),
        )
        .join("\n");
    }

    if (exportFormat === "vertex-jsonl") {
      return rows
        .map((r) =>
          JSON.stringify({
            systemInstruction: { role: "system", parts: [{ text: r.systemPrompt }] },
            contents: [
              { role: "user", parts: [{ text: r.safeUserPrompt }] },
              { role: "model", parts: [{ text: r.safeAssistant }] },
            ],
          }),
        )
        .join("\n");
    }

    if (exportFormat === "anthropic-jsonl") {
      return rows
        .map((r) =>
          JSON.stringify({
            system: r.systemPrompt,
            messages: [
              { role: "user", content: r.safeUserPrompt },
              { role: "assistant", content: r.safeAssistant },
            ],
          }),
        )
        .join("\n");
    }

    return JSON.stringify(
      rows.map((r) => ({
        instruction: r.systemPrompt,
        input: r.safeUserPrompt,
        output: r.safeAssistant,
        metadata: {
          registry_prompt: r.promptName,
          version: r.registryVersion,
          quality_score: r.qualityScore,
        },
      })),
      null,
      2,
    );
  }, [sanitizedPairs.processed, exportFormat]);

  const economics = useMemo(() => {
    const spec = STUDENT_SPECS[targetStudent];
    // Scale curated representative examples to realistic production export cluster (x450 historical verified runs per exemplar)
    const productionPairVolume = selectedPairs.length * 450;
    const avgTokens =
      selectedPairs.length > 0
        ? selectedPairs.reduce((s, p) => s + p.tokenCount, 0) / selectedPairs.length
        : 0;
    const totalTrainingTokens = Math.round(productionPairVolume * avgTokens * epochs);
    const trainJobCostUsd = (totalTrainingTokens / 1_000_000) * spec.trainPer1MTokUsd;

    // Projected monthly distillation savings on 45M monthly inference tokens
    const monthlySavingsUsd =
      selectedPairs.length > 0
        ? 45 *
          (spec.teacherInferPer1MUsd - spec.tunedInferPer1MUsd) *
          (selectedPairs.length / CURATED_PAIRS.length)
        : 0;
    const trainCount = Math.round(productionPairVolume * 0.85);
    const valCount = productionPairVolume - trainCount;

    return {
      productionPairVolume,
      trainCount,
      valCount,
      totalTrainingTokens,
      trainJobCostUsd,
      monthlySavingsUsd,
    };
  }, [selectedPairs, epochs, targetStudent]);

  const handleToggleRow = (id: string) => {
    setSelectedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleSelectAllFiltered = () => {
    const allSelected = filteredPairs.length > 0 && filteredPairs.every((p) => selectedIds[p.id]);
    const patch: Record<string, boolean> = { ...selectedIds };
    filteredPairs.forEach((p) => {
      patch[p.id] = !allSelected;
    });
    setSelectedIds(patch);
  };

  const handleCopyDataset = () => {
    navigator.clipboard?.writeText(datasetPayload).catch(() => {});
    setCopiedDataset(true);
    setTimeout(() => setCopiedDataset(false), 1800);
  };

  const handleDownloadDataset = () => {
    if (selectedPairs.length === 0) return;
    const isJson = exportFormat === "alpaca-json";
    const ext = isJson ? "json" : "jsonl";
    const blob = new Blob([datasetPayload], {
      type: isJson ? "application/json;charset=utf-8" : "application/x-ndjson;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `tokenops-sft-${exportFormat}-${targetStudent}.${ext}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500">
            {companyName} <span aria-hidden="true">·</span> Product Ops · Prompt Registry
            Distillation &amp; SFT Export
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            Model Fine-tuning Pipeline
          </h1>
          <p className="mt-1 text-sm text-slate-600 max-w-2xl">
            Curate verified, high-scoring prompt-response pairs directly from your Prompt Registry,
            scrub sensitive entities through the Global PII/PHI Shield, and export ready-to-train
            instruction-tuning datasets.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate("prompts")}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            Open Prompt Registry
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleDownloadDataset}
            disabled={selectedPairs.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Export {exportFormat === "alpaca-json" ? ".json" : ".jsonl"} Dataset
          </button>
        </div>
      </div>

      {/* 4-Column Pipeline Economics Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Curated Dataset Size</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {economics.productionPairVolume.toLocaleString()} pairs
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {economics.trainCount.toLocaleString()} train · {economics.valCount.toLocaleString()}{" "}
            val (85/15)
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Training Token Volume</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {(economics.totalTrainingTokens / 1_000_000).toFixed(2)}M tok
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {epochs} epochs <span aria-hidden="true">·</span> {selectedPairs.length} verified
            exemplars
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Est. Fine-Tuning Job Cost</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatCurrency(economics.trainJobCostUsd)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">{STUDENT_SPECS[targetStudent].label}</p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Projected Distillation Savings</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-teal-700 tabular-nums">
            {formatCurrency(economics.monthlySavingsUsd)}/mo
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            Payback in &lt;2 days vs frontier teacher
          </p>
        </div>
      </div>

      {/* Curation Filters & Target Model Settings */}
      <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              1. Curate Prompt Registry Pairs &amp; Training Config
            </h2>
            <p className="text-xs text-slate-500">
              Filter golden outputs by quality score and source Prompt Registry version
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setScrubWithShield((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                scrubWithShield && piiShieldActive
                  ? "bg-teal-700 text-white"
                  : "border border-slate-200 bg-white text-slate-600"
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              PII/PHI Scrubbing: {scrubWithShield && piiShieldActive ? "Active" : "Off"}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-4 items-end">
          <div>
            <label htmlFor="ft-prompt-filter" className="block text-xs font-medium text-slate-600">
              Source Registry Prompt
            </label>
            <select
              id="ft-prompt-filter"
              value={promptFilter}
              onChange={(e) => setPromptFilter(e.target.value)}
              className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
            >
              <option value="all">All Prompt Registry Versions</option>
              {PROMPT_RECORDS.map((rec) => (
                <option key={rec.id} value={rec.id}>
                  {rec.featureName} ({rec.activeVersion})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="ft-student" className="block text-xs font-medium text-slate-600">
              Target Student Model
            </label>
            <select
              id="ft-student"
              value={targetStudent}
              onChange={(e) => setTargetStudent(e.target.value as TargetStudentModel)}
              className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
            >
              {(Object.keys(STUDENT_SPECS) as TargetStudentModel[]).map((k) => (
                <option key={k} value={k}>
                  {STUDENT_SPECS[k].label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <div className="flex justify-between text-xs">
              <label htmlFor="ft-min-qual" className="font-medium text-slate-600">
                Min Quality Score
              </label>
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                {minQuality}%+
              </span>
            </div>
            <input
              id="ft-min-qual"
              type="range"
              min={90}
              max={99}
              step={1}
              value={minQuality}
              onChange={(e) => setMinQuality(Number(e.target.value))}
              className="mt-2 w-full accent-teal-700 cursor-pointer"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs">
              <label htmlFor="ft-epochs" className="font-medium text-slate-600">
                Training Epochs
              </label>
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                {epochs} epochs
              </span>
            </div>
            <input
              id="ft-epochs"
              type="range"
              min={1}
              max={6}
              step={1}
              value={epochs}
              onChange={(e) => setEpochs(Number(e.target.value))}
              className="mt-2 w-full accent-teal-700 cursor-pointer"
            />
          </div>
        </div>
      </div>

      {/* Prompt-Response Pair Selection Table */}
      <div className="rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              High-Performing Prompt-Response Pairs ({selectedPairs.length} selected)
            </h2>
            <p className="text-xs text-slate-500">
              Toggle rows to include or exclude golden exemplars from the exported tuning file
            </p>
          </div>
          <button
            type="button"
            onClick={handleSelectAllFiltered}
            className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            Toggle All Qualified
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                <th className="px-4 py-2.5 font-medium w-10">Use</th>
                <th className="px-3 py-2.5 font-medium">Prompt Registry Source</th>
                <th className="px-3 py-2.5 font-medium">Teacher Model</th>
                <th className="px-3 py-2.5 font-medium">Sample Input / Output Excerpt</th>
                <th className="px-3 py-2.5 text-right font-medium">Tokens</th>
                <th className="px-5 py-2.5 text-right font-medium">Quality</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredPairs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-slate-500">
                    No Prompt Registry pairs meet the {minQuality}% quality floor. Lower the quality
                    slider to include more candidates.
                  </td>
                </tr>
              ) : (
                filteredPairs.map((pair) => {
                  const checked = Boolean(selectedIds[pair.id]);
                  return (
                    <tr
                      key={pair.id}
                      onClick={() => handleToggleRow(pair.id)}
                      className={`cursor-pointer transition-colors ${
                        checked ? "bg-teal-50/40" : "hover:bg-slate-50"
                      }`}
                    >
                      <td className="px-4 py-3 text-slate-700">
                        {checked ? (
                          <CheckSquare className="h-4 w-4 text-teal-700" />
                        ) : (
                          <Square className="h-4 w-4 text-slate-400" />
                        )}
                      </td>
                      <td className="px-3 py-3">
                        <div className="font-medium text-slate-900">{pair.promptName}</div>
                        <div className="font-mono text-[11px] text-slate-500">
                          {pair.registryVersion} ·{" "}
                          {pair.containsRawPii ? "Auto-Scrubbed by Shield" : "PII Clean"}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-slate-700">{pair.teacherModel}</td>
                      <td className="px-3 py-3 max-w-md">
                        <div className="truncate font-mono text-[11px] text-slate-700">
                          U: {pair.userPrompt}
                        </div>
                        <div className="truncate font-mono text-[11px] text-teal-700">
                          A: {pair.assistantResponse}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-slate-700 tabular-nums">
                        {pair.tokenCount}
                      </td>
                      <td className="px-5 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                        {pair.qualityScore.toFixed(1)}%
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Export Format Preview & Download */}
      <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              2. Instruction-Tuning Export Preview
            </h2>
            <p className="text-xs text-slate-500">
              {sanitizedPairs.totalRedactedTokens > 0
                ? `${sanitizedPairs.totalRedactedTokens} sensitive PII/PHI tokens scrubbed automatically via Global PII/PHI Shield prior to export.`
                : "Schema-validated JSONL/JSON output ready for frontier SFT or LoRA fine-tuning."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1">
              {(
                [
                  { id: "openai-jsonl", label: "OpenAI JSONL" },
                  { id: "vertex-jsonl", label: "Vertex / Gemini JSONL" },
                  { id: "anthropic-jsonl", label: "Bedrock / Claude JSONL" },
                  { id: "alpaca-json", label: "Alpaca / HF JSON" },
                ] as const
              ).map((fmt) => (
                <button
                  key={fmt.id}
                  type="button"
                  onClick={() => setExportFormat(fmt.id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 ${
                    exportFormat === fmt.id
                      ? "bg-slate-900 text-white"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {fmt.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleCopyDataset}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              {copiedDataset ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy
                </>
              )}
            </button>
          </div>
        </div>

        <pre className="max-h-72 overflow-auto rounded-md bg-slate-900 p-4 font-mono text-[11px] leading-relaxed text-slate-100">
          <code>{datasetPayload}</code>
        </pre>
      </div>
    </div>
  );
};
