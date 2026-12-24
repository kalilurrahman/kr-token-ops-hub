/**
 * The blended-savings calculator's inputs as a shareable URL (`/calculator?r=5000000&cache=50`).
 * Pure functions: the route parses the search string with them on the server and in the browser,
 * and the "Copy scenario link" button builds the query from the current inputs. Only values that
 * differ from the defaults are written, so a default scenario is plain `/calculator`.
 */

export type CalculatorScenario = {
  provider: string;
  requestsPerMonth: number;
  inputTokens: number;
  outputTokens: number;
  cacheHitRate: number;
  batchShare: number;
  cheapModelShare: number;
  implementationCost: number;
};

export const DEFAULT_SCENARIO: CalculatorScenario = {
  provider: "openai",
  requestsPerMonth: 3_000_000,
  inputTokens: 1800,
  outputTokens: 450,
  cacheHitRate: 35,
  batchShare: 30,
  cheapModelShare: 60,
  implementationCost: 25_000,
};

type NumericKey = Exclude<keyof CalculatorScenario, "provider">;

/** Short URL names and the accepted range for each numeric input. */
const FIELDS: Record<NumericKey, { param: string; max: number }> = {
  requestsPerMonth: { param: "r", max: 1e12 },
  inputTokens: { param: "in", max: 1e7 },
  outputTokens: { param: "out", max: 1e7 },
  cacheHitRate: { param: "cache", max: 100 },
  batchShare: { param: "batch", max: 100 },
  cheapModelShare: { param: "cheap", max: 100 },
  implementationCost: { param: "impl", max: 1e10 },
};
const PROVIDER_PARAM = "p";

/**
 * Search params as the route sees them: every key optional, so plain links need no search.
 * Numbers stay numbers so TanStack writes `r=5000000`, not the quoted `r="5000000"`.
 */
export type CalculatorSearch = Partial<Record<string, string | number>>;

export type CalculatorCategoryParam =
  "all" | "billing" | "platform" | "multimodal" | "agents" | "routing" | "infra";

export type CalculatorGoalParam =
  "all" | "cut-bill" | "saas-margins" | "agent-loops" | "infra-gpu" | "multimodal-seats";

const VALID_CATEGORIES = new Set<string>([
  "all",
  "billing",
  "platform",
  "multimodal",
  "agents",
  "routing",
  "infra",
]);

const VALID_GOALS = new Set<string>([
  "all",
  "cut-bill",
  "saas-margins",
  "agent-loops",
  "infra-gpu",
  "multimodal-seats",
]);

const VALID_PTU_PROVIDERS = new Set<string>([
  "openai-azure-ptu",
  "google-vertex-gsu",
  "aws-bedrock-pt",
]);

const VALID_PTU_CURVES = new Set<string>([
  "business-hours",
  "global-24x7",
  "batch-night",
  "spiky-consumer",
]);

export interface ShareablePtuParams {
  providerId: "openai-azure-ptu" | "google-vertex-gsu" | "aws-bedrock-pt";
  peakTpm: number;
  committedUnits: number;
  outputSharePct: number;
  diurnalPattern: "business-hours" | "global-24x7" | "batch-night" | "spiky-consumer";
  weekendTrafficPct: number;
  allowPaygoSpillover: boolean;
  modelId: string;
}

export const DEFAULT_PTU_SHARE_PARAMS: ShareablePtuParams = {
  providerId: "openai-azure-ptu",
  peakTpm: 300_000,
  committedUnits: 60,
  outputSharePct: 22,
  diurnalPattern: "business-hours",
  weekendTrafficPct: 35,
  allowPaygoSpillover: true,
  modelId: "",
};

/**
 * Keep only known, valid params. Used as the route's validateSearch and again in the page:
 * TanStack merges the root route's raw search into `useSearch()`, so it is not pre-validated.
 */
export function validateCalculatorSearch(
  search: Record<string, unknown>,
  providers: readonly string[],
): CalculatorSearch {
  const out: CalculatorSearch = {};
  const provider = search[PROVIDER_PARAM];
  if (typeof provider === "string" && providers.includes(provider)) out[PROVIDER_PARAM] = provider;
  for (const { param, max } of Object.values(FIELDS)) {
    const value = toNumber(search[param]);
    if (value !== null && value >= 0 && value <= max) out[param] = value;
  }

  // Shareable suite view params (category tab, goal filter, keyword filter, focused calculator id)
  const cat = search.cat;
  if (typeof cat === "string" && VALID_CATEGORIES.has(cat) && cat !== "all") {
    out.cat = cat;
  }
  const goal = search.goal;
  if (typeof goal === "string" && VALID_GOALS.has(goal) && goal !== "all") {
    out.goal = goal;
  }
  const q = search.q;
  if (typeof q === "string" && q.trim().length > 0 && q.trim().length <= 80) {
    out.q = q.trim();
  }
  const focus = search.focus;
  if (typeof focus === "string" && /^[a-z0-9-]{2,48}$/.test(focus)) {
    out.focus = focus;
  }

  // Shareable PTU Capacity Planner params
  if (typeof search.ptuProv === "string" && VALID_PTU_PROVIDERS.has(search.ptuProv)) {
    out.ptuProv = search.ptuProv;
  }
  const ptuPeak = toNumber(search.ptuPeak);
  if (ptuPeak !== null && ptuPeak >= 1_000 && ptuPeak <= 50_000_000) out.ptuPeak = ptuPeak;
  const ptuUnits = toNumber(search.ptuUnits);
  if (ptuUnits !== null && ptuUnits >= 0 && ptuUnits <= 10_000) out.ptuUnits = ptuUnits;
  const ptuOut = toNumber(search.ptuOut);
  if (ptuOut !== null && ptuOut >= 5 && ptuOut <= 80) out.ptuOut = ptuOut;
  if (typeof search.ptuCurve === "string" && VALID_PTU_CURVES.has(search.ptuCurve)) {
    out.ptuCurve = search.ptuCurve;
  }
  const ptuWknd = toNumber(search.ptuWknd);
  if (ptuWknd !== null && ptuWknd >= 10 && ptuWknd <= 100) out.ptuWknd = ptuWknd;
  const ptuBurst = toNumber(search.ptuBurst);
  if (ptuBurst === 0 || ptuBurst === 1) out.ptuBurst = ptuBurst;
  if (typeof search.ptuModel === "string" && /^[a-zA-Z0-9._-]{2,64}$/.test(search.ptuModel)) {
    out.ptuModel = search.ptuModel;
  }

  return out;
}

