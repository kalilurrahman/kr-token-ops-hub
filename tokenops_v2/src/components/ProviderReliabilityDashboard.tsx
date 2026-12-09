import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Bell,
  Calendar,
  CheckCircle2,
  Code2,
  FileJson,
  FileSpreadsheet,
  Filter,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  Sliders,
  Trash2,
} from 'lucide-react';
import { NavSection } from '../types/tokenops';
import { useGlobalAuditLog } from './GlobalAuditLogProvider';

interface ProviderReliabilityDashboardProps {
  companyName: string;
  onNavigate?: (section: NavSection) => void;
}

type ProviderName = 'OpenAI' | 'Anthropic' | 'Google' | 'Groq';
type RegionCode = 'all' | 'us-east-1' | 'us-west-2' | 'eu-central-1' | 'ap-southeast-1';
type WindowMode = '24h' | '30d';

interface TimelineSlot {
  index: number;
  label: string;
  provider: ProviderName;
  uptimePct: number;
  p95LatencyMs: number;
  p99LatencyMs: number;
  status: 'Operational' | 'Degraded' | 'Incident';
  incidentSummary?: string;
}

type SlaModelTier = 'Frontier' | 'Balanced' | 'Economy';
type IncidentSeverityFilter = 'All' | 'Major' | 'Minor';
type IncidentDatePreset = '7d' | '30d' | '90d' | 'custom';

interface ProviderIncident {
  id: string;
  timestamp: string;
  isoDate: string;
  provider: ProviderName;
  modelTier: SlaModelTier;
  region: Exclude<RegionCode, 'all'>;
  severity: 'Minor' | 'Major';
  durationMin: number;
  rootCause: string;
  mitigation: string;
}

interface WeightedSlaProfile {
  id: string;
  name: string;
  contractTargetPct: number;
  applyP99Penalty: boolean;
  regionWeights: Record<Exclude<RegionCode, 'all'>, number>;
  tierWeights: Record<SlaModelTier, number>;
}

const WEIGHTED_SLA_STORAGE_KEY = 'tokenops_weighted_sla_profiles_v1';

const MODEL_TIERS: {
  id: SlaModelTier;
  label: string;
  representativeModels: string;
  primaryProviders: ProviderName[];
  uptimeOffsetPct: number;
  p99Factor: number;
}[] = [
  {
    id: 'Frontier',
    label: 'Frontier Reasoning Tier',
    representativeModels: 'GPT-4o · Claude 3.5 Sonnet · Gemini 2.5 Pro',
    primaryProviders: ['OpenAI', 'Anthropic', 'Google'],
    uptimeOffsetPct: -0.02,
    p99Factor: 1.12,
  },
  {
    id: 'Balanced',
    label: 'Balanced Production Tier',
    representativeModels: 'Gemini 2.5 Flash · GPT-4o-mini · Claude 3.5 Haiku',
    primaryProviders: ['Google', 'OpenAI', 'Anthropic'],
    uptimeOffsetPct: 0.02,
    p99Factor: 0.78,
  },
  {
    id: 'Economy',
    label: 'Economy / LPU Fast-Path Tier',
    representativeModels: 'Groq Llama-3.3-70B · Gemini Flash-8B',
    primaryProviders: ['Groq', 'Google'],
    uptimeOffsetPct: 0.01,
    p99Factor: 0.42,
  },
];

const DEFAULT_WEIGHTED_SLA_PROFILES: WeightedSlaProfile[] = [
  {
    id: 'sla-prof-enterprise-copilot',
    name: 'Production Core Copilot SLA (US/EU Frontier Heavy)',
    contractTargetPct: 99.92,
    applyP99Penalty: true,
    regionWeights: {
      'us-east-1': 45,
      'us-west-2': 25,
      'eu-central-1': 20,
      'ap-southeast-1': 10,
    },
    tierWeights: {
      Frontier: 55,
      Balanced: 30,
      Economy: 15,
    },
  },
  {
    id: 'sla-prof-support-fastpath',
    name: 'Global Support Triage Fast-Path SLA (Low-Latency Weighted)',
    contractTargetPct: 99.95,
    applyP99Penalty: false,
    regionWeights: {
      'us-east-1': 35,
      'us-west-2': 30,
      'eu-central-1': 20,
      'ap-southeast-1': 15,
    },
    tierWeights: {
      Frontier: 15,
      Balanced: 45,
      Economy: 40,
    },
  },
  {
    id: 'sla-prof-eu-apac-regulated',
    name: 'EU & APAC Sovereignty Compliance SLA',
    contractTargetPct: 99.9,
    applyP99Penalty: true,
    regionWeights: {
      'us-east-1': 10,
      'us-west-2': 10,
      'eu-central-1': 50,
      'ap-southeast-1': 30,
    },
    tierWeights: {
      Frontier: 45,
      Balanced: 40,
      Economy: 15,
    },
  },
];

function loadInitialWeightedSlaProfiles(): WeightedSlaProfile[] {
  try {
    const raw = window.localStorage.getItem(WEIGHTED_SLA_STORAGE_KEY);
    if (!raw) return DEFAULT_WEIGHTED_SLA_PROFILES;
    const parsed = JSON.parse(raw) as WeightedSlaProfile[];
    return Array.isArray(parsed) && parsed.length > 0
      ? parsed
      : DEFAULT_WEIGHTED_SLA_PROFILES;
  } catch {
    return DEFAULT_WEIGHTED_SLA_PROFILES;
  }
}

type WebhookPlatformType = 'Slack' | 'PagerDuty' | 'Custom Webhook';

interface SlaP99BreachRule {
  id: string;
  name: string;
  providerScope: 'All Providers' | ProviderName;
  regionScope: RegionCode;
  p99ThresholdMs: number;
  webhookPlatform: WebhookPlatformType;
  channelOrService: string;
  webhookUrl: string;
  autoTriggerOnBreach: boolean;
  enabled: boolean;
  lastTriggeredUtc: string | null;
}

interface SlaWebhookTriggerReceipt {
  id: string;
  timestampUtc: string;
  ruleName: string;
  provider: ProviderName;
  region: Exclude<RegionCode, 'all'>;
  observedP99Ms: number;
  thresholdP99Ms: number;
  webhookPlatform: WebhookPlatformType;
  channelOrService: string;
  triggerMode: 'Auto-Triggered' | 'Manual Trigger';
  httpStatus: 200 | 202;
}

interface SlaRuleEnginePersistedState {
  rules: SlaP99BreachRule[];
  receipts: SlaWebhookTriggerReceipt[];
}

const SLA_P99_STORAGE_KEY = 'tokenops_sla_p99_breach_rules_v1';

const PROVIDERS: ProviderName[] = ['OpenAI', 'Anthropic', 'Google', 'Groq'];

const CONCRETE_REGIONS: Exclude<RegionCode, 'all'>[] = [
  'us-east-1',
  'us-west-2',
  'eu-central-1',
  'ap-southeast-1',
];

const REGIONS: { id: RegionCode; label: string }[] = [
  { id: 'all', label: 'All Regions' },
  { id: 'us-east-1', label: 'US-East (Virginia)' },
  { id: 'us-west-2', label: 'US-West (Oregon)' },
  { id: 'eu-central-1', label: 'EU-Central (Frankfurt)' },
  { id: 'ap-southeast-1', label: 'AP-Southeast (Singapore)' },
];

const INITIAL_INCIDENTS: ProviderIncident[] = [
  {
    id: 'INC-4821',
    timestamp: '2026-12-08 04:15 UTC',
    isoDate: '2026-12-08',
    provider: 'OpenAI',
    modelTier: 'Frontier',
    region: 'us-east-1',
    severity: 'Minor',
    durationMin: 18,
    rootCause: 'Elevated TTFT p95 (1,840ms) / p99 (2,620ms) on gpt-4o chat completions cluster.',
    mitigation: 'TokenOps Smart Router shifted 64% traffic to Gemini 2.5 Pro fallback.',
  },
  {
    id: 'INC-4817',
    timestamp: '2026-12-06 19:40 UTC',
    isoDate: '2026-12-06',
    provider: 'Anthropic',
    modelTier: 'Frontier',
    region: 'eu-central-1',
    severity: 'Major',
    durationMin: 34,
    rootCause: 'HTTP 529 Overloaded spike on Claude 3.5 Sonnet Frankfurt ingress (p99 3,410ms).',
    mitigation: 'Circuit breaker tripped in 2.4s; rerouted EU traffic to us-east-1 PTU.',
  },
  {
    id: 'INC-4809',
    timestamp: '2026-12-03 11:05 UTC',
    isoDate: '2026-12-03',
    provider: 'Groq',
    modelTier: 'Economy',
    region: 'us-west-2',
    severity: 'Minor',
    durationMin: 11,
    rootCause: 'Transient rate-limit bucket reset jitter on Llama-3.3-70B LPU pool.',
    mitigation: 'Token bucket smoothing absorbed burst with zero client 5xx errors.',
  },
  {
    id: 'INC-4802',
    timestamp: '2026-11-28 08:22 UTC',
    isoDate: '2026-11-28',
    provider: 'Google',
    modelTier: 'Balanced',
    region: 'ap-southeast-1',
    severity: 'Minor',
    durationMin: 9,
    rootCause: 'Regional Vertex AI endpoint certificate rotation latency bump.',
    mitigation: 'Automatic retry with exponential backoff maintained 99.98% completion SLA.',
  },
  {
    id: 'INC-4794',
    timestamp: '2026-11-19 15:12 UTC',
    isoDate: '2026-11-19',
    provider: 'OpenAI',
    modelTier: 'Frontier',
    region: 'ap-southeast-1',
    severity: 'Major',
    durationMin: 27,
    rootCause: 'Upstream gateway 502 Bad Gateway burst on Singapore regional edge proxy.',
    mitigation: 'Failover policy routed APAC requests to us-west-2 and Google Vertex Singapore.',
  },
  {
    id: 'INC-4781',
    timestamp: '2026-11-11 21:50 UTC',
    isoDate: '2026-11-11',
    provider: 'Anthropic',
    modelTier: 'Balanced',
    region: 'us-east-1',
    severity: 'Minor',
    durationMin: 14,
    rootCause: 'Prompt prefix cache eviction stall on Claude 3.5 Haiku batch workers.',
    mitigation: 'Local semantic cache served 41% of repeat requests during warm-up recovery.',
  },
  {
    id: 'INC-4765',
    timestamp: '2026-10-24 13:30 UTC',
    isoDate: '2026-10-24',
    provider: 'Groq',
    modelTier: 'Economy',
    region: 'eu-central-1',
    severity: 'Major',
    durationMin: 29,
    rootCause: 'Frankfurt rack interconnect maintenance caused elevated queue depth on LPU cluster.',
    mitigation: 'Dynamic traffic shaping shifted EU fast-path inference to Gemini 2.5 Flash.',
  },
];

const REGIONAL_UPTIME_MATRIX: Record<
  ProviderName,
  Record<
    Exclude<RegionCode, 'all'>,
    { uptime: number; latencyMs: number; p99LatencyMs: number }
  >
> = {
  OpenAI: {
    'us-east-1': { uptime: 99.91, latencyMs: 640, p99LatencyMs: 1180 },
    'us-west-2': { uptime: 99.96, latencyMs: 615, p99LatencyMs: 1090 },
    'eu-central-1': { uptime: 99.94, latencyMs: 710, p99LatencyMs: 1340 },
    'ap-southeast-1': { uptime: 99.89, latencyMs: 790, p99LatencyMs: 1520 },
  },
  Anthropic: {
    'us-east-1': { uptime: 99.95, latencyMs: 720, p99LatencyMs: 1290 },
    'us-west-2': { uptime: 99.97, latencyMs: 695, p99LatencyMs: 1210 },
    'eu-central-1': { uptime: 99.84, latencyMs: 810, p99LatencyMs: 1640 },
    'ap-southeast-1': { uptime: 99.92, latencyMs: 845, p99LatencyMs: 1710 },
  },
  Google: {
    'us-east-1': { uptime: 99.99, latencyMs: 410, p99LatencyMs: 680 },
    'us-west-2': { uptime: 99.98, latencyMs: 395, p99LatencyMs: 640 },
    'eu-central-1': { uptime: 99.97, latencyMs: 440, p99LatencyMs: 745 },
    'ap-southeast-1': { uptime: 99.95, latencyMs: 465, p99LatencyMs: 810 },
  },
  Groq: {
    'us-east-1': { uptime: 99.93, latencyMs: 185, p99LatencyMs: 310 },
    'us-west-2': { uptime: 99.91, latencyMs: 172, p99LatencyMs: 290 },
    'eu-central-1': { uptime: 99.94, latencyMs: 215, p99LatencyMs: 375 },
    'ap-southeast-1': { uptime: 99.88, latencyMs: 260, p99LatencyMs: 440 },
  },
};

