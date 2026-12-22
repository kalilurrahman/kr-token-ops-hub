import pricingData from '../../../data/pricing.json';
import {
  AuditLineItem,
  EcosystemPlaybook,
  ModelSpec,
  PromptVersionRecord,
  RoadmapPhase,
  ScenarioPreset,
} from '../types/tokenops';

type PricingSourceModel = {
  display_name: string;
  input_per_mtok: number | null;
  output_per_mtok: number | null;
  cached_input_per_mtok?: number;
};

const pricingProviders = pricingData.providers as Record<
  string,
  { label: string; models: Record<string, PricingSourceModel> }
>;

function fromPricing(
  slotId: string,
  providerKey: string,
  modelKey: string,
  providerName: ModelSpec['provider'],
  tier: ModelSpec['tier'],
  avgLatencyMs: number,
): ModelSpec {
  const provider = pricingProviders[providerKey];
  const model = provider?.models[modelKey];
  const inputPer1M = model?.input_per_mtok ?? 0;
  const outputPer1M = model?.output_per_mtok ?? 0;
  return {
    id: slotId,
    name: model?.display_name ?? modelKey,
    provider: providerName,
    tier,
    inputPer1M,
    outputPer1M,
    cachedInputPer1M: model?.cached_input_per_mtok ?? inputPer1M,
    avgLatencyMs,
  };
}

// Derived directly from data/pricing.json (single source of truth across Atlas & Ops Studio).
// Slot IDs remain stable for studio scenarios while names and rates stay current (Dec 2026).
export const MODEL_CATALOG: ModelSpec[] = [
  fromPricing('gpt-4o', 'openai', 'gpt-6-2-sol', 'OpenAI', 'Frontier', 820),
  fromPricing('claude-sonnet', 'anthropic', 'claude-sonnet-5-6', 'Anthropic', 'Frontier', 910),
  fromPricing('gemini-pro', 'google', 'gemini-4-carbon', 'Google', 'Frontier', 860),
  fromPricing('gpt-4o-mini', 'openai', 'gpt-6-luna', 'OpenAI', 'Economy', 310),
  fromPricing('claude-haiku', 'anthropic', 'claude-haiku-5-5', 'Anthropic', 'Economy', 340),
  fromPricing('gemini-flash', 'google', 'gemini-helium', 'Google', 'Balanced', 420),
  fromPricing('llama-70b-groq', 'openai', 'gpt-6-1-terra', 'OpenAI', 'Balanced', 480),
  fromPricing('gpt-6-3-astra', 'openai', 'gpt-6-3-astra', 'OpenAI', 'Frontier', 1180),
  fromPricing('claude-opus-5-6', 'anthropic', 'claude-opus-5-6', 'Anthropic', 'Frontier', 1050),
  fromPricing('claude-fable-5-2', 'anthropic', 'claude-fable-5-2', 'Anthropic', 'Frontier', 1240),
  fromPricing('gemini-3-8-flash', 'google', 'gemini-3-8-flash', 'Google', 'Economy', 360),
];

