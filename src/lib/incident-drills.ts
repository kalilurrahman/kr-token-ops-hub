export type DrillDifficulty = "Core" | "Staff" | "Principal";

export interface DrillOption {
  id: string;
  label: string;
  rationale: string;
  isOptimal: boolean;
}

export interface DrillQuestion {
  id: string;
  prompt: string;
  options: readonly DrillOption[];
}

export interface IncidentDrill {
  id: string;
  code: string;
  title: string;
  difficulty: DrillDifficulty;
  durationMin: number;
  symptomSummary: string;
  monthlyWasteUsd: number;
  telemetry: readonly { metric: string; baseline: string; incident: string }[];
  remediationHref: string;
  remediationLabel: string;
  questions: readonly DrillQuestion[];
}

export const INCIDENT_DRILLS: readonly IncidentDrill[] = [
  {
    id: "cache-miss-storm",
    code: "INC-01",
    title: "The 3 AM Cache-Miss Storm",
    difficulty: "Core",
    durationMin: 4,
    symptomSummary:
      "Daily input token spend jumped 4.6x overnight after a minor prompt refactor with zero traffic increase.",
    monthlyWasteUsd: 42_000,
    telemetry: [
      { metric: "Daily requests", baseline: "480,000", incident: "482,100" },
      { metric: "Prompt cache hit rate", baseline: "81%", incident: "4%" },
      { metric: "Cache write tokens / day", baseline: "210M", incident: "4.1B" },
      {
        metric: "First 2 lines of system prompt",
        baseline: "Static policy",
        incident: "ISO timestamp + request_id",
      },
    ],
    remediationHref: "/governance",
    remediationLabel: "Inspect prefix in Prompt Linter",
    questions: [
      {
        id: "root-cause",
        prompt: "What caused the 4.6x input bill jump?",
        options: [
          {
            id: "a",
            label: "Provider silently raised cached-read rates by 4x.",
            rationale:
              "Request volume is flat and cache hit rate collapsed from 81% to 4% — the miss happened in your prompt prefix.",
            isOptimal: false,
          },
          {
            id: "b",
            label:
              "Dynamic timestamp and request_id at line 1 invalidated every prefix hash and triggered full cache writes.",
            rationale:
              "Prefix caching requires exact byte-for-byte matches from token 0. Dynamic head fields turn cheap reads into full or surcharge cache writes.",
            isOptimal: true,
          },
          {
            id: "c",
            label: "Output tokens silently inflated inside tool calls.",
            rationale:
              "Telemetry shows cache-write volume exploded nearly 20x, pinpointing the input prefix.",
            isOptimal: false,
          },
        ],
      },
      {
        id: "fix",
        prompt: "Which change restores savings permanently without breaking traceability?",
        options: [
          {
            id: "a",
            label:
              "Move timestamp and request_id to the dynamic user message tail and add a GitHub PR cache-regression gate.",
            rationale:
              "Keeps the static prefix frozen for 75–90% read discounts and catches future dynamic-head regressions before merge.",
            isOptimal: true,
          },
          {
            id: "b",
            label: "Switch to a 1-hour cache TTL while keeping the timestamp at line 1.",
            rationale:
              "Longer TTLs increase the cache-write surcharge and still miss on every unique request_id.",
            isOptimal: false,
          },
          {
            id: "c",
            label: "Disable prompt caching entirely to avoid write surcharges.",
            rationale:
              "Disabling cache locks you into 100% full input pricing instead of recovering the 81% hit rate.",
            isOptimal: false,
          },
        ],
      },
    ],
  },
  {
    id: "reasoning-token-spike",
    code: "INC-02",
    title: "Hidden Always-On Reasoning Tax",
    difficulty: "Core",
    durationMin: 4,
    symptomSummary:
      "After migrating a ticket triage worker to an always-on thinking model, visible JSON outputs stayed 120 tokens, yet output billing jumped 7.2x.",
    monthlyWasteUsd: 29_500,
    telemetry: [
      { metric: "Visible output tokens / call", baseline: "118", incident: "121" },
      { metric: "Hidden reasoning tokens / call", baseline: "0", incident: "840" },
      { metric: "Billing tier for thinking tokens", baseline: "N/A", incident: "Full output rate" },
      { metric: "Classification accuracy lift", baseline: "96.4%", incident: "96.6%" },
    ],
    remediationHref: "/calculator#reasoning-tax",
    remediationLabel: "Model Reasoning Tax",
    questions: [
      {
        id: "root-cause",
        prompt: "Why did output spend jump 7.2x when JSON responses stayed ~120 tokens?",
        options: [
          {
            id: "a",
            label:
              "Always-on internal thinking tokens are billed at full output rates even when hidden from the response body.",
            rationale:
              "121 visible + 840 hidden = 961 billed output tokens per call — nearly 8x the original baseline.",
            isOptimal: true,
          },
          {
            id: "b",
            label: "JSON whitespace keys counted as input tokens.",
            rationale:
              "Visible output barely moved (118 → 121); the bill spike sits in billed hidden reasoning tokens.",
            isOptimal: false,
          },
          {
            id: "c",
            label: "The provider double-billed failed TLS handshakes.",
            rationale: "The telemetry explicitly records 840 hidden reasoning tokens per call.",
            isOptimal: false,
          },
        ],
      },
      {
        id: "fix",
        prompt: "What is the best engineering fix for a +0.2% accuracy task?",
        options: [
          {
            id: "a",
            label:
              "Route routine triage to a utility/typed-decision model or cap thinking effort to minimal, keeping frontier reasoning only for low-confidence escalations.",
            rationale:
              "Eliminates ~85% of output spend while holding 96.4%+ accuracy via targeted escalation.",
            isOptimal: true,
          },
          {
            id: "b",
            label: "Use Caveman prompt compression on the 100-token system prompt.",
            rationale:
              "Compressing input saves pennies when 87% of spend is hidden output reasoning.",
            isOptimal: false,
          },
          {
            id: "c",
            label: "Double max_output_tokens so reasoning never truncates.",
            rationale: "Raising the cap makes worst-case reasoning loops even more expensive.",
            isOptimal: false,
          },
        ],
      },
    ],
  },
  {
    id: "context-cliff-repricing",
    code: "INC-03",
    title: "The 10K-Token Cliff Disaster",
    difficulty: "Staff",
    durationMin: 5,
    symptomSummary:
      "Adding a 12K-token FAQ appendix pushed long RAG calls from 195K to 207K input tokens — and the entire batch doubled in cost.",
    monthlyWasteUsd: 38_400,
    telemetry: [
      { metric: "Avg input tokens / call", baseline: "195,000", incident: "207,000 (+6%)" },
      { metric: "Provider long-context cliff", baseline: "200,000 tok", incident: "200,000 tok" },
      {
        metric: "Effective input rate",
        baseline: "$2.00 / 1M",
        incident: "$4.00 / 1M (whole request)",
      },
      {
        metric: "Effective output rate",
        baseline: "$10.00 / 1M",
        incident: "$15.00 / 1M (whole request)",
      },
    ],
    remediationHref: "/calculator#context-cliff",
    remediationLabel: "Simulate Long-Context Cliff",
    questions: [
      {
        id: "diagnosis",
        prompt: "Why did a 6% input increase double the monthly invoice?",
        options: [
          {
            id: "a",
            label: "Only the extra 7K tokens were billed at 2x.",
            rationale: "If only overflow tokens repriced, the bill would rise ~13%, not 100%.",
            isOptimal: false,
          },
          {
            id: "b",
            label:
              "Crossing the 200K threshold repriced ALL 207K input tokens and ALL output tokens at the long-context tier.",
            rationale:
              "Context cliffs are non-linear step functions; staying 1K below the cliff cuts unit price in half.",
            isOptimal: true,
          },
          {
            id: "c",
            label: "Embeddings storage fees tripled simultaneously.",
            rationale:
              "Telemetry confirms the request crossed the 200K cliff and repriced the entire call.",
            isOptimal: false,
          },
        ],
      },
      {
        id: "fix",
        prompt: "Which architecture prevents cliff breaches permanently?",
        options: [
          {
            id: "a",
            label:
              "Add pre-flight token budgeting + rerank top-20 → top-5 chunks + gateway compaction rule below 90% of the cliff.",
            rationale:
              "Drops typical payloads well below 200K and enforces an automated safety ceiling before the cliff.",
            isOptimal: true,
          },
          {
            id: "b",
            label: "Split the FAQ appendix into two identical requests per user query.",
            rationale:
              "Doubling request volume adds output duplication and often matches or exceeds the cliff cost.",
            isOptimal: false,
          },
          {
            id: "c",
            label: "Leave the appendix attached and absorb the tier increase.",
            rationale:
              "Paying 2x on 195K already-working context for an unranked 12K appendix destroys margin.",
            isOptimal: false,
          },
        ],
      },
    ],
  },
  {
    id: "mcp-schema-fanout",
    code: "INC-04",
    title: "Multi-Agent MCP Schema Explosion",
    difficulty: "Staff",
    durationMin: 5,
    symptomSummary:
      "Your coding assistant connected 45 MCP tools and added 3 parallel sub-agents. Input spend spiked 5.8x with no increase in customer sessions.",
    monthlyWasteUsd: 54_000,
    telemetry: [
      { metric: "Connected MCP tools / turn", baseline: "6", incident: "45" },
      { metric: "Avg tool JSON schema size", baseline: "280 tok", incident: "340 tok" },
      {
        metric: "Turns × sub-agent fan-out",
        baseline: "8 × 1 = 8 calls",
        incident: "8 × 3 = 24 calls",
      },
      {
        metric: "Schema tokens / workflow run",
        baseline: "13,440 tok",
        incident: "367,200 tok (27×)",
      },
    ],
    remediationHref: "/calculator#mcp-fanout",
    remediationLabel: "Simulate MCP Fan-Out",
    questions: [
      {
        id: "driver",
        prompt: "What amplifies MCP tool cost in multi-agent systems?",
        options: [
          {
            id: "a",
            label:
              "Every tool schema is resent on every turn AND multiplied across every spawned sub-agent.",
            rationale:
              "45 tools × 340 tok × 8 turns × 3 agents turns modest JSON definitions into 367K input tokens per run.",
            isOptimal: true,
          },
          {
            id: "b",
            label: "MCP charges a flat $0.05 licensing fee per tool registered.",
            rationale:
              "The cost driver is repeated JSON schema token injection multiplied by turns and fan-out.",
            isOptimal: false,
          },
          {
            id: "c",
            label: "JSON schemas are billed at the output token rate.",
            rationale:
              "Schemas are billed as input tokens — still devastating when multiplied 24x per workflow.",
            isOptimal: false,
          },
        ],
      },
      {
        id: "fix",
        prompt: "Which mitigation cuts tool-schema tax 70–85% while keeping tool accuracy high?",
        options: [
          {
            id: "a",
            label:
              "Enable lazy intent-based tool discovery (load 5–6 tools), prune verbose descriptions, and cache the static tool block.",
            rationale:
              "Removes unused schemas from sub-agents and shrinks context distraction simultaneously.",
            isOptimal: true,
          },
          {
            id: "b",
            label: "Add 2 more critic sub-agents to verify the selected tool.",
            rationale: "More fan-out multiplies the schema tax further.",
            isOptimal: false,
          },
          {
            id: "c",
            label: "Convert all tool descriptions into XML comments.",
            rationale: "XML tags generally use more tokens than concise JSON prose.",
            isOptimal: false,
          },
        ],
      },
    ],
  },
  {
    id: "saas-power-user-inversion",
    code: "INC-05",
    title: "Negative-Margin Power-User Cohort",
    difficulty: "Principal",
    durationMin: 5,
    symptomSummary:
      "Overall seat gross margin looks acceptable at 62%, but Finance flags that AI COGS rose twice as fast as ARR after Enterprise self-serve launched.",
    monthlyWasteUsd: 61_200,
    telemetry: [
      { metric: "Flat seat price", baseline: "$49 / mo", incident: "$49 / mo" },
      { metric: "Median user AI COGS", baseline: "$3.40 / seat", incident: "$3.80 / seat" },
      {
        metric: "Top 5% power-user AI COGS",
        baseline: "$19 / seat",
        incident: "$118 / seat (-141% margin)",
      },
      { metric: "Power-user share of total tokens", baseline: "24%", incident: "52%" },
    ],
    remediationHref: "/calculator#saas-margin-stress",
    remediationLabel: "Stress-Test SaaS Margins",
    questions: [
      {
        id: "insight",
        prompt: "Why did blended margin hide a severe commercial risk?",
        options: [
          {
            id: "a",
            label:
              "Because averages mask power-law token consumption where the top 5% burn $118/mo on a $49 flat seat.",
            rationale:
              "As your best customers adopt deeper agent loops, their growth actively destroys contribution margin.",
            isOptimal: true,
          },
          {
            id: "b",
            label: "Because Finance forgot to depreciate API keys.",
            rationale: "API tokens are variable COGS, not depreciable capital assets.",
            isOptimal: false,
          },
          {
            id: "c",
            label: "Because median usage jumped 10x.",
            rationale:
              "Median usage only moved from $3.40 to $3.80; the skew is concentrated in the top 5%.",
            isOptimal: false,
          },
        ],
      },
      {
        id: "pricing",
        prompt:
          "What commercial + engineering package restores 75%+ gross margins without churning median users?",
        options: [
          {
            id: "a",
            label:
              "Set an included fair-use token allowance covering ~90% of seats, add metered overage credit packs, and cascade routine turns to utility models.",
            rationale:
              "Protects median-user experience while monetizing heavy automation proportionally to its COGS.",
            isOptimal: true,
          },
          {
            id: "b",
            label: "Raise flat seat pricing 2.5x for all customers tomorrow.",
            rationale: "Punishes the 95% profitable cohort and triggers unnecessary churn.",
            isOptimal: false,
          },
          {
            id: "c",
            label: "Hide the AI feature behind a manual support ticket.",
            rationale: "Kills product adoption instead of fixing unit economics.",
            isOptimal: false,
          },
        ],
      },
    ],
  },
  {
    id: "voice-realtime-silence",
    code: "INC-06",
    title: "Voice Realtime Silence Blowout",
    difficulty: "Principal",
    durationMin: 4,
    symptomSummary:
      "A 6-minute support call on native speech-to-speech costs $0.78/min instead of the projected $0.09/min.",
    monthlyWasteUsd: 33_800,
    telemetry: [
      {
        metric: "Server VAD gating",
        baseline: "Enabled",
        incident: "Disabled (streaming silence)",
      },
      {
        metric: "Session audio context window",
        baseline: "Sliding (1.3×)",
        incident: "Unbounded (2.8×)",
      },
      { metric: "Active caller speech share", baseline: "42%", incident: "42%" },
      { metric: "Latency requirement (IVR FAQ)", baseline: "<1,100 ms", incident: "<1,100 ms" },
    ],
    remediationHref: "/calculator#voice-realtime",
    remediationLabel: "Model Voice Realtime",
    questions: [
      {
        id: "cause",
        prompt: "What combined to push audio spend 8× above plan?",
        options: [
          {
            id: "a",
            label:
              "Streaming silence frames without server VAD plus quadratic uncompacted multi-turn audio history.",
            rationale:
              "Audio tokens compound rapidly when idle background noise and full call history are resent every turn.",
            isOptimal: true,
          },
          {
            id: "b",
            label: "TTS characters are charged twice on stereo mics.",
            rationale: "Telemetry flags disabled VAD and unbounded 2.8x audio context compounding.",
            isOptimal: false,
          },
          {
            id: "c",
            label: "Call duration doubled to 12 minutes.",
            rationale: "The call remained 6 minutes; per-minute COGS jumped 8x.",
            isOptimal: false,
          },
        ],
      },
      {
        id: "fix",
        prompt:
          "Given a <1,100ms latency budget for deterministic FAQ/IVR calls, what cuts unit cost fastest?",
        options: [
          {
            id: "a",
            label:
              "Re-enable server VAD + sliding audio compaction, and route deterministic IVR queues to a cascaded STT + cached Text LLM + TTS pipeline.",
            rationale:
              "Cascaded pipelines are typically 4–8× cheaper than flagship native audio while easily clearing 1,100ms.",
            isOptimal: true,
          },
          {
            id: "b",
            label: "Switch callers from 16kHz audio to 48kHz audio.",
            rationale: "Higher bitrate does not fix disabled VAD or unbounded context history.",
            isOptimal: false,
          },
          {
            id: "c",
            label: "Keep full raw audio history for audit compliance inside the LLM prompt.",
            rationale:
              "Store audio recordings in object storage (S3/GCS), never inside the live LLM context window.",
            isOptimal: false,
          },
        ],
      },
    ],
  },
];

