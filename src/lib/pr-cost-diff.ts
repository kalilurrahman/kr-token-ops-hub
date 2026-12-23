import { lintPromptAndSchema, type PromptLintResult } from "@/lib/governance-tools";
import { clampDiscountPct } from "@/lib/workspace-context";

export interface PrCostDiffInput {
  prTitle: string;
  modelName: string;
  inputPricePerMtok: number;
  cachedInputPricePerMtok: number | null;
  basePrompt: string;
  baseSchemaJson: string;
  prPrompt: string;
  prSchemaJson: string;
  monthlyRequests: number;
  turnsPerRun: number;
  cacheHitRatePct: number;
  monthlyDeltaBudgetUsd: number;
  enterpriseDiscountPct: number;
}

export interface PrBranchMetrics {
  lint: PromptLintResult;
  effectiveCacheHitPct: number;
  uncachedMonthlyUsd: number;
  cacheAwareMonthlyUsd: number;
}

export type PrGateVerdict = "pass" | "warn" | "fail";

export interface PrCostDiffResult {
  verdict: PrGateVerdict;
  verdictReasons: string[];
  base: PrBranchMetrics;
  pr: PrBranchMetrics;
  promptTokenDelta: number;
  schemaTokenDelta: number;
  prefixTokenDelta: number;
  prefixDeltaPct: number;
  monthlyBillableTokenDelta: number;
  uncachedMonthlyDeltaUsd: number;
  monthlyCostDeltaUsd: number;
  annualCostDeltaUsd: number;
  cacheRegressionDetected: boolean;
  schemaBrokenDetected: boolean;
  effectiveInputRatePerMtok: number;
  effectiveCachedRatePerMtok: number;
  prCommentMarkdown: string;
}

export interface PrCostDiffPreset {
  id: string;
  label: string;
  prTitle: string;
  basePrompt: string;
  baseSchemaJson: string;
  prPrompt: string;
  prSchemaJson: string;
}