const DEFAULT_SLA_RULE_ENGINE_STATE: SlaRuleEnginePersistedState = {
  rules: [
    {
      id: 'sla-p99-eu-anthropic',
      name: 'EU-Central Frontier P99 SLA Guardrail',
      providerScope: 'Anthropic',
      regionScope: 'eu-central-1',
      p99ThresholdMs: 1400,
      webhookPlatform: 'PagerDuty',
      channelOrService: 'EU-Frankfurt LLM Ingress (P1)',
      webhookUrl: 'https://events.pagerduty.com/v2/enqueue',
      autoTriggerOnBreach: true,
      enabled: true,
      lastTriggeredUtc: '2026-12-08 19:42 UTC',
    },
    {
      id: 'sla-p99-apac-openai',
      name: 'AP-Southeast OpenAI P99 Latency Ceiling',
      providerScope: 'OpenAI',
      regionScope: 'ap-southeast-1',
      p99ThresholdMs: 1350,
      webhookPlatform: 'Slack',
      channelOrService: '#sre-apac-latency',
      webhookUrl:
        'https://hooks.slack.com/services/T04TOKENOPS/B08SRE/p99ApacAlert',
      autoTriggerOnBreach: true,
      enabled: true,
      lastTriggeredUtc: '2026-12-08 14:10 UTC',
    },
    {
      id: 'sla-p99-groq-global',
      name: 'Global Fast-Path Groq LPU P99 SLA',
      providerScope: 'Groq',
      regionScope: 'all',
      p99ThresholdMs: 420,
      webhookPlatform: 'Slack',
      channelOrService: '#lpu-fastpath-ops',
      webhookUrl:
        'https://hooks.slack.com/services/T04TOKENOPS/B08LPU/groqFastPath',
      autoTriggerOnBreach: true,
      enabled: true,
      lastTriggeredUtc: '2026-12-07 22:05 UTC',
    },
    {
      id: 'sla-p99-us-google',
      name: 'US-East Google Vertex P99 SLA',
      providerScope: 'Google',
      regionScope: 'us-east-1',
      p99ThresholdMs: 850,
      webhookPlatform: 'Custom Webhook',
      channelOrService: 'Vertex-US-East-Telemetry',
      webhookUrl: 'https://ops.company.internal/api/v1/sla-webhooks',
      autoTriggerOnBreach: true,
      enabled: true,
      lastTriggeredUtc: null,
    },
  ],
  receipts: [
    {
      id: 'WH-P99-812',
      timestampUtc: '2026-12-08 19:42 UTC',
      ruleName: 'EU-Central Frontier P99 SLA Guardrail',
      provider: 'Anthropic',
      region: 'eu-central-1',
      observedP99Ms: 1640,
      thresholdP99Ms: 1400,
      webhookPlatform: 'PagerDuty',
      channelOrService: 'EU-Frankfurt LLM Ingress (P1)',
      triggerMode: 'Auto-Triggered',
      httpStatus: 202,
    },
    {
      id: 'WH-P99-809',
      timestampUtc: '2026-12-08 14:10 UTC',
      ruleName: 'AP-Southeast OpenAI P99 Latency Ceiling',
      provider: 'OpenAI',
      region: 'ap-southeast-1',
      observedP99Ms: 1520,
      thresholdP99Ms: 1350,
      webhookPlatform: 'Slack',
      channelOrService: '#sre-apac-latency',
      triggerMode: 'Auto-Triggered',
      httpStatus: 200,
    },
  ],
};

function loadInitialSlaRuleEngineState(): SlaRuleEnginePersistedState {
  try {
    const raw = window.localStorage.getItem(SLA_P99_STORAGE_KEY);
    if (!raw) return DEFAULT_SLA_RULE_ENGINE_STATE;
    const parsed = JSON.parse(raw) as Partial<SlaRuleEnginePersistedState>;
    return {
      rules:
        Array.isArray(parsed.rules) && parsed.rules.length > 0
          ? parsed.rules
          : DEFAULT_SLA_RULE_ENGINE_STATE.rules,
      receipts: Array.isArray(parsed.receipts)
        ? parsed.receipts
        : DEFAULT_SLA_RULE_ENGINE_STATE.receipts,
    };
  } catch {
    return DEFAULT_SLA_RULE_ENGINE_STATE;
  }
}

function buildTimelineData(
  windowMode: WindowMode,
  region: RegionCode,
  probeGeneration: number
): TimelineSlot[] {
  const count = windowMode === '24h' ? 24 : 30;
  const slots: TimelineSlot[] = [];

  const regionPenalty =
    region === 'eu-central-1'
      ? 0.04
      : region === 'ap-southeast-1'
      ? 0.03
      : 0;

  PROVIDERS.forEach((provider, pIdx) => {
    const baseLatency =
      provider === 'Groq'
        ? 185
        : provider === 'Google'
        ? 420
        : provider === 'OpenAI'
        ? 645
        : 730;

    for (let i = 0; i < count; i += 1) {
      const label =
        windowMode === '24h'
          ? `${String(i).padStart(2, '0')}:00`
          : `Day ${i + 1}`;

      const seed = (pIdx * 37 + i * 13 + probeGeneration * 7) % 41;
      let status: TimelineSlot['status'] = 'Operational';
      let uptimePct = Number((99.96 + (seed % 4) * 0.01 - regionPenalty).toFixed(2));
      let p95LatencyMs = baseLatency + (seed % 7) * 14;
      let incidentSummary: string | undefined;

      let p99LatencyMs = Math.round(p95LatencyMs * 1.68 + (seed % 5) * 19);

      if (provider === 'OpenAI' && i === count - 4 && (region === 'all' || region === 'us-east-1')) {
        status = 'Degraded';
        uptimePct = 99.42;
        p95LatencyMs = 1840;
        p99LatencyMs = 2620;
        incidentSummary = 'TTFT spike on us-east-1 completions pool (auto-rerouted)';
      } else if (
        provider === 'Anthropic' &&
        i === Math.floor(count * 0.55) &&
        (region === 'all' || region === 'eu-central-1')
      ) {
        status = 'Incident';
        uptimePct = 97.85;
        p95LatencyMs = 2490;
        p99LatencyMs = 3410;
        incidentSummary = 'HTTP 529 Overloaded burst on Frankfurt ingress';
      } else if (
        provider === 'Groq' &&
        i === Math.floor(count * 0.3) &&
        (region === 'all' || region === 'us-west-2')
      ) {
        status = 'Degraded';
        uptimePct = 99.35;
        p95LatencyMs = 460;
        p99LatencyMs = 740;
        incidentSummary = 'LPU token-bucket synchronization jitter';
      } else if (
        provider === 'Google' &&
        i === Math.floor(count * 0.18) &&
        (region === 'all' || region === 'ap-southeast-1')
      ) {
        status = 'Degraded';
        uptimePct = 99.61;
        p95LatencyMs = 690;
        p99LatencyMs = 1080;
        incidentSummary = 'TLS certificate rotation latency bump in Singapore';
      }

      uptimePct = Math.min(100, Math.max(95, uptimePct));

      slots.push({
        index: i,
        label,
        provider,
        uptimePct,
        p95LatencyMs,
        p99LatencyMs,
        status,
        incidentSummary,
      });
    }
  });

  return slots;
}

export const ProviderReliabilityDashboard: React.FC<
  ProviderReliabilityDashboardProps
