import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

export function GlossaryPointer() {
  return (
    <section className="hub-pane">
      <div className="hub-card">
        <h3>The glossary lives in one place</h3>
        <p>
          Every TokenOps term — tokens, caching, routing, RAG, gateways, governance, unit economics
          — is defined once in the canonical searchable glossary, so no definition can drift out of
          sync with another copy.
        </p>
        <p>
          <Link to="/glossary" className="hub-link">
            Open the TokenOps Glossary →
          </Link>
        </p>
      </div>
    </section>
  );
}

export function KeyConcepts() {
  return (
    <section className="hub-pane">
      <div className="hub-card">
        <KCSection title="What is TokenOps?">
          <p>
            TokenOps is the operational discipline of applying FinOps principles — visibility,
            allocation, optimization, and governance — to LLM token consumption. As AI workloads
            scale from pilot to production, token costs compound invisibly: a single feature at
            $4K/month can grow to $200K/month across teams without any single decision triggering
            the increase. TokenOps prevents that.
          </p>
        </KCSection>
        <KCSection title="The five cost layers">
          <ul>
            <li>
              <b>System prompt overhead (10–30%):</b> Every API call includes the full system
              prompt. At 100K daily calls with a 1,200-token prompt, that's 120M tokens/day before a
              single user query.
            </li>
            <li>
              <b>Context &amp; memory (20–50%):</b> RAG retrieves top-10 chunks but the model often
              needs 2–3. Conversation history grows linearly per turn, creating 5× cost inflation by
              turn 10.
            </li>
            <li>
              <b>Model selection:</b> Frontier models cost 50× more than open-source alternatives.
              Using GPT-4 for simple classification is common and expensive.
            </li>
            <li>
              <b>Output length (15–35%):</b> Output tokens cost 3–5× more than input. Unconstrained
              prompts generate 3,000 tokens where structured JSON would take 300.
            </li>
            <li>
              <b>Retry &amp; error overhead (5–20%):</b> A malformed JSON output triggering two
              retries consumes 4× the tokens intended for that request.
            </li>
          </ul>
        </KCSection>
        <KCSection title="Core optimization levers">
          <ul>
            <li>
              <b>Prompt compression:</b> 20–50% reduction — remove redundant instructions, compress
              examples, use templates.
            </li>
            <li>
              <b>Context trimming:</b> 30–60% reduction — sliding windows, conversation
              summarization, relevance-filtered RAG.
            </li>
            <li>
              <b>Model tiering:</b> 30–70% reduction — route classification to Llama, extraction to
              mid-tier, reasoning to frontier.
            </li>
            <li>
              <b>Semantic caching:</b> 40–80% reduction on high-repetition workloads — serve cached
              responses for semantically similar queries.
            </li>
            <li>
              <b>Batch processing:</b> 50% reduction — all providers offer half-price batch APIs for
              non-latency-sensitive work.
            </li>
            <li>
              <b>Output constraints:</b> 20–40% reduction — structured JSON output instead of
              free-form prose eliminates output variance.
            </li>
          </ul>
        </KCSection>
        <KCSection title="Key metrics to track">
          <ul>
            <li>
              <b>Token yield rate:</b> Valuable output tokens ÷ total consumed tokens × 100. Target:
              80%+
            </li>
            <li>
              <b>Cost per request:</b> Monitor daily — spikes indicate prompt growth or retry
              storms.
            </li>
            <li>
              <b>Blended cost per token:</b> Total cost ÷ total tokens. Track month-over-month.
            </li>
            <li>
              <b>Cache hit rate:</b> For FAQ workloads target 60–80%; for unique queries expect
              10–20%.
            </li>
            <li>
              <b>Token velocity:</b> Tokens/day. Should flatten or decline as optimization
              compounds.
            </li>
          </ul>
        </KCSection>
        <KCSection title="Governance essentials">
          <ul>
            <li>
              Assign every production LLM workload a monthly token budget with 80% soft alerts and
              100% hard limits.
            </li>
            <li>
              Tag all API calls with team, service, feature, environment, and cost center — at the
              gateway, not per-service.
            </li>
            <li>
              Run monthly cost reviews: actual vs. plan, optimization progress, next-priority
              targets.
            </li>
            <li>
              Include token cost estimates in architecture reviews before launching any AI feature.
            </li>
            <li>
              Start with showback (informational) for 90 days, then transition to chargeback once
              teams understand the system.
            </li>
          </ul>
        </KCSection>
        <div>
          <div className="hub-sec-title" style={{ marginTop: 8 }}>
            Relevant disciplines
          </div>
          <div className="hub-tag-row">
            {[
              "FinOps",
              "MLOps",
              "LLMOps",
              "Prompt engineering",
              "RAG optimization",
              "Model routing",
              "API gateway",
              "Semantic caching",
              "Unit economics",
              "Cost allocation",
              "Token budgets",
              "Observability",
            ].map((t) => (
              <span key={t} className="hub-tag">
                {t}
              </span>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function KCSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="hub-kc-section">
      <h2>{title}</h2>
      {children}
    </div>
  );
}