export const SCENARIO_PRESETS: ScenarioPreset[] = [
  {
    id: 'northstar-saas',
    companyName: 'Northstar Desk (B2B SaaS)',
    segment: '65-person SaaS · $11.4k/mo baseline AI spend',
    description: 'Customer support copilot, ticket triage, and CRM auto-summarization.',
    features: [
      {
        id: 'feat-triage',
        featureName: 'Inbound Ticket Triage',
        workflowType: 'Classification',
        environment: 'production',
        monthlyCalls: 420000,
        avgInputTokens: 1450,
        avgOutputTokens: 160,
        baselineModelId: 'gpt-4o',
        targetModelId: 'gemini-flash',
        smartRoutingEnabled: true,
        semanticCacheEnabled: true,
        cacheThreshold: 0.92,
        prefixCacheEnabled: true,
        batchOffloadEnabled: false,
        schemaGuardrail: true,
        unitMetricLabel: 'per ticket triaged',
        qualityParityPct: 99.1,
      },
      {
        id: 'feat-rag-reply',
        featureName: 'Helpdesk Draft Copilot',
        workflowType: 'RAG Support',
        environment: 'production',
        monthlyCalls: 185000,
        avgInputTokens: 3600,
        avgOutputTokens: 420,
        baselineModelId: 'claude-sonnet',
        targetModelId: 'claude-haiku',
        smartRoutingEnabled: true,
        semanticCacheEnabled: true,
        cacheThreshold: 0.9,
        prefixCacheEnabled: true,
        batchOffloadEnabled: false,
        schemaGuardrail: true,
        unitMetricLabel: 'per drafted reply',
        qualityParityPct: 96.8,
      },
      {
        id: 'feat-nightly-digest',
        featureName: 'Account Health Digest',
        workflowType: 'Summarization',
        environment: 'production',
        monthlyCalls: 64000,
        avgInputTokens: 5200,
        avgOutputTokens: 540,
        baselineModelId: 'gpt-4o',
        targetModelId: 'gpt-4o-mini',
        smartRoutingEnabled: true,
        semanticCacheEnabled: false,
        cacheThreshold: 0.94,
        prefixCacheEnabled: true,
        batchOffloadEnabled: true,
        schemaGuardrail: true,
        unitMetricLabel: 'per digest',
        qualityParityPct: 98.4,
      },
      {
        id: 'feat-escalation-agent',
        featureName: 'Billing Dispute Agent',
        workflowType: 'Agent Reasoning',
        environment: 'production',
        monthlyCalls: 38000,
        avgInputTokens: 6400,
        avgOutputTokens: 980,
        baselineModelId: 'claude-sonnet',
        targetModelId: 'claude-sonnet',
        smartRoutingEnabled: false,
        semanticCacheEnabled: false,
        cacheThreshold: 0.95,
        prefixCacheEnabled: true,
        batchOffloadEnabled: false,
        schemaGuardrail: true,
        unitMetricLabel: 'per dispute resolved',
        qualityParityPct: 100.0,
      },
      {
        id: 'feat-qa-eval',
        featureName: 'Staging Prompt Eval Suite',
        workflowType: 'Extraction',
        environment: 'staging',
        monthlyCalls: 95000,
        avgInputTokens: 1900,
        avgOutputTokens: 210,
        baselineModelId: 'gpt-4o',
        targetModelId: 'gemini-flash',
        smartRoutingEnabled: true,
        semanticCacheEnabled: true,
        cacheThreshold: 0.95,
        prefixCacheEnabled: true,
        batchOffloadEnabled: true,
        schemaGuardrail: true,
        unitMetricLabel: 'per eval check',
        qualityParityPct: 98.9,
      },
    ],
    customers: [
      {
        id: 'cust-1',
        companyName: 'Vanguard Logistics',
        planName: 'Business ($799)',
        mrrUsd: 799,
        monthlyCalls: 92000,
        aiSpendUsd: 168.4,
        blockedLoopSpendUsd: 42.0,
        topFeature: 'Inbound Ticket Triage',
        throttled: false,
      },
      {
        id: 'cust-2',
        companyName: 'Brightleaf Retail Group',
        planName: 'Pro ($299)',
        mrrUsd: 299,
        monthlyCalls: 148000,
        aiSpendUsd: 334.8,
        blockedLoopSpendUsd: 118.5,
        topFeature: 'Helpdesk Draft Copilot',
        throttled: false,
      },
      {
        id: 'cust-3',
        companyName: 'Kestrel Freight Tech',
        planName: 'Starter ($99)',
        mrrUsd: 99,
        monthlyCalls: 46000,
        aiSpendUsd: 88.2,
        blockedLoopSpendUsd: 29.0,
        topFeature: 'Billing Dispute Agent',
        throttled: false,
      },
      {
        id: 'cust-4',
        companyName: 'Harborview Insurance',
        planName: 'Business ($799)',
        mrrUsd: 799,
        monthlyCalls: 115000,
        aiSpendUsd: 194.5,
        blockedLoopSpendUsd: 15.0,
        topFeature: 'Account Health Digest',
        throttled: false,
      },
      {
        id: 'cust-5',
        companyName: 'Summit Field Services',
        planName: 'Pro ($299)',
        mrrUsd: 299,
        monthlyCalls: 71000,
        aiSpendUsd: 142.1,
        blockedLoopSpendUsd: 64.0,
        topFeature: 'Inbound Ticket Triage',
        throttled: false,
      },
    ],
  },
  {
    id: 'lexflow-legal',
    companyName: 'LexFlow Ops (Mid-Market LegalTech)',
    segment: '140-person firm · $18.2k/mo baseline AI spend',
    description: 'Contract clause extraction, NDA redlining, and compliance summarization.',
    features: [
      {
        id: 'lex-extract',
        featureName: 'Clause & Entity Extraction',
        workflowType: 'Extraction',
        environment: 'production',
        monthlyCalls: 260000,
        avgInputTokens: 4200,
        avgOutputTokens: 380,
        baselineModelId: 'claude-sonnet',
        targetModelId: 'gemini-flash',
        smartRoutingEnabled: true,
        semanticCacheEnabled: false,
        cacheThreshold: 0.96,
        prefixCacheEnabled: true,
        batchOffloadEnabled: true,
        schemaGuardrail: true,
        unitMetricLabel: 'per contract',
        qualityParityPct: 98.7,
      },
      {
        id: 'lex-redline',
        featureName: 'Playbook Redline Review',
        workflowType: 'Agent Reasoning',
        environment: 'production',
        monthlyCalls: 72000,
        avgInputTokens: 8400,
        avgOutputTokens: 1200,
        baselineModelId: 'claude-sonnet',
        targetModelId: 'claude-sonnet',
        smartRoutingEnabled: false,
        semanticCacheEnabled: false,
        cacheThreshold: 0.95,
        prefixCacheEnabled: true,
        batchOffloadEnabled: false,
        schemaGuardrail: true,
        unitMetricLabel: 'per redline pass',
        qualityParityPct: 100.0,
      },
      {
        id: 'lex-intake',
        featureName: 'Matter Intake Classifier',
        workflowType: 'Classification',
        environment: 'production',
        monthlyCalls: 310000,
        avgInputTokens: 1100,
        avgOutputTokens: 90,
        baselineModelId: 'gpt-4o',
        targetModelId: 'llama-70b-groq',
        smartRoutingEnabled: true,
        semanticCacheEnabled: true,
        cacheThreshold: 0.91,
        prefixCacheEnabled: true,
        batchOffloadEnabled: false,
        schemaGuardrail: true,
        unitMetricLabel: 'per intake',
        qualityParityPct: 99.4,
      },
    ],
    customers: [
      {
        id: 'lc-1',
        companyName: 'Mercer & Shaw LLP',
        planName: 'Business ($799)',
        mrrUsd: 799,
        monthlyCalls: 88000,
        aiSpendUsd: 212.0,
        blockedLoopSpendUsd: 35.0,
        topFeature: 'Playbook Redline Review',
        throttled: false,
      },
      {
        id: 'lc-2',
        companyName: 'Clearwater Compliance',
        planName: 'Pro ($299)',
        mrrUsd: 299,
        monthlyCalls: 124000,
        aiSpendUsd: 348.5,
        blockedLoopSpendUsd: 92.0,
        topFeature: 'Clause & Entity Extraction',
        throttled: false,
      },
    ],
  },
];

