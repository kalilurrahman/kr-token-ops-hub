import { Link } from "@tanstack/react-router";
import { ArrowRight, Library as LibraryIcon } from "lucide-react";
import { operatingPillars, playbook } from "@/tokenops/data";
import { LIB_HIGHLIGHTS, libCount } from "./home-data";

export function HomeInsights() {
  return (
    <>
      <section className="exec-summary">
        <div>
          <p className="eyebrow">Executive summary</p>
          <h2 style={{ marginBottom: 6 }}>
            TokenOps: operational intelligence for LLM token spend
          </h2>
          <p style={{ color: "var(--muted)", margin: 0 }}>
            Every LLM API call has a measurable cost. TokenOps makes that cost visible, predictable,
            and optimisable — applying FinOps-style discipline to four domains: visibility,
            allocation, optimisation, and governance.
          </p>
        </div>
        <table tabIndex={0}>
          <thead>
            <tr>
              <th>Pillar</th>
              <th>What it means</th>
              <th>Key metric</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                <strong>Visibility</strong>
              </td>
              <td>Tag every API call; join with billing</td>
              <td>Tagging coverage %</td>
            </tr>
            <tr>
              <td>
                <strong>Optimisation</strong>
              </td>
              <td>Compress prompts, route to cheap models, cache prefixes</td>
              <td>Cost per 1K calls</td>
            </tr>
            <tr>
              <td>
                <strong>Governance</strong>
              </td>
              <td>Budget guardrails, team chargebacks, monthly reviews</td>
              <td>Budget utilisation %</td>
            </tr>
          </tbody>
        </table>
        <div>
          <h3 style={{ marginBottom: 8 }}>Typical savings profile</h3>
          <table tabIndex={0}>
            <thead>
              <tr>
                <th>Technique</th>
                <th>Typical saving</th>
                <th>Effort</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Model routing (premium → nano for simple tasks)</td>
                <td>40–80%</td>
                <td>Medium</td>
              </tr>
              <tr>
                <td>Prompt caching (stable system prompts)</td>
                <td>50–90% on cached tokens</td>
                <td>Low</td>
              </tr>
              <tr>
                <td>Prompt compression (remove fluff &amp; redundancy)</td>
                <td>15–30%</td>
                <td>Low</td>
              </tr>
              <tr>
                <td>RAG chunk reduction (reranking, fewer docs)</td>
                <td>20–50%</td>
                <td>Medium</td>
              </tr>
              <tr>
                <td>Batch API for async workloads</td>
                <td>~50%</td>
                <td>Low</td>
              </tr>
              <tr>
                <td>Output constraints (structured JSON vs prose)</td>
                <td>10–40%</td>
                <td>Low</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section className="section-grid three">
        {operatingPillars.map(({ icon: Icon, title, body }) => (
          <article className="tile" key={title}>
            <Icon size={22} />
            <h3>{title}</h3>
            <p>{body}</p>
          </article>
        ))}
      </section>

      <section className="split-section">
        <div>
          <p className="eyebrow">From the guide</p>
          <h2>Token spend becomes urgent when it scales invisibly.</h2>
          <p>
            The guide frames the core problem clearly: token volume can grow exponentially while
            per-token prices decline only incrementally. Without deliberate tagging, logging, and
            allocation, token economics becomes a black box.
          </p>
        </div>
        <div className="timeline">
          {playbook.map((item, index) => (
            <div className="timeline-item" key={item.title}>
              <span>{index + 1}</span>
              <div>
                <h3>{item.title}</h3>
                <p>{item.body}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="starter-kit-banner">
        <div>
          <p className="eyebrow" style={{ marginBottom: 8 }}>
            Content library
          </p>
          <h3 style={{ fontSize: "1.6rem", marginBottom: 10 }}>
            <LibraryIcon size={22} style={{ verticalAlign: "middle", marginRight: 10 }} />
            {libCount} long-form artifacts, ready to use
          </h3>
          <p>
            Guides, playbooks, checklists, references, and operating templates covering everything
            from anomaly detection and gateway architecture to QBRs, RACI matrices, and vendor
            scorecards.
          </p>
          <div className="starter-kit-items">
            {LIB_HIGHLIGHTS.map(({ icon: Icon, label, count }) => (
              <span key={label}>
                <Icon size={12} /> {count} {label}
              </span>
            ))}
          </div>
        </div>
        <Link className="download-btn" to="/library" style={{ textDecoration: "none" }}>
          Browse library <ArrowRight size={16} />
        </Link>
      </section>

      <section className="section-grid three">
        {LIB_HIGHLIGHTS.map(({ icon: Icon, label, count, desc }) => (
          <article className="tile" key={label}>
            <Icon size={22} />
            <h3>
              {label} <span style={{ color: "var(--gold)", fontSize: "0.9rem" }}>· {count}</span>
            </h3>
            <p>{desc}</p>
          </article>
        ))}
      </section>
    </>
  );
}