/** The scenario a search describes. Validates first; missing or invalid values use defaults. */
export function scenarioFromSearch(
  search: Record<string, unknown>,
  providers: readonly string[],
): CalculatorScenario {
  const valid = validateCalculatorSearch(search, providers);
  const scenario = { ...DEFAULT_SCENARIO };
  const provider = valid[PROVIDER_PARAM];
  if (typeof provider === "string") scenario.provider = provider;
  for (const [key, { param }] of Object.entries(FIELDS) as [NumericKey, { param: string }][]) {
    const value = valid[param];
    if (typeof value === "number") scenario[key] = value;
  }
  return scenario;
}

/** Query params for a scenario: only the values that differ from the defaults. */
export function scenarioToSearch(scenario: CalculatorScenario): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  if (scenario.provider !== DEFAULT_SCENARIO.provider) out[PROVIDER_PARAM] = scenario.provider;
  for (const [key, { param }] of Object.entries(FIELDS) as [NumericKey, { param: string }][]) {
    if (scenario[key] !== DEFAULT_SCENARIO[key]) out[param] = scenario[key];
  }
  return out;
}

/** An absolute share URL for a scenario. */
export function scenarioShareUrl(
  origin: string,
  scenario: CalculatorScenario,
  extra?: { cat?: string; goal?: string; q?: string; focus?: string },
): string {
  const base = scenarioToSearch(scenario);
  if (extra?.cat && extra.cat !== "all" && VALID_CATEGORIES.has(extra.cat)) base.cat = extra.cat;
  if (extra?.goal && extra.goal !== "all" && VALID_GOALS.has(extra.goal)) base.goal = extra.goal;
  if (extra?.q && extra.q.trim()) base.q = extra.q.trim().slice(0, 80);
  if (extra?.focus && /^[a-z0-9-]{2,48}$/.test(extra.focus)) base.focus = extra.focus;
  const params = Object.entries(base).map(([k, v]) => [k, String(v)]);
  const query = new URLSearchParams(params).toString();
  const hash = extra?.focus ? `#${extra.focus}` : "";
  return `${origin}/calculator${query ? `?${query}` : ""}${hash}`;
}

export function ptuParamsFromSearch(
  search: Record<string, unknown>,
  defaultModelId: string,
): ShareablePtuParams {
  const valid = validateCalculatorSearch(search, []);
  return {
    providerId:
      typeof valid.ptuProv === "string" && VALID_PTU_PROVIDERS.has(valid.ptuProv)
        ? (valid.ptuProv as ShareablePtuParams["providerId"])
        : DEFAULT_PTU_SHARE_PARAMS.providerId,
    peakTpm: typeof valid.ptuPeak === "number" ? valid.ptuPeak : DEFAULT_PTU_SHARE_PARAMS.peakTpm,
    committedUnits:
      typeof valid.ptuUnits === "number" ? valid.ptuUnits : DEFAULT_PTU_SHARE_PARAMS.committedUnits,
    outputSharePct:
      typeof valid.ptuOut === "number" ? valid.ptuOut : DEFAULT_PTU_SHARE_PARAMS.outputSharePct,
    diurnalPattern:
      typeof valid.ptuCurve === "string" && VALID_PTU_CURVES.has(valid.ptuCurve)
        ? (valid.ptuCurve as ShareablePtuParams["diurnalPattern"])
        : DEFAULT_PTU_SHARE_PARAMS.diurnalPattern,
    weekendTrafficPct:
      typeof valid.ptuWknd === "number"
        ? valid.ptuWknd
        : DEFAULT_PTU_SHARE_PARAMS.weekendTrafficPct,
    allowPaygoSpillover:
      typeof valid.ptuBurst === "number"
        ? valid.ptuBurst === 1
        : DEFAULT_PTU_SHARE_PARAMS.allowPaygoSpillover,
    modelId: typeof valid.ptuModel === "string" ? valid.ptuModel : defaultModelId,
  };
}

export function ptuShareUrl(origin: string, params: ShareablePtuParams): string {
  const sp = new URLSearchParams({
    cat: "infra",
    focus: "ptu-capacity",
    ptuProv: params.providerId,
    ptuPeak: String(Math.round(params.peakTpm)),
    ptuUnits: String(Math.round(params.committedUnits)),
    ptuOut: String(Math.round(params.outputSharePct)),
    ptuCurve: params.diurnalPattern,
    ptuWknd: String(Math.round(params.weekendTrafficPct)),
    ptuBurst: params.allowPaygoSpillover ? "1" : "0",
    ...(params.modelId ? { ptuModel: params.modelId } : {}),
  });
  return `${origin}/calculator?${sp.toString()}#ptu-capacity`;
}

function toNumber(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value !== "string" || value.trim() === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}