export const PR_COST_DIFF_PRESETS: readonly PrCostDiffPreset[] = [
  {
    id: "schema-cache-regression",
    label: "Schema bloat + cache bust PR",
    prTitle: "feat(agent): add customer context timestamp & 3 CRM tools",
    basePrompt: `You are Acme Tier-2 Billing Support.
Verify workspace entitlement before issuing credits.
Keep answers concise, cite ledger IDs, and never fabricate invoice lines.`,
    baseSchemaJson: JSON.stringify(
      [
        {
          name: "lookup_invoice",
          description: "Fetch invoice line items by workspace ID.",
          input_schema: {
            type: "object",
            properties: { workspace_id: { type: "string" } },
            required: ["workspace_id"],
          },
        },
        {
          name: "issue_credit_memo",
          description: "Apply a verified billing credit up to policy cap.",
          input_schema: {
            type: "object",
            properties: {
              workspace_id: { type: "string" },
              amount_usd: { type: "number" },
            },
            required: ["workspace_id", "amount_usd"],
          },
        },
      ],
      null,
      2,
    ),
    prPrompt: `Current timestamp: {{timestamp}} | Active user: {{user_id}}
You are Acme Tier-2 Billing Support.
Verify workspace entitlement before issuing credits.
Always greet the user warmly, restate their question in full detail, summarize every invoice attribute cleanly, cite ledger IDs, and never fabricate invoice lines.`,
    prSchemaJson: JSON.stringify(
      [
        {
          name: "lookup_invoice",
          description:
            "Fetch complete historical invoice line items, tax jurisdiction codes, payment processor references, and audit timestamps by workspace ID.",
          input_schema: {
            type: "object",
            properties: {
              workspace_id: { type: "string" },
              include_raw_metadata: { type: "boolean" },
            },
            required: ["workspace_id"],
          },
        },
        {
          name: "issue_credit_memo",
          description: "Apply a verified billing credit up to policy cap.",
          input_schema: {
            type: "object",
            properties: {
              workspace_id: { type: "string" },
              amount_usd: { type: "number" },
            },
            required: ["workspace_id", "amount_usd"],
          },
        },
        {
          name: "crm_sync_account_notes",
          description:
            "Read and synchronize full CRM opportunity notes, CSM escalation history, renewal risk scores, and contract PDF metadata across all account records.",
          input_schema: {
            type: "object",
            properties: {
              account_id: { type: "string" },
              depth: { type: "string", enum: ["summary", "full_history"] },
            },
            required: ["account_id"],
          },
        },
        {
          name: "crm_list_all_tickets",
          description:
            "Retrieve every customer support ticket from the past 24 months including internal agent whispers and SLA breach logs.",
          input_schema: {
            type: "object",
            properties: { workspace_id: { type: "string" } },
            required: ["workspace_id"],
          },
        },
      ],
      null,
      2,
    ),
  },
  {
    id: "prompt-trim-optimization",
    label: "Prompt trim & lazy MCP cleanup PR",
    prTitle: "perf(prompts): tighten system rules and compress tool docs",
    basePrompt: `Please make sure that whenever a customer asks a question about their monthly invoice or billing usage, you carefully verify their entitlement before issuing any kind of credit memo. It is very important that you do not fabricate invoice lines and that you always cite exact ledger IDs in your response. Keep your answers factual and grounded in the tool response.`,
    baseSchemaJson: JSON.stringify(
      [
        {
          name: "lookup_invoice",
          description:
            "Fetch complete historical invoice line items, tax jurisdiction codes, payment processor references, and audit timestamps by workspace ID.",
          input_schema: {
            type: "object",
            properties: { workspace_id: { type: "string" } },
            required: ["workspace_id"],
          },
        },
        {
          name: "search_tool_registry",
          description:
            "Search all 48 internal billing and CRM sub-tools lazily on demand so schemas do not bloat every turn.",
          input_schema: {
            type: "object",
            properties: { query: { type: "string" } },
            required: ["query"],
          },
        },
      ],
      null,
      2,
    ),
    prPrompt: `Role: Billing Support.
Rules:
- Verify entitlement before issuing credits.
- Cite exact ledger IDs; never fabricate lines.`,
    prSchemaJson: JSON.stringify(
      [
        {
          name: "lookup_invoice",
          description: "Fetch invoice line items by workspace ID.",
          input_schema: {
            type: "object",
            properties: { workspace_id: { type: "string" } },
            required: ["workspace_id"],
          },
        },
        {
          name: "search_tool_registry",
          description: "Discover billing/CRM tools lazily on demand.",
          input_schema: {
            type: "object",
            properties: { query: { type: "string" } },
            required: ["query"],
          },
        },
      ],
      null,
      2,
    ),
  },
];

function computeBranchMetrics(
  prompt: string,
  schemaJson: string,
  monthlyRequests: number,
  turnsPerRun: number,
  cacheHitRatePct: number,
  effectiveInputRatePerMtok: number,
  effectiveCachedRatePerMtok: number,
): PrBranchMetrics {
  const lint = lintPromptAndSchema(prompt, schemaJson, turnsPerRun, monthlyRequests);
  const effectiveCacheHitPct = lint.cachePrefixStable ? cacheHitRatePct : 0;
  const cacheFrac = effectiveCacheHitPct / 100;
  const blendedRate =
    effectiveInputRatePerMtok * (1 - cacheFrac) + effectiveCachedRatePerMtok * cacheFrac;
  const uncachedMonthlyUsd = (lint.multiTurnTokenTax / 1_000_000) * effectiveInputRatePerMtok;
  const cacheAwareMonthlyUsd = (lint.multiTurnTokenTax / 1_000_000) * blendedRate;
  return {
    lint,
    effectiveCacheHitPct,
    uncachedMonthlyUsd,
    cacheAwareMonthlyUsd,
  };
}

function formatSignedUsd(value: number): string {
  const abs = Math.abs(value);
  const formatted = abs.toLocaleString("en-US", {
    minimumFractionDigits: abs >= 100 ? 0 : 2,
    maximumFractionDigits: abs >= 100 ? 0 : 2,
  });
  if (value > 0.005) return `+$${formatted}`;
  if (value < -0.005) return `-$${formatted}`;
  return "$0.00";
}

function formatSignedInt(value: number): string {
  const rounded = Math.round(value);
  const formatted = Math.abs(rounded).toLocaleString("en-US");
  if (rounded > 0) return `+${formatted}`;
  if (rounded < 0) return `-${formatted}`;
  return "0";
}

