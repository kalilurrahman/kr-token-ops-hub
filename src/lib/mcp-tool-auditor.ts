/**
 * Browser-safe pure analyzer for MCP (Model Context Protocol) server & OpenAI/Anthropic
 * tool-schema token bloat. Estimates token overhead per server/tool, detects common
 * schema bloat anti-patterns, generates a compacted JSON manifest, and prices monthly
 * spend across naive always-loaded, static-prefix cached, and deferred tool-search modes.
 */

export interface McpToolSchema {
  name: string;
  description?: string;
  server?: string;
  inputSchema?: Record<string, unknown>;
  parameters?: Record<string, unknown>;
}

export interface McpServerPreset {
  id: string;
  name: string;
  category: string;
  summary: string;
  tools: readonly McpToolSchema[];
}

export interface McpToolFinding {
  toolName: string;
  serverName: string;
  rawTokens: number;
  compactedTokens: number;
  savedTokens: number;
  descriptionChars: number;
  parameterCount: number;
  issues: string[];
  severity: "high" | "medium" | "low";
}

export interface McpServerBreakdown {
  serverName: string;
  toolCount: number;
  rawTokens: number;
  compactedTokens: number;
  savedTokens: number;
  sharePct: number;
}

export interface McpAuditInput {
  tools: readonly McpToolSchema[];
  turnsPerSession: number;
  monthlySessions: number;
  inputPricePerMtok: number;
  cachedInputPricePerMtok: number;
  cacheWritePricePerMtok: number;
  /** Fraction of turns that hit the static prefix cache (0–100). */
  cacheHitRatePct: number;
  /** Number of tools loaded on-demand when using deferred tool-search. */
  deferredActiveTools: number;
  /** Token overhead of a lightweight tool-index / search stub per turn. */
  toolSearchIndexTokens: number;
  enterpriseDiscountPct?: number;
}

export interface McpAuditResult {
  totalTools: number;
  totalRawTokens: number;
  totalCompactedTokens: number;
  pruningSavedTokens: number;
  pruningSavingsPct: number;
  deferredTokensPerTurn: number;
  deferredSavingsPct: number;
  naiveMonthlyUsd: number;
  cachedPrefixMonthlyUsd: number;
  deferredPrunedMonthlyUsd: number;
  savingsVsNaiveUsd: number;
  savingsVsNaivePct: number;
  servers: McpServerBreakdown[];
  findings: McpToolFinding[];
  compactedTools: McpToolSchema[];
  compactedJson: string;
}