export const SAMPLE_BILLING_CSV = `provider,model,feature,calls,input_tokens,output_tokens,spend_usd
OpenAI,gpt-4o,Inbound Ticket Triage,410000,594500000,65600000,2142.25
Anthropic,claude-3-7-sonnet,Helpdesk Draft Copilot,180000,648000000,75600000,3078.00
OpenAI,gpt-4o,Account Health Digest,62000,322400000,33480000,1140.80
Anthropic,claude-3-7-sonnet,Billing Dispute Agent,35000,224000000,34300000,1186.50
OpenAI,gpt-4o,Staging Prompt Eval Suite,92000,174800000,19320000,630.20`;

export const DEFAULT_AUDIT_ITEMS: AuditLineItem[] = [
  {
    provider: 'OpenAI',
    model: 'gpt-4o',
    feature: 'Inbound Ticket Triage',
    calls: 410000,
    inputTokens: 594500000,
    outputTokens: 65600000,
    spendUsd: 2142.25,
  },
  {
    provider: 'Anthropic',
    model: 'claude-3-7-sonnet',
    feature: 'Helpdesk Draft Copilot',
    calls: 180000,
    inputTokens: 648000000,
    outputTokens: 75600000,
    spendUsd: 3078.0,
  },
  {
    provider: 'OpenAI',
    model: 'gpt-4o',
    feature: 'Account Health Digest',
    calls: 62000,
    inputTokens: 322400000,
    outputTokens: 33480000,
    spendUsd: 1140.8,
  },
  {
    provider: 'Anthropic',
    model: 'claude-3-7-sonnet',
    feature: 'Billing Dispute Agent',
    calls: 35000,
    inputTokens: 224000000,
    outputTokens: 34300000,
    spendUsd: 1186.5,
  },
  {
    provider: 'OpenAI',
    model: 'gpt-4o',
    feature: 'Staging Prompt Eval Suite',
    calls: 92000,
    inputTokens: 174800000,
    outputTokens: 19320000,
    spendUsd: 630.2,
  },
];