> = ({ companyName, onNavigate }) => {
  const { recordAuditEvent } = useGlobalAuditLog();
  const [selectedRegion, setSelectedRegion] = useState<RegionCode>('all');
  const [windowMode, setWindowMode] = useState<WindowMode>('30d');
  const [probeCount, setProbeCount] = useState(0);
  const [isProbing, setIsProbing] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState<TimelineSlot | null>(null);
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  const [slaRuleState, setSlaRuleState] = useState<SlaRuleEnginePersistedState>(
    loadInitialSlaRuleEngineState
  );
  const [newRuleName, setNewRuleName] = useState('');
  const [newRuleProvider, setNewRuleProvider] = useState<
    'All Providers' | ProviderName
  >('Anthropic');
  const [newRuleRegion, setNewRuleRegion] = useState<RegionCode>('eu-central-1');
  const [newRuleP99Threshold, setNewRuleP99Threshold] = useState<string>('1400');
  const [newRulePlatform, setNewRulePlatform] =
    useState<WebhookPlatformType>('Slack');
  const [newRuleChannelOrService, setNewRuleChannelOrService] =
    useState('#sre-latency-alerts');
  const [newRuleWebhookUrl, setNewRuleWebhookUrl] = useState(
    'https://hooks.slack.com/services/T04TOKENOPS/B08SRE/p99LatencyGuard'
  );
  const [newRuleAutoTrigger, setNewRuleAutoTrigger] = useState(true);
  const [ruleFormError, setRuleFormError] = useState<string | null>(null);
  const [inspectedRuleId, setInspectedRuleId] = useState<string | null>(null);

  // Incident Log Interactive Date Range & Severity Filter state
  const [incidentSeverityFilter, setIncidentSeverityFilter] =
    useState<IncidentSeverityFilter>('All');
  const [incidentDatePreset, setIncidentDatePreset] =
    useState<IncidentDatePreset>('30d');
  const [incidentStartDate, setIncidentStartDate] =
    useState<string>('2026-11-09');
  const [incidentEndDate, setIncidentEndDate] = useState<string>('2026-12-09');
  const [incidentSearchQuery, setIncidentSearchQuery] = useState<string>('');

  // Custom Weighted SLA Metric Builder state
  const [weightedSlaProfiles, setWeightedSlaProfiles] = useState<
    WeightedSlaProfile[]
  >(loadInitialWeightedSlaProfiles);
  const [activeProfileId, setActiveProfileId] = useState<string>(
    () => loadInitialWeightedSlaProfiles()[0]?.id ?? 'sla-prof-enterprise-copilot'
  );
  const [regionWeights, setRegionWeights] = useState<
    Record<Exclude<RegionCode, 'all'>, number>
  >(() =>
    loadInitialWeightedSlaProfiles()[0]?.regionWeights ?? {
      'us-east-1': 45,
      'us-west-2': 25,
      'eu-central-1': 20,
      'ap-southeast-1': 10,
    }
  );
  const [tierWeights, setTierWeights] = useState<Record<SlaModelTier, number>>(
    () =>
      loadInitialWeightedSlaProfiles()[0]?.tierWeights ?? {
        Frontier: 55,
        Balanced: 30,
        Economy: 15,
      }
  );
  const [contractTargetPct, setContractTargetPct] = useState<number>(
    () => loadInitialWeightedSlaProfiles()[0]?.contractTargetPct ?? 99.92
  );
  const [applyP99Penalty, setApplyP99Penalty] = useState<boolean>(
    () => loadInitialWeightedSlaProfiles()[0]?.applyP99Penalty ?? true
  );
  const [customProfileName, setCustomProfileName] = useState<string>('');

  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [chartWidth, setChartWidth] = useState(860);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      setChartWidth(Math.max(480, Math.floor(el.getBoundingClientRect().width)));
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        WEIGHTED_SLA_STORAGE_KEY,
        JSON.stringify(weightedSlaProfiles)
      );
    } catch {
      // Ignore storage errors
    }
  }, [weightedSlaProfiles]);

  const handleSelectWeightedProfile = (profileId: string) => {
    setActiveProfileId(profileId);
    const found = weightedSlaProfiles.find((p) => p.id === profileId);
    if (found) {
      setRegionWeights({ ...found.regionWeights });
      setTierWeights({ ...found.tierWeights });
      setContractTargetPct(found.contractTargetPct);
      setApplyP99Penalty(found.applyP99Penalty);
    }
  };

  const handleIncidentDatePresetChange = (preset: IncidentDatePreset) => {
    setIncidentDatePreset(preset);
    if (preset === '7d') {
      setIncidentStartDate('2026-12-02');
      setIncidentEndDate('2026-12-09');
    } else if (preset === '30d') {
      setIncidentStartDate('2026-11-09');
      setIncidentEndDate('2026-12-09');
    } else if (preset === '90d') {
      setIncidentStartDate('2026-09-10');
      setIncidentEndDate('2026-12-09');
    }
  };

  const timelineSlots = useMemo(
    () => buildTimelineData(windowMode, selectedRegion, probeCount),
    [windowMode, selectedRegion, probeCount]
  );

  // Region & date-range scoped incidents (before severity toggle, used for severity badge counts)
  const regionAndDateScopedIncidents = useMemo(() => {
    const q = incidentSearchQuery.trim().toLowerCase();
    return INITIAL_INCIDENTS.filter((inc) => {
      if (selectedRegion !== 'all' && inc.region !== selectedRegion) {
        return false;
      }
      if (incidentStartDate && inc.isoDate < incidentStartDate) {
        return false;
      }
      if (incidentEndDate && inc.isoDate > incidentEndDate) {
        return false;
      }
      if (q) {
        const hay =
          `${inc.id} ${inc.provider} ${inc.modelTier} ${inc.region} ${inc.rootCause} ${inc.mitigation}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    selectedRegion,
    incidentStartDate,
    incidentEndDate,
    incidentSearchQuery,
  ]);

  const filteredIncidents = useMemo(
    () =>
      regionAndDateScopedIncidents.filter(
        (inc) =>
          incidentSeverityFilter === 'All' ||
          inc.severity === incidentSeverityFilter
      ),
    [regionAndDateScopedIncidents, incidentSeverityFilter]
  );

  const providerRollups = useMemo(() => {
    return PROVIDERS.map((provider) => {
      const pSlots = timelineSlots.filter((s) => s.provider === provider);
      const avgUptime =
        pSlots.reduce((sum, s) => sum + s.uptimePct, 0) / Math.max(1, pSlots.length);
      const avgLatency = Math.round(
        pSlots.reduce((sum, s) => sum + s.p95LatencyMs, 0) / Math.max(1, pSlots.length)
      );
      const avgP99Latency = Math.round(
        pSlots.reduce((sum, s) => sum + s.p99LatencyMs, 0) / Math.max(1, pSlots.length)
      );
      const incidentCount = pSlots.filter((s) => s.status !== 'Operational').length;
      return {
        provider,
        avgUptime,
        avgLatency,
        avgP99Latency,
        incidentCount,
      };
    });
  }, [timelineSlots]);

  // Dynamic regional matrix with synthetic probe jitter
  const liveRegionalMatrix = useMemo(() => {
    const jitter = (probeCount % 5) * 12;
    const matrix: Record<
      ProviderName,
      Record<
        Exclude<RegionCode, 'all'>,
        { uptime: number; latencyMs: number; p99LatencyMs: number }
      >
    > = {
      OpenAI: { ...REGIONAL_UPTIME_MATRIX.OpenAI },
      Anthropic: { ...REGIONAL_UPTIME_MATRIX.Anthropic },
      Google: { ...REGIONAL_UPTIME_MATRIX.Google },
      Groq: { ...REGIONAL_UPTIME_MATRIX.Groq },
    };

    PROVIDERS.forEach((prov, pIdx) => {
      CONCRETE_REGIONS.forEach((reg, rIdx) => {
        const base = REGIONAL_UPTIME_MATRIX[prov][reg];
        const offset = probeCount === 0 ? 0 : ((pIdx + rIdx + probeCount) % 3 - 1) * 18 + jitter;
        matrix[prov][reg] = {
          uptime: base.uptime,
          latencyMs: Math.max(80, base.latencyMs + Math.round(offset * 0.5)),
          p99LatencyMs: Math.max(140, base.p99LatencyMs + offset),
        };
      });
    });

    return matrix;
  }, [probeCount]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        SLA_P99_STORAGE_KEY,
        JSON.stringify(slaRuleState)
      );
    } catch {
      // Ignore storage errors
    }
  }, [slaRuleState]);

  // Evaluate all configured SLA P99 Latency Breach Rules against live regional P99 metrics
  const evaluatedSlaRules = useMemo(() => {
    return slaRuleState.rules.map((rule) => {
      const candidateProviders =
        rule.providerScope === 'All Providers'
          ? PROVIDERS
          : [rule.providerScope];

      const candidateRegions: Exclude<RegionCode, 'all'>[] =
        rule.regionScope === 'all'
          ? selectedRegion === 'all'
            ? CONCRETE_REGIONS
            : [selectedRegion]
          : [rule.regionScope];

      let worstP99Ms = 0;
      let worstProvider: ProviderName = candidateProviders[0];
      let worstRegion: Exclude<RegionCode, 'all'> = candidateRegions[0];

      candidateProviders.forEach((prov) => {
        candidateRegions.forEach((reg) => {
          const cell = liveRegionalMatrix[prov][reg];
          if (cell.p99LatencyMs > worstP99Ms) {
            worstP99Ms = cell.p99LatencyMs;
            worstProvider = prov;
            worstRegion = reg;
          }
        });
      });

      const isBreached = worstP99Ms > rule.p99ThresholdMs;
      const breachDeltaMs = worstP99Ms - rule.p99ThresholdMs;

      return {
        rule,
        worstP99Ms,
        worstProvider,
        worstRegion,
        isBreached,
        breachDeltaMs,
      };
    });
  }, [slaRuleState.rules, liveRegionalMatrix, selectedRegion]);

  const activeBreachedRuleCount = useMemo(
    () =>
      evaluatedSlaRules.filter((item) => item.rule.enabled && item.isBreached)
        .length,
    [evaluatedSlaRules]
  );

  const activeInspectedSlot =
    selectedSlot ??
    timelineSlots.find((s) => s.status !== 'Operational') ??
    timelineSlots[timelineSlots.length - 1];

  // Render D3 Multi-Provider Availability Timeline Chart
  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;

    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();

    const height = 256;
    const margin = { top: 20, right: 24, bottom: 34, left: 108 };
    const innerWidth = Math.max(260, chartWidth - margin.left - margin.right);
    const innerHeight = height - margin.top - margin.bottom;

    const g = svg
      .attr('width', chartWidth)
      .attr('height', height)
      .append('g')
      .attr('transform', `translate(${margin.left},${margin.top})`);

    const slotCount = windowMode === '24h' ? 24 : 30;
    const indices = d3.range(slotCount).map(String);

    const xScale = d3
      .scaleBand<string>()
      .domain(indices)
      .range([0, innerWidth])
      .paddingInner(0.18)
      .paddingOuter(0.04);

    const yScale = d3
      .scaleBand<ProviderName>()
      .domain(PROVIDERS)
      .range([0, innerHeight])
      .paddingInner(0.28)
      .paddingOuter(0.08);

    const colorForStatus = (status: TimelineSlot['status']) => {
      if (status === 'Incident') return '#dc2626';
      if (status === 'Degraded') return '#d97706';
      return '#0f766e';
    };

    // Horizontal lane backgrounds
    g.selectAll('.lane-bg')
      .data(PROVIDERS)
      .enter()
      .append('rect')
      .attr('class', 'lane-bg')
      .attr('x', 0)
      .attr('y', (d) => (yScale(d) ?? 0) - 4)
      .attr('width', innerWidth)
      .attr('height', yScale.bandwidth() + 8)
      .attr('rx', 6)
      .attr('fill', '#f8fafc');

    // Provider Y labels
    const yAxis = d3.axisLeft(yScale).tickSize(0);
    const yAxisG = g.append('g').call(yAxis);
    yAxisG.select('.domain').remove();
    yAxisG
      .selectAll('text')
      .attr('fill', '#0f172a')
      .attr('font-size', '12px')
      .attr('font-weight', '600')
      .attr('dx', '-10');

    // X axis ticks (every 4th or 5th slot)
    const step = windowMode === '24h' ? 4 : 5;
    const tickValues = indices.filter((_, idx) => idx % step === 0 || idx === slotCount - 1);
    const labelLookup = new Map<string, string>();
    timelineSlots.forEach((s) => {
      labelLookup.set(String(s.index), s.label);
    });

    const xAxis = d3
      .axisBottom(xScale)
      .tickValues(tickValues)
      .tickFormat((d) => labelLookup.get(String(d)) ?? String(d))
      .tickSize(4);

    const xAxisG = g
      .append('g')
      .attr('transform', `translate(0,${innerHeight})`)
      .call(xAxis);
    xAxisG.select('.domain').attr('stroke', '#e2e8f0');
    xAxisG.selectAll('line').attr('stroke', '#cbd5e1');
    xAxisG
      .selectAll('text')
      .attr('fill', '#64748b')
      .attr('font-size', '11px')
      .attr('font-family', 'ui-monospace, SFMono-Regular, Menlo, monospace');

    // Timeline bars
    g.selectAll('.timeline-slot')
      .data(timelineSlots)
      .enter()
      .append('rect')
      .attr('class', 'timeline-slot')
      .attr('x', (d) => xScale(String(d.index)) ?? 0)
      .attr('y', (d) => yScale(d.provider) ?? 0)
      .attr('width', xScale.bandwidth())
      .attr('height', yScale.bandwidth())
      .attr('rx', 3)
      .attr('fill', (d) => colorForStatus(d.status))
      .attr('fill-opacity', (d) =>
        activeInspectedSlot &&
        activeInspectedSlot.provider === d.provider &&
        activeInspectedSlot.index === d.index
          ? 1
          : d.status === 'Operational'
          ? 0.82
          : 0.96
      )
      .attr('stroke', (d) =>
        activeInspectedSlot &&
        activeInspectedSlot.provider === d.provider &&
        activeInspectedSlot.index === d.index
          ? '#0f172a'
          : 'none'
      )
      .attr('stroke-width', 2)
      .style('cursor', 'pointer')
      .on('click', (_, d) => {
        setSelectedSlot(d);
      });
  }, [chartWidth, timelineSlots, windowMode, activeInspectedSlot]);

  const dispatchWebhookForEvaluatedRules = (
    itemsToTrigger: typeof evaluatedSlaRules,
    triggerMode: 'Auto-Triggered' | 'Manual Trigger'
  ) => {
    if (itemsToTrigger.length === 0) return;

    const nowUtc =
      new Date().toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
    const newReceipts: SlaWebhookTriggerReceipt[] = itemsToTrigger.map(
      (item, idx) => ({
        id: `WH-P99-${Math.floor(820 + Math.random() * 170) + idx}`,
        timestampUtc: nowUtc,
        ruleName: item.rule.name,
        provider: item.worstProvider,
        region: item.worstRegion,
        observedP99Ms: item.worstP99Ms,
        thresholdP99Ms: item.rule.p99ThresholdMs,
        webhookPlatform: item.rule.webhookPlatform,
        channelOrService: item.rule.channelOrService,
        triggerMode,
        httpStatus: item.rule.webhookPlatform === 'PagerDuty' ? 202 : 200,
      })
    );

    const triggeredIds = new Set(itemsToTrigger.map((i) => i.rule.id));

    setSlaRuleState((prev) => ({
      rules: prev.rules.map((r) =>
        triggeredIds.has(r.id) ? { ...r, lastTriggeredUtc: nowUtc } : r
      ),
      receipts: [...newReceipts, ...prev.receipts].slice(0, 10),
    }));
  };

  const handleRunSyntheticProbe = () => {
    setIsProbing(true);
    window.setTimeout(() => {
      setProbeCount((c) => c + 1);
      setIsProbing(false);

      const autoBreached = evaluatedSlaRules.filter(
        (item) =>
          item.rule.enabled &&
          item.rule.autoTriggerOnBreach &&
          item.isBreached
      );

      if (autoBreached.length > 0) {
        dispatchWebhookForEvaluatedRules(autoBreached, 'Auto-Triggered');
      }

      recordAuditEvent({
        category: 'System Alert',
        severity: autoBreached.length > 0 ? 'Warning' : 'Info',
        sourceModule: 'Provider Reliability Dashboard',
        action: 'Executed Multi-Region Synthetic Probe & SLA P99 Evaluation',
        resource: `OpenAI, Anthropic, Google, Groq (${selectedRegion})`,
        details: `Verified regional P95/P99 latency across 4 gateways; auto-triggered ${autoBreached.length} P99 SLA breach webhook alert(s).`,
      });

      setExportNotice(
        autoBreached.length > 0
          ? `Synthetic probe completed: auto-triggered ${autoBreached.length} webhook alert(s) for regional P99 latency breaches.`
          : 'Synthetic probe completed: all regional P99 latency thresholds are within SLA.'
      );
    }, 320);
  };

  const compositeUptime = useMemo(() => {
    const sum = providerRollups.reduce((acc, r) => acc + r.avgUptime, 0);
    return sum / Math.max(1, providerRollups.length);
  }, [providerRollups]);

  // Custom Weighted SLA Metric Engine (Regional Endpoints × Model Tiers)
  const weightedSlaEvaluation = useMemo(() => {
    const totalRegionWeight = Math.max(
      1,
      CONCRETE_REGIONS.reduce((acc, r) => acc + Math.max(0, regionWeights[r] || 0), 0)
    );
    const totalTierWeight = Math.max(
      1,
      MODEL_TIERS.reduce((acc, t) => acc + Math.max(0, tierWeights[t.id] || 0), 0)
    );

    const cells: {
      region: Exclude<RegionCode, 'all'>;
      regionLabel: string;
      tier: SlaModelTier;
      tierLabel: string;
      modelsLabel: string;
      normalizedRegionWeightPct: number;
      normalizedTierWeightPct: number;
      combinedWeightPct: number;
      measuredUptimePct: number;
      effectiveUptimePct: number;
      measuredP95Ms: number;
      measuredP99Ms: number;
      p99PenaltyDeductionPct: number;
      weightedContributionPct: number;
    }[] = [];

    let weightedUptimeSum = 0;
    let weightedEffectiveUptimeSum = 0;
    let weightedP95Sum = 0;
    let weightedP99Sum = 0;
    let totalPenaltyDeductionPct = 0;

    CONCRETE_REGIONS.forEach((reg) => {
      const normRegShare = Math.max(0, regionWeights[reg] || 0) / totalRegionWeight;
      const regLabel =
        REGIONS.find((r) => r.id === reg)?.label ?? reg;

      MODEL_TIERS.forEach((tierMeta) => {
        const normTierShare =
          Math.max(0, tierWeights[tierMeta.id] || 0) / totalTierWeight;
        const combinedShare = normRegShare * normTierShare;

        // Average regional telemetry across the providers powering this model tier
        const tierProvs = tierMeta.primaryProviders;
        const rawAvgUptime =
          tierProvs.reduce(
            (s, p) => s + liveRegionalMatrix[p][reg].uptime,
            0
          ) / tierProvs.length;
        const measuredUptimePct = Math.min(
          99.99,
          Math.max(97.0, Number((rawAvgUptime + tierMeta.uptimeOffsetPct).toFixed(3)))
        );

        const rawAvgP95 =
          tierProvs.reduce(
            (s, p) => s + liveRegionalMatrix[p][reg].latencyMs,
            0
          ) / tierProvs.length;
        const measuredP95Ms = Math.round(rawAvgP95 * tierMeta.p99Factor);

        const rawAvgP99 =
          tierProvs.reduce(
            (s, p) => s + liveRegionalMatrix[p][reg].p99LatencyMs,
            0
          ) / tierProvs.length;
        const measuredP99Ms = Math.round(rawAvgP99 * tierMeta.p99Factor);

        // If P99 exceeds 1,350ms and applyP99Penalty is enabled, deduct 0.03% per 250ms overrun
        const p99Overrun = Math.max(0, measuredP99Ms - 1350);
        const p99PenaltyDeductionPct =
          applyP99Penalty && p99Overrun > 0
            ? Number(((p99Overrun / 250) * 0.03).toFixed(3))
            : 0;

        const effectiveUptimePct = Number(
          Math.max(95, measuredUptimePct - p99PenaltyDeductionPct).toFixed(3)
        );

        const weightedContributionPct = effectiveUptimePct * combinedShare;

        weightedUptimeSum += measuredUptimePct * combinedShare;
        weightedEffectiveUptimeSum += weightedContributionPct;
        weightedP95Sum += measuredP95Ms * combinedShare;
        weightedP99Sum += measuredP99Ms * combinedShare;
        totalPenaltyDeductionPct += p99PenaltyDeductionPct * combinedShare;

        cells.push({
          region: reg,
          regionLabel: regLabel,
          tier: tierMeta.id,
          tierLabel: tierMeta.label,
          modelsLabel: tierMeta.representativeModels,
          normalizedRegionWeightPct: normRegShare * 100,
          normalizedTierWeightPct: normTierShare * 100,
          combinedWeightPct: combinedShare * 100,
          measuredUptimePct,
          effectiveUptimePct,
          measuredP95Ms,
          measuredP99Ms,
          p99PenaltyDeductionPct,
          weightedContributionPct,
        });
      });
    });

    const sortedCells = [...cells].sort(
      (a, b) => b.combinedWeightPct - a.combinedWeightPct
    );

    const rawRegionSum = CONCRETE_REGIONS.reduce(
      (acc, r) => acc + Math.max(0, regionWeights[r] || 0),
      0
    );
    const rawTierSum = MODEL_TIERS.reduce(
      (acc, t) => acc + Math.max(0, tierWeights[t.id] || 0),
      0
    );

    const marginVsTargetPct = weightedEffectiveUptimeSum - contractTargetPct;
    const isContractCompliant = weightedEffectiveUptimeSum >= contractTargetPct;

    return {
      cells: sortedCells,
      weightedRawUptimePct: Number(weightedUptimeSum.toFixed(3)),
      weightedEffectiveUptimePct: Number(weightedEffectiveUptimeSum.toFixed(3)),
      weightedP95Ms: Math.round(weightedP95Sum),
      weightedP99Ms: Math.round(weightedP99Sum),
      totalPenaltyDeductionPct: Number(totalPenaltyDeductionPct.toFixed(3)),
      rawRegionSum,
      rawTierSum,
      marginVsTargetPct: Number(marginVsTargetPct.toFixed(3)),
      isContractCompliant,
    };
  }, [
    regionWeights,
    tierWeights,
    liveRegionalMatrix,
    applyP99Penalty,
    contractTargetPct,
  ]);

  const handleNormalizeWeights = () => {
    const regSum = Math.max(
      1,
      CONCRETE_REGIONS.reduce((acc, r) => acc + Math.max(0, regionWeights[r] || 0), 0)
    );
    const nextReg: Record<Exclude<RegionCode, 'all'>, number> = {
      'us-east-1': Math.round(((regionWeights['us-east-1'] || 0) / regSum) * 100),
      'us-west-2': Math.round(((regionWeights['us-west-2'] || 0) / regSum) * 100),
      'eu-central-1': Math.round(((regionWeights['eu-central-1'] || 0) / regSum) * 100),
      'ap-southeast-1': 0,
    };
    nextReg['ap-southeast-1'] = Math.max(
      0,
      100 -
        nextReg['us-east-1'] -
        nextReg['us-west-2'] -
        nextReg['eu-central-1']
    );

    const tierSum = Math.max(
      1,
      MODEL_TIERS.reduce((acc, t) => acc + Math.max(0, tierWeights[t.id] || 0), 0)
    );
    const nextTier: Record<SlaModelTier, number> = {
      Frontier: Math.round(((tierWeights.Frontier || 0) / tierSum) * 100),
      Balanced: Math.round(((tierWeights.Balanced || 0) / tierSum) * 100),
      Economy: 0,
    };
    nextTier.Economy = Math.max(0, 100 - nextTier.Frontier - nextTier.Balanced);

    setRegionWeights(nextReg);
    setTierWeights(nextTier);
  };

  const handleSaveCustomWeightedSlaProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customProfileName.trim();
    if (!trimmed) {
      setExportNotice('Provide a name to save the custom weighted SLA profile.');
      return;
    }

    const newProfile: WeightedSlaProfile = {
      id: `sla-prof-${Date.now()}`,
      name: trimmed,
      contractTargetPct,
      applyP99Penalty,
      regionWeights: { ...regionWeights },
      tierWeights: { ...tierWeights },
    };

    setWeightedSlaProfiles((prev) => [newProfile, ...prev]);
    setActiveProfileId(newProfile.id);
    setCustomProfileName('');

    recordAuditEvent({
      category: 'Configuration Change',
      severity: 'Info',
      sourceModule: 'Provider Reliability Dashboard',
      action: 'Saved Custom Weighted SLA Metric Profile',
      resource: newProfile.name,
      details: `Saved weighted SLA model (Target ${contractTargetPct.toFixed(2)}%, Computed ${weightedSlaEvaluation.weightedEffectiveUptimePct.toFixed(3)}%).`,
    });

    setExportNotice(
      `Saved custom weighted SLA profile "${newProfile.name}" (Composite score: ${weightedSlaEvaluation.weightedEffectiveUptimePct.toFixed(3)}%).`
    );
  };

  // One-Click Compliance Audit CSV Export (Historical SLA Uptime, Regional P99 Matrix, Weighted SLA & Incident Logs)
  const handleExportSlaComplianceCsv = () => {
    const csvEscape = (val: string | number) => {
      const str = String(val);
      if (/[",\r\n]/.test(str)) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const header = [
      'Record Category',
      'Provider / Model Tier',
      'Region',
      'Time Window / Timestamp (UTC)',
      'Uptime SLA (%)',
      'P95 TTFT Latency (ms)',
      'P99 TTFT Latency (ms)',
      'Operational Status / Severity',
      'Incident ID / Rule Ref',
      'Duration (min) / Weight (%)',
      'Root Cause / Telemetry Details',
      'Automated Failover Mitigation',
    ];

    const rows: (string | number)[][] = [];

    // 1. Custom Weighted SLA Metric Summary & Component Rows
    weightedSlaEvaluation.cells.forEach((cell) => {
      rows.push([
        'Weighted SLA Matrix (Region x Model Tier)',
        `${cell.tier} (${cell.modelsLabel})`,
        cell.region,
        windowMode.toUpperCase(),
        cell.effectiveUptimePct.toFixed(3),
        cell.measuredP95Ms,
        cell.measuredP99Ms,
        cell.effectiveUptimePct >= contractTargetPct ? 'SLA Compliant' : 'Below Target',
        'WEIGHTED-SLA-BUILDER',
        cell.combinedWeightPct.toFixed(2),
        `Combined endpoint weight ${cell.combinedWeightPct.toFixed(2)}% (Region ${cell.normalizedRegionWeightPct.toFixed(1)}% x Tier ${cell.normalizedTierWeightPct.toFixed(1)}%); P99 penalty -${cell.p99PenaltyDeductionPct.toFixed(3)}%`,
        `Contributes ${cell.weightedContributionPct.toFixed(3)}% toward composite score ${weightedSlaEvaluation.weightedEffectiveUptimePct.toFixed(3)}%`,
      ]);
    });

    // 2. Regional Availability Matrix rows
    PROVIDERS.forEach((prov) => {
      CONCRETE_REGIONS.forEach((reg) => {
        if (selectedRegion !== 'all' && selectedRegion !== reg) return;
        const cell = liveRegionalMatrix[prov][reg];
        rows.push([
          'Regional SLA Matrix (30d)',
          prov,
          reg,
          windowMode.toUpperCase(),
          cell.uptime.toFixed(2),
          cell.latencyMs,
          cell.p99LatencyMs,
          cell.uptime < 99.9 ? 'SLA Warning' : 'Nominal SLA',
          'SLA-MATRIX-30D',
          0,
          `Regional 30-day verified uptime ${cell.uptime.toFixed(2)}% with P99 latency ${cell.p99LatencyMs}ms`,
          'Multi-region active health monitoring enabled',
        ]);
      });
    });

    // 3. Historical Uptime Timeline Interval rows
    timelineSlots.forEach((slot) => {
      rows.push([
        `Timeline Interval (${windowMode.toUpperCase()})`,
        slot.provider,
        selectedRegion,
        slot.label,
        slot.uptimePct.toFixed(2),
        slot.p95LatencyMs,
        slot.p99LatencyMs,
        slot.status,
        `SLOT-${slot.index}`,
        windowMode === '24h' ? 60 : 1440,
        slot.incidentSummary ?? 'Nominal completion stream within SLA thresholds',
        slot.status === 'Operational'
          ? 'None required'
          : 'Automated circuit-breaker & fallback routing engaged',
      ]);
    });

    // 4. Filtered Historical Upstream Incident & Failover Log rows
    filteredIncidents.forEach((inc) => {
      rows.push([
        'Upstream Incident Log',
        `${inc.provider} (${inc.modelTier})`,
        inc.region,
        inc.timestamp,
        inc.severity === 'Major' ? '97.85' : '99.42',
        inc.severity === 'Major' ? 2490 : 1840,
        inc.severity === 'Major' ? 3410 : 2620,
        inc.severity,
        inc.id,
        inc.durationMin,
        inc.rootCause,
        inc.mitigation,
      ]);
    });

    const csvContent = [
      header.map(csvEscape).join(','),
      ...rows.map((r) => r.map(csvEscape).join(',')),
    ].join('\r\n');

    const dateSlug = new Date().toISOString().slice(0, 10);
    const filename = `tokenops-sla-uptime-incidents-audit-${selectedRegion}-${windowMode}-${dateSlug}.csv`;

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    recordAuditEvent({
      category: 'Configuration Change',
      severity: 'Info',
      sourceModule: 'Provider Reliability Dashboard',
      action: 'Exported SLA Uptime & Incident Compliance Audit (CSV)',
      resource: filename,
      details: `Exported ${rows.length} historical SLA uptime, weighted SLA matrix, and filtered incident records (${incidentStartDate} to ${incidentEndDate}, severity=${incidentSeverityFilter}).`,
    });

    setExportNotice(
      `Exported ${rows.length} historical SLA uptime, weighted SLA, and incident log records to ${filename}.`
    );
  };

  // One-Click Compliance Audit JSON Export
  const handleExportSlaComplianceJson = () => {
    const dateSlug = new Date().toISOString().slice(0, 10);
    const filename = `tokenops-sla-uptime-incidents-audit-${selectedRegion}-${windowMode}-${dateSlug}.json`;

    const payload = {
      auditMetadata: {
        organization: companyName,
        generatedAtUtc: new Date().toISOString(),
        complianceFramework: 'SOC2 CC7.2 · ISO/IEC 27001 A.12.1.3 Capacity & Availability',
        regionScope: selectedRegion,
        timelineWindow: windowMode,
        incidentFilterScope: {
          severity: incidentSeverityFilter,
          startDate: incidentStartDate,
          endDate: incidentEndDate,
          searchQuery: incidentSearchQuery || null,
        },
        compositeGatewaySlaPct: 99.994,
        rawUpstreamAvgUptimePct: Number(compositeUptime.toFixed(3)),
        weightedCompositeSlaPct:
          weightedSlaEvaluation.weightedEffectiveUptimePct,
        contractTargetSlaPct: contractTargetPct,
      },
      customWeightedSlaModel: {
        activeProfileName:
          weightedSlaProfiles.find((p) => p.id === activeProfileId)?.name ??
          'Custom Profile',
        contractTargetPct,
        applyP99Penalty,
        regionWeights,
        tierWeights,
        evaluationSummary: {
          weightedRawUptimePct: weightedSlaEvaluation.weightedRawUptimePct,
          weightedEffectiveUptimePct:
            weightedSlaEvaluation.weightedEffectiveUptimePct,
          weightedP95Ms: weightedSlaEvaluation.weightedP95Ms,
          weightedP99Ms: weightedSlaEvaluation.weightedP99Ms,
          totalPenaltyDeductionPct:
            weightedSlaEvaluation.totalPenaltyDeductionPct,
          marginVsTargetPct: weightedSlaEvaluation.marginVsTargetPct,
          isContractCompliant: weightedSlaEvaluation.isContractCompliant,
        },
        endpointTierBreakdown: weightedSlaEvaluation.cells,
      },
      providerSlaSummary: providerRollups,
      regionalAvailabilityMatrix: liveRegionalMatrix,
      p99LatencyBreachRules: evaluatedSlaRules.map((item) => ({
        id: item.rule.id,
        name: item.rule.name,
        providerScope: item.rule.providerScope,
        regionScope: item.rule.regionScope,
        p99ThresholdMs: item.rule.p99ThresholdMs,
        observedWorstP99Ms: item.worstP99Ms,
        worstProvider: item.worstProvider,
        worstRegion: item.worstRegion,
        isBreached: item.isBreached,
        webhookPlatform: item.rule.webhookPlatform,
        channelOrService: item.rule.channelOrService,
        enabled: item.rule.enabled,
        lastTriggeredUtc: item.rule.lastTriggeredUtc,
      })),
      webhookTriggerReceipts: slaRuleState.receipts,
      upstreamIncidentLogs: filteredIncidents,
      historicalTimelineTelemetry: timelineSlots,
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    recordAuditEvent({
      category: 'Configuration Change',
      severity: 'Info',
      sourceModule: 'Provider Reliability Dashboard',
      action: 'Exported SLA Uptime & Incident Compliance Audit (JSON)',
      resource: filename,
      details: `Exported structured JSON compliance bundle (${timelineSlots.length} timeline intervals, ${filteredIncidents.length} filtered incidents, weighted SLA ${weightedSlaEvaluation.weightedEffectiveUptimePct.toFixed(3)}%).`,
    });

    setExportNotice(
      `Exported structured SLA compliance audit bundle to ${filename}.`
    );
  };

  const handleAddSlaP99Rule = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = newRuleName.trim();
    const trimmedTarget = newRuleChannelOrService.trim();
    const trimmedUrl = newRuleWebhookUrl.trim();
    const thresholdNum = Number(newRuleP99Threshold);

    if (!trimmedName) {
      setRuleFormError('Enter a descriptive rule name for the P99 latency guardrail.');
      return;
    }
    if (!Number.isFinite(thresholdNum) || thresholdNum < 50 || thresholdNum > 30000) {
      setRuleFormError('Enter a valid P99 threshold between 50ms and 30,000ms.');
      return;
    }
    if (!trimmedTarget) {
      setRuleFormError('Specify a target Slack channel, PagerDuty service, or webhook identifier.');
      return;
    }
    if (!/^https?:\/\/.+/i.test(trimmedUrl)) {
      setRuleFormError('Enter a valid https:// webhook endpoint URL.');
      return;
    }

    setRuleFormError(null);

    const createdRule: SlaP99BreachRule = {
      id: `sla-p99-${Date.now()}`,
      name: trimmedName,
      providerScope: newRuleProvider,
      regionScope: newRuleRegion,
      p99ThresholdMs: Math.round(thresholdNum),
      webhookPlatform: newRulePlatform,
      channelOrService: trimmedTarget,
      webhookUrl: trimmedUrl,
      autoTriggerOnBreach: newRuleAutoTrigger,
      enabled: true,
      lastTriggeredUtc: null,
    };

    setSlaRuleState((prev) => ({
      ...prev,
      rules: [createdRule, ...prev.rules],
    }));
    setNewRuleName('');

    recordAuditEvent({
      category: 'Configuration Change',
      severity: 'Info',
      sourceModule: 'Provider Reliability Dashboard',
      action: 'Created Regional P99 SLA Latency Breach Rule',
      resource: createdRule.name,
      details: `Configured P99 threshold > ${createdRule.p99ThresholdMs}ms for ${createdRule.providerScope} (${createdRule.regionScope}) -> ${createdRule.webhookPlatform} (${createdRule.channelOrService}).`,
    });

    setExportNotice(
      `Created SLA P99 latency breach rule "${createdRule.name}" (> ${createdRule.p99ThresholdMs}ms).`
    );
  };

  const handleTriggerSingleSlaRuleWebhook = (ruleId: string) => {
    const found = evaluatedSlaRules.find((item) => item.rule.id === ruleId);
    if (!found) return;

    dispatchWebhookForEvaluatedRules([found], 'Manual Trigger');

    recordAuditEvent({
      category: 'System Alert',
      severity: found.isBreached ? 'Warning' : 'Info',
      sourceModule: 'Provider Reliability Dashboard',
      action: 'Triggered Regional P99 SLA Latency Webhook Alert',
      resource: `${found.rule.webhookPlatform} · ${found.rule.channelOrService}`,
      details: `Rule "${found.rule.name}": observed ${found.worstProvider} (${found.worstRegion}) P99=${found.worstP99Ms}ms vs threshold ${found.rule.p99ThresholdMs}ms.`,
    });

    setExportNotice(
      `Dispatched ${found.rule.webhookPlatform} alert to ${found.rule.channelOrService} for "${found.rule.name}" (${found.worstProvider} ${found.worstRegion}: ${found.worstP99Ms}ms).`
    );
  };

  const handleAutoTriggerAllBreachedSlaWebhooks = () => {
    const breachedList = evaluatedSlaRules.filter(
      (item) => item.rule.enabled && item.isBreached
    );

    if (breachedList.length === 0) {
      setExportNotice(
        'No enabled SLA P99 latency rules are currently breached in this scope.'
      );
      return;
    }

    dispatchWebhookForEvaluatedRules(breachedList, 'Auto-Triggered');

    recordAuditEvent({
      category: 'System Alert',
      severity: 'Warning',
      sourceModule: 'Provider Reliability Dashboard',
      action: 'Auto-Triggered Regional P99 Latency Breach Webhooks',
      resource: `${breachedList.length} Webhook Endpoints`,
      details: `Dispatched ${breachedList.length} webhook alert(s) for regional P99 latency breaches exceeding configured thresholds.`,
    });

    setExportNotice(
      `Triggered ${breachedList.length} webhook alert(s) for breached regional P99 latency rules.`
    );
  };

  const handleToggleSlaRuleEnabled = (ruleId: string) => {
    const target = slaRuleState.rules.find((r) => r.id === ruleId);
    if (!target) return;
    const nextEnabled = !target.enabled;

    setSlaRuleState((prev) => ({
      ...prev,
      rules: prev.rules.map((r) =>
        r.id === ruleId ? { ...r, enabled: nextEnabled } : r
      ),
    }));

    recordAuditEvent({
      category: 'Configuration Change',
      severity: 'Info',
      sourceModule: 'Provider Reliability Dashboard',
      action: nextEnabled
        ? 'Enabled SLA P99 Latency Breach Rule'
        : 'Muted SLA P99 Latency Breach Rule',
      resource: target.name,
      details: `${nextEnabled ? 'Enabled' : 'Muted'} P99 latency webhook rule for ${target.channelOrService}.`,
    });
  };

  const handleDeleteSlaRule = (ruleId: string) => {
    const target = slaRuleState.rules.find((r) => r.id === ruleId);
    if (!target) return;

    setSlaRuleState((prev) => ({
      ...prev,
      rules: prev.rules.filter((r) => r.id !== ruleId),
    }));
    if (inspectedRuleId === ruleId) {
      setInspectedRuleId(null);
    }

    recordAuditEvent({
      category: 'Configuration Change',
      severity: 'Info',
      sourceModule: 'Provider Reliability Dashboard',
      action: 'Deleted SLA P99 Latency Breach Rule',
      resource: target.name,
      details: `Removed regional P99 latency rule targeting ${target.channelOrService}.`,
    });
  };

  const inspectedSlaRule = useMemo(
    () =>
      evaluatedSlaRules.find((item) => item.rule.id === inspectedRuleId) ??
      evaluatedSlaRules[0] ??
      null,
    [evaluatedSlaRules, inspectedRuleId]
  );

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500">
            {companyName} <span aria-hidden="true">·</span> Multi-Provider SLA &amp; Uptime Telemetry
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            Provider Reliability Dashboard
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div
            role="group"
            aria-label="Timeline window"
            className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-1"
          >
            {(['24h', '30d'] as WindowMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => {
                  setWindowMode(mode);
                  setSelectedSlot(null);
                }}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                  windowMode === mode
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {mode === '24h' ? 'Last 24 Hours' : '30-Day Window'}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleExportSlaComplianceCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-teal-700" />
            Export SLA &amp; Incidents CSV
          </button>

          <button
            type="button"
            onClick={handleExportSlaComplianceJson}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <FileJson className="h-3.5 w-3.5 text-teal-700" />
            Export Audit JSON
          </button>

          <button
            type="button"
            disabled={isProbing}
            onClick={handleRunSyntheticProbe}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isProbing ? 'animate-spin' : ''}`} />
            {isProbing ? 'Probing Endpoints...' : 'Run Synthetic Probe'}
          </button>
        </div>
      </div>

      {exportNotice && (
        <div className="flex items-center justify-between gap-4 rounded-lg border border-teal-200 bg-teal-50/70 px-4 py-3 text-xs text-teal-900">
          <span>{exportNotice}</span>
          <button
            type="button"
            onClick={() => setExportNotice(null)}
            className="font-medium text-teal-800 underline hover:text-teal-950 whitespace-nowrap shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Region Selector Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {REGIONS.map((reg) => (
            <button
              key={reg.id}
              type="button"
              onClick={() => {
                setSelectedRegion(reg.id);
                setSelectedSlot(null);
              }}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                selectedRegion === reg.id
                  ? 'bg-teal-700 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              {reg.label}
            </button>
          ))}
        </div>

        <div className="text-xs text-slate-500 tabular-nums">
          Composite Gateway SLA:{' '}
          <strong className="font-mono text-slate-900">99.994%</strong> (with auto-failover)
          <span aria-hidden="true"> · </span>
          Raw Upstream Avg:{' '}
          <strong className="font-mono text-slate-900">
            {compositeUptime.toFixed(2)}%
          </strong>
        </div>
      </div>

      {/* 4-Provider Summary Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {providerRollups.map((item) => (
          <div
            key={item.provider}
            className="rounded-lg border border-slate-200 bg-white p-5"
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-900">
                {item.provider}
              </span>
              <span className="inline-flex items-center gap-1 text-xs font-medium text-teal-700">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Active
              </span>
            </div>
            <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {item.avgUptime.toFixed(2)}%
            </p>
            <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
              p95: <span className="font-mono text-slate-700">{item.avgLatency}ms</span>
              <span aria-hidden="true"> · </span>
              p99: <span className="font-mono text-slate-900 font-semibold">{item.avgP99Latency}ms</span>
              <span aria-hidden="true"> · </span>
              Events: <span className="font-mono text-slate-700">{item.incidentCount}</span>
            </p>
          </div>
        ))}
      </div>

      {/* D3 Availability Timeline Chart + Selected Slot Inspector */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-8">
          <div className="flex flex-col gap-2 border-b border-slate-100 pb-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Upstream Uptime &amp; Incident Timeline ({windowMode.toUpperCase()})
              </h2>
              <p className="text-xs text-slate-500">
                Click any timeline block to inspect regional availability, p95/p99 latency, and failover telemetry
              </p>
            </div>

            <div className="flex items-center gap-4 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded-xs bg-teal-700" />
                Operational
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded-xs bg-amber-600" />
                Degraded
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded-xs bg-red-600" />
                Incident
              </span>
            </div>
          </div>

          <div ref={containerRef} className="mt-4 w-full overflow-x-auto">
            <svg
              ref={svgRef}
              role="img"
              aria-label="D3 provider uptime and incident timeline chart"
              className="block"
            />
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="text-base font-semibold text-slate-900">
              Interval Telemetry
            </h2>
            <span className="font-mono text-xs text-slate-500 tabular-nums">
              {activeInspectedSlot.label}
            </span>
          </div>

          <div className="mt-4 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  {activeInspectedSlot.provider}
                </p>
                <p className="text-xs text-slate-500">
                  Scope: {REGIONS.find((r) => r.id === selectedRegion)?.label}
                </p>
              </div>
              <span
                className={`inline-flex items-center gap-1 text-xs font-semibold ${
                  activeInspectedSlot.status === 'Operational'
                    ? 'text-teal-700'
                    : activeInspectedSlot.status === 'Degraded'
                    ? 'text-amber-700'
                    : 'text-red-700'
                }`}
              >
                {activeInspectedSlot.status === 'Operational' ? (
                  <Activity className="h-3.5 w-3.5" />
                ) : (
                  <AlertTriangle className="h-3.5 w-3.5" />
                )}
                {activeInspectedSlot.status}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-3 border-y border-slate-100 py-3">
              <div>
                <p className="text-xs text-slate-500">Uptime</p>
                <p className="mt-1 font-mono text-base font-semibold text-slate-900 tabular-nums">
                  {activeInspectedSlot.uptimePct.toFixed(2)}%
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">p95 TTFT</p>
                <p className="mt-1 font-mono text-base font-semibold text-slate-900 tabular-nums">
                  {activeInspectedSlot.p95LatencyMs}ms
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">p99 TTFT</p>
                <p className="mt-1 font-mono text-base font-semibold text-teal-700 tabular-nums">
                  {activeInspectedSlot.p99LatencyMs}ms
                </p>
              </div>
            </div>

            <div className="text-xs text-slate-600">
              {activeInspectedSlot.incidentSummary ? (
                <p className="leading-relaxed text-slate-700">
                  <strong className="text-slate-900">Anomaly Note:</strong>{' '}
                  {activeInspectedSlot.incidentSummary}
                </p>
              ) : (
                <p className="leading-relaxed text-slate-500">
                  All completion streams within nominal SLA thresholds. Zero fallback circuit-breaker activations during this window.
                </p>
              )}
            </div>

            {onNavigate && (
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onNavigate('failover')}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  Configure Failover Rules
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('incidentresponse')}
                  className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  Playbooks
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Regional Availability Matrix + Incident Frequency Ledger */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-lg border border-slate-200 bg-white lg:col-span-6">
          <div className="border-b border-slate-200 px-5 py-4">
            <h2 className="text-base font-semibold text-slate-900">
              Regional Availability &amp; P99 Latency Matrix (30-Day SLA)
            </h2>
            <p className="text-xs text-slate-500">
              Verified uptime %, p95 TTFT, and regional P99 tail latency per deployment region
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                  <th className="px-5 py-2.5 font-medium">Provider</th>
                  <th className="px-3 py-2.5 text-right font-medium">us-east-1</th>
                  <th className="px-3 py-2.5 text-right font-medium">us-west-2</th>
                  <th className="px-3 py-2.5 text-right font-medium">eu-central-1</th>
                  <th className="px-5 py-2.5 text-right font-medium">ap-southeast-1</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {PROVIDERS.map((provider) => {
                  const row = liveRegionalMatrix[provider];
                  return (
                    <tr key={provider} className="hover:bg-slate-50">
                      <td className="px-5 py-3 font-semibold text-slate-900">
                        {provider}
                      </td>
                      {CONCRETE_REGIONS.map((reg, idx) => {
                        const cell = row[reg];
                        const isLow = cell.uptime < 99.9;
                        const isHighP99 = cell.p99LatencyMs >= 1400;
                        return (
                          <td
                            key={reg}
                            className={`${
                              idx === 3 ? 'px-5' : 'px-3'
                            } py-3 text-right font-mono tabular-nums`}
                          >
                            <div
                              className={
                                isLow
                                  ? 'font-semibold text-amber-700'
                                  : 'font-medium text-slate-900'
                              }
                            >
                              {cell.uptime.toFixed(2)}%
                            </div>
                            <div className="text-[11px] text-slate-400">
                              p95: {cell.latencyMs}ms
                            </div>
                            <div
                              className={`text-[11px] ${
                                isHighP99
                                  ? 'font-semibold text-rose-700'
                                  : 'text-slate-600'
                              }`}
                            >
                              p99: {cell.p99LatencyMs}ms
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white lg:col-span-6 flex flex-col">
          <div className="border-b border-slate-200 px-5 py-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Upstream Incident &amp; Automated Failover Log
                </h2>
                <p className="text-xs text-slate-500">
                  Filter historical degradations by date range, severity, and root cause for compliance audits
                </p>
              </div>
              <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums">
                {filteredIncidents.length} of {INITIAL_INCIDENTS.length} Events
              </span>
            </div>

            {/* Interactive Severity Toggle & Date Range Presets */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div
                role="group"
                aria-label="Filter incidents by severity"
                className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5"
              >
                {(['All', 'Major', 'Minor'] as IncidentSeverityFilter[]).map(
                  (sev) => {
                    const count =
                      sev === 'All'
                        ? regionAndDateScopedIncidents.length
                        : regionAndDateScopedIncidents.filter(
                            (i) => i.severity === sev
                          ).length;
                    const isActive = incidentSeverityFilter === sev;
                    return (
                      <button
                        key={sev}
                        type="button"
                        onClick={() => setIncidentSeverityFilter(sev)}
                        className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                          isActive
                            ? sev === 'Major'
                              ? 'bg-rose-700 text-white'
                              : sev === 'Minor'
                              ? 'bg-amber-600 text-white'
                              : 'bg-slate-900 text-white'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {sev} ({count})
                      </button>
                    );
                  }
                )}
              </div>

              <div
                role="group"
                aria-label="Incident date range presets"
                className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5"
              >
                {(
                  [
                    { id: '7d', label: '7D' },
                    { id: '30d', label: '30D' },
                    { id: '90d', label: '90D' },
                  ] as const
                ).map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleIncidentDatePresetChange(preset.id)}
                    className={`rounded-md px-2.5 py-1 font-mono text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                      incidentDatePreset === preset.id
                        ? 'bg-teal-700 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Interactive Date Inputs & Root-Cause Search */}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-12 items-center pt-0.5">
              <div className="sm:col-span-4 flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                <input
                  type="date"
                  aria-label="Incident start date"
                  value={incidentStartDate}
                  onChange={(e) => {
                    setIncidentDatePreset('custom');
                    setIncidentStartDate(e.target.value);
                  }}
                  className="w-full rounded-md border border-slate-200 bg-white px-2 py-1 font-mono text-[11px] text-slate-800 tabular-nums focus:border-teal-600 focus:outline-none"
                />
              </div>

              <div className="sm:col-span-4 flex items-center gap-1.5">
                <span className="text-[11px] text-slate-400 shrink-0">to</span>
                <input
                  type="date"
                  aria-label="Incident end date"
                  value={incidentEndDate}
                  onChange={(e) => {
                    setIncidentDatePreset('custom');
                    setIncidentEndDate(e.target.value);
                  }}
                  className="w-full rounded-md border border-slate-200 bg-white px-2 py-1 font-mono text-[11px] text-slate-800 tabular-nums focus:border-teal-600 focus:outline-none"
                />
              </div>

              <div className="sm:col-span-4 flex items-center gap-1.5">
                <Filter className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                <input
                  type="text"
                  aria-label="Search incidents by ID, provider, or root cause"
                  value={incidentSearchQuery}
                  onChange={(e) => setIncidentSearchQuery(e.target.value)}
                  placeholder="Search ID / root cause..."
                  className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="divide-y divide-slate-100 max-h-[380px] overflow-y-auto">
            {filteredIncidents.length === 0 ? (
              <div className="px-5 py-8 text-center space-y-2">
                <p className="text-xs text-slate-500">
                  No recorded upstream incidents match the selected date range (
                  <span className="font-mono">{incidentStartDate}</span> to{' '}
                  <span className="font-mono">{incidentEndDate}</span>) and{' '}
                  <strong>{incidentSeverityFilter}</strong> severity filter.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setIncidentSeverityFilter('All');
                    handleIncidentDatePresetChange('90d');
                    setIncidentSearchQuery('');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="h-3 w-3" />
                  Reset Incident Filters
                </button>
              </div>
            ) : (
              filteredIncidents.map((inc) => (
                <div key={inc.id} className="px-5 py-3.5 text-xs hover:bg-slate-50/60">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-semibold text-slate-900">
                      {inc.provider}{' '}
                      <span className="font-normal text-slate-500">
                        <span aria-hidden="true">·</span> {inc.modelTier} Tier{' '}
                        <span aria-hidden="true">·</span> {inc.region}{' '}
                        <span aria-hidden="true">·</span>{' '}
                        <span className="font-mono">{inc.id}</span>
                      </span>
                    </div>
                    <div className="font-mono text-slate-500 tabular-nums">
                      <span
                        className={
                          inc.severity === 'Major'
                            ? 'font-semibold text-red-700'
                            : 'font-medium text-amber-700'
                        }
                      >
                        {inc.severity}
                      </span>{' '}
                      <span aria-hidden="true">·</span> {inc.durationMin}m{' '}
                      <span aria-hidden="true">·</span> {inc.timestamp}
                    </div>
                  </div>
                  <p className="mt-1 text-slate-600">{inc.rootCause}</p>
                  <p className="mt-0.5 text-teal-800">
                    <strong>Mitigation:</strong> {inc.mitigation}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Custom SLA Metric Builder (Weighted Uptime Scores by Regional Endpoints & Model Tiers) */}
      <div
        id="custom-weighted-sla-builder"
        className="rounded-lg border border-slate-200 bg-white p-6 space-y-6"
      >
        <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-2.5">
            <Sliders className="mt-0.5 h-4 w-4 text-teal-700 shrink-0" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold text-slate-900">
                  Custom Weighted SLA Metric Builder (Regional Endpoints × Model Tiers)
                </h2>
                <span
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${
                    weightedSlaEvaluation.isContractCompliant
                      ? 'bg-emerald-50 text-emerald-800'
                      : 'bg-rose-50 text-rose-800'
                  }`}
                >
                  {weightedSlaEvaluation.isContractCompliant ? (
                    <>
                      <CheckCircle2 className="h-3 w-3" />
                      SLA Compliant (
                      {weightedSlaEvaluation.marginVsTargetPct >= 0 ? '+' : ''}
                      {weightedSlaEvaluation.marginVsTargetPct.toFixed(3)}% vs{' '}
                      {contractTargetPct.toFixed(2)}% Target)
                    </>
                  ) : (
                    <>
                      <AlertTriangle className="h-3 w-3" />
                      Below Contract Target (
                      {weightedSlaEvaluation.marginVsTargetPct.toFixed(3)}% vs{' '}
                      {contractTargetPct.toFixed(2)}% Target)
                    </>
                  )}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                Define custom weighted composite uptime scores based on traffic allocation across regional deployment endpoints and LLM model tiers.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Select saved weighted SLA profile"
              value={activeProfileId}
              onChange={(e) => handleSelectWeightedProfile(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-900 focus:border-teal-600 focus:outline-none"
            >
              {weightedSlaProfiles.map((prof) => (
                <option key={prof.id} value={prof.id}>
                  {prof.name}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleNormalizeWeights}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5 text-teal-700" />
              Normalize Weights to 100%
            </button>
          </div>
        </div>

        {/* Weighted SLA Score Readout Strip */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-4 border-b border-slate-100 pb-5">
          <div>
            <p className="text-xs text-slate-500">
              Weighted Composite Uptime Score
            </p>
            <p className="mt-1 font-mono text-2xl font-semibold text-teal-700 tabular-nums">
              {weightedSlaEvaluation.weightedEffectiveUptimePct.toFixed(3)}%
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500 font-mono tabular-nums">
              Raw weighted: {weightedSlaEvaluation.weightedRawUptimePct.toFixed(3)}% (Unweighted:{' '}
              {compositeUptime.toFixed(2)}%)
            </p>
          </div>

          <div>
            <p className="text-xs text-slate-500">
              Contractual SLA Target Floor
            </p>
            <div className="mt-1 flex items-center gap-2">
              <input
                type="number"
                step="0.01"
                min={95}
                max={99.999}
                aria-label="Contractual SLA target percentage"
                value={contractTargetPct}
                onChange={(e) =>
                  setContractTargetPct(
                    Math.min(99.999, Math.max(95, Number(e.target.value) || 99.9))
                  )
                }
                className="w-24 rounded-md border border-slate-200 bg-white px-2.5 py-1 font-mono text-base font-semibold text-slate-900 tabular-nums focus:border-teal-600 focus:outline-none"
              />
              <span className="font-mono text-sm font-semibold text-slate-700">
                %
              </span>
            </div>
            <p className="mt-1 text-[11px] text-slate-500">
              Enterprise SLA credit threshold
            </p>
          </div>

          <div>
            <p className="text-xs text-slate-500">
              Weighted P95 / P99 Tail Latency
            </p>
            <p className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {weightedSlaEvaluation.weightedP95Ms}ms{' '}
              <span className="text-sm font-normal text-slate-500">
                / {weightedSlaEvaluation.weightedP99Ms}ms
              </span>
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Traffic-weighted regional TTFT
            </p>
          </div>

          <div>
            <p className="text-xs text-slate-500">
              P99 Tail-Latency SLA Penalty
            </p>
            <div className="mt-1 flex items-center justify-between gap-2">
              <span className="font-mono text-xl font-semibold text-rose-700 tabular-nums">
                -{weightedSlaEvaluation.totalPenaltyDeductionPct.toFixed(3)}%
              </span>
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={applyP99Penalty}
                  onChange={(e) => setApplyP99Penalty(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                />
                <span>Enforce P99 Penalty</span>
              </label>
            </div>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Deducts 0.03% per 250ms P99 &gt; 1,350ms
            </p>
          </div>
        </div>

        {/* Interactive Weight Sliders: Regional Endpoints & Model Tiers */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Regional Endpoint Weights */}
          <div className="lg:col-span-6 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-slate-800">
                1. Regional Endpoint Traffic Weights
              </p>
              <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                Raw Sum: {weightedSlaEvaluation.rawRegionSum}% (Auto-normalized)
              </span>
            </div>

            <div className="space-y-3">
              {CONCRETE_REGIONS.map((reg) => {
                const regLabel =
                  REGIONS.find((r) => r.id === reg)?.label ?? reg;
                const val = regionWeights[reg] ?? 0;
                const normPct =
                  (val / Math.max(1, weightedSlaEvaluation.rawRegionSum)) * 100;
                return (
                  <div key={reg} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-800">
                        {regLabel}{' '}
                        <span className="font-mono text-[11px] text-slate-400">
                          ({reg})
                        </span>
                      </span>
                      <div className="flex items-center gap-2 font-mono tabular-nums">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          aria-label={`${regLabel} weight`}
                          value={val}
                          onChange={(e) =>
                            setRegionWeights((prev) => ({
                              ...prev,
                              [reg]: Math.max(
                                0,
                                Math.min(100, Number(e.target.value) || 0)
                              ),
                            }))
                          }
                          className="w-14 rounded border border-slate-200 px-1.5 py-0.5 text-right text-xs text-slate-900"
                        />
                        <span className="w-16 text-right text-[11px] text-teal-700 font-semibold">
                          ({normPct.toFixed(1)}%)
                        </span>
                      </div>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      aria-label={`${regLabel} weight slider`}
                      value={val}
                      onChange={(e) =>
                        setRegionWeights((prev) => ({
                          ...prev,
                          [reg]: Number(e.target.value),
                        }))
                      }
                      className="w-full accent-teal-700 cursor-pointer"
                    />
                  </div>
                );
              })}
            </div>
          </div>

          {/* Model Tier Criticality Weights */}
          <div className="lg:col-span-6 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-slate-800">
                2. Model Tier Criticality Weights
              </p>
              <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                Raw Sum: {weightedSlaEvaluation.rawTierSum}% (Auto-normalized)
              </span>
            </div>

            <div className="space-y-3.5">
              {MODEL_TIERS.map((tierMeta) => {
                const val = tierWeights[tierMeta.id] ?? 0;
                const normPct =
                  (val / Math.max(1, weightedSlaEvaluation.rawTierSum)) * 100;
                return (
                  <div key={tierMeta.id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <div>
                        <span className="font-medium text-slate-800">
                          {tierMeta.label}
                        </span>
                        <span className="block text-[11px] text-slate-400">
                          {tierMeta.representativeModels}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 font-mono tabular-nums">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          aria-label={`${tierMeta.label} weight`}
                          value={val}
                          onChange={(e) =>
                            setTierWeights((prev) => ({
                              ...prev,
                              [tierMeta.id]: Math.max(
                                0,
                                Math.min(100, Number(e.target.value) || 0)
                              ),
                            }))
                          }
                          className="w-14 rounded border border-slate-200 px-1.5 py-0.5 text-right text-xs text-slate-900"
                        />
                        <span className="w-16 text-right text-[11px] text-teal-700 font-semibold">
                          ({normPct.toFixed(1)}%)
                        </span>
                      </div>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      aria-label={`${tierMeta.label} weight slider`}
                      value={val}
                      onChange={(e) =>
                        setTierWeights((prev) => ({
                          ...prev,
                          [tierMeta.id]: Number(e.target.value),
                        }))
                      }
                      className="w-full accent-teal-700 cursor-pointer"
                    />
                  </div>
                );
              })}
            </div>

            {/* Save Custom Profile Form */}
            <form
              onSubmit={handleSaveCustomWeightedSlaProfile}
              className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100"
            >
              <input
                type="text"
                value={customProfileName}
                onChange={(e) => setCustomProfileName(e.target.value)}
                placeholder="Save current weights as profile name..."
                className="flex-1 min-w-[200px] rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-teal-800 whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                Save Weighted SLA Profile
              </button>
            </form>
          </div>
        </div>

        {/* Weighted Region × Model Tier Contribution Breakdown Table */}
        <div className="space-y-2 border-t border-slate-100 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold text-slate-800">
              Weighted Endpoint × Model Tier SLA Contribution Matrix
            </p>
            <p className="font-mono text-[11px] text-slate-500 tabular-nums">
              Top 6 weighted endpoint-tier segments (of 12 total)
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-medium uppercase tracking-wide text-slate-500">
                  <th className="py-2 pr-4">Regional Endpoint</th>
                  <th className="py-2 pr-4">Model Tier</th>
                  <th className="py-2 pr-4 text-right">Combined Weight</th>
                  <th className="py-2 pr-4 text-right">Raw Uptime</th>
                  <th className="py-2 pr-4 text-right">Regional P99</th>
                  <th className="py-2 pr-4 text-right">Effective SLA</th>
                  <th className="py-2 text-right">Weighted Contribution</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {weightedSlaEvaluation.cells.slice(0, 6).map((cell) => (
                  <tr
                    key={`${cell.region}-${cell.tier}`}
                    className="hover:bg-slate-50/70"
                  >
                    <td className="py-2.5 pr-4 whitespace-nowrap">
                      <span className="font-medium text-slate-900">
                        {cell.region}
                      </span>{' '}
                      <span className="text-[11px] text-slate-500">
                        ({cell.normalizedRegionWeightPct.toFixed(0)}%)
                      </span>
                    </td>
                    <td className="py-2.5 pr-4">
                      <span className="font-medium text-slate-800">
                        {cell.tier}
                      </span>{' '}
                      <span className="text-[11px] text-slate-500">
                        ({cell.normalizedTierWeightPct.toFixed(0)}%)
                      </span>
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono font-semibold text-teal-700 tabular-nums whitespace-nowrap">
                      {cell.combinedWeightPct.toFixed(2)}%
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono text-slate-700 tabular-nums whitespace-nowrap">
                      {cell.measuredUptimePct.toFixed(3)}%
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono text-slate-700 tabular-nums whitespace-nowrap">
                      {cell.measuredP99Ms}ms
                      {cell.p99PenaltyDeductionPct > 0 && (
                        <span className="ml-1 text-[11px] text-rose-700">
                          (-{cell.p99PenaltyDeductionPct.toFixed(3)}%)
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                      {cell.effectiveUptimePct.toFixed(3)}%
                    </td>
                    <td className="py-2.5 text-right font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                      +{cell.weightedContributionPct.toFixed(3)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Custom SLA Regional P99 Latency Breach Rule Engine & Webhook Alerts */}
      <div
        id="sla-p99-latency-rule-engine"
        className="rounded-lg border border-slate-200 bg-white p-6 space-y-6"
      >
        <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-2.5">
            <Bell className="mt-0.5 h-4 w-4 text-teal-700 shrink-0" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold text-slate-900">
                  Custom SLA Regional P99 Latency Breach Rule Engine
                </h2>
                <span
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${
                    activeBreachedRuleCount > 0
                      ? 'bg-rose-50 text-rose-800'
                      : 'bg-emerald-50 text-emerald-800'
                  }`}
                >
                  {activeBreachedRuleCount > 0 ? (
                    <>
                      <AlertTriangle className="h-3 w-3" />
                      {activeBreachedRuleCount} Regional P99 Breach
                      {activeBreachedRuleCount === 1 ? '' : 'es'} Detected
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-3 w-3" />
                      All P99 Thresholds Within SLA
                    </>
                  )}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                Define regional P99 tail-latency guardrails per provider and automatically trigger Slack, PagerDuty, or custom webhook alerts when P99 exceeds thresholds.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleAutoTriggerAllBreachedSlaWebhooks}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <Send className="h-3.5 w-3.5" />
              Auto-Trigger Breached Webhooks ({activeBreachedRuleCount})
            </button>
          </div>
        </div>

        {/* Rule Creation Form */}
        <form
          onSubmit={handleAddSlaP99Rule}
          className="space-y-4 border-b border-slate-100 pb-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold text-slate-800">
              Create Regional P99 Latency Webhook Rule
            </p>
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={newRuleAutoTrigger}
                onChange={(e) => setNewRuleAutoTrigger(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
              />
              <span>Auto-trigger webhook on synthetic probes when P99 breaches</span>
            </label>
          </div>

          {ruleFormError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs text-rose-800">
              {ruleFormError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12">
            <div className="lg:col-span-3 space-y-1">
              <label
                htmlFor="sla-rule-name"
                className="block text-xs font-medium text-slate-700"
              >
                Rule Name
              </label>
              <input
                id="sla-rule-name"
                type="text"
                value={newRuleName}
                onChange={(e) => {
                  setRuleFormError(null);
                  setNewRuleName(e.target.value);
                }}
                placeholder="e.g. Frankfurt Claude P99 Ceiling"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div className="lg:col-span-2 space-y-1">
              <label
                htmlFor="sla-rule-provider"
                className="block text-xs font-medium text-slate-700"
              >
                Provider Scope
              </label>
              <select
                id="sla-rule-provider"
                value={newRuleProvider}
                onChange={(e) =>
                  setNewRuleProvider(
                    e.target.value as 'All Providers' | ProviderName
                  )
                }
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-900 focus:border-teal-600 focus:outline-none"
              >
                <option value="All Providers">All Providers</option>
                {PROVIDERS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-3 space-y-1">
              <label
                htmlFor="sla-rule-region"
                className="block text-xs font-medium text-slate-700"
              >
                Deployment Region
              </label>
              <select
                id="sla-rule-region"
                value={newRuleRegion}
                onChange={(e) =>
                  setNewRuleRegion(e.target.value as RegionCode)
                }
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-900 focus:border-teal-600 focus:outline-none"
              >
                {REGIONS.map((reg) => (
                  <option key={reg.id} value={reg.id}>
                    {reg.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-2 space-y-1">
              <label
                htmlFor="sla-rule-p99"
                className="block text-xs font-medium text-slate-700"
              >
                Max P99 Threshold (ms)
              </label>
              <input
                id="sla-rule-p99"
                type="number"
                min={50}
                max={30000}
                step={25}
                value={newRuleP99Threshold}
                onChange={(e) => {
                  setRuleFormError(null);
                  setNewRuleP99Threshold(e.target.value);
                }}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs text-slate-900 tabular-nums focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div className="lg:col-span-2 space-y-1">
              <label
                htmlFor="sla-rule-platform"
                className="block text-xs font-medium text-slate-700"
              >
                Webhook Destination
              </label>
              <select
                id="sla-rule-platform"
                value={newRulePlatform}
                onChange={(e) => {
                  const nextPlat = e.target.value as WebhookPlatformType;
                  setNewRulePlatform(nextPlat);
                  if (nextPlat === 'PagerDuty') {
                    setNewRuleChannelOrService('LLM Regional Ingress (P1)');
                    setNewRuleWebhookUrl(
                      'https://events.pagerduty.com/v2/enqueue'
                    );
                  } else if (nextPlat === 'Slack') {
                    setNewRuleChannelOrService('#sre-latency-alerts');
                    setNewRuleWebhookUrl(
                      'https://hooks.slack.com/services/T04TOKENOPS/B08SRE/p99LatencyGuard'
                    );
                  } else {
                    setNewRuleChannelOrService('Regional-SLA-Monitor');
                    setNewRuleWebhookUrl(
                      'https://ops.company.internal/api/v1/sla-webhooks'
                    );
                  }
                }}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-900 focus:border-teal-600 focus:outline-none"
              >
                <option value="Slack">Slack Incoming Webhook</option>
                <option value="PagerDuty">PagerDuty Events v2</option>
                <option value="Custom Webhook">Custom HTTP Webhook</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 items-end">
            <div className="sm:col-span-3 space-y-1">
              <label
                htmlFor="sla-rule-target"
                className="block text-xs font-medium text-slate-700"
              >
                Channel / Service Target
              </label>
              <input
                id="sla-rule-target"
                type="text"
                value={newRuleChannelOrService}
                onChange={(e) => {
                  setRuleFormError(null);
                  setNewRuleChannelOrService(e.target.value);
                }}
                placeholder="#sre-latency-alerts"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-6 space-y-1">
              <label
                htmlFor="sla-rule-url"
                className="block text-xs font-medium text-slate-700"
              >
                Webhook Endpoint URL
              </label>
              <input
                id="sla-rule-url"
                type="url"
                value={newRuleWebhookUrl}
                onChange={(e) => {
                  setRuleFormError(null);
                  setNewRuleWebhookUrl(e.target.value);
                }}
                placeholder="https://hooks.slack.com/services/..."
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-3 flex justify-end">
              <button
                type="submit"
                className="inline-flex w-full sm:w-auto items-center justify-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800 whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                Add P99 Latency Rule
              </button>
            </div>
          </div>
        </form>

        {/* Active SLA P99 Breach Rules Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-medium uppercase tracking-wide text-slate-500">
                <th className="py-2 pr-4">Rule Name</th>
                <th className="py-2 pr-4">Provider &amp; Region Scope</th>
                <th className="py-2 pr-4 text-right">P99 Threshold</th>
                <th className="py-2 pr-4 text-right">Live Regional P99</th>
                <th className="py-2 pr-4">SLA Status</th>
                <th className="py-2 pr-4">Webhook Target</th>
                <th className="py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {evaluatedSlaRules.map(
                ({
                  rule,
                  worstP99Ms,
                  worstProvider,
                  worstRegion,
                  isBreached,
                  breachDeltaMs,
                }) => (
                  <tr
                    key={rule.id}
                    className={`transition-colors ${
                      !rule.enabled
                        ? 'opacity-60'
                        : isBreached
                        ? 'bg-rose-50/30'
                        : 'hover:bg-slate-50/70'
                    }`}
                  >
                    <td className="py-3 pr-4">
                      <div className="font-medium text-slate-900">
                        {rule.name}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500">
                        {rule.autoTriggerOnBreach
                          ? 'Auto-webhook on breach'
                          : 'Manual trigger only'}
                        {rule.lastTriggeredUtc && (
                          <>
                            {' '}
                            <span aria-hidden="true">·</span> Last fired{' '}
                            <span className="font-mono tabular-nums">
                              {rule.lastTriggeredUtc}
                            </span>
                          </>
                        )}
                      </div>
                    </td>

                    <td className="py-3 pr-4 whitespace-nowrap">
                      <div className="font-medium text-slate-800">
                        {rule.providerScope}
                      </div>
                      <div className="font-mono text-[11px] text-slate-500">
                        {rule.regionScope === 'all'
                          ? 'All Regions'
                          : rule.regionScope}
                      </div>
                    </td>

                    <td className="py-3 pr-4 text-right font-mono text-slate-700 tabular-nums whitespace-nowrap">
                      &gt; {rule.p99ThresholdMs}ms
                    </td>

                    <td className="py-3 pr-4 text-right font-mono tabular-nums whitespace-nowrap">
                      <div
                        className={`font-semibold ${
                          isBreached ? 'text-rose-700' : 'text-slate-900'
                        }`}
                      >
                        {worstP99Ms}ms
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {worstProvider} · {worstRegion}
                      </div>
                    </td>

                    <td className="py-3 pr-4 whitespace-nowrap">
                      {!rule.enabled ? (
                        <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                          Muted
                        </span>
                      ) : isBreached ? (
                        <span className="inline-flex items-center gap-1 rounded-md bg-rose-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-rose-800 tabular-nums">
                          <AlertTriangle className="h-3 w-3" />
                          Breached (+{breachDeltaMs}ms)
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                          <CheckCircle2 className="h-3 w-3" />
                          Nominal
                        </span>
                      )}
                    </td>

                    <td className="py-3 pr-4 whitespace-nowrap">
                      <div className="font-medium text-slate-800">
                        {rule.webhookPlatform} ·{' '}
                        <span className="font-mono">{rule.channelOrService}</span>
                      </div>
                      <div className="font-mono text-[11px] text-slate-400 truncate max-w-[180px]">
                        {rule.webhookUrl}
                      </div>
                    </td>

                    <td className="py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            handleTriggerSingleSlaRuleWebhook(rule.id)
                          }
                          className="inline-flex items-center gap-1 rounded-md bg-teal-700 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-teal-800 whitespace-nowrap shrink-0"
                        >
                          <Send className="h-3 w-3" />
                          Trigger Webhook
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setInspectedRuleId((prev) =>
                              prev === rule.id ? null : rule.id
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                        >
                          <Code2 className="h-3 w-3" />
                          Payload
                        </button>

                        <button
                          type="button"
                          onClick={() => handleToggleSlaRuleEnabled(rule.id)}
                          className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50 whitespace-nowrap shrink-0"
                        >
                          {rule.enabled ? 'Mute' : 'Enable'}
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDeleteSlaRule(rule.id)}
                          aria-label={`Delete ${rule.name}`}
                          className="rounded-md border border-slate-200 bg-white p-1 text-slate-500 hover:bg-rose-50 hover:text-rose-700 shrink-0"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              )}
            </tbody>
          </table>
        </div>

        {/* Webhook Payload Inspector & Recent Webhook Alert Receipts */}
        <div className="grid grid-cols-1 gap-6 border-t border-slate-100 pt-5 lg:grid-cols-12">
          <div className="lg:col-span-5 space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-slate-800">
                Regional P99 Breach Webhook Payload Preview
              </p>
              {inspectedSlaRule && (
                <span className="font-mono text-[11px] text-teal-700">
                  {inspectedSlaRule.rule.webhookPlatform}
                </span>
              )}
            </div>
            <pre className="max-h-56 overflow-auto rounded-lg border border-slate-200 bg-slate-900 p-3.5 font-mono text-[11px] leading-relaxed text-slate-100 tabular-nums">
              {inspectedSlaRule
                ? JSON.stringify(
                    {
                      event: 'sla.regional_p99_latency.breach',
                      organization: companyName,
                      ruleId: inspectedSlaRule.rule.id,
                      ruleName: inspectedSlaRule.rule.name,
                      destination: {
                        platform: inspectedSlaRule.rule.webhookPlatform,
                        target: inspectedSlaRule.rule.channelOrService,
                      },
                      telemetry: {
                        provider: inspectedSlaRule.worstProvider,
                        region: inspectedSlaRule.worstRegion,
                        observedP99LatencyMs: inspectedSlaRule.worstP99Ms,
                        configuredP99ThresholdMs:
                          inspectedSlaRule.rule.p99ThresholdMs,
                        breachOverrunMs: Math.max(
                          0,
                          inspectedSlaRule.breachDeltaMs
                        ),
                        status: inspectedSlaRule.isBreached
                          ? 'BREACHED'
                          : 'NOMINAL',
                      },
                      recommendedAction:
                        'Shift regional ingress weight to secondary PTU fallback via TokenOps Smart Router.',
                    },
                    null,
                    2
                  )
                : '// Select a P99 latency rule to inspect its webhook payload'}
            </pre>
          </div>

          <div className="lg:col-span-7 space-y-2">
            <p className="text-xs font-semibold text-slate-800">
              Recent Regional P99 Webhook Trigger Receipts
            </p>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-medium uppercase tracking-wide text-slate-500">
                    <th className="py-2 pr-3">Timestamp (UTC)</th>
                    <th className="py-2 pr-3">Rule &amp; Provider Region</th>
                    <th className="py-2 pr-3">Observed P99 vs SLA</th>
                    <th className="py-2 pr-3">Destination</th>
                    <th className="py-2 text-right">Delivery</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {slaRuleState.receipts.map((rec) => (
                    <tr key={rec.id} className="text-slate-700">
                      <td className="py-2.5 pr-3 font-mono text-[11px] text-slate-600 tabular-nums whitespace-nowrap">
                        {rec.timestampUtc}
                      </td>
                      <td className="py-2.5 pr-3">
                        <div className="font-medium text-slate-900">
                          {rec.ruleName}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500">
                          {rec.provider} · {rec.region} ({rec.triggerMode})
                        </div>
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-[11px] text-rose-700 font-semibold tabular-nums whitespace-nowrap">
                        {rec.observedP99Ms}ms{' '}
                        <span className="font-normal text-slate-500">
                          (&gt; {rec.thresholdP99Ms}ms)
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap">
                        <span className="font-medium text-slate-800">
                          {rec.webhookPlatform}
                        </span>{' '}
                        <span className="font-mono text-[11px] text-slate-500">
                          ({rec.channelOrService})
                        </span>
                      </td>
                      <td className="py-2.5 text-right whitespace-nowrap">
                        <span className="inline-flex items-center rounded-md bg-emerald-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-800 tabular-nums">
                          HTTP {rec.httpStatus}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
