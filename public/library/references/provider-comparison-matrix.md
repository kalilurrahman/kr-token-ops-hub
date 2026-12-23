<!-- AUTO-GENERATED FROM data/pricing.json — DO NOT HAND-EDIT.
     Run `node scripts/gen-pricing-tables.mjs` after editing pricing.json.
     Pipeline and SLA: data/README.md. -->

# LLM Provider Comparison Matrix

> **Snapshot of `data/pricing.json` (v2026.12) — reviewed 2026-12-22.**
> Regenerated from the dataset; edit `data/pricing.json` to correct.
> **Live changelog:** [data/pricing-changelog.md](https://github.com/kalilurrahman/kr-token-ops-hub/blob/main/data/pricing-changelog.md).

---

## Per-Token Pricing (USD per 1M tokens)

| Provider        | Model                 | Access      | Input  | Cached Input | Output | Context   | Tier       |
| --------------- | --------------------- | ----------- | ------ | ------------ | ------ | --------- | ---------- |
| **OpenAI**      | GPT-6.3 Astra         | Proprietary | $8     | $0.4         | $40    | 1.05M     | Frontier   |
| **OpenAI**      | GPT-6.2 Sol           | Proprietary | $2     | $0.1         | $10    | 1.05M     | Mid        |
| **OpenAI**      | GPT-6.1 Terra         | Proprietary | $1     | $0.05        | $5     | 1.05M     | Mid        |
| **OpenAI**      | GPT-6 Luna            | Proprietary | $0.1   | $0.01        | $0.5   | 1.05M     | Cheap      |
| **OpenAI**      | GPT-6 Astra           | Proprietary | $10    | $1           | $50    | 1.05M     | Frontier   |
| **OpenAI**      | GPT-5.6 Sol           | Proprietary | $5     | $0.5         | $30    | 1.05M     | Frontier   |
| **OpenAI**      | GPT-5.6 Terra         | Proprietary | $2     | $0.2         | $12    | 1.05M     | Mid        |
| **OpenAI**      | GPT-5.6 Luna          | Proprietary | $0.2   | $0.02        | $1.2   | 1.05M     | Cheap      |
| **OpenAI**      | gpt-oss-120b          | Open source | —      | —            | —      | 128K      | Open model |
| **OpenAI**      | gpt-oss-20b           | Open source | —      | —            | —      | 128K      | Open model |
| **Anthropic**   | Claude Fable 5.2      | Proprietary | $8     | $0.2         | $40    | 1M        | Frontier   |
| **Anthropic**   | Claude Opus 5.6       | Proprietary | $4     | $0.2         | $20    | 1M        | Frontier   |
| **Anthropic**   | Claude Sonnet 5.6     | Proprietary | $2     | $0.1         | $10    | 1M        | Mid        |
| **Anthropic**   | Claude Haiku 5.5      | Proprietary | $0.1   | $0.01        | $0.5   | 1M        | Cheap      |
| **Anthropic**   | Claude Fable 5.1      | Proprietary | $10    | $0.25        | $50    | 1M        | Frontier   |
| **Anthropic**   | Claude Opus 5         | Proprietary | $5     | $0.5         | $25    | 1M        | Frontier   |
| **Anthropic**   | Claude Sonnet 5       | Proprietary | $2     | $0.2         | $10    | 1M        | Mid        |
| **Anthropic**   | Claude Haiku 4.5      | Proprietary | $1     | $0.1         | $5     | 200K      | Cheap      |
| **Google**      | Gemini Helium         | Proprietary | $1.5   | $0.075       | $7.5   | 1.048576M | Mid        |
| **Google**      | Gemini 4 Carbon       | Proprietary | $4     | $0.2         | $20    | 1.048576M | Frontier   |
| **Google**      | Gemini 3.1 Pro        | Proprietary | $2     | $0.2         | $12    | 1M        | Frontier   |
| **Google**      | Gemini 3.8 Flash      | Proprietary | $0.75  | $0.075       | $3.75  | 1.048576M | Mid        |
| **Google**      | Gemini 3.1 Flash-Lite | Proprietary | $0.3   | $0.03        | $2.5   | 1.048576M | Cheap      |
| **Google**      | Gemini 4 Hydrogen     | Proprietary | $1.5   | $0.075       | $7.5   | 1.048576M | Mid        |
| **Google**      | Gemini 4 Argon        | Proprietary | $4     | $0.2         | $20    | 1.048576M | Frontier   |
| **DeepSeek**    | DeepSeek V4 Pro       | Open weight | —      | —            | —      | 1M        | Open model |
| **DeepSeek**    | DeepSeek V4 Flash     | Open weight | —      | —            | —      | 1M        | Open model |
| **Meta**        | Llama 4 Scout         | Open weight | —      | —            | —      | 10M       | Open model |
| **Meta**        | Llama 4 Maverick      | Open weight | —      | —            | —      | 1M        | Open model |
| **Qwen**        | Qwen3.8-Flash-Next    | Open weight | —      | —            | —      | 262.144K  | Open model |
| **Mistral AI**  | Mistral Large         | Proprietary | $2     | —            | $6     | 128K      | Frontier   |
| **Mistral AI**  | Ministral 8B          | Open weight | —      | —            | —      | 128K      | Open model |
| **TypeSafe AI** | Jev 1.14              | Proprietary | $0.042 | —            | $0     | 64K       | decision   |

### Batch API discounts

| Provider  | Batch discount | SLA  |
| --------- | -------------- | ---- |
| OpenAI    | 50% off        | ~24h |
| Anthropic | 50% off        | ~24h |
| Google    | 50% off        | ~24h |

### Prompt caching

- **OpenAI:** Automatic prefix caching with model-specific cached-input rates. GPT-6.x also bills cache writes (30-minute and 12-hour retention); include them in break-even maths.
- **Anthropic:** Explicit cache control; cache writes and reads are billed separately.
- **Google:** Cache reads are discounted 95%. From 12/01/2027 cache writes on Gemini 4 models cost 1.25x base input with a default five-minute minimum retention; verify region and tier.
- **DeepSeek:** Hosted cache rates and availability vary by endpoint; self-hosting is compute-priced.
- **Meta:** No universal token price; rates depend on cloud host or owned infrastructure.
- **Qwen:** No universal token price for downloaded weights; hosted rates vary.
- **Mistral AI:** API and self-deployment options differ by model and licence.
- **TypeSafe AI:** Typed decision API, not a text generator. Input-only pricing; no assumed batch or cache discount.

## Reading open-model costs

A dash for token price means there is no universal vendor API rate for the downloadable weights. It does **not** mean inference is free. Use the site's open-model infrastructure calculator with measured throughput, utilisation, accelerator, platform, and operations costs.

Open weight means model parameters are downloadable under model-specific terms. Open source is reserved here for permissively licensed releases; always review the exact model card and acceptable-use terms.

---

## Provider pricing pages

| Provider    | URL                                                      |
| ----------- | -------------------------------------------------------- |
| OpenAI      | https://developers.openai.com/api/docs/pricing           |
| Anthropic   | https://platform.claude.com/docs/en/about-claude/pricing |
| Google      | https://ai.google.dev/gemini-api/docs/pricing            |
| DeepSeek    | https://api-docs.deepseek.com/quick_start/pricing        |
| Meta        | https://llama.com/llama4/license                         |
| Qwen        | https://huggingface.co/Qwen                              |
| Mistral AI  | https://mistral.ai/pricing                               |
| TypeSafe AI | https://docs.typesafe.ai/models                          |