export const ROADMAP_PHASES: RoadmapPhase[] = [
  {
    id: 'phase-1',
    phaseLabel: 'Phase 01',
    weeks: 'Weeks 1–6',
    title: 'Multi-Tenant Core & Drop-In AI Gateway',
    objective:
      'Replace consulting-led onboarding with a 1-line baseURL proxy and keyless CSV waste audit.',
    architectureFocus: [
      'Org -> Workspace -> Environment RBAC & KMS key vault',
      'OpenAI-compatible SSE streaming gateway proxy (<10ms overhead)',
      'Redis sliding-window budget circuit-breakers + ClickHouse telemetry ledger',
    ],
    deliverables: [
      'Virtual API keys (tok_live_...) with per-feature attribution headers',
      'Public 30-Day CSV/Billing Waste Analyzer PLG funnel',
      'Daily automated multi-provider model pricing registry sync',
    ],
    exitCriteria: '<10ms p95 proxy overhead and 100% invoice reconciliation accuracy.',
  },
  {
    id: 'phase-2',
    phaseLabel: 'Phase 02',
    weeks: 'Weeks 7–12',
    title: 'Active Optimization Engine ("Self-Funding Core")',
    objective:
      'Automatically cut 35–60% of monthly LLM spend without manual code rewrites.',
    architectureFocus: [
      'Rule + classifier Smart Model Router with JSON-schema fallback escalation',
      'Exact hash cache (Redis) + semantic vector cache (pgvector / Qdrant)',
      'Async Batch API offloader for non-realtime digest & extraction jobs',
    ],
    deliverables: [
      'Confidence-based automatic escalation from Economy to Frontier tier',
      'Prompt Prefix Ordering middleware to maximize native provider cache hits',
      'Per-feature semantic similarity threshold & TTL controls',
    ],
    exitCriteria: 'Demonstrated >=35% net spend reduction on benchmark SMB workloads.',
  },
  {
    id: 'phase-3',
    phaseLabel: 'Phase 03',
    weeks: 'Weeks 13–18',
    title: 'Product Operations & Quality Assurance Suite',
    objective:
      'Eliminate quality anxiety so Product Managers can ship cost optimizations safely.',
    architectureFocus: [
      'Async Shadow Replay runner with deterministic assertions + LLM-judge',
      'Git-synced Prompt Registry with canary traffic splits (5% / 10% / 50%)',
      'Agent loop detector & RAG context bloat truncation middleware',
    ],
    deliverables: [
      'Cost vs. Quality Pareto Matrix with 1-click "Promote Router Policy"',
      'GitHub Action commenting projected monthly spend delta on PRs',
      'Automated infinite tool-call loop interruption',
    ],
    exitCriteria: 'Product teams validate and promote model migrations in <15 minutes.',
  },
  {
    id: 'phase-4',
    phaseLabel: 'Phase 04',
    weeks: 'Weeks 19–24',
    title: 'Commercial Scale, SaaS Margins & Enterprise-Lite Trust',
    objective:
      'Unlock B2B SaaS upsell modules and mid-market procurement readiness.',
    architectureFocus: [
      'Stripe Billing metering + automated Verified Savings executive reports',
      'Per-customer AI COGS vs. MRR profitability engine',
      'Stateless self-hosted Docker/Helm gateway + configurable PII redaction',
    ],
    deliverables: [
      'Customer Margin Alerts & per-tenant rate-throttle webhooks',
      'Zero-retention metadata-only proxy logging mode',
      'Slack & Microsoft Teams interactive budget approval workflows',
    ],
    exitCriteria: 'Fully self-serve PLG funnel from Free Audit to Scale & Margin Add-on.',
  },
];