export function evaluatePrCostDiff(input: PrCostDiffInput): PrCostDiffResult {
  const safeRequests = Math.max(
    0,
    Number.isFinite(input.monthlyRequests) ? input.monthlyRequests : 0,
  );
  const safeTurns = Math.max(
    1,
    Math.round(Number.isFinite(input.turnsPerRun) ? input.turnsPerRun : 1),
  );
  const safeCachePct = Math.min(
    100,
    Math.max(0, Number.isFinite(input.cacheHitRatePct) ? input.cacheHitRatePct : 0),
  );
  const safeBudgetCeiling = Math.max(
    0,
    Number.isFinite(input.monthlyDeltaBudgetUsd) ? input.monthlyDeltaBudgetUsd : 0,
  );
  const discountFactor = 1 - clampDiscountPct(input.enterpriseDiscountPct) / 100;

  const baseInputRate = Math.max(
    0,
    Number.isFinite(input.inputPricePerMtok) ? input.inputPricePerMtok : 0,
  );
  const baseCachedRate =
    input.cachedInputPricePerMtok !== null && Number.isFinite(input.cachedInputPricePerMtok)
      ? Math.max(0, input.cachedInputPricePerMtok)
      : baseInputRate;

  const effectiveInputRatePerMtok = baseInputRate * discountFactor;
  const effectiveCachedRatePerMtok = baseCachedRate * discountFactor;

  const base = computeBranchMetrics(
    input.basePrompt,
    input.baseSchemaJson,
    safeRequests,
    safeTurns,
    safeCachePct,
    effectiveInputRatePerMtok,
    effectiveCachedRatePerMtok,
  );
  const pr = computeBranchMetrics(
    input.prPrompt,
    input.prSchemaJson,
    safeRequests,
    safeTurns,
    safeCachePct,
    effectiveInputRatePerMtok,
    effectiveCachedRatePerMtok,
  );

  const promptTokenDelta = pr.lint.promptTokens - base.lint.promptTokens;
  const schemaTokenDelta = pr.lint.schemaTokens - base.lint.schemaTokens;
  const prefixTokenDelta = pr.lint.totalPrefixTokens - base.lint.totalPrefixTokens;
  const prefixDeltaPct =
    base.lint.totalPrefixTokens > 0
      ? (prefixTokenDelta / base.lint.totalPrefixTokens) * 100
      : pr.lint.totalPrefixTokens > 0
        ? 100
        : 0;

  const monthlyBillableTokenDelta = pr.lint.multiTurnTokenTax - base.lint.multiTurnTokenTax;
  const uncachedMonthlyDeltaUsd = pr.uncachedMonthlyUsd - base.uncachedMonthlyUsd;
  const monthlyCostDeltaUsd = pr.cacheAwareMonthlyUsd - base.cacheAwareMonthlyUsd;
  const annualCostDeltaUsd = monthlyCostDeltaUsd * 12;

  const cacheRegressionDetected = base.lint.cachePrefixStable && !pr.lint.cachePrefixStable;
  const schemaBrokenDetected = !pr.lint.schemaValid;

  const verdictReasons: string[] = [];
  let verdict: PrGateVerdict = "pass";

  if (schemaBrokenDetected) {
    verdict = "fail";
    verdictReasons.push(
      `PR tool schema JSON failed validation: ${pr.lint.schemaError ?? "invalid JSON"}`,
    );
  }
  if (cacheRegressionDetected) {
    verdict = "fail";
    verdictReasons.push(
      `Prompt prefix cache stability broke (${pr.lint.dynamicTokensInHead.join("; ")}) — drops effective cache hit rate from ${safeCachePct}% to 0%.`,
    );
  }
  if (monthlyCostDeltaUsd > safeBudgetCeiling) {
    verdict = "fail";
    verdictReasons.push(
      `Projected monthly delta (${formatSignedUsd(monthlyCostDeltaUsd)}/mo) exceeds PR gate threshold ($${safeBudgetCeiling.toLocaleString("en-US")}/mo).`,
    );
  }

  if (verdict === "pass") {
    if (!pr.lint.cachePrefixStable) {
      verdict = "warn";
      verdictReasons.push("PR prompt prefix already contains dynamic variables in head tokens.");
    } else if (monthlyCostDeltaUsd > safeBudgetCeiling * 0.7 && safeBudgetCeiling > 0) {
      verdict = "warn";
      verdictReasons.push(
        `Monthly delta (${formatSignedUsd(monthlyCostDeltaUsd)}/mo) uses over 70% of the $${safeBudgetCeiling.toLocaleString("en-US")}/mo PR budget ceiling.`,
      );
    } else if (monthlyCostDeltaUsd <= 0) {
      verdictReasons.push(
        `Saves ${formatSignedUsd(Math.abs(monthlyCostDeltaUsd))}/mo while keeping prefix cache stability intact.`,
      );
    } else {
      verdictReasons.push(
        `Within PR ceiling (+$${monthlyCostDeltaUsd.toFixed(2)}/mo vs $${safeBudgetCeiling.toLocaleString("en-US")}/mo cap) with cache prefix stable.`,
      );
    }
  }

  const badge = verdict === "fail" ? "FAIL" : verdict === "warn" ? "WARN" : "PASS";
  const safeTitle = input.prTitle.trim() || "Prompt & MCP Schema Update";

  const prCommentMarkdown = [
    `### TokenOps PR Cost Diff Gate — **${badge}**`,
    "",
    `**PR:** ${safeTitle}  `,
    `**Model:** ${input.modelName} | **Volume:** ${safeRequests.toLocaleString("en-US")} reqs/mo × ${safeTurns} turns | **Cache Target:** ${safeCachePct}% | **EDP:** ${clampDiscountPct(input.enterpriseDiscountPct)}%`,
    "",
    `| Metric | Base Branch | PR Branch | Delta |`,
    `| --- | ---: | ---: | ---: |`,
    `| System prompt tokens | ${base.lint.promptTokens.toLocaleString("en-US")} | ${pr.lint.promptTokens.toLocaleString("en-US")} | ${formatSignedInt(promptTokenDelta)} |`,
    `| MCP / tool schema tokens (${base.lint.toolCount} -> ${pr.lint.toolCount} tools) | ${base.lint.schemaTokens.toLocaleString("en-US")} | ${pr.lint.schemaTokens.toLocaleString("en-US")} | ${formatSignedInt(schemaTokenDelta)} |`,
    `| Total static prefix tokens | ${base.lint.totalPrefixTokens.toLocaleString("en-US")} | ${pr.lint.totalPrefixTokens.toLocaleString("en-US")} | ${formatSignedInt(prefixTokenDelta)} (${prefixDeltaPct >= 0 ? "+" : ""}${prefixDeltaPct.toFixed(1)}%) |`,
    `| Prefix cache stability | ${base.lint.cachePrefixStable ? "Stable" : "Broken"} | ${pr.lint.cachePrefixStable ? "Stable" : "Broken"} | ${cacheRegressionDetected ? "REGRESSION" : "Unchanged"} |`,
    `| Monthly billable input tokens | ${base.lint.multiTurnTokenTax.toLocaleString("en-US")} | ${pr.lint.multiTurnTokenTax.toLocaleString("en-US")} | ${formatSignedInt(monthlyBillableTokenDelta)} |`,
    `| Cache-aware monthly prefix spend | $${base.cacheAwareMonthlyUsd.toFixed(2)}/mo | $${pr.cacheAwareMonthlyUsd.toFixed(2)}/mo | **${formatSignedUsd(monthlyCostDeltaUsd)}/mo** |`,
    `| Annualized prefix impact | $${(base.cacheAwareMonthlyUsd * 12).toFixed(0)}/yr | $${(pr.cacheAwareMonthlyUsd * 12).toFixed(0)}/yr | **${formatSignedUsd(annualCostDeltaUsd)}/yr** |`,
    "",
    `**Gate notes:**`,
    ...verdictReasons.map((reason) => `- ${reason}`),
  ].join("\n");

  return {
    verdict,
    verdictReasons,
    base,
    pr,
    promptTokenDelta,
    schemaTokenDelta,
    prefixTokenDelta,
    prefixDeltaPct,
    monthlyBillableTokenDelta,
    uncachedMonthlyDeltaUsd,
    monthlyCostDeltaUsd,
    annualCostDeltaUsd,
    cacheRegressionDetected,
    schemaBrokenDetected,
    effectiveInputRatePerMtok,
    effectiveCachedRatePerMtok,
    prCommentMarkdown,
  };
}