export const MCP_SERVER_PRESETS: readonly McpServerPreset[] = [
  {
    id: "github-mcp",
    name: "GitHub MCP",
    category: "Code & VCS",
    summary: "Repos, PR diffs, code search, issues, and workflow dispatch schemas.",
    tools: [
      {
        server: "GitHub MCP",
        name: "github_search_repositories",
        description:
          "Search across public and private GitHub repositories using GitHub advanced search qualifiers including language, stars, topic, organization, fork status, and last pushed timestamp. Always paginate responsibly and narrow queries with org: qualifiers before fetching file trees.",
        inputSchema: {
          type: "object",
          properties: {
            query: {
              type: "string",
              description:
                "Full GitHub repository search query string supporting qualifiers like org:, language:, topic:, and archived:false.",
            },
            sort: {
              type: "string",
              enum: ["stars", "forks", "help-wanted-issues", "updated"],
              description: "Sort field for matching repositories; defaults to best match.",
            },
            order: {
              type: "string",
              enum: ["desc", "asc"],
              description: "Sort order direction when sort is provided.",
            },
            per_page: {
              type: "number",
              description: "Maximum results returned per page between 1 and 100.",
            },
            page: {
              type: "number",
              description: "1-indexed page number for paginated repository search results.",
            },
          },
          required: ["query"],
        },
      },
      {
        server: "GitHub MCP",
        name: "github_create_pull_request",
        description:
          "Create a new pull request from a head branch into a target base branch in a GitHub repository. Supports draft PR creation, maintainer edit permissions, detailed Markdown body templates, and automated issue linking references.",
        inputSchema: {
          type: "object",
          properties: {
            owner: { type: "string", description: "Repository owner username or organization." },
            repo: { type: "string", description: "Target repository name without .git suffix." },
            title: { type: "string", description: "Concise title for the new pull request." },
            head: {
              type: "string",
              description: "Name of the source branch containing proposed code changes.",
            },
            base: {
              type: "string",
              description: "Name of the target branch into which changes should be merged.",
            },
            body: {
              type: "string",
              description: "Markdown description summarizing context, testing steps, and risks.",
            },
            draft: {
              type: "boolean",
              description: "When true, opens the pull request in draft status.",
            },
            maintainer_can_modify: {
              type: "boolean",
              description: "Allows repository maintainers to push commits to the head branch.",
            },
          },
          required: ["owner", "repo", "title", "head", "base"],
        },
      },
      {
        server: "GitHub MCP",
        name: "github_get_pull_request_diff",
        description:
          "Retrieve unified diff hunks, changed file list, additions, deletions, and patch metadata for a pull request. Prefer filtering by file path glob to avoid overflowing context windows on lockfile updates.",
        inputSchema: {
          type: "object",
          properties: {
            owner: { type: "string", description: "Repository owner or organization slug." },
            repo: { type: "string", description: "Repository slug." },
            pull_number: { type: "number", description: "Numeric pull request identifier." },
            path_glob: {
              type: "string",
              description: "Optional glob filter limiting returned file patches.",
            },
            max_lines: {
              type: "number",
              description: "Hard cap on total unified diff lines returned in response.",
            },
          },
          required: ["owner", "repo", "pull_number"],
        },
      },
      {
        server: "GitHub MCP",
        name: "github_list_workflow_runs",
        description:
          "List GitHub Actions workflow runs for a repository with filtering by branch, actor, event trigger, status, conclusion, and date range to diagnose CI build failures.",
        inputSchema: {
          type: "object",
          properties: {
            owner: { type: "string", description: "Repository owner." },
            repo: { type: "string", description: "Repository name." },
            branch: { type: "string", description: "Filter runs triggered on a specific branch." },
            status: {
              type: "string",
              enum: [
                "completed",
                "action_required",
                "cancelled",
                "failure",
                "neutral",
                "skipped",
                "stale",
                "success",
                "timed_out",
                "in_progress",
                "queued",
                "requested",
                "waiting",
              ],
              description: "Workflow run lifecycle status or terminal conclusion.",
            },
            per_page: { type: "number", description: "Page size (1–100)." },
          },
          required: ["owner", "repo"],
        },
      },
    ],
  },
  {
    id: "slack-mcp",
    name: "Slack MCP",
    category: "Messaging",
    summary: "Channel search, thread readers, canvas updates, and message posting.",
    tools: [
      {
        server: "Slack MCP",
        name: "slack_search_messages",
        description:
          "Search Slack workspace messages across public and private channels using modifiers such as in:#channel, from:@user, before:, after:, and has:link. Returns matching snippets with thread timestamps and channel metadata.",
        inputSchema: {
          type: "object",
          properties: {
            query: {
              type: "string",
              description: "Slack search query text including optional channel or date modifiers.",
            },
            sort: {
              type: "string",
              enum: ["score", "timestamp"],
              description: "Order results by relevance score or chronological timestamp.",
            },
            sort_dir: {
              type: "string",
              enum: ["desc", "asc"],
              description: "Direction of sorting for search results.",
            },
            count: {
              type: "number",
              description: "Number of message matches to return (1–50).",
            },
          },
          required: ["query"],
        },
      },
      {
        server: "Slack MCP",
        name: "slack_post_message",
        description:
          "Post a formatted mrkdwn message or Block Kit payload to a Slack channel or direct message thread. Always confirm channel ID before broadcasting to incident or company-wide channels.",
        inputSchema: {
          type: "object",
          properties: {
            channel: { type: "string", description: "Slack channel ID (e.g. C01234567)." },
            text: { type: "string", description: "Primary mrkdwn body text for the message." },
            thread_ts: {
              type: "string",
              description: "Optional parent message timestamp to reply inside a thread.",
            },
            reply_broadcast: {
              type: "boolean",
              description: "Also post thread reply back to the main channel timeline.",
            },
            unfurl_links: {
              type: "boolean",
              description: "Enable or disable automatic link preview unfurling.",
            },
          },
          required: ["channel", "text"],
        },
      },
      {
        server: "Slack MCP",
        name: "slack_read_thread",
        description:
          "Fetch chronological replies in a Slack thread given a channel ID and parent timestamp, including author profile names, reactions, and attachment summaries.",
        inputSchema: {
          type: "object",
          properties: {
            channel: { type: "string", description: "Slack channel ID containing the thread." },
            ts: { type: "string", description: "Timestamp of the root thread message." },
            limit: { type: "number", description: "Maximum number of thread replies to fetch." },
            cursor: { type: "string", description: "Pagination cursor for long threads." },
          },
          required: ["channel", "ts"],
        },
      },
    ],
  },
  {
    id: "postgres-mcp",
    name: "Postgres MCP",
    category: "Database",
    summary: "Read-only SQL queries, schema inspection, explain plans, and table stats.",
    tools: [
      {
        server: "Postgres MCP",
        name: "postgres_run_readonly_query",
        description:
          "Execute a parameterized read-only SELECT query against the analytics Postgres replica inside a READ ONLY transaction with an enforced statement timeout and row limit. Never pass unescaped user strings directly into SQL.",
        inputSchema: {
          type: "object",
          properties: {
            sql: {
              type: "string",
              description: "Parameterized PostgreSQL SELECT statement using $1, $2 placeholders.",
            },
            params: {
              type: "array",
              items: { type: "string" },
              description: "Ordered positional parameter bindings for the query.",
            },
            max_rows: {
              type: "number",
              description: "Maximum rows returned before truncation (default 100, max 500).",
            },
            timeout_ms: {
              type: "number",
              description: "Statement timeout in milliseconds before cancelling execution.",
            },
          },
          required: ["sql"],
        },
      },
      {
        server: "Postgres MCP",
        name: "postgres_describe_schema",
        description:
          "Inspect tables, columns, primary keys, foreign keys, indexes, and row-count estimates in a PostgreSQL schema so queries reference exact column names.",
        inputSchema: {
          type: "object",
          properties: {
            schema: { type: "string", description: "Target schema name (default public)." },
            table_pattern: {
              type: "string",
              description: "Optional LIKE pattern restricting returned table names.",
            },
            include_indexes: {
              type: "boolean",
              description: "Include B-tree, GIN, and partial index definitions.",
            },
          },
        },
      },
      {
        server: "Postgres MCP",
        name: "postgres_explain_plan",
        description:
          "Run EXPLAIN (FORMAT JSON) on a candidate SELECT query to inspect planner cost, index scan usage, sequential scans, and estimated rows without mutating data.",
        inputSchema: {
          type: "object",
          properties: {
            sql: { type: "string", description: "Candidate SELECT SQL statement to explain." },
            analyze: {
              type: "boolean",
              description: "When true, runs EXPLAIN ANALYZE inside a rolled-back read transaction.",
            },
          },
          required: ["sql"],
        },
      },
    ],
  },
  {
    id: "jira-mcp",
    name: "Jira & Linear MCP",
    category: "Issue Tracking",
    summary: "JQL ticket search, sprint backlog triage, status transitions, and comments.",
    tools: [
      {
        server: "Jira & Linear MCP",
        name: "jira_search_issues",
        description:
          "Search Jira issues using JQL (Jira Query Language) with configurable field projections, sprint filters, assignee filters, priority levels, and changelog expansion.",
        inputSchema: {
          type: "object",
          properties: {
            jql: {
              type: "string",
              description: "Valid JQL expression (e.g. project = FINOPS AND status != Done).",
            },
            fields: {
              type: "array",
              items: { type: "string" },
              description: "Explicit list of Jira fields to project in order to minimize payload.",
            },
            max_results: {
              type: "number",
              description: "Maximum issue records to return per page (1–50).",
            },
            expand_changelog: {
              type: "boolean",
              description:
                "Include historical field transitions (increases response size sharply).",
            },
          },
          required: ["jql"],
        },
      },
      {
        server: "Jira & Linear MCP",
        name: "jira_transition_issue",
        description:
          "Transition an existing Jira issue to a new workflow status and optionally attach a structured resolution comment, assignee update, or sprint label.",
        inputSchema: {
          type: "object",
          properties: {
            issue_key: { type: "string", description: "Jira issue key such as PLAT-412." },
            transition_name: {
              type: "string",
              enum: [
                "Backlog",
                "Selected for Development",
                "In Progress",
                "In Review",
                "Blocked",
                "Done",
                "Won't Do",
              ],
              description: "Target workflow state name.",
            },
            comment: { type: "string", description: "Optional transition comment body." },
            assignee_account_id: {
              type: "string",
              description: "Optional Jira account ID for re-assignment.",
            },
          },
          required: ["issue_key", "transition_name"],
        },
      },
    ],
  },
  {
    id: "playwright-mcp",
    name: "Playwright Browser MCP",
    category: "Browser Automation",
    summary:
      "Navigation, DOM accessibility snapshots, click/type interactions, and network capture.",
    tools: [
      {
        server: "Playwright Browser MCP",
        name: "browser_navigate_and_snapshot",
        description:
          "Navigate the headless browser tab to a fully qualified URL, wait for the requested load lifecycle state, and return a structured accessibility tree snapshot with interactive element reference IDs.",
        inputSchema: {
          type: "object",
          properties: {
            url: { type: "string", description: "Destination HTTP or HTTPS URL to open." },
            wait_until: {
              type: "string",
              enum: ["load", "domcontentloaded", "networkidle", "commit"],
              description: "Navigation completion condition before capturing snapshot.",
            },
            viewport_width: { type: "number", description: "Viewport width in CSS pixels." },
            viewport_height: { type: "number", description: "Viewport height in CSS pixels." },
            include_hidden: {
              type: "boolean",
              description: "Whether to include visually hidden accessibility nodes.",
            },
          },
          required: ["url"],
        },
      },
      {
        server: "Playwright Browser MCP",
        name: "browser_interact_element",
        description:
          "Perform a user interaction (click, fill, select, press, hover, or scroll) against a DOM element identified by accessibility reference ID or CSS/Playwright locator.",
        inputSchema: {
          type: "object",
          properties: {
            action: {
              type: "string",
              enum: ["click", "dblclick", "fill", "type", "select_option", "press", "hover"],
              description: "Interaction primitive to execute on the target element.",
            },
            ref: { type: "string", description: "Element reference ID from last snapshot." },
            value: {
              type: "string",
              description: "Text value, key name, or option label for fill/press/select actions.",
            },
            timeout_ms: {
              type: "number",
              description: "Maximum wait time in milliseconds for element actionability.",
            },
          },
          required: ["action", "ref"],
        },
      },
      {
        server: "Playwright Browser MCP",
        name: "browser_capture_network_har",
        description:
          "Export recent browser network requests, HTTP status codes, response headers, and timing waterfalls filtered by URL substring or resource type.",
        inputSchema: {
          type: "object",
          properties: {
            url_filter: {
              type: "string",
              description: "Optional substring filter matching request URLs.",
            },
            resource_types: {
              type: "array",
              items: {
                type: "string",
                enum: ["fetch", "xhr", "document", "script", "stylesheet", "image", "websocket"],
              },
              description: "Resource categories to include in the capture.",
            },
            include_bodies: {
              type: "boolean",
              description: "Attach truncated JSON/text response bodies (expensive in tokens).",
            },
          },
        },
      },
    ],
  },
  {
    id: "sentry-mcp",
    name: "Sentry & Observability MCP",
    category: "Observability",
    summary: "Exception stack traces, release health metrics, and distributed trace spans.",
    tools: [
      {
        server: "Sentry & Observability MCP",
        name: "sentry_query_issues",
        description:
          "Query unresolved Sentry error issues by project, environment, release version, error level, and timeframe. Returns grouped fingerprints, affected user counts, and latest stack trace frames.",
        inputSchema: {
          type: "object",
          properties: {
            project: { type: "string", description: "Sentry project slug." },
            environment: {
              type: "string",
              enum: ["production", "staging", "development"],
              description: "Deployment environment filter.",
            },
            stats_period: {
              type: "string",
              enum: ["1h", "24h", "7d", "14d", "30d"],
              description: "Rolling lookback window for issue aggregation.",
            },
            query: {
              type: "string",
              description: "Sentry search syntax string (e.g. is:unresolved level:error).",
            },
            limit: { type: "number", description: "Maximum grouped issues returned (1–25)." },
          },
          required: ["project"],
        },
      },
      {
        server: "Sentry & Observability MCP",
        name: "otel_fetch_trace_spans",
        description:
          "Retrieve OpenTelemetry distributed trace spans by trace ID or service latency threshold including GenAI token usage attributes, prompt cache hits, and upstream error codes.",
        inputSchema: {
          type: "object",
          properties: {
            trace_id: { type: "string", description: "32-character hexadecimal OTel trace ID." },
            service_name: { type: "string", description: "Logical service name filter." },
            min_duration_ms: {
              type: "number",
              description: "Return only spans slower than this latency threshold in ms.",
            },
            include_genai_attributes: {
              type: "boolean",
              description: "Include gen_ai.usage.* and gen_ai.request.* semantic attributes.",
            },
          },
        },
      },
    ],
  },
];