export const PROMPT_RECORDS: PromptVersionRecord[] = [
  {
    id: 'prompt-triage',
    featureId: 'feat-triage',
    featureName: 'Inbound Ticket Triage',
    activeVersion: 'v1.4',
    canaryVersion: 'v1.5-prefix-opt',
    canaryTrafficPct: 20,
    unoptimizedTokens: 1450,
    optimizedTokens: 980,
    prefixCacheHitPct: 84,
    prNumber: 'PR #412',
    prTitle: 'Reorder static JSON taxonomy before ticket payload for prefix caching',
    prAuthor: 'm.patel',
    schemaPassRate: 99.8,
    unoptimizedPrompt: `Ticket ID: {{ticket_id}} | Customer: {{customer_name}} | Plan: {{plan_tier}}
Timestamp: {{iso_timestamp}}

You are a helpful B2B SaaS triage assistant. Carefully read the user message below and classify it into one of our 14 support categories, assign a priority level (low, normal, high, urgent), detect sentiment, and explain your reasoning before outputting JSON.

Categories list & definitions:
1. billing_invoice - VAT invoices, receipts, payment method updates...
2. sso_auth - SAML, Okta, Azure AD login errors...
[+ 920 tokens of verbose prose & dynamic header variables]`,
    optimizedPrompt: `[STATIC CACHEABLE PREFIX — 640 TOKENS]
Role: B2B SaaS Ticket Classifier. Output strict JSON only: {"category": enum, "priority": enum, "escalate": bool}.
Taxonomy: billing_invoice | sso_auth | api_rate_limit | bug_ui | data_export | feature_request.
Rules: Do not emit prose. Set escalate=true only for outage or security reports.

[DYNAMIC SUFFIX — 340 TOKENS]
Ticket({{ticket_id}}, {{plan_tier}}): {{ticket_body}}`,
  },
  {
    id: 'prompt-rag',
    featureId: 'feat-rag',
    featureName: 'Helpdesk Draft Copilot',
    activeVersion: 'v2.1',
    canaryVersion: 'v2.2-rag-trim',
    canaryTrafficPct: 10,
    unoptimizedTokens: 3600,
    optimizedTokens: 2310,
    prefixCacheHitPct: 76,
    prNumber: 'PR #418',
    prTitle: 'Cap top-k RAG chunks from 8 to 4 and deduplicate overlapping KB headers',
    prAuthor: 's.chen',
    schemaPassRate: 99.1,
    unoptimizedPrompt: `Current Date: {{date}} | Agent: {{agent_email}}
Always greet the customer warmly and reference all 8 knowledge base documents provided below even if partially relevant:
{{kb_doc_1}} ... {{kb_doc_8}}`,
    optimizedPrompt: `[STATIC CACHEABLE PREFIX — 510 TOKENS]
Role: Concise Helpdesk Copilot. Cite only verified KB steps. Max 140 words. Format: direct resolution + 1 verification link.

[DYNAMIC SUFFIX — 1800 TOKENS]
CustomerTier={{plan_tier}} | Top4DedupedKB={{kb_top_4}} | Query={{user_query}}`,
  },
  {
    id: 'prompt-extract',
    featureId: 'lex-extract',
    featureName: 'Clause & Entity Extraction',
    activeVersion: 'v3.0',
    canaryVersion: 'v3.1-compact-schema',
    canaryTrafficPct: 25,
    unoptimizedTokens: 4200,
    optimizedTokens: 2890,
    prefixCacheHitPct: 88,
    prNumber: 'PR #189',
    prTitle: 'Move indemnity schema definitions to static prefix & strip redundant PDF boilerplate',
    prAuthor: 'r.alvarez',
    schemaPassRate: 99.6,
    unoptimizedPrompt: `Contract File: {{filename}} | Uploaded: {{upload_time}}
Extract every clause with full explanatory paragraphs and repeat the schema instructions after each section...`,
    optimizedPrompt: `[STATIC CACHEABLE PREFIX — 780 TOKENS]
Role: Legal Clause Extractor. Emit compact JSON matching schema LegalClauseV3. Omit unchanged boilerplate.

[DYNAMIC SUFFIX — 2110 TOKENS]
ContractBody={{stripped_clauses}}`,
  },
];

