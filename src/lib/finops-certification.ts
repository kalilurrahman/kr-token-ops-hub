/**
 * Browser-safe Interactive TokenOps FinOps Certification Quiz Engine.
 * 10 practical engineering & FinOps questions with deterministic local grading,
 * competency tiers, and browser-local certificate persistence.
 */

export interface CertificationQuestion {
  id: string;
  domain: string;
  prompt: string;
  options: readonly [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  rationale: string;
}

export interface CertificationResult {
  score: number;
  total: number;
  pct: number;
  passed: boolean;
  tier: "TokenOps Architect" | "FinOps Practitioner" | "In Progress";
  certificateId: string;
  completedDate: string;
  domainScores: { domain: string; correct: number; total: number }[];
}

export interface StoredCertificationRecord {
  learnerName: string;
  bestPct: number;
  bestScore: number;
  total: number;
  tier: CertificationResult["tier"];
  certificateId: string;
  completedDate: string;
}

export const CERTIFICATION_QUESTIONS: readonly CertificationQuestion[] = [
  {
    id: "q-prefix-cache",
    domain: "Prompt Caching",
    prompt:
      "Your Anthropic prompt cache hit rate dropped from 78% to 3% overnight after a minor release. What is the single most likely root cause?",
    options: [
      "A dynamic timestamp or request_id was injected near the top of the system prompt prefix.",
      "Output max_tokens was reduced from 2,000 to 1,000 tokens.",
      "The JSON response schema added one optional boolean field at the bottom.",
      "Traffic switched from HTTP/1.1 to HTTP/2.",
    ],
    correctIndex: 0,
    rationale:
      "Prefix caches require byte-identical leading tokens. Injecting volatile fields like timestamps or UUIDs at the prompt head invalidates the entire prefix on every call.",
  },
  {
    id: "q-context-cliff",
    domain: "Billing Cliffs",
    prompt:
      "A multi-turn support agent hits 105K input tokens on a model with a 100K long-context pricing cliff. How do most frontier providers bill that request?",
    options: [
      "Only the 5K tokens above 100K are billed at the long-context tier.",
      "The entire 105K prompt (and often output tokens) reprices retroactively at the higher long-context rate.",
      "The request is automatically routed to a cheaper mini model.",
      "Cached tokens become free once the 100K threshold is crossed.",
    ],
    correctIndex: 1,
    rationale:
      "Long-context cliffs typically reprice the entire request—not just the marginal tokens above the threshold—creating sudden 2×–5× cost jumps unless conversation memory is compacted.",
  },
  {
    id: "q-batch-api",
    domain: "Batch Arbitrage",
    prompt:
      "Which production workload is the safest high-ROI candidate for a 24-hour asynchronous Batch API (~50% discount)?",
    options: [
      "Real-time voice customer support streams.",
      "IDE inline autocomplete keystroke predictions.",
      "Nightly document extraction, catalog enrichment, and offline eval suites.",
      "Interactive chat streaming with sub-second TTFT SLAs.",
    ],
    correctIndex: 2,
    rationale:
      "24-hour Batch APIs cut token rates roughly in half with zero quality loss, making offline pipelines, ETL, and nightly CI evaluations ideal candidates.",
  },
  {
    id: "q-reasoning-tax",
    domain: "Reasoning Tokens",
    prompt: "How are hidden internal thinking/reasoning tokens billed on modern reasoning models?",
    options: [
      "They are unbilled internal compute overhead.",
      "They are billed at the cached input token rate.",
      "They are billed at the output token rate, which is typically 3×–5× higher than input.",
      "They are billed flat per request regardless of reasoning length.",
    ],
    correctIndex: 2,
    rationale:
      "Hidden chain-of-thought reasoning tokens are billed as output tokens—so setting reasoning_effort to 'high' on simple classification tasks can quietly multiply invoice spend.",
  },
  {
    id: "q-circuit-breaker",
    domain: "Agent Guardrails",
    prompt:
      "What is the highest-impact gateway safeguard to prevent a buggy multi-agent retry loop from burning $10,000 over a weekend?",
    options: [
      "Weekly email invoice digests sent on Monday mornings.",
      "Per-tenant minute-level spend circuit breakers paired with max-turn caps and small-model fallback.",
      "Asking engineers to manually review prompt lengths once a quarter.",
      "Increasing the provider rate limit quota so 429s never occur.",
    ],
    correctIndex: 1,
    rationale:
      "Real-time minute-level budget circuit breakers, hard agent turn limits, and automated fallback stop runaway loops in seconds before they hit the invoice.",
  },
  {
    id: "q-focus-tags",
    domain: "FOCUS 1.2 FinOps",
    prompt:
      "Why do FinOps teams enforce mandatory gateway headers (team, service, workload, tenant_id) mapped to FOCUS 1.2 columns?",
    options: [
      "To increase the LLM model's context window size.",
      "To eliminate unallocated shared AI spend and enable accurate team showback and tenant gross-margin analysis.",
      "To disable provider rate limiting on staging accounts.",
      "To bypass Zero Data Retention contractual requirements.",
    ],
    correctIndex: 1,
    rationale:
      "Without mandatory attribution headers on every gateway call, shared API keys hide which feature or noisy-neighbor tenant drove a cost spike.",
  },
  {
    id: "q-cascade-routing",
    domain: "Model Routing",
    prompt:
      "In a two-tier confidence cascade router (Small/Mini first, Frontier fallback), what delivers the biggest net cost reduction?",
    options: [
      "Sending 100% of traffic to both models in parallel and comparing answers.",
      "Resolving 70–80% of routine requests on the small tier while escalating only low-confidence or complex queries to frontier.",
      "Replacing all system prompts with base64-encoded strings.",
      "Setting temperature to 1.5 on every request.",
    ],
    correctIndex: 1,
    rationale:
      "Confidence cascades preserve frontier accuracy on hard edge cases while capturing 5×–10× unit-price savings on the majority of straightforward traffic.",
  },
  {
    id: "q-saas-margin",
    domain: "SaaS Unit Economics",
    prompt:
      "In an all-you-can-eat $29/seat AI SaaS plan, why do top 5% power users often push overall feature gross margin negative?",
    options: [
      "Power users typically generate 10×–30× median token volume on flat-rate seats without credit caps or tiered routing.",
      "Seat licenses automatically include free enterprise LLM discounts.",
      "Power users always trigger 100% prompt cache hits.",
      "Cloud egress fees exceed token costs on text-only SaaS apps.",
    ],
    correctIndex: 0,
    rationale:
      "Heavy power users consume unbounded variable token COGS against fixed subscription revenue; credit packs, soft throttles, or model downgrades after included quota protect gross margin.",
  },
  {
    id: "q-ptu-spillover",
    domain: "Capacity & PTU",
    prompt:
      "When sizing Provisioned Throughput Units (PTU/GSU) for a diurnal business-hours workload, what is the optimal FinOps strategy?",
    options: [
      "Provision 100% of peak Monday 10 AM traffic on 24/7 PTUs.",
      "Commit PTUs to cover the steady daytime baseline (~55–70% of peak) and spill diurnal spikes onto PayGo.",
      "Never use PayGo spillover because it costs more per token during idle nights.",
      "Buy PTUs only for ad-hoc developer experiments with <5% utilization.",
    ],
    correctIndex: 1,
    rationale:
      "Sizing PTUs to the sustained baseline keeps utilization high while PayGo absorbs short peaks—avoiding paying 24/7 for idle overnight GPU reservations.",
  },
  {
    id: "q-mcp-bloat",
    domain: "Tool & MCP Hygiene",
    prompt:
      "Attaching 60 verbose MCP tool schemas to every turn of a 15-turn coding agent causes severe token bloat. What is the best architectural fix?",
    options: [
      "Duplicate the tool schemas in both system and user messages for clarity.",
      "Prune unused tools and load deferred tool definitions dynamically only when a router selects that domain.",
      "Switch from JSON to verbose XML for tool definitions.",
      "Disable prompt caching so schemas stay fresh.",
    ],
    correctIndex: 1,
    rationale:
      "Dynamic/deferred tool loading shrinks baseline input tokens per turn dramatically while keeping the active tool prefix cacheable and compact.",
  },
];

const CERT_STORAGE_KEY = "tokenops.certification.v1";

function deterministicCertCode(name: string, score: number, dateStr: string): string {
  const seed = `${name.trim().toUpperCase()}|${score}|${dateStr}`;
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const hex = (hash >>> 0).toString(16).toUpperCase().padStart(8, "0");
  return `TOA-${dateStr.slice(0, 4)}-${hex}`;
}

export function gradeCertificationExam(
  answers: Readonly<Record<string, number>>,
  learnerName = "TokenOps Practitioner",
  dateStr = new Date().toISOString().slice(0, 10),
): CertificationResult {
  const domainMap = new Map<string, { correct: number; total: number }>();
  let score = 0;

  for (const q of CERTIFICATION_QUESTIONS) {
    const entry = domainMap.get(q.domain) ?? { correct: 0, total: 0 };
    entry.total += 1;
    if (answers[q.id] === q.correctIndex) {
      score += 1;
      entry.correct += 1;
    }
    domainMap.set(q.domain, entry);
  }

  const total = CERTIFICATION_QUESTIONS.length;
  const pct = total > 0 ? Math.round((score / total) * 100) : 0;
  const passed = pct >= 70;
  const tier: CertificationResult["tier"] =
    pct >= 90 ? "TokenOps Architect" : pct >= 70 ? "FinOps Practitioner" : "In Progress";

  return {
    score,
    total,
    pct,
    passed,
    tier,
    certificateId: deterministicCertCode(learnerName, score, dateStr),
    completedDate: dateStr,
    domainScores: [...domainMap.entries()].map(([domain, stats]) => ({
      domain,
      correct: stats.correct,
      total: stats.total,
    })),
  };
}

export function loadCertificationRecord(): StoredCertificationRecord | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(CERT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredCertificationRecord;
    return parsed && typeof parsed.bestPct === "number" ? parsed : null;
  } catch {
    return null;
  }
}

export function saveCertificationRecord(record: StoredCertificationRecord): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(CERT_STORAGE_KEY, JSON.stringify(record));
  } catch {
    // Ignore storage quota / private browsing errors
  }
}