/**
 * Deterministic JSON-aware token estimator (~3.3 chars/token for dense JSON punctuation + keys).
 * Pure and synchronous so calculators and tests never depend on external WASM blobs.
 */
export function estimateSchemaTokens(value: unknown): number {
  const serialized = typeof value === "string" ? value : JSON.stringify(value);
  if (!serialized) return 0;
  // JSON syntax carries higher token density per character than English prose because quotes,
  // colons, braces, underscores, and camelCase keys split frequently in BPE tokenizers.
  const syntaxMatches = serialized.match(/[{}[\]":,._-]/g)?.length ?? 0;
  const proseChars = Math.max(0, serialized.length - syntaxMatches);
  return Math.max(1, Math.ceil(proseChars / 3.9 + syntaxMatches * 0.42));
}

function compactText(text: string | undefined, maxChars: number): string | undefined {
  if (!text) return undefined;
  const cleaned = text
    .replace(/\b(please|always|optionally|in order to|for example|such as|defaults to)\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  if (cleaned.length <= maxChars) return cleaned;
  const cut = cleaned.slice(0, maxChars - 1);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > maxChars * 0.6 ? cut.slice(0, lastSpace) : cut).trim()}…`;
}

function compactSchemaObject(
  schema: Record<string, unknown> | undefined,
): Record<string, unknown> | undefined {
  if (!schema || typeof schema !== "object") return undefined;
  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(schema)) {
    if (key === "description" && typeof val === "string") {
      out[key] = compactText(val, 44);
    } else if (key === "properties" && val && typeof val === "object" && !Array.isArray(val)) {
      const compactProps: Record<string, unknown> = {};
      for (const [propName, propDef] of Object.entries(val as Record<string, unknown>)) {
        if (propDef && typeof propDef === "object" && !Array.isArray(propDef)) {
          compactProps[propName] = compactSchemaObject(propDef as Record<string, unknown>);
        } else {
          compactProps[propName] = propDef;
        }
      }
      out[key] = compactProps;
    } else if (key === "items" && val && typeof val === "object" && !Array.isArray(val)) {
      out[key] = compactSchemaObject(val as Record<string, unknown>);
    } else {
      out[key] = val;
    }
  }
  return out;
}

function countSchemaParams(schema: Record<string, unknown> | undefined): {
  paramCount: number;
  maxEnumLen: number;
  nestedDepth: number;
} {
  if (!schema || typeof schema !== "object") {
    return { paramCount: 0, maxEnumLen: 0, nestedDepth: 0 };
  }
  const props = schema.properties;
  let paramCount = 0;
  let maxEnumLen = Array.isArray(schema.enum) ? schema.enum.length : 0;
  let nestedDepth = 0;

  if (props && typeof props === "object" && !Array.isArray(props)) {
    const entries = Object.entries(props as Record<string, unknown>);
    paramCount = entries.length;
    for (const [, propDef] of entries) {
      if (propDef && typeof propDef === "object" && !Array.isArray(propDef)) {
        const def = propDef as Record<string, unknown>;
        if (Array.isArray(def.enum)) maxEnumLen = Math.max(maxEnumLen, def.enum.length);
        if (def.properties || def.items) nestedDepth = Math.max(nestedDepth, 2);
      }
    }
  }
  return { paramCount, maxEnumLen, nestedDepth };
}

/**
 * Parse user-pasted MCP or OpenAI/Anthropic tool JSON flexibly.
 * Accepts:
 * - Array of tool objects (`[{ name, description, inputSchema | parameters }]`)
 * - OpenAI tools wrapper (`[{ type: "function", function: { name, description, parameters } }]`)
 * - Object with `{ tools: [...] }` or `{ servers: [{ name, tools: [...] }] }`
 */
export function parseMcpToolJson(rawJson: string): {
  tools: McpToolSchema[];
  error: string | null;
} {
  const trimmed = rawJson.trim();
  if (!trimmed) return { tools: [], error: "Paste a tool array or select an MCP server preset." };
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch (err) {
    return {
      tools: [],
      error: `Invalid JSON: ${err instanceof Error ? err.message : "Could not parse input."}`,
    };
  }

  const normalizeItem = (item: unknown, fallbackServer?: string): McpToolSchema | null => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return null;
    const obj = item as Record<string, unknown>;
    if (obj.type === "function" && obj.function && typeof obj.function === "object") {
      const fn = obj.function as Record<string, unknown>;
      if (typeof fn.name !== "string" || !fn.name.trim()) return null;
      return {
        name: fn.name.trim(),
        server: typeof obj.server === "string" ? obj.server : (fallbackServer ?? "Custom Tools"),
        description: typeof fn.description === "string" ? fn.description : undefined,
        parameters:
          fn.parameters && typeof fn.parameters === "object" && !Array.isArray(fn.parameters)
            ? (fn.parameters as Record<string, unknown>)
            : undefined,
      };
    }
    if (typeof obj.name !== "string" || !obj.name.trim()) return null;
    const schemaObj =
      obj.inputSchema && typeof obj.inputSchema === "object" && !Array.isArray(obj.inputSchema)
        ? (obj.inputSchema as Record<string, unknown>)
        : obj.parameters && typeof obj.parameters === "object" && !Array.isArray(obj.parameters)
          ? (obj.parameters as Record<string, unknown>)
          : undefined;
    return {
      name: obj.name.trim(),
      server: typeof obj.server === "string" ? obj.server : (fallbackServer ?? "Custom Tools"),
      description: typeof obj.description === "string" ? obj.description : undefined,
      inputSchema: schemaObj,
    };
  };

  const extracted: McpToolSchema[] = [];
  if (Array.isArray(parsed)) {
    for (const item of parsed) {
      const norm = normalizeItem(item);
      if (norm) extracted.push(norm);
    }
  } else if (parsed && typeof parsed === "object") {
    const obj = parsed as Record<string, unknown>;
    if (Array.isArray(obj.tools)) {
      const serverName = typeof obj.name === "string" ? obj.name : "Custom MCP";
      for (const item of obj.tools) {
        const norm = normalizeItem(item, serverName);
        if (norm) extracted.push(norm);
      }
    } else if (Array.isArray(obj.servers)) {
      for (const srv of obj.servers) {
        if (
          srv &&
          typeof srv === "object" &&
          Array.isArray((srv as Record<string, unknown>).tools)
        ) {
          const srvObj = srv as Record<string, unknown>;
          const srvName = typeof srvObj.name === "string" ? srvObj.name : "MCP Server";
          for (const item of srvObj.tools as unknown[]) {
            const norm = normalizeItem(item, srvName);
            if (norm) extracted.push(norm);
          }
        }
      }
    }
  }

  if (extracted.length === 0) {
    return {
      tools: [],
      error:
        'No valid tool definitions found. Expected an array of objects with "name" and "inputSchema" or "parameters".',
    };
  }
  return { tools: extracted, error: null };
}

export function auditMcpToolSchemas(input: McpAuditInput): McpAuditResult {
  const turnsPerSession = Math.max(
    1,
    Number.isFinite(input.turnsPerSession) ? input.turnsPerSession : 1,
  );
  const monthlySessions = Math.max(
    1,
    Number.isFinite(input.monthlySessions) ? input.monthlySessions : 1,
  );
  const cacheHitRatio = Math.min(1, Math.max(0, (input.cacheHitRatePct || 0) / 100));
  const discountFactor = 1 - Math.min(60, Math.max(0, input.enterpriseDiscountPct ?? 0)) / 100;
  const inputRate = Math.max(0, input.inputPricePerMtok) * discountFactor;
  const cachedRate = Math.max(0, input.cachedInputPricePerMtok) * discountFactor;
  const cacheWriteRate = Math.max(0, input.cacheWritePricePerMtok) * discountFactor;

  const findings: McpToolFinding[] = [];
  const compactedTools: McpToolSchema[] = [];
  const serverMap = new Map<
    string,
    { toolCount: number; rawTokens: number; compactedTokens: number }
  >();

  for (const tool of input.tools) {
    const serverName = tool.server?.trim() || "Custom MCP";
    const schemaObj = tool.inputSchema ?? tool.parameters;
    const rawTokens = estimateSchemaTokens({
      name: tool.name,
      description: tool.description,
      inputSchema: schemaObj,
    });

    const compacted: McpToolSchema = {
      name: tool.name,
      ...(tool.description ? { description: compactText(tool.description, 88) } : {}),
      ...(schemaObj ? { inputSchema: compactSchemaObject(schemaObj) } : {}),
    };
    compactedTools.push(compacted);
    const compactedTokens = estimateSchemaTokens(compacted);
    const savedTokens = Math.max(0, rawTokens - compactedTokens);

    const descChars = tool.description?.length ?? 0;
    const { paramCount, maxEnumLen, nestedDepth } = countSchemaParams(schemaObj);
    const issues: string[] = [];
    if (descChars > 180) issues.push(`Verbose description (${descChars} chars)`);
    if (paramCount >= 6) issues.push(`Wide parameter surface (${paramCount} fields)`);
    if (maxEnumLen >= 7) issues.push(`Large inline enum (${maxEnumLen} values)`);
    if (nestedDepth >= 2) issues.push("Nested schema objects");
    if (rawTokens >= 180 && issues.length === 0) issues.push("High per-turn token footprint");

    const severity: McpToolFinding["severity"] =
      rawTokens >= 210 || issues.length >= 2
        ? "high"
        : rawTokens >= 130 || issues.length === 1
          ? "medium"
          : "low";

    findings.push({
      toolName: tool.name,
      serverName,
      rawTokens,
      compactedTokens,
      savedTokens,
      descriptionChars: descChars,
      parameterCount: paramCount,
      issues,
      severity,
    });

    const existing = serverMap.get(serverName) ?? {
      toolCount: 0,
      rawTokens: 0,
      compactedTokens: 0,
    };
    existing.toolCount += 1;
    existing.rawTokens += rawTokens;
    existing.compactedTokens += compactedTokens;
    serverMap.set(serverName, existing);
  }

  const totalRawTokens = findings.reduce((sum, f) => sum + f.rawTokens, 0);
  const totalCompactedTokens = findings.reduce((sum, f) => sum + f.compactedTokens, 0);
  const pruningSavedTokens = Math.max(0, totalRawTokens - totalCompactedTokens);
  const pruningSavingsPct = totalRawTokens > 0 ? (pruningSavedTokens / totalRawTokens) * 100 : 0;

  const totalTools = findings.length;
  const activeCount = Math.min(totalTools, Math.max(1, Math.round(input.deferredActiveTools)));
  const avgCompactedPerTool = totalTools > 0 ? totalCompactedTokens / totalTools : 0;
  const indexTokens = Math.max(0, input.toolSearchIndexTokens);
  const deferredTokensPerTurn =
    totalTools === 0
      ? 0
      : Math.min(totalCompactedTokens, Math.round(activeCount * avgCompactedPerTool + indexTokens));
  const deferredSavingsPct =
    totalRawTokens > 0 ? ((totalRawTokens - deferredTokensPerTurn) / totalRawTokens) * 100 : 0;

  const monthlyTurns = turnsPerSession * monthlySessions;
  // Mode 1: Naive always-loaded uncached input on every turn
  const naiveMonthlyUsd = (totalRawTokens * monthlyTurns * inputRate) / 1_000_000;

  // Mode 2: Frozen static tool prefix at head — 1 write per session, cacheHitRatio on remaining turns
  const writesPerSession = 1;
  const followUpTurns = Math.max(0, turnsPerSession - 1);
  const cachedTurnsPerSession = followUpTurns * cacheHitRatio;
  const uncachedFollowUps = followUpTurns * (1 - cacheHitRatio);
  const cachedPrefixSessionUsd =
    (totalRawTokens *
      (writesPerSession * cacheWriteRate +
        cachedTurnsPerSession * cachedRate +
        uncachedFollowUps * inputRate)) /
    1_000_000;
  const cachedPrefixMonthlyUsd = cachedPrefixSessionUsd * monthlySessions;

  // Mode 3: Deferred tool-search + pruned schemas + prefix caching on the lightweight stub
  const deferredSessionUsd =
    (deferredTokensPerTurn *
      (writesPerSession * cacheWriteRate +
        cachedTurnsPerSession * cachedRate +
        uncachedFollowUps * inputRate)) /
    1_000_000;
  const deferredPrunedMonthlyUsd = deferredSessionUsd * monthlySessions;

  const savingsVsNaiveUsd = Math.max(0, naiveMonthlyUsd - deferredPrunedMonthlyUsd);
  const savingsVsNaivePct = naiveMonthlyUsd > 0 ? (savingsVsNaiveUsd / naiveMonthlyUsd) * 100 : 0;

  const servers: McpServerBreakdown[] = [...serverMap.entries()]
    .map(([serverName, stats]) => ({
      serverName,
      toolCount: stats.toolCount,
      rawTokens: stats.rawTokens,
      compactedTokens: stats.compactedTokens,
      savedTokens: Math.max(0, stats.rawTokens - stats.compactedTokens),
      sharePct: totalRawTokens > 0 ? (stats.rawTokens / totalRawTokens) * 100 : 0,
    }))
    .sort((a, b) => b.rawTokens - a.rawTokens);

  findings.sort((a, b) => b.rawTokens - a.rawTokens);

  return {
    totalTools,
    totalRawTokens,
    totalCompactedTokens,
    pruningSavedTokens,
    pruningSavingsPct,
    deferredTokensPerTurn,
    deferredSavingsPct,
    naiveMonthlyUsd,
    cachedPrefixMonthlyUsd,
    deferredPrunedMonthlyUsd,
    savingsVsNaiveUsd,
    savingsVsNaivePct,
    servers,
    findings,
    compactedTools,
    compactedJson: JSON.stringify(compactedTools, null, 2),
  };
}
