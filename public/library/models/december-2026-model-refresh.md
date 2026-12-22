# December 2026 model refresh: new flagships, new price floors, new billing rules

Official pricing and model pages checked 22/12/2026. Prices are USD per million tokens at standard rates, short-context tier, and exclude tools, regional premiums and subscriptions. Treat every figure as a dated snapshot and verify current provider terms before you commit a budget.

## What changed this month

| Date       | Provider  | Change                                                                                              | What it means for your bill                                |
| ---------- | --------- | --------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| 01/12/2026 | Google    | Gemini 4 Carbon and Argon introductory pricing ended; standard rate is $4 / $20                     | Cost per request on these routes doubled                   |
| 09/11/2026 | Anthropic | Claude Fable 5.2 released at $8 / $40, down from $10 / $50 on Fable 5.1                             | 20% lower list price for the top tier; cache reads $0.20   |
| 11/12/2026 | OpenAI    | GPT-6.3 Astra released at $8 / $40, the same rate as GPT-6.2 Astra                                  | 20% below GPT-6 Astra; cached input falls from $1 to $0.40 |
| 18/12/2026 | Google    | Gemini Helium released at $1.50 / $7.50, succeeding Gemini 4 Hydrogen                               | Same list price; any saving must come from fewer tokens    |
| 21/12/2026 | Anthropic | Claude Opus 5.6 ($4 / $20) and Sonnet 5.6 ($2 / $10) released at 5.5 prices                         | Opus-class work at 20% below Opus 5; thinking is always on |
| 01/01/2027 | Google    | Gemini 3.8 Flash introductory pricing ends; standard rate becomes $1.50 / $7.50                     | Budgets built on $0.75 / $3.75 double                      |
| 12/01/2027 | Google    | Cache writes on Gemini 4 models cost 1.25x base input, with a default five-minute minimum retention | Caching is no longer free to write; recompute break-even   |

## Current hosted line-up

| Model             | Input | Cached input | Output | Context | Start here when                                                   |
| ----------------- | ----- | ------------ | ------ | ------- | ----------------------------------------------------------------- |
| GPT-6.3 Astra     | $8    | $0.40        | $40    | 1.05M   | The hardest coding, design and research work justifies escalation |
| GPT-6.2 Sol       | $2    | $0.10        | $10    | 1.05M   | Professional work needs more than the everyday tier               |
| GPT-6.1 Terra     | $1    | $0.05        | $5     | 1.05M   | Balanced everyday generation                                      |
| GPT-6 Luna        | $0.10 | $0.01        | $0.50  | 1.05M   | Classification, extraction, routing                               |
| Claude Fable 5.2  | $8    | $0.20        | $40    | 1M      | Opus at higher effort still fails your evaluations                |
| Claude Opus 5.6   | $4    | $0.20        | $20    | 1M      | Long-running agentic coding and knowledge work                    |
| Claude Sonnet 5.6 | $2    | $0.10        | $10    | 1M      | Well-scoped, high-volume coding and agent tasks                   |
| Claude Haiku 5.5  | $0.10 | $0.01        | $0.50  | 1M      | Prompts up to 100,000 tokens; larger prompts reprice to $0.50     |
| Gemini 4 Carbon   | $4    | $0.20        | $20    | 1M      | Demanding reasoning and long decode                               |
| Gemini Helium     | $1.50 | $0.075       | $7.50  | 1M      | High-volume agents, parallel subagents, everyday tasks            |

Illustrative month of 10,000 requests with 2,000 input and 500 output tokens each, no caching, retries or tools:

| Route                             | Input | Output | Total   |
| --------------------------------- | ----- | ------ | ------- |
| GPT-6.3 Astra / Claude Fable 5.2  | $160  | $200   | $360.00 |
| Claude Opus 5.6 / Gemini 4 Carbon | $80   | $100   | $180.00 |
| Claude Sonnet 5.6 / GPT-6.2 Sol   | $40   | $50    | $90.00  |
| Gemini Helium                     | $30   | $37.50 | $67.50  |
| GPT-6.1 Terra                     | $20   | $25    | $45.00  |
| GPT-6 Luna / Claude Haiku 5.5     | $2    | $2.50  | $4.50   |

The spread between the top and bottom rows is 80x. That is the routing opportunity: every request sent to a flagship that a utility tier could have completed costs eighty times more than it needed to.

## Five billing rules that changed how you optimise

### 1. Cache writes now cost money on all three major providers

OpenAI's GPT-6.x family bills cache writes: $10 per million tokens for 30 minutes of retention and $20 for 12 hours on GPT-6.3 Astra, against $8 for uncached input. Anthropic continues to charge 1.25x input for five-minute writes and 2x for one-hour writes. Google joins them on 12/01/2027 at 1.25x. A prefix that is written and never read again is now a loss everywhere. Track the read-to-write ratio per prompt family, and only cache prefixes reused at least twice within the retention window.

### 2. Thinking is always on, and it is billed as output