export function scoreDrillAttempt(
  drill: IncidentDrill,
  selections: Record<string, string>,
): { correct: number; total: number; scorePct: number; passed: boolean } {
  const total = drill.questions.length;
  let correct = 0;
  for (const question of drill.questions) {
    const picked = selections[question.id];
    const match = question.options.find((opt) => opt.id === picked);
    if (match?.isOptimal) correct += 1;
  }
  const scorePct = total > 0 ? Math.round((correct / total) * 100) : 0;
  return { correct, total, scorePct, passed: scorePct === 100 };
}

export function summarizeDrillCertification(bestScores: Record<string, number>): {
  passedCount: number;
  totalDrills: number;
  averageScorePct: number;
  badgeLabel: string;
} {
  const totalDrills = INCIDENT_DRILLS.length;
  let passedCount = 0;
  let scoreSum = 0;
  for (const drill of INCIDENT_DRILLS) {
    const s = Math.max(0, Math.min(100, bestScores[drill.id] ?? 0));
    scoreSum += s;
    if (s === 100) passedCount += 1;
  }
  const averageScorePct = totalDrills > 0 ? Math.round(scoreSum / totalDrills) : 0;
  const badgeLabel =
    passedCount === totalDrills
      ? "Certified TokenOps Incident Commander"
      : passedCount >= 3
        ? "TokenOps Practitioner"
        : passedCount >= 1
          ? "In Progress"
          : "Not Started";
  return { passedCount, totalDrills, averageScorePct, badgeLabel };
}
