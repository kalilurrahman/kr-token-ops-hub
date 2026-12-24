import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  Flame,
  Layers,
  RotateCcw,
  Search,
  Shuffle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { cn } from "@/lib/utils";

type GlossaryMode = "browse" | "flashcards" | "quiz" | "missed";
const VALID_MODES: readonly GlossaryMode[] = ["browse", "flashcards", "quiz", "missed"];

export const Route = createFileRoute("/glossary")({
  validateSearch: (search: Record<string, unknown>): { mode?: GlossaryMode } => ({
    ...(typeof search.mode === "string" && VALID_MODES.includes(search.mode as GlossaryMode)
      ? { mode: search.mode as GlossaryMode }
      : {}),
  }),
  component: GlossaryPage,
  head: () => ({
    meta: [
      { title: "TokenOps Glossary — the canonical reference" },
      {
        name: "description",
        content:
          "Searchable glossary of every TokenOps term: tokens, caching, routing, RAG, gateways, governance, and unit economics.",
      },
      { property: "og:title", content: "TokenOps Glossary — the canonical reference" },
      {
        property: "og:description",
        content:
          "Searchable glossary of every TokenOps term: tokens, caching, routing, RAG, gateways, governance, and unit economics.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

type Entry = { term: string; def: string };

const GLOSSARY: Entry[] = [
  {
    term: "Batch API",
    def: "Asynchronous API mode (OpenAI, Anthropic) processing jobs at ~50% reduced cost with 24-hour SLA. Ideal for enrichment pipelines and evaluation runs.",
  },
  {
    term: "Blended cost per 1M tokens",
    def: "Total spend ÷ total tokens consumed (in millions). Tracks the efficiency of your model mix over time — the single number that captures whether routing, caching, and prompt work are landing. Target: 20–30% YoY reduction.",
  },
  {
    term: "Cache Hit Rate",
    def: "Fraction of API calls where a cached prompt prefix was reused instead of reprocessed. Target >80% for workloads with stable system prompts.",
  },
  {
    term: "Chargeback",
    def: "Internal billing practice that charges teams for their actual LLM token consumption. Creates cost accountability at the team level.",
  },
  {
    term: "Chunking",
    def: "Splitting source documents into smaller segments for embedding and RAG retrieval. Optimal range: 200–512 tokens per chunk.",
  },
  {
    term: "Context Trimming",
    def: "Reducing the volume of retrieved or accumulated context passed to the model — by relevance filtering, summarization, or sliding windows. Typical achievable input token reduction: 30–60% when the workload has run without discipline for months.",
  },
  {
    term: "Context Window",
    def: "Maximum tokens (input + output) a model processes in one call. Ranges from 128K on older frontier models to 200K (Claude Opus 4.5, Sonnet 5), 400K (GPT-5), 1M (Gemini 3 Pro), and up to 10M on long-context specialists (Llama 4 Scout).",
  },
  {
    term: "Cost per Outcome",
    def: "Token cost divided by a meaningful business unit (resolved ticket, converted lead, accurate classification). The ultimate TokenOps KPI.",
  },
  {
    term: "Embeddings Token Cost",
    def: "Cost of text-to-vector conversion for search indexes. Typically 100× cheaper than generation but accumulates at ingestion scale.",
  },
  {
    term: "FinOps for AI",
    def: "Application of FinOps disciplines (visibility → optimisation → governance) to AI/LLM workloads. TokenOps is the token-specific sub-discipline.",
  },
  {
    term: "Hard Limit",
    def: "Budget threshold that actively blocks API calls once reached. Protects against runaway spend; requires fallback logic in application code.",
  },
  {
    term: "Inference Cost",
    def: "The compute cost of running an LLM API call — distinct from training cost. Priced per token by all major providers. In hosted contexts it is the only cost that shows up on your invoice.",
  },
  {
    term: "Input Token",
    def: "Tokens in the request sent to the model: system prompt + history + context + user query. Priced per 1M tokens.",
  },
  {
    term: "LLM Gateway",
    def: "Centralised proxy between application code and LLM APIs. Enforces tagging, routing, rate limits, caching, and cost attribution.",
  },
  {
    term: "Model Routing",
    def: "Directing calls to the cheapest model meeting quality and latency thresholds for the task type. Most impactful single optimisation.",
  },
  {
    term: "Model Tier",
    def: "Classification by cost and capability: Frontier (GPT-5, Claude Opus 4.5, Gemini 3 Pro), Mid (Claude Haiku 4.5, GPT-5 Mini, Gemini 2.5 Flash), Cheap/Nano (GPT-5 Nano, DeepSeek V3.2, Gemini 2.0 Flash Lite).",
  },
  {
    term: "Output Constraints",
    def: "Prompt techniques or API parameters that limit or structure the model's output — JSON schema, function calls, bullet-count limits. Reduces output tokens 20–40% and cuts parsing failures at the same time.",
  },
  {
    term: "Output Token",
    def: "Tokens in the model's generated response. Priced 3–10× higher than input tokens across most providers.",
  },
  {
    term: "Prompt Caching",
    def: "Re-using a previously computed KV-cache for a stable prefix. OpenAI: automatic at 1,024-token boundaries (50% discount). Anthropic: explicit cache control (90% read discount).",
  },
  {
    term: "Prompt Compression",
    def: "Removing redundancy, fluff words, and verbose phrasing from prompts without changing task intent. Typical saving: 15–30% of input tokens. See the Caveman method in /caveman for a specific recipe.",
  },
  {
    term: "Prompt Versioning",
    def: "Tracking system prompt changes with version control, enabling rollback when quality or cost metrics degrade and audit trails for compliance. Non-negotiable once prompts drive real revenue.",
  },
  {
    term: "Semantic Caching",
    def: "Storing LLM responses indexed by query embedding, and serving cached responses for semantically similar subsequent queries. Distinct from prompt caching, which discounts repeated prefixes provider-side. Can reduce token consumption 40–80% on repetitive workloads, at the cost of correctness risk on near-miss queries.",
  },
  {
    term: "Sliding Window",
    def: "Conversation-history management technique that keeps only the last N turns and discards or summarizes older ones, preventing input token cost from growing linearly with conversation length. The default agent history strategy in 2026.",
  },
  {
    term: "Token Budget",
    def: "An explicit monthly limit on token consumption for a service or feature, enforced at the API gateway. Standard pattern: soft alert at 80%, hard limit at 100%, explicit approval required to increase.",
  },
  {
    term: "Token Velocity",
    def: "Tokens consumed per day or per hour. The key leading indicator for cost forecasting. Flat or declining velocity alongside feature growth signals successful optimization; rising velocity without feature growth is a drift alarm.",
  },
  {
    term: "RAG (Retrieval-Augmented Generation)",
    def: "Architecture injecting retrieved document chunks into the prompt. Primary TokenOps risk: context bloat from over-retrieval.",
  },
  {
    term: "Reranking",
    def: "Secondary scoring of retrieved chunks before injection. Allows 3–5 high-quality chunks instead of 10–20 lower-quality ones.",
  },
  {
    term: "Retry Rate",
    def: "Fraction of LLM calls retried due to errors or rejected output. >5% indicates prompt instability and inflates cost proportionally.",
  },
  {
    term: "Showback",
    def: "Reporting token costs to teams without billing them. A governance stepping stone before full chargeback.",
  },
  {
    term: "Soft Limit",
    def: "Budget threshold triggering an alert without blocking calls. Typically set at 80% of monthly budget.",
  },
  {
    term: "Structured Output",
    def: "Constraining model response to JSON schema or function call format. Reduces output verbosity and parsing errors.",
  },
  {
    term: "System Prompt",
    def: "Persistent instructions prepended to every call. A 3K-token system prompt at 1M calls/month = 3B tokens = $15,000 at $5/1M. Prime caching target.",
  },
  {
    term: "Token",
    def: "Atomic billing unit for LLM APIs. ~0.75 English words or ~4 characters. Exact count depends on the model's tokenizer.",
  },
  {
    term: "Token Drift",
    def: "Gradual unnoticed growth in token consumption over time — caused by accumulating history, growing data payloads, or verbose prompts.",
  },
  {
    term: "Token Yield",
    def: "Fraction of generated tokens delivering value. Low yield (retries, ignored output) inflates cost without business benefit. Target: >80%.",
  },
  {
    term: "TokenOps",
    def: "The operational discipline of governing, allocating, optimising, and forecasting LLM token spend. Analogous to FinOps for cloud compute.",
  },
  {
    term: "Tokenizer",
    def: "Algorithm converting text to token IDs. Different tokenizers produce different counts. Always benchmark with the target model's tokenizer.",
  },
  {
    term: "TPM (Tokens Per Minute)",
    def: "Provider-enforced rate limit. Exceeding TPM causes HTTP 429 throttling. Relevant for burst workloads and batch job sizing.",
  },
  {
    term: "Unit Economics",
    def: "Token cost as a ratio to business metrics: cost per 1K users, cost per $1 ARR, cost per transaction. Makes LLM spend comparable to other COGS.",
  },
  {
    term: "Waste Tokens",
    def: "Input tokens not contributing to answer quality: stale history, irrelevant context, repeated boilerplate, excessive formatting instructions.",
  },
  // December 2026 additions
  {
    term: "Cache-Write TTL",
    def: "Time-to-live window (commonly 5 min or 1 hour) determining how long a written KV-cache prefix stays warm before expiring. Longer TTLs charge higher write multipliers but pay off on bursty or multi-turn agent loops.",
  },
  {
    term: "Confidence Cascade Routing",
    def: "Routing pattern that attempts a low-cost utility model first and escalates to a frontier model only when a calibrated confidence score or verifier check falls below threshold.",
  },
  {
    term: "Denial-of-Wallet",
    def: "Cost-exhaustion failure or attack where unbounded retries, recursive agent loops, or adversarial prompts spike token spend and drain monthly budgets.",
  },
  {
    term: "FOCUS Tagging",
    def: "Standardized FinOps Open Cost and Usage Specification labels (tenant, feature, environment, workflow) emitted on every LLM gateway call to enable apples-to-apples showback and chargeback.",
  },
  {
    term: "Long-Context Cliff",
    def: "Tiered pricing step where crossing an input threshold (e.g., 128K or 200K tokens) retroactively raises the per-token rate for the entire request, inflating bills non-linearly.",
  },
  {
    term: "Prompt Prefix Stability",
    def: "Practice of placing immutable system instructions and sorted tool schemas at the start of every request while pushing dynamic timestamps, UUIDs, and user context to the tail to preserve cache hits.",
  },
  {
    term: "Provisioned Throughput Units (PTU/GSU)",
    def: "Reserved inference capacity commitments billed by time rather than tokens. Economical only when sustained utilization beats pay-as-you-go list or EDP-discounted rates.",
  },
  {
    term: "Reasoning-Token Tax",
    def: "Hidden output-rate cost incurred by internal chain-of-thought or thinking tokens generated before the visible answer. Uncapped reasoning effort can multiply request cost 3–10×.",
  },
  {
    term: "Token Yield Rate",
    def: "Ratio of accepted, user-facing outcome tokens to total billed tokens (including retries, tool loops, reasoning tokens, and truncated outputs). Tracks real production efficiency.",
  },
  {
    term: "Zero Data Retention (ZDR)",
    def: "Contractual vendor guarantee that prompts, completions, and caches are neither logged persistently nor used for training. Often constrains available regions, caching modes, and Batch API tiers.",
  },
];

function buildQuizOptions(index: number): Entry[] {
  const total = GLOSSARY.length;
  const indices = new Set<number>([index]);
  let step = 3 + (index % 5);
  while (indices.size < Math.min(4, total)) {
    indices.add((index + step) % total);
    step += 7;
  }
  return Array.from(indices)
    .sort((a, b) => ((a * 17 + index) % 31) - ((b * 17 + index) % 31))
    .map((idx) => GLOSSARY[idx]);
}

function buildQuizOptionsByTerm(targetTerm: string): Entry[] {
  const index = Math.max(
    0,
    GLOSSARY.findIndex((entry) => entry.term === targetTerm),
  );
  return buildQuizOptions(index);
}

function GlossaryPage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const { profile, updateProfile } = useWorkspace();
  const [mode, setModeState] = useState<GlossaryMode>(search.mode ?? "browse");
  const [q, setQ] = useState("");
  const [quizIndex, setQuizIndex] = useState(0);
  const [selectedTerm, setSelectedTerm] = useState<string | null>(null);
  const [correctCount, setCorrectCount] = useState(0);
  const [answeredCount, setAnsweredCount] = useState(0);
  const [streak, setStreak] = useState(0);
  const [cardOrder, setCardOrder] = useState<number[]>(() => GLOSSARY.map((_, i) => i));
  const [cardIndex, setCardIndex] = useState(0);
  const [cardFlipped, setCardFlipped] = useState(false);

  useEffect(() => {
    if (search.mode) {
      setModeState(search.mode);
      setSelectedTerm(null);
      setQuizIndex(0);
      setCardFlipped(false);
    }
  }, [search.mode]);

  const setMode = (next: GlossaryMode) => {
    setModeState(next);
    setSelectedTerm(null);
    setQuizIndex(0);
    setCardFlipped(false);
    void navigate({ search: { mode: next === "browse" ? undefined : next }, replace: true });
  };

  const currentCard = GLOSSARY[cardOrder[cardIndex % cardOrder.length] ?? 0];

  const shuffleDeck = () => {
    const next = [...cardOrder];
    for (let i = next.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [next[i], next[j]] = [next[j], next[i]];
    }
    setCardOrder(next);
    setCardIndex(0);
    setCardFlipped(false);
  };

  const markCardStatus = (known: boolean) => {
    const nextMastered = new Set(profile.glossaryMasteredTerms);
    const nextMissed = new Set(profile.glossaryMissedTerms);
    if (known) {
      nextMastered.add(currentCard.term);
      nextMissed.delete(currentCard.term);
    } else {
      nextMastered.delete(currentCard.term);
      nextMissed.add(currentCard.term);
    }
    updateProfile({
      glossaryMasteredTerms: Array.from(nextMastered),
      glossaryMissedTerms: Array.from(nextMissed),
    });
    setCardFlipped(false);
    setCardIndex((i) => (i + 1) % cardOrder.length);
  };

  const masteredSet = useMemo(
    () => new Set(profile.glossaryMasteredTerms),
    [profile.glossaryMasteredTerms],
  );
  const missedSet = useMemo(
    () => new Set(profile.glossaryMissedTerms),
    [profile.glossaryMissedTerms],
  );

  const missedEntries = useMemo(
    () => GLOSSARY.filter((entry) => missedSet.has(entry.term)),
    [missedSet],
  );

  const grouped = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const filtered = needle
      ? GLOSSARY.filter(
          (e) => e.term.toLowerCase().includes(needle) || e.def.toLowerCase().includes(needle),
        )
      : GLOSSARY;
    const map = new Map<string, Entry[]>();
    filtered
      .slice()
      .sort((a, b) => a.term.localeCompare(b.term))
      .forEach((e) => {
        const letter = e.term[0].toUpperCase();
        if (!map.has(letter)) map.set(letter, []);
        map.get(letter)!.push(e);
      });
    return Array.from(map.entries());
  }, [q]);

  const activePool = mode === "missed" ? missedEntries : GLOSSARY;
  const currentQuestion = activePool.length > 0 ? activePool[quizIndex % activePool.length] : null;
  const quizOptions = useMemo(
    () => (currentQuestion ? buildQuizOptionsByTerm(currentQuestion.term) : []),
    [currentQuestion],
  );

  const answerQuiz = (term: string) => {
    if (selectedTerm !== null || !currentQuestion) return;
    setSelectedTerm(term);
    setAnsweredCount((c) => c + 1);

    const nextMastered = new Set(profile.glossaryMasteredTerms);
    const nextMissed = new Set(profile.glossaryMissedTerms);

    if (term === currentQuestion.term) {
      const nextStreak = streak + 1;
      setCorrectCount((c) => c + 1);
      setStreak(nextStreak);
      nextMastered.add(currentQuestion.term);
      nextMissed.delete(currentQuestion.term);
      updateProfile({
        glossaryMasteredTerms: Array.from(nextMastered),
        glossaryMissedTerms: Array.from(nextMissed),
        glossaryBestStreak: Math.max(profile.glossaryBestStreak, nextStreak),
      });
    } else {
      setStreak(0);
      nextMastered.delete(currentQuestion.term);
      nextMissed.add(currentQuestion.term);
      updateProfile({
        glossaryMasteredTerms: Array.from(nextMastered),
        glossaryMissedTerms: Array.from(nextMissed),
      });
    }
  };

  const nextQuestion = () => {
    setSelectedTerm(null);
    if (mode === "missed") {
      setQuizIndex((idx) => (missedEntries.length > 0 ? (idx + 1) % missedEntries.length : 0));
    } else {
      setQuizIndex((idx) => (idx + 5) % GLOSSARY.length);
    }
  };

  const restartQuiz = () => {
    setSelectedTerm(null);
    setQuizIndex(0);
    setCorrectCount(0);
    setAnsweredCount(0);
    setStreak(0);
  };

  const resetMastery = () => {
    restartQuiz();
    updateProfile({
      glossaryMasteredTerms: [],
      glossaryMissedTerms: [],
      glossaryBestStreak: 0,
    });
  };

  return (
    <section className="stack">
      <div className="page-heading">
        <p className="eyebrow">Reference</p>
        <h1>TokenOps Glossary</h1>
        <p>
          The canonical TokenOps glossary — {GLOSSARY.length} terms used across TokenOps practices,
          dashboards, and vendor contracts. Every concept is defined here once; the guide,
          playbooks, and calculators all point back to this page.
        </p>
      </div>

      {/* Single-row sticky mobile mode bar */}
      <div className="sticky top-[var(--header-h,56px)] z-20 -mx-1 border-b border-border bg-background/95 px-1 py-2 backdrop-blur md:hidden">
        <div className="flex items-center justify-between gap-2">
          <select
            aria-label="Glossary study mode"
            value={mode}
            onChange={(e) => setMode(e.target.value as GlossaryMode)}
            className="min-h-10 flex-1 rounded-lg border border-border bg-card px-3 text-sm font-medium text-foreground"
          >
            <option value="browse">Browse ({GLOSSARY.length} terms)</option>
            <option value="flashcards">Flashcards (Tap to flip)</option>
            <option value="quiz">Quiz mode</option>
            <option value="missed">Review missed ({missedEntries.length})</option>
          </select>
          <span className="shrink-0 font-mono text-xs font-semibold text-saving tabular-nums">
            {masteredSet.size}/{GLOSSARY.length}
          </span>
        </div>
      </div>

      <div className="hidden flex-wrap items-center justify-between gap-3 md:flex">
        <div className="filter-tabs" role="tablist" aria-label="Glossary view mode">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "browse"}
            className={`filter-tab whitespace-nowrap ${mode === "browse" ? "active" : ""}`}
            onClick={() => setMode("browse")}
          >
            Browse terms ({GLOSSARY.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "flashcards"}
            className={`filter-tab whitespace-nowrap ${mode === "flashcards" ? "active" : ""}`}
            onClick={() => setMode("flashcards")}
          >
            Flashcards
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "quiz"}
            className={`filter-tab whitespace-nowrap ${mode === "quiz" ? "active" : ""}`}
            onClick={() => setMode("quiz")}
          >
            Quiz mode
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "missed"}
            className={`filter-tab whitespace-nowrap ${mode === "missed" ? "active" : ""}`}
            onClick={() => setMode("missed")}
          >
            Review missed ({missedEntries.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground tabular-nums">
          <span className="inline-flex items-center gap-1 font-medium text-saving">
            <Award size={13} aria-hidden="true" />
            Mastered: {masteredSet.size}/{GLOSSARY.length}
          </span>
          <span className="inline-flex items-center gap-1 font-medium text-money-text">
            <Flame size={13} aria-hidden="true" />
            Best streak: {profile.glossaryBestStreak}
          </span>
          {(mode === "quiz" || mode === "missed") && (
            <span>
              Session: {correctCount}/{answeredCount}
            </span>
          )}
        </div>
      </div>

      {mode === "flashcards" ? (
        <article className="mx-auto w-full max-w-2xl rounded-2xl border border-border bg-card p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-foreground tabular-nums">
              <Layers size={15} className="text-primary" aria-hidden="true" />
              <span>
                Card {(cardIndex % cardOrder.length) + 1} of {cardOrder.length}
              </span>
              {masteredSet.has(currentCard.term) && <span className="text-saving">· Mastered</span>}
              {missedSet.has(currentCard.term) && <span className="text-risk">· Needs review</span>}
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-10 whitespace-nowrap"
              onClick={shuffleDeck}
            >
              <Shuffle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Shuffle</span>
            </Button>
          </div>

          <button
            type="button"
            onClick={() => setCardFlipped((f) => !f)}
            aria-label={cardFlipped ? "Show term front" : "Reveal definition"}
            className="mt-4 flex min-h-[220px] w-full flex-col items-center justify-center rounded-xl border border-border bg-surface-1 p-6 text-center transition hover:border-primary/60"
          >
            <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              {cardFlipped ? "Definition — tap to show term" : "Term — tap to reveal definition"}
            </span>
            {cardFlipped ? (
              <p className="mt-3 m-0 text-sm leading-relaxed text-foreground sm:text-base">
                {currentCard.def}
              </p>
            ) : (
              <h2 className="mt-3 m-0 text-2xl font-bold text-foreground sm:text-3xl">
                {currentCard.term}
              </h2>
            )}
          </button>

          <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <Button
              type="button"
              variant="outline"
              className="min-h-11 whitespace-nowrap"
              onClick={() => {
                setCardFlipped(false);
                setCardIndex((i) => (i - 1 + cardOrder.length) % cardOrder.length);
              }}
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Prev</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              className="min-h-11 whitespace-nowrap text-risk"
              onClick={() => markCardStatus(false)}
            >
              Needs review
            </Button>
            <Button
              type="button"
              className="min-h-11 whitespace-nowrap"
              onClick={() => markCardStatus(true)}
            >
              Mark known
            </Button>
            <Button
              type="button"
              variant="outline"
              className="min-h-11 whitespace-nowrap"
              onClick={() => {
                setCardFlipped(false);
                setCardIndex((i) => (i + 1) % cardOrder.length);
              }}
            >
              <span>Next</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </article>
      ) : mode !== "browse" ? (
        currentQuestion === null ? (
          <article className="rounded-xl border border-border bg-card p-6 text-center">
            <CheckCircle2 size={24} className="mx-auto text-saving" aria-hidden="true" />
            <h2 className="mt-3 text-lg font-semibold text-foreground">
              Zero missed terms waiting for review
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Any term you miss in Quiz mode is queued here automatically until you answer it
              correctly.
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <Button type="button" size="sm" onClick={() => setMode("quiz")}>
                Practice full quiz <ArrowRight className="h-3.5 w-3.5" />
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={() => setMode("browse")}>
                Browse all {GLOSSARY.length} terms
              </Button>
            </div>
          </article>
        ) : (
          <article className="rounded-xl border border-border bg-card p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
              <p className="eyebrow mb-0">
                {mode === "missed"
                  ? `Missed-Term Drill (${missedEntries.length} in queue)`
                  : "Definition Recall"}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <Button type="button" variant="outline" size="sm" onClick={restartQuiz}>
                  <RotateCcw className="h-3.5 w-3.5" /> Reset session
                </Button>
                {(masteredSet.size > 0 || missedSet.size > 0) && (
                  <Button type="button" variant="outline" size="sm" onClick={resetMastery}>
                    Clear mastery
                  </Button>
                )}
              </div>
            </div>
            <h2 className="mt-4 text-lg font-semibold leading-snug">
              Which TokenOps term matches this definition?
            </h2>
            <p className="mt-2 rounded-lg border border-border bg-surface-1 p-4 text-sm leading-relaxed text-foreground">
              {currentQuestion.def}
            </p>

            <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
              {quizOptions.map((option) => {
                const isPicked = selectedTerm === option.term;
                const isCorrect = option.term === currentQuestion.term;
                const showOutcome = selectedTerm !== null;
                return (
                  <button
                    key={option.term}
                    type="button"
                    disabled={showOutcome}
                    onClick={() => answerQuiz(option.term)}
                    className={cn(
                      "rounded-lg border px-4 py-3 text-left text-sm font-medium transition",
                      !showOutcome &&
                        "border-border bg-surface-1 hover:border-primary/60 hover:bg-surface-2",
                      showOutcome && isCorrect && "border-saving bg-saving-fill text-saving",
                      showOutcome && isPicked && !isCorrect && "border-risk bg-card text-risk",
                      showOutcome &&
                        !isCorrect &&
                        !isPicked &&
                        "border-border bg-card text-muted-foreground opacity-70",
                    )}
                  >
                    {option.term}
                  </button>
                );
              })}
            </div>

            {selectedTerm !== null && (
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                <p className="m-0 text-sm">
                  {selectedTerm === currentQuestion.term ? (
                    <span className="font-semibold text-saving">
                      Correct — {currentQuestion.term} marked mastered.
                    </span>
                  ) : (
                    <span>
                      <span className="font-semibold text-risk">Queued for review.</span> Correct
                      answer: <strong className="text-foreground">{currentQuestion.term}</strong>.
                    </span>
                  )}
                </p>
                <Button type="button" size="sm" onClick={nextQuestion}>
                  Next term <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            )}
          </article>
        )
      ) : (
        <>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              className="glossary-search pl-10"
              placeholder={`Search ${GLOSSARY.length} terms (e.g. caching, RAG, gateway, chargeback)…`}
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>

          {grouped.length === 0 && (
            <p className="text-sm text-muted-foreground">No terms match &ldquo;{q}&rdquo;.</p>
          )}

          {grouped.map(([letter, items]) => (
            <div key={letter}>
              <div className="glossary-letter">{letter}</div>
              <div className="glossary-grid">
                {items.map((e) => (
                  <article key={e.term} className="glossary-item">
                    <h3>{e.term}</h3>
                    <p>{e.def}</p>
                  </article>
                ))}
              </div>
            </div>
          ))}
        </>
      )}
    </section>
  );
}