Claude Opus 5.6, Sonnet 5.6 and Fable 5.2 use adaptive thinking that cannot be disabled; Sonnet 5.6 removed the setting that turned thinking off between tool calls. Gemini Helium defaults to its `high` thinking level. Control cost with the effort or thinking-level setting per route, not with a single global default: `minimal` or `low` for extraction and routing, higher levels only where evaluations show a quality gain.

### 3. Long-context cliffs reprice the whole request

Above 272,000 input tokens, GPT-6.3 Astra charges $16 / $60 on the entire request, not only the excess. Claude Haiku 5.5 reprices from $0.10 to $0.50 input above 100,000 tokens. Add an admission check before the call: trim, summarise or split requests that sit just over a boundary.

### 4. Long-running reasoning needs a hard budget

GPT-6.3 Astra's persistent reasoning can work on one task for up to 24 hours. Opus 5.6 is designed for multi-hour autonomous sessions. Neither has a natural stopping point that protects your budget. Set a token ceiling, a wall-clock limit and a turn budget per run, and alert on runs that exceed the 95th percentile of their workload.

### 5. Background tiers sit between standard and batch

OpenAI now prices eligible background requests 30% below standard for a two-hour completion window and 40% below for eight hours; Batch remains 50% below. Classify each workload by its real deadline. Many jobs sent at standard rates can tolerate two hours.

## Migration notes that affect cost

- **Structured outputs on Claude 5.6** no longer guarantee a schema match. Validate every response and budget for a bounded retry, or your accepted-output cost will drift upward silently.
- **GPT-6.3 Astra** does not support Pro mode or Ultrafast mode. Requests that set them must change tier; Fast mode costs twice the standard rate.
- **Gemini Helium** bills extracted PDF text only when you request it. The default sends page images alone, which changes the token count of document workloads.
- **Opus 5.6** requires 30-day data retention unless your organisation is eligible for zero data retention. Confirm this before routing regulated workloads to it.
- **Retired identifiers.** The December provider change logs report `gpt-5`, `gpt-5-mini`, `gpt-5-nano` and `o3` shut down on 11/12/2026, and `gemini-4-argon` requests routing to Gemini 4 Carbon from 15/12/2026. Pin model identifiers and audit configuration for aliases that now bill at a different rate.

## Vendor efficiency claims to test, not trust

Google states that Helium at its `high` setting produces more than 40% fewer output tokens than Hydrogen and lowers estimated coding costs by 20% to 30% at `medium`. The list price did not move, so the whole saving depends on your own token counts. Replay a representative sample on both models and compare cost per accepted task before you update a forecast.

## Open and low-cost models

Price trackers list several December releases with open weights at very low hosted rates, including Qwen4 35B-A3B, Mistral 5 Flash and Nano, and Amazon Ergo. Published rates differ between inference providers, and for Mistral 5 the trackers disagree with each other. TokenOps Atlas has not verified these against official pricing pages, so they are not in the calculators. Evaluate them with the open-model infrastructure calculator and the open-model selection checklist, and read the licence before deployment.

## Actions for this quarter

1. Re-run your routing evaluation against the new tiers. The December line-up puts Opus-class quality at $4 / $20 and a credible utility tier at $0.10 / $0.50.
2. Rebase every 2027 forecast that uses Gemini 3.8 Flash or an expired introductory rate.
3. Add cache-write cost to your caching dashboards and recompute break-even for each cached prefix.
4. Set per-route effort or thinking levels, and record them next to cost per accepted task.
5. Add token, time and turn ceilings to every long-running agent before enabling persistent reasoning.
6. Audit configuration for retired or re-routed model identifiers.

## Official sources

- [OpenAI API pricing](https://developers.openai.com/api/docs/pricing)
- [GPT-6.3 Astra model page](https://developers.openai.com/api/docs/models/gpt-6.3-astra)
- [Using GPT-6.3](https://developers.openai.com/api/docs/guides/latest-model)
- [Claude pricing](https://platform.claude.com/docs/en/about-claude/pricing)
- [Claude Opus 5.6 overview](https://platform.claude.com/docs/en/models/opus-5-6/overview)
- [Claude Sonnet 5.6 overview](https://platform.claude.com/docs/en/models/sonnet-5-6/overview)
- [Introducing Claude Opus 5.6 and Sonnet 5.6](https://www.anthropic.com/claude-opus-5-6-and-sonnet-5-6)
- [What's new in Claude Fable 5.2](https://platform.claude.com/docs/en/models/fable-5-2/whats-new-fable-5-2)
- [Gemini Developer API pricing](https://aistudio.google.com/docs/pricing)
- [Gemini API release notes](https://aistudio.google.com/docs/changelog)
- [Introducing Gemini Helium](https://blog.google/innovation-and-ai/models-and-research/gemini-models/introducing-gemini-helium/)
- [Gemini platform pricing on Google Cloud](https://cloud.google.com/model-garden/pricing)