export const ECOSYSTEM_PLAYBOOKS: EcosystemPlaybook[] = [
  {
    id: 'pb-finprompt',
    sourceProduct: 'FINPROMPT Hub',
    title: 'Financial Extraction & Audit Trail Kit',
    targetWorkflow: 'Extraction',
    summary:
      'Routes invoice & ledger parsing to Economy Flash with strict JSON schema escalation and zero-retention PII redaction.',
    estimatedSavingsPct: '58% avg reduction',
    recommendedTargetModelId: 'gemini-flash',
    enableSemanticCache: false,
    enablePrefixCache: true,
    enableBatch: true,
  },
  {
    id: 'pb-claudiator',
    sourceProduct: 'Claudiator Skills',
    title: 'Prefix-Cached Support & Drafting Pack',
    targetWorkflow: 'RAG Support',
    summary:
      'Restructures Claude system instructions & tool schemas ahead of dynamic RAG context to lock in 80%+ prompt cache hits.',
    estimatedSavingsPct: '44% avg reduction',
    recommendedTargetModelId: 'claude-haiku',
    enableSemanticCache: true,
    enablePrefixCache: true,
    enableBatch: false,
  },
  {
    id: 'pb-agentweaver',
    sourceProduct: 'Agent Weaver',
    title: 'Bounded Multi-Turn Agent Guardrail',
    targetWorkflow: 'Classification',
    summary:
      'Offloads intermediate routing/classification hops to Llama/Mini while enforcing 6-turn loop circuit breakers.',
    estimatedSavingsPct: '62% avg reduction',
    recommendedTargetModelId: 'gpt-4o-mini',
    enableSemanticCache: true,
    enablePrefixCache: true,
    enableBatch: false,
  },
];

export const SAMPLE_PII_PAYLOADS = [
  {
    label: 'Support Ticket with Customer PII & Secret',
    text: 'Customer Sarah Jenkins (sarah.jenkins@northstardesk.io, SSN 442-88-1934) reported billing failure on card 4242-8812-3391-9012 using key sk-proj-88a91bc72f19002a991b.',
  },
  {
    label: 'Legal NDA Counterparty Contact',
    text: 'Send signed addendum to counsel@mercerllp.com or call +1-415-555-0194; wire account routing 021000021 under tax ID 94-3829104.',
  },
];

export const ROADMAP_MARKDOWN_SPEC = `# TokenOps Atlas: Commercial Productization, Upsell & Engineering Roadmap

**Product Vision:** Transform \`tokenops.kalilurrahman.com\` from a standalone LLM FinOps visibility tool into a **comprehensive commercial Token Optimization & AI Product Operations (Product Ops) platform** purpose-built for small and mid-sized businesses (SMBs) and mid-market SaaS teams that cannot afford frontier-lab enterprise contracts, hyperscaler commitments, or $300/hr consulting retainers.

---

## 1. Executive Thesis: Why SMBs Buy TokenOps Atlas

1. **Observability Without Action Doesn't Sell to CFOs:** SMBs buy **self-funding software** that automatically cuts 35–60% of spend in week one so the subscription pays for itself multiple times over.
2. **Quality Anxiety Blocks Optimization:** Pairing smart model routing with **automated Shadow Replay & schema assertions** removes the risk of silent regressions.
3. **Runaway Agent Loops & Unprofitable SaaS Power Users:** Real-time circuit breakers and per-customer AI COGS tracking protect gross margins before a runaway loop or heavy tenant wipes out monthly profit.

---

## 2. Commercial Packaging & Upsell Architecture

| Tier | Target Audience | Monthly Price | Included Volume | Key Capabilities |
| :--- | :--- | :--- | :--- | :--- |
| **Audit (Free)** | Lead-Gen / Evaluation | \`$0\` | CSV upload + \`$500\` live spend | 30-day Token Waste Scorecard, projected savings breakdown, SDK setup generator |
| **Starter** | Early-stage startups | \`$79/mo\` | Up to \`$5,000\` tracked spend | Multi-provider ledger, feature attribution, Slack alerts, hard budget circuit-breakers |
| **Growth** *(Core)* | Scaling SMBs | \`$299/mo\` | Up to \`$25,000\` tracked spend | Smart Model Router, semantic & prefix caching, Shadow Replay Lab, Prompt Registry, batch offloader |
| **Scale** | Mid-market & B2B SaaS | \`$999/mo\` | Up to \`$100,000\` tracked spend | Customer Margin Engine, PII redaction, RBAC/SSO, audit logs, self-hosted Docker proxy |

### Upsell Engines & Target Unit Economics
- **Target Metrics:** \`14–18%\` Audit-to-Paid conversion, \`$340/mo\` blended ARPU, \`122%+\` Net Revenue Retention, \`86%+\` SaaS gross margin.
- **Verified ROI Expansion Banner:** Live in-app savings proof (*"Saved $1,840 this month — 6.1x your Growth plan"*).
- **Customer Margin & Chargeback Add-On (+$199/mo):** Stripe MRR correlation + per-tenant throttling webhooks.
- **Savings-Backed Gainshare Option:** \`$99/mo base + 12% of verified savings\` for budget-constrained buyers.
- **Productized 2-Week Token Sprint ($1,950 fixed fee):** Automated audit + prebuilt router rules bridging to annual plans.

---

## 3. Core Storage & Gateway API Blueprint

- **Postgres Control Plane:** \`organizations\`, \`virtual_keys\`, \`routing_policies\`, \`prompt_versions\`, \`customer_margins\`.
- **ClickHouse Telemetry Ledger:** \`llm_requests\` partitioned monthly with baseline vs. routed cost, cache status, latency, and schema pass/fail.
- **Redis Edge Circuit Breakers:** Sub-5ms \`cap:org:{id}:{yyyymm}\` spend counters and \`loop:trace:{id}\` repeated tool-call detectors.
- **Endpoints:** \`POST /v1/chat/completions\`, \`POST /api/v1/audit/csv\`, \`POST /api/v1/replay/run\`, \`POST /api/v1/prompts/:slug/canary\`, \`GET /api/v1/margins/customers\`.

---

## 4. 24-Week Engineering Roadmap

- **Phase 1 (Weeks 1–6):** Multi-Tenant Core, KMS Key Vault, OpenAI-Compatible SSE Gateway (<10ms overhead), Redis Budget Circuit Breakers, ClickHouse Telemetry, Keyless CSV Waste Analyzer.
- **Phase 2 (Weeks 7–12):** Smart Model Router with JSON-schema fallback, Two-Tier Exact & Semantic Vector Cache, Prefix Ordering Middleware, Async Batch Offloader.
- **Phase 3 (Weeks 13–18):** Shadow Replay Lab & Pareto Matrix, Prompt Registry with Canary Splits, Agent Loop Detector, GitHub PR Cost Diff Action.
- **Phase 4 (Weeks 19–24):** Stripe Metered Billing, Customer AI COGS vs. MRR Engine, PII Redaction Proxy, Zero-Retention Mode, Self-Hosted Docker/Helm Gateway.
`;
