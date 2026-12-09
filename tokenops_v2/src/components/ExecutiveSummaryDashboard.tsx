import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import {
  Activity,
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  Bell,
  Calendar,
  CheckCircle2,
  Clock,
  Code2,
  Download,
  FileSpreadsheet,
  Mail,
  PauseCircle,
  PieChart,
  Plus,
  RotateCcw,
  Send,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { NavSection } from '../types/tokenops';
import { formatCompactNumber, formatCurrency } from '../utils/costCalculator';
import { useGlobalAuditLog } from './GlobalAuditLogProvider';

interface ExecutiveSummaryDashboardProps {
  companyName: string;
  onNavigate?: (section: NavSection) => void;
}

const EXECUTIVE_TREND_DATA = [
  { month: 'Month 1', savingsUsd: 12400, roiPct: 240, throughputKps: 18 },
  { month: 'Month 2', savingsUsd: 19800, roiPct: 310, throughputKps: 24 },
  { month: 'Month 3', savingsUsd: 28500, roiPct: 420, throughputKps: 32 },
  { month: 'Month 4', savingsUsd: 41200, roiPct: 560, throughputKps: 45 },
  { month: 'Month 5', savingsUsd: 58900, roiPct: 710, throughputKps: 62 },
  { month: 'Month 6', savingsUsd: 76400, roiPct: 890, throughputKps: 84 },
];

interface SunburstDatum {
  name: string;
  layer: 'root' | 'department' | 'tier' | 'provider';
  value?: number;
  children?: SunburstDatum[];
}

const TOKEN_CONSUMPTION_TREE: SunburstDatum = {
  name: 'Total Org Consumption',
  layer: 'root',
  children: [
    {
      name: 'Engineering & Copilots',
      layer: 'department',
      children: [
        {
          name: 'Enterprise Tier',
          layer: 'tier',
          children: [
            { name: 'Anthropic', layer: 'provider', value: 142_000_000 },
            { name: 'OpenAI', layer: 'provider', value: 118_000_000 },
            { name: 'Google', layer: 'provider', value: 64_000_000 },
          ],
        },
        {
          name: 'Pro Tier',
          layer: 'tier',
          children: [
            { name: 'Google', layer: 'provider', value: 78_000_000 },
            { name: 'Groq', layer: 'provider', value: 52_000_000 },
            { name: 'OpenAI', layer: 'provider', value: 41_000_000 },
          ],
        },
      ],
    },
    {
      name: 'Customer Support Ops',
      layer: 'department',
      children: [
        {
          name: 'Business Tier',
          layer: 'tier',
          children: [
            { name: 'Google', layer: 'provider', value: 96_000_000 },
            { name: 'OpenAI', layer: 'provider', value: 58_000_000 },
          ],
        },
        {
          name: 'Starter Tier',
          layer: 'tier',
          children: [
            { name: 'Groq', layer: 'provider', value: 68_000_000 },
            { name: 'Google', layer: 'provider', value: 44_000_000 },
          ],
        },
      ],
    },
    {
      name: 'Revenue & GTM',
      layer: 'department',
      children: [
        {
          name: 'Enterprise Tier',
          layer: 'tier',
          children: [
            { name: 'OpenAI', layer: 'provider', value: 74_000_000 },
            { name: 'Anthropic', layer: 'provider', value: 49_000_000 },
          ],
        },
        {
          name: 'Pro Tier',
          layer: 'tier',
          children: [
            { name: 'Google', layer: 'provider', value: 51_000_000 },
            { name: 'Groq', layer: 'provider', value: 29_000_000 },
          ],
        },
      ],
    },
    {
      name: 'Data & Legal Ops',
      layer: 'department',
      children: [
        {
          name: 'Enterprise Tier',
          layer: 'tier',
          children: [
            { name: 'Anthropic', layer: 'provider', value: 62_000_000 },
            { name: 'Google', layer: 'provider', value: 38_000_000 },
          ],
        },
        {
          name: 'Business Tier',
          layer: 'tier',
          children: [
            { name: 'OpenAI', layer: 'provider', value: 33_000_000 },
            { name: 'Google', layer: 'provider', value: 26_000_000 },
          ],
        },
      ],
    },
  ],
};

const DEPARTMENT_OPTIONS = (TOKEN_CONSUMPTION_TREE.children ?? []).map(
  (d) => d.name
);

const DEPARTMENT_COLORS: Record<string, string> = {
  'Engineering & Copilots': '#0f766e',
  'Customer Support Ops': '#2563eb',
  'Revenue & GTM': '#d97706',
  'Data & Legal Ops': '#475569',
};

const PROVIDER_COLORS: Record<string, string> = {
  Anthropic: '#b45309',
  OpenAI: '#0f172a',
  Google: '#0d9488',
  Groq: '#4f46e5',
};

const TIER_COLORS: Record<string, string> = {
  'Enterprise Tier': '#0f766e',
  'Pro Tier': '#2563eb',
  'Business Tier': '#d97706',
  'Starter Tier': '#475569',
};

const TIER_ROI_MAP: Record<string, number> = {
  'Enterprise Tier': 935,
  'Pro Tier': 865,
  'Business Tier': 820,
  'Starter Tier': 780,
};

interface SelectedSunburstState {
  path: string[];
  tokens: number;
  sharePct: number;
  layer: SunburstDatum['layer'];
  topBreakdown: { label: string; tokens: number; sharePct: number }[];
}

interface ArcGeom {
  x0: number;
  x1: number;
  innerR: number;
  outerR: number;
}

interface RenderedSunburstNode {
  key: string;
  pathKey: string;
  node: d3.HierarchyRectangularNode<SunburstDatum>;
  geom: ArcGeom;
  color: string;
}

function sumTreeTokens(node: SunburstDatum): number {
  if (typeof node.value === 'number') return node.value;
  return (node.children ?? []).reduce(
    (sum, child) => sum + sumTreeTokens(child),
    0
  );
}

const PROVIDER_COST_PER_1M: Record<string, number> = {
  OpenAI: 2.15,
  Anthropic: 2.6,
  Google: 0.45,
  Groq: 0.28,
};

interface SunburstTooltipState {
  x: number;
  y: number;
  name: string;
  layerLabel: string;
  pathLabel: string;
  tokens: number;
  scopeSharePct: number;
  orgSharePct: number;
  estimatedSpendUsd: number;
  color: string;
}

type WeekdayName = 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday';

const WEEKDAY_OPTIONS: WeekdayName[] = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
];

const WEEKDAY_INDEX: Record<WeekdayName, number> = {
  Monday: 1,
  Tuesday: 2,
  Wednesday: 3,
  Thursday: 4,
  Friday: 5,
};

interface ExecDigestDispatchRecord {
  id: string;
  timestampUtc: string;
  triggerType: 'Scheduled Auto-Dispatch' | 'Manual Dispatch';
  scope: string;
  recipientsCount: number;
  recipientsSummary: string;
  savingsSnapshot: string;
  roiSnapshot: string;
  status: '202 Accepted';
}

interface ExecKpiScheduleConfig {
  enabled: boolean;
  dayOfWeek: WeekdayName;
  timeUtc: string;
  stakeholderEmails: string;
  includeSunburstSummary: boolean;
  dispatchHistory: ExecDigestDispatchRecord[];
}

const EXEC_SCHEDULE_STORAGE_KEY = 'tokenops_exec_kpi_weekly_schedule_v1';

const DEFAULT_EXEC_SCHEDULE: ExecKpiScheduleConfig = {
  enabled: true,
  dayOfWeek: 'Monday',
  timeUtc: '08:00',
  stakeholderEmails: 'cfo@company.com, cto@company.com, vp-finops@company.com',
  includeSunburstSummary: true,
  dispatchHistory: [
    {
      id: 'exec-digest-seed-1',
      timestampUtc: '2026-12-07 08:00 UTC',
      triggerType: 'Scheduled Auto-Dispatch',
      scope: 'All Departments · All Tiers',
      recipientsCount: 3,
      recipientsSummary: 'cfo@company.com, cto@company.com, vp-finops@company.com',
      savingsSnapshot: '$76,400/mo (+29.7% MoM)',
      roiSnapshot: '890% (+25.4% MoM)',
      status: '202 Accepted',
    },
    {
      id: 'exec-digest-seed-2',
      timestampUtc: '2026-11-30 08:00 UTC',
      triggerType: 'Scheduled Auto-Dispatch',
      scope: 'All Departments · All Tiers',
      recipientsCount: 3,
      recipientsSummary: 'cfo@company.com, cto@company.com, vp-finops@company.com',
      savingsSnapshot: '$58,900/mo (+43.0% MoM)',
      roiSnapshot: '710% (+26.8% MoM)',
      status: '202 Accepted',
    },
  ],
};

function loadInitialExecSchedule(): ExecKpiScheduleConfig {
  try {
    const raw = window.localStorage.getItem(EXEC_SCHEDULE_STORAGE_KEY);
    if (!raw) return DEFAULT_EXEC_SCHEDULE;
    const parsed = JSON.parse(raw) as Partial<ExecKpiScheduleConfig>;
    return {
      enabled:
        typeof parsed.enabled === 'boolean'
          ? parsed.enabled
          : DEFAULT_EXEC_SCHEDULE.enabled,
      dayOfWeek:
        parsed.dayOfWeek && WEEKDAY_OPTIONS.includes(parsed.dayOfWeek)
          ? parsed.dayOfWeek
          : DEFAULT_EXEC_SCHEDULE.dayOfWeek,
      timeUtc:
        typeof parsed.timeUtc === 'string' && /^\d{2}:\d{2}$/.test(parsed.timeUtc)
          ? parsed.timeUtc
          : DEFAULT_EXEC_SCHEDULE.timeUtc,
      stakeholderEmails:
        typeof parsed.stakeholderEmails === 'string'
          ? parsed.stakeholderEmails
          : DEFAULT_EXEC_SCHEDULE.stakeholderEmails,
      includeSunburstSummary:
        typeof parsed.includeSunburstSummary === 'boolean'
          ? parsed.includeSunburstSummary
          : DEFAULT_EXEC_SCHEDULE.includeSunburstSummary,
      dispatchHistory: Array.isArray(parsed.dispatchHistory)
        ? parsed.dispatchHistory
        : DEFAULT_EXEC_SCHEDULE.dispatchHistory,
    };
  } catch {
    return DEFAULT_EXEC_SCHEDULE;
  }
}

function computeNextWeeklyRunUtc(dayOfWeek: WeekdayName, timeUtc: string): string {
  const [hhStr, mmStr] = timeUtc.split(':');
  const hh = Math.min(23, Math.max(0, Number(hhStr) || 8));
  const mm = Math.min(59, Math.max(0, Number(mmStr) || 0));
  const now = new Date();
  const targetDay = WEEKDAY_INDEX[dayOfWeek];
  const currentUtcDay = now.getUTCDay();
  let deltaDays = (targetDay - currentUtcDay + 7) % 7;

  const candidate = new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate() + deltaDays,
      hh,
      mm,
      0
    )
  );
  if (candidate.getTime() <= now.getTime()) {
    deltaDays += 7;
    candidate.setUTCDate(candidate.getUTCDate() + 7);
  }

  const dayLabel = candidate.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
  const hhPad = String(hh).padStart(2, '0');
  const mmPad = String(mm).padStart(2, '0');
  return `${dayLabel} · ${hhPad}:${mmPad} UTC`;
}

function parseEmailList(raw: string): string[] {
  return raw
    .split(/[\s,;]+/)
    .map((e) => e.trim())
    .filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e));
}

interface KpiSparklineProps {
  values: number[];
  strokeColor: string;
  fillColor: string;
  label: string;
  animationTriggerKey?: string;
}

const KpiSparkline: React.FC<KpiSparklineProps> = ({
  values,
  strokeColor,
  fillColor,
  label,
  animationTriggerKey,
}) => {
  const width = 108;
  const height = 34;
  const padX = 4;
  const padY = 5;

  const linePathRef = useRef<SVGPathElement>(null);
  const areaPathRef = useRef<SVGPathElement>(null);
  const endDotRef = useRef<SVGCircleElement>(null);

  const { linePath, areaPath, lastPoint } = useMemo(() => {
    if (values.length === 0) {
      return { linePath: '', areaPath: '', lastPoint: null };
    }
    const minVal = Math.min(...values);
    const maxVal = Math.max(...values);
    const domainPad =
      maxVal === minVal ? Math.max(1, maxVal * 0.1) : (maxVal - minVal) * 0.15;

    const xScale = d3
      .scaleLinear()
      .domain([0, Math.max(1, values.length - 1)])
      .range([padX, width - padX]);

    const yScale = d3
      .scaleLinear()
      .domain([minVal - domainPad, maxVal + domainPad])
      .range([height - padY, padY]);

    const lineGen = d3
      .line<number>()
      .x((_, i) => xScale(i))
      .y((d) => yScale(d))
      .curve(d3.curveMonotoneX);

    const areaGen = d3
      .area<number>()
      .x((_, i) => xScale(i))
      .y0(height - padY)
      .y1((d) => yScale(d))
      .curve(d3.curveMonotoneX);

    const lastIdx = values.length - 1;
    return {
      linePath: lineGen(values) ?? '',
      areaPath: areaGen(values) ?? '',
      lastPoint: {
        x: xScale(lastIdx),
        y: yScale(values[lastIdx]),
      },
    };
  }, [values]);

  useEffect(() => {
    const lineEl = linePathRef.current;
    const areaEl = areaPathRef.current;
    const dotEl = endDotRef.current;
    if (!lineEl || !linePath) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const totalLength =
      typeof lineEl.getTotalLength === 'function' ? lineEl.getTotalLength() : 140;

    d3.select(lineEl).interrupt();
    if (areaEl) d3.select(areaEl).interrupt();
    if (dotEl) d3.select(dotEl).interrupt();

    if (prefersReducedMotion || totalLength <= 0) {
      d3.select(lineEl)
        .attr('stroke-dasharray', null)
        .attr('stroke-dashoffset', null);
      if (areaEl) d3.select(areaEl).style('opacity', 1);
      if (dotEl) d3.select(dotEl).style('opacity', 1);
      return;
    }

    d3.select(lineEl)
      .attr('stroke-dasharray', `${totalLength} ${totalLength}`)
      .attr('stroke-dashoffset', totalLength)
      .transition()
      .duration(560)
      .ease(d3.easeCubicOut)
      .attr('stroke-dashoffset', 0);

    if (areaEl) {
      d3.select(areaEl)
        .style('opacity', 0)
        .transition()
        .duration(560)
        .ease(d3.easeCubicOut)
        .style('opacity', 1);
    }

    if (dotEl) {
      d3.select(dotEl)
        .style('opacity', 0)
        .transition()
        .delay(380)
        .duration(220)
        .ease(d3.easeCubicOut)
        .style('opacity', 1);
    }
  }, [linePath, animationTriggerKey]);

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={label}
      className="shrink-0 overflow-visible"
    >
      {areaPath && <path ref={areaPathRef} d={areaPath} fill={fillColor} />}
      {linePath && (
        <path
          ref={linePathRef}
          d={linePath}
          fill="none"
          stroke={strokeColor}
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      {lastPoint && (
        <circle
          ref={endDotRef}
          cx={lastPoint.x}
          cy={lastPoint.y}
          r={2.75}
          fill="#ffffff"
          stroke={strokeColor}
          strokeWidth={1.75}
        />
      )}
    </svg>
  );
};

type KpiAlertMetricKey = 'monthly_savings' | 'platform_roi' | 'throughput_kps';
type KpiAlertOperator = 'below' | 'above' | 'mom_below';
type KpiAlertSeverity = 'warning' | 'critical';

interface KpiThresholdAlertRule {
  id: string;
  name: string;
  metric: KpiAlertMetricKey;
  operator: KpiAlertOperator;
  thresholdValue: number;
  severity: KpiAlertSeverity;
  slackChannel: string;
  slackWebhookUrl: string;
  enabled: boolean;
  lastTriggeredUtc: string | null;
}

interface KpiSlackNotificationReceipt {
  id: string;
  timestampUtc: string;
  ruleName: string;
  metricLabel: string;
  conditionLabel: string;
  observedLabel: string;
  slackChannel: string;
  scope: string;
  severity: KpiAlertSeverity;
  httpStatus: 200;
}

interface KpiAlertPersistedState {
  rules: KpiThresholdAlertRule[];
  receipts: KpiSlackNotificationReceipt[];
}

const KPI_ALERT_STORAGE_KEY = 'tokenops_exec_kpi_threshold_alerts_v1';

const KPI_METRIC_META: Record<
  KpiAlertMetricKey,
  { label: string; shortLabel: string; unit: string; defaultThreshold: number }
> = {
  monthly_savings: {
    label: 'Total Monthly Savings (Run-Rate)',
    shortLabel: 'Monthly Savings',
    unit: 'USD/mo',
    defaultThreshold: 60000,
  },
  platform_roi: {
    label: 'Platform ROI % (Annualized)',
    shortLabel: 'Platform ROI %',
    unit: '%',
    defaultThreshold: 850,
  },
  throughput_kps: {
    label: 'Cost vs Throughput Efficiency',
    shortLabel: 'Throughput Efficiency',
    unit: 'k tok/sec',
    defaultThreshold: 50,
  },
};

const KPI_OPERATOR_LABELS: Record<KpiAlertOperator, string> = {
  below: 'Drops Below (<)',
  above: 'Exceeds (>)',
  mom_below: 'MoM Growth Below (% <)',
};

const DEFAULT_KPI_ALERT_STATE: KpiAlertPersistedState = {
  rules: [
    {
      id: 'kpi-rule-savings-floor',
      name: 'Monthly Savings Run-Rate Floor',
      metric: 'monthly_savings',
      operator: 'below',
      thresholdValue: 65000,
      severity: 'critical',
      slackChannel: '#exec-finops-alerts',
      slackWebhookUrl:
        'https://hooks.slack.com/services/T04TOKENOPS/B09EXEC/x8kL2mP9qR4v',
      enabled: true,
      lastTriggeredUtc: '2026-12-08 16:20 UTC',
    },
    {
      id: 'kpi-rule-roi-target',
      name: 'Board Annualized ROI Target Guardrail',
      metric: 'platform_roi',
      operator: 'below',
      thresholdValue: 850,
      severity: 'warning',
      slackChannel: '#board-kpi-watch',
      slackWebhookUrl:
        'https://hooks.slack.com/services/T04TOKENOPS/B09BOARD/p3nW7cZ1vK6s',
      enabled: true,
      lastTriggeredUtc: '2026-12-07 09:15 UTC',
    },
    {
      id: 'kpi-rule-throughput-floor',
      name: 'Scoped Throughput Efficiency Floor',
      metric: 'throughput_kps',
      operator: 'below',
      thresholdValue: 55,
      severity: 'warning',
      slackChannel: '#ai-infra-leadership',
      slackWebhookUrl:
        'https://hooks.slack.com/services/T04TOKENOPS/B09INFRA/m5tR9bY2jH8d',
      enabled: true,
      lastTriggeredUtc: null,
    },
  ],
  receipts: [
    {
      id: 'SLACK-KPI-402',
      timestampUtc: '2026-12-08 16:20 UTC',
      ruleName: 'Monthly Savings Run-Rate Floor',
      metricLabel: 'Monthly Savings',
      conditionLabel: '< $65,000 / mo',
      observedLabel: '$32,800 / mo',
      slackChannel: '#exec-finops-alerts',
      scope: 'Engineering & Copilots · All Tiers',
      severity: 'critical',
      httpStatus: 200,
    },
    {
      id: 'SLACK-KPI-398',
      timestampUtc: '2026-12-07 09:15 UTC',
      ruleName: 'Board Annualized ROI Target Guardrail',
      metricLabel: 'Platform ROI %',
      conditionLabel: '< 850%',
      observedLabel: '810%',
      slackChannel: '#board-kpi-watch',
      scope: 'Revenue & GTM · All Tiers',
      severity: 'warning',
      httpStatus: 200,
    },
  ],
};

function loadInitialKpiAlertState(): KpiAlertPersistedState {
  try {
    const raw = window.localStorage.getItem(KPI_ALERT_STORAGE_KEY);
    if (!raw) return DEFAULT_KPI_ALERT_STATE;
    const parsed = JSON.parse(raw) as Partial<KpiAlertPersistedState>;
    return {
      rules:
        Array.isArray(parsed.rules) && parsed.rules.length > 0
          ? parsed.rules
          : DEFAULT_KPI_ALERT_STATE.rules,
      receipts: Array.isArray(parsed.receipts)
        ? parsed.receipts
        : DEFAULT_KPI_ALERT_STATE.receipts,
    };
  } catch {
    return DEFAULT_KPI_ALERT_STATE;
  }
}

function formatKpiThresholdValue(
  metric: KpiAlertMetricKey,
  operator: KpiAlertOperator,
  value: number
): string {
  if (operator === 'mom_below') {
    return `${value >= 0 ? '+' : ''}${value.toFixed(1)}% MoM`;
  }
  if (metric === 'monthly_savings') {
    return `${formatCurrency(value)} / mo`;
  }
  if (metric === 'platform_roi') {
    return `${value}%`;
  }
  return `${value}k tok/sec`;
}

const TOTAL_ORG_TOKENS = sumTreeTokens(TOKEN_CONSUMPTION_TREE);

export const ExecutiveSummaryDashboard: React.FC<
  ExecutiveSummaryDashboardProps
> = ({ companyName, onNavigate }) => {
  const { recordAuditEvent } = useGlobalAuditLog();
  const [metricMode, setMetricMode] = useState<'savings' | 'roi' | 'throughput'>(
    'savings'
  );
  const [selectedDepartment, setSelectedDepartment] = useState<string>('all');
  const [selectedUserTier, setSelectedUserTier] = useState<string>('all');
  const [isExportingPng, setIsExportingPng] = useState(false);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [execSchedule, setExecSchedule] = useState<ExecKpiScheduleConfig>(
    loadInitialExecSchedule
  );
  const [scheduleError, setScheduleError] = useState<string | null>(null);

  const [sparklineReplayTick, setSparklineReplayTick] = useState(0);
  const [kpiAlertState, setKpiAlertState] = useState<KpiAlertPersistedState>(
    loadInitialKpiAlertState
  );
  const [newRuleName, setNewRuleName] = useState('');
  const [newRuleMetric, setNewRuleMetric] =
    useState<KpiAlertMetricKey>('monthly_savings');
  const [newRuleOperator, setNewRuleOperator] =
    useState<KpiAlertOperator>('below');
  const [newRuleThreshold, setNewRuleThreshold] = useState<string>('60000');
  const [newRuleSeverity, setNewRuleSeverity] =
    useState<KpiAlertSeverity>('critical');
  const [newRuleSlackChannel, setNewRuleSlackChannel] =
    useState('#exec-finops-alerts');
  const [newRuleWebhookUrl, setNewRuleWebhookUrl] = useState(
    'https://hooks.slack.com/services/T04TOKENOPS/B09EXEC/x8kL2mP9qR4v'
  );
  const [alertBuilderError, setAlertBuilderError] = useState<string | null>(
    null
  );
  const [inspectedRuleId, setInspectedRuleId] = useState<string | null>(null);

  const chartContainerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [chartWidth, setChartWidth] = useState(760);

  const sunburstWrapperRef = useRef<HTMLDivElement>(null);
  const sunburstSvgRef = useRef<SVGSVGElement>(null);
  const prevArcGeomRef = useRef<Map<string, ArcGeom>>(new Map());
  const sunburstInitializedRef = useRef(false);

  const [selectedPathKey, setSelectedPathKey] = useState<string>(
    'Total Org Consumption'
  );
  const [hoveredPathKey, setHoveredPathKey] = useState<string | null>(null);
  const [tooltip, setTooltip] = useState<SunburstTooltipState | null>(null);

  useEffect(() => {
    const el = chartContainerRef.current;
    if (!el) return;
    const updateWidth = () => {
      setChartWidth(Math.max(320, Math.floor(el.getBoundingClientRect().width)));
    };
    updateWidth();
    const observer = new ResizeObserver(updateWidth);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Available user tiers for the currently selected department
  const availableTiers = useMemo(() => {
    const depts =
      selectedDepartment === 'all'
        ? TOKEN_CONSUMPTION_TREE.children ?? []
        : (TOKEN_CONSUMPTION_TREE.children ?? []).filter(
            (d) => d.name === selectedDepartment
          );
    const tierSet = new Set<string>();
    depts.forEach((dept) => {
      (dept.children ?? []).forEach((tier) => tierSet.add(tier.name));
    });
    return Array.from(tierSet);
  }, [selectedDepartment]);

  // Reset user tier filter if chosen tier doesn't exist inside newly selected department
  useEffect(() => {
    if (
      selectedUserTier !== 'all' &&
      !availableTiers.includes(selectedUserTier)
    ) {
      setSelectedUserTier('all');
    }
  }, [availableTiers, selectedUserTier]);

  // Scoped tree filtered by Department and User Tier
  const scopedSunburstTree: SunburstDatum = useMemo(() => {
    const filterByTier = (dept: SunburstDatum): SunburstDatum | null => {
      if (selectedUserTier === 'all') return dept;
      const matchingTiers = (dept.children ?? []).filter(
        (t) => t.name === selectedUserTier
      );
      if (matchingTiers.length === 0) return null;
      return {
        ...dept,
        children: matchingTiers,
      };
    };

    if (selectedDepartment === 'all') {
      const filteredDepts = (TOKEN_CONSUMPTION_TREE.children ?? [])
        .map(filterByTier)
        .filter((d): d is SunburstDatum => d !== null);
      return {
        name:
          selectedUserTier === 'all'
            ? 'Total Org Consumption'
            : `${selectedUserTier} (All Departments)`,
        layer: 'root',
        children: filteredDepts,
      };
    }

    const matchedDept = (TOKEN_CONSUMPTION_TREE.children ?? []).find(
      (d) => d.name === selectedDepartment
    );
    if (!matchedDept) return TOKEN_CONSUMPTION_TREE;

    if (selectedUserTier === 'all') {
      return matchedDept;
    }

    const matchedTier = (matchedDept.children ?? []).find(
      (t) => t.name === selectedUserTier
    );
    if (!matchedTier) return matchedDept;

    return {
      name: `${selectedDepartment} · ${selectedUserTier}`,
      layer: 'root',
      children: matchedTier.children ?? [],
    };
  }, [selectedDepartment, selectedUserTier]);

  const rootName = scopedSunburstTree.name;

  // Reset selected sunburst path whenever department or user tier scope changes
  useEffect(() => {
    setSelectedPathKey(rootName);
    setHoveredPathKey(null);
  }, [rootName]);

  // Build D3 Hierarchy & Partition Layout for Sunburst
  const sunburstLayout = useMemo(() => {
    const root = d3
      .hierarchy<SunburstDatum>(scopedSunburstTree)
      .sum((d) => d.value ?? 0)
      .sort((a, b) => (b.value ?? 0) - (a.value ?? 0));

    const partition = d3
      .partition<SunburstDatum>()
      .size([2 * Math.PI, root.height + 1]);
    const partitioned = partition(root);

    const totalTokens = partitioned.value ?? 1;
    const nodeMap = new Map<
      string,
      d3.HierarchyRectangularNode<SunburstDatum>
    >();

    partitioned.descendants().forEach((node) => {
      const pathKey = node
        .ancestors()
        .reverse()
        .map((a) => a.data.name)
        .join(' > ');
      nodeMap.set(pathKey, node);
    });

    return { root: partitioned, totalTokens, nodeMap };
  }, [scopedSunburstTree]);

  // Scoped Executive KPIs & 6-Month Trajectory Series
  const scopedMetrics = useMemo(() => {
    const scopeShare = sunburstLayout.totalTokens / Math.max(1, TOTAL_ORG_TOKENS);
    const isFullOrg =
      selectedDepartment === 'all' && selectedUserTier === 'all';

    const computeMomPct = (curr: number, prev: number) =>
      prev > 0 ? ((curr - prev) / prev) * 100 : 0;

    if (isFullOrg) {
      const curr = EXECUTIVE_TREND_DATA[EXECUTIVE_TREND_DATA.length - 1];
      const prev = EXECUTIVE_TREND_DATA[EXECUTIVE_TREND_DATA.length - 2];
      return {
        monthlySavingsUsd: 76400,
        roiPct: 890,
        throughputKps: 84,
        unitCostReduction: '$0.24',
        growthLabel: '+34% growth vs prior quarter',
        roiTargetLabel: 'Exceeds SaaS enterprise target (500%)',
        savingsMomPct: computeMomPct(curr.savingsUsd, prev.savingsUsd),
        roiMomPct: computeMomPct(curr.roiPct, prev.roiPct),
        throughputMomPct: computeMomPct(curr.throughputKps, prev.throughputKps),
        trendSeries: EXECUTIVE_TREND_DATA,
      };
    }

    const baseRoi =
      selectedUserTier !== 'all'
        ? TIER_ROI_MAP[selectedUserTier] ?? 890
        : selectedDepartment === 'Engineering & Copilots'
        ? 940
        : selectedDepartment === 'Customer Support Ops'
        ? 860
        : selectedDepartment === 'Revenue & GTM'
        ? 810
        : 790;

    const trendSeries = EXECUTIVE_TREND_DATA.map((pt) => ({
      month: pt.month,
      savingsUsd: Math.max(100, Math.round(pt.savingsUsd * scopeShare)),
      roiPct: Math.round(pt.roiPct * (baseRoi / 890)),
      throughputKps: Math.max(1, Math.round(pt.throughputKps * scopeShare)),
    }));

    const curr = trendSeries[trendSeries.length - 1];
    const prev = trendSeries[trendSeries.length - 2];

    const scopeLabel = [
      selectedDepartment !== 'all' ? selectedDepartment : null,
      selectedUserTier !== 'all' ? selectedUserTier : null,
    ]
      .filter(Boolean)
      .join(' · ');

    return {
      monthlySavingsUsd: Math.max(100, Math.round(76400 * scopeShare)),
      roiPct: baseRoi,
      throughputKps: Math.max(1, Math.round(84 * scopeShare)),
      unitCostReduction: selectedUserTier === 'Enterprise Tier' ? '$0.27' : '$0.23',
      growthLabel: `${(scopeShare * 100).toFixed(1)}% of total organizational volume`,
      roiTargetLabel: `${scopeLabel} ROI vs 500% enterprise target`,
      savingsMomPct: computeMomPct(curr.savingsUsd, prev.savingsUsd),
      roiMomPct: computeMomPct(curr.roiPct, prev.roiPct),
      throughputMomPct: computeMomPct(curr.throughputKps, prev.throughputKps),
      trendSeries,
    };
  }, [sunburstLayout.totalTokens, selectedDepartment, selectedUserTier]);

  const activeNodeKey = hoveredPathKey ?? selectedPathKey;

  const activeDetails: SelectedSunburstState = useMemo(() => {
    const node =
      sunburstLayout.nodeMap.get(activeNodeKey) ?? sunburstLayout.root;
    const tokens = node.value ?? 0;
    const sharePct = (tokens / Math.max(1, sunburstLayout.totalTokens)) * 100;
    const path = node
      .ancestors()
      .reverse()
      .map((a) => a.data.name);

    const children = node.children ?? [];
    const topBreakdown = children.map((child) => {
      const childVal = child.value ?? 0;
      return {
        label: child.data.name,
        tokens: childVal,
        sharePct: (childVal / Math.max(1, tokens)) * 100,
      };
    });

    return {
      path,
      tokens,
      sharePct,
      layer: node.data.layer,
      topBreakdown,
    };
  }, [sunburstLayout, activeNodeKey]);

  const primaryRingSummaries = useMemo(() => {
    return (sunburstLayout.root.children ?? []).map((child) => ({
      name: child.data.name,
      tokens: child.value ?? 0,
      sharePct:
        ((child.value ?? 0) / Math.max(1, sunburstLayout.totalTokens)) * 100,
      color:
        child.data.layer === 'department'
          ? DEPARTMENT_COLORS[child.data.name] ?? '#0f766e'
          : child.data.layer === 'tier'
          ? TIER_COLORS[child.data.name] ?? '#0f766e'
          : PROVIDER_COLORS[child.data.name] ?? '#334155',
    }));
  }, [sunburstLayout]);

  const providerTotals = useMemo(() => {
    const map = new Map<string, number>();
    sunburstLayout.root.leaves().forEach((leaf) => {
      map.set(leaf.data.name, (map.get(leaf.data.name) ?? 0) + (leaf.value ?? 0));
    });
    return Array.from(map.entries())
      .map(([name, tokens]) => ({
        name,
        tokens,
        sharePct: (tokens / Math.max(1, sunburstLayout.totalTokens)) * 100,
        color: PROVIDER_COLORS[name] ?? '#334155',
      }))
      .sort((a, b) => b.tokens - a.tokens);
  }, [sunburstLayout]);

  // Render D3 Line/Area Chart for Executive Summary Trends
  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;

    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();

    const margin = { top: 20, right: 30, bottom: 40, left: 60 };
    const width = chartWidth - margin.left - margin.right;
    const height = 280 - margin.top - margin.bottom;

    const g = svg
      .attr('width', chartWidth)
      .attr('height', 280)
      .append('g')
      .attr('transform', `translate(${margin.left},${margin.top})`);

    const series = scopedMetrics.trendSeries;

    const x = d3
      .scalePoint()
      .domain(series.map((d) => d.month))
      .range([0, width])
      .padding(0.5);

    const maxVal =
      d3.max(series, (d) => {
        if (metricMode === 'savings') return d.savingsUsd;
        if (metricMode === 'roi') return d.roiPct;
        return d.throughputKps;
      }) ?? 100;

    const y = d3
      .scaleLinear()
      .domain([0, maxVal * 1.15])
      .range([height, 0]);

    g.append('g')
      .attr('class', 'grid')
      .call(
        d3
          .axisLeft(y)
          .ticks(5)
          .tickSize(-width)
          .tickFormat(() => '')
      )
      .selectAll('line')
      .style('stroke', '#e2e8f0')
      .style('stroke-dasharray', '3,3');

    g.append('g')
      .attr('transform', `translate(0,${height})`)
      .call(d3.axisBottom(x))
      .selectAll('text')
      .style('font-size', '10px')
      .style('fill', '#64748b');

    g.append('g')
      .call(
        d3.axisLeft(y).ticks(5).tickFormat((d: d3.NumberValue) => {
          const v = Number(d);
          if (metricMode === 'savings') {
            return v >= 1000 ? `$${(v / 1000).toFixed(1)}k` : `$${v}`;
          }
          if (metricMode === 'roi') return `${v}%`;
          return `${v}k/s`;
        })
      )
      .selectAll('text')
      .style('font-size', '10px')
      .style('fill', '#64748b');

    const line = d3
      .line<(typeof series)[number]>()
      .x((d) => x(d.month) ?? 0)
      .y((d) => {
        const val =
          metricMode === 'savings'
            ? d.savingsUsd
            : metricMode === 'roi'
            ? d.roiPct
            : d.throughputKps;
        return y(val);
      })
      .curve(d3.curveMonotoneX);

    const area = d3
      .area<(typeof series)[number]>()
      .x((d) => x(d.month) ?? 0)
      .y0(height)
      .y1((d) => {
        const val =
          metricMode === 'savings'
            ? d.savingsUsd
            : metricMode === 'roi'
            ? d.roiPct
            : d.throughputKps;
        return y(val);
      })
      .curve(d3.curveMonotoneX);

    g.append('path')
      .datum(series)
      .attr('fill', '#0d9488')
      .attr('fill-opacity', 0.15)
      .attr('d', area);

    g.append('path')
      .datum(series)
      .attr('fill', 'none')
      .attr('stroke', '#0f766e')
      .attr('stroke-width', 3)
      .attr('d', line);

    g.selectAll('.dot')
      .data(series)
      .enter()
      .append('circle')
      .attr('cx', (d) => x(d.month) ?? 0)
      .attr('cy', (d) => {
        const val =
          metricMode === 'savings'
            ? d.savingsUsd
            : metricMode === 'roi'
            ? d.roiPct
            : d.throughputKps;
        return y(val);
      })
      .attr('r', 4.5)
      .attr('fill', '#0f766e');
  }, [chartWidth, metricMode, scopedMetrics]);

  // Animated D3 Hierarchical Sunburst (persists DOM nodes and tweens arcs smoothly)
  useEffect(() => {
    const svgEl = sunburstSvgRef.current;
    if (!svgEl) return;

    const size = 380;
    const maxRing = sunburstLayout.root.height + 1;
    const radius = size / (maxRing * 2 + 0.4);

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const durationMs = prefersReducedMotion || !sunburstInitializedRef.current ? 0 : 480;

    const svg = d3
      .select(svgEl)
      .attr('width', size)
      .attr('height', size)
      .attr('viewBox', `${-size / 2} ${-size / 2} ${size} ${size}`);

    let rootG = svg.select<SVGGElement>('g.sunburst-root');
    if (rootG.empty()) {
      rootG = svg.append('g').attr('class', 'sunburst-root');
      rootG.append('g').attr('class', 'sunburst-slices');
      rootG.append('g').attr('class', 'sunburst-labels');
      const centerG = rootG.append('g').attr('class', 'sunburst-center');
      centerG
        .append('text')
        .attr('class', 'center-tokens')
        .attr('text-anchor', 'middle')
        .attr('dy', '-0.4em')
        .attr('font-size', '18px')
        .attr('font-weight', '700')
        .attr('font-family', 'ui-monospace, SFMono-Regular, Menlo, monospace')
        .attr('fill', '#0f172a');
      centerG
        .append('text')
        .attr('class', 'center-share')
        .attr('text-anchor', 'middle')
        .attr('dy', '1.1em')
        .attr('font-size', '10px')
        .attr('font-weight', '600')
        .attr('fill', '#0f766e');
    }

    const arcGenerator = d3
      .arc<ArcGeom>()
      .startAngle((d) => d.x0)
      .endAngle((d) => d.x1)
      .padAngle((d) => Math.min((d.x1 - d.x0) / 2, 0.012))
      .padRadius(radius * 1.5)
      .innerRadius((d) => d.innerR)
      .outerRadius((d) => Math.max(d.innerR, d.outerR - 2));

    const getColor = (node: d3.HierarchyRectangularNode<SunburstDatum>) => {
      if (node.data.layer === 'provider') {
        return PROVIDER_COLORS[node.data.name] ?? '#334155';
      }
      if (node.data.layer === 'tier') {
        if (selectedDepartment !== 'all') {
          return TIER_COLORS[node.data.name] ?? '#0f766e';
        }
        const deptName = node.parent?.data.name ?? '';
        const baseHex = DEPARTMENT_COLORS[deptName] ?? '#0f766e';
        const baseColor = d3.color(baseHex);
        return baseColor ? baseColor.brighter(0.65).formatHex() : baseHex;
      }
      return DEPARTMENT_COLORS[node.data.name] ?? '#0f766e';
    };

    const rawNodes = sunburstLayout.root.descendants().filter((d) => d.depth > 0);

    const renderedNodes: RenderedSunburstNode[] = rawNodes.map((node) => {
      const ancestors = node.ancestors().reverse();
      const pathKey = ancestors.map((a) => a.data.name).join(' > ');
      // Stable semantic key across department/tier scope shifts so matching slices animate cleanly
      const canonicalParts = ancestors
        .filter((a) => a.depth > 0)
        .map((a) => `${a.data.layer}:${a.data.name}`);
      if (selectedDepartment !== 'all') {
        canonicalParts.unshift(`department:${selectedDepartment}`);
      }
      if (selectedUserTier !== 'all' && node.data.layer === 'provider') {
        if (!canonicalParts.some((p) => p.startsWith('tier:'))) {
          canonicalParts.splice(
            canonicalParts.length - 1,
            0,
            `tier:${selectedUserTier}`
          );
        }
      }
      const key = canonicalParts.join('|');

      return {
        key,
        pathKey,
        node,
        geom: {
          x0: node.x0,
          x1: node.x1,
          innerR: node.y0 * radius,
          outerR: node.y1 * radius,
        },
        color: getColor(node),
      };
    });

    const t = d3
      .transition()
      .duration(durationMs)
      .ease(d3.easeCubicOut);

    const slicesG = rootG.select<SVGGElement>('g.sunburst-slices');
    const prevMap = prevArcGeomRef.current;

    slicesG
      .selectAll<SVGPathElement, RenderedSunburstNode>('path.sunburst-slice')
      .data(renderedNodes, (d) => d.key)
      .join(
        (enter) =>
          enter
            .append('path')
            .attr('class', 'sunburst-slice')
            .attr('fill', (d) => d.color)
            .attr('fill-opacity', 0)
            .attr('stroke', '#ffffff')
            .attr('stroke-width', 1.2)
            .style('cursor', 'pointer')
            .attr('d', (d) =>
              arcGenerator({
                x0: d.geom.x0,
                x1: durationMs > 0 ? d.geom.x0 : d.geom.x1,
                innerR: d.geom.innerR,
                outerR: d.geom.outerR,
              }) ?? ''
            )
            .call((sel) =>
              sel
                .transition(t)
                .attr('fill-opacity', 0.92)
                .attrTween('d', (d) => {
                  const startGeom: ArcGeom = {
                    x0: d.geom.x0,
                    x1: durationMs > 0 ? d.geom.x0 : d.geom.x1,
                    innerR: d.geom.innerR,
                    outerR: d.geom.outerR,
                  };
                  const interp = d3.interpolate(startGeom, d.geom);
                  return (tick) => arcGenerator(interp(tick)) ?? '';
                })
            ),
        (update) =>
          update.call((sel) =>
            sel
              .transition(t)
              .attr('fill', (d) => d.color)
              .attrTween('d', (d) => {
                const startGeom = prevMap.get(d.key) ?? d.geom;
                const interp = d3.interpolate(startGeom, d.geom);
                return (tick) => arcGenerator(interp(tick)) ?? '';
              })
          ),
        (exit) =>
          exit.call((sel) =>
            sel
              .transition(t)
              .attr('fill-opacity', 0)
              .attrTween('d', (d) => {
                const startGeom = prevMap.get(d.key) ?? d.geom;
                const endGeom: ArcGeom = {
                  ...startGeom,
                  x1: startGeom.x0,
                };
                const interp = d3.interpolate(startGeom, endGeom);
                return (tick) => arcGenerator(interp(tick)) ?? '';
              })
              .remove()
          )
      )
      .on('mouseenter', (event: MouseEvent, d) => {
        setHoveredPathKey(d.pathKey);
        const wrapper = sunburstWrapperRef.current;
        if (!wrapper) return;
        const rect = wrapper.getBoundingClientRect();
        const tokens = d.node.value ?? 0;
        const leaves = d.node.leaves();
        const estimatedSpendUsd = leaves.reduce((sum, leaf) => {
          const rate = PROVIDER_COST_PER_1M[leaf.data.name] ?? 1.25;
          return sum + ((leaf.value ?? 0) / 1_000_000) * rate;
        }, 0);
        const layerLabel =
          d.node.data.layer === 'department'
            ? 'Department'
            : d.node.data.layer === 'tier'
            ? 'User Tier'
            : 'Model Provider';
        setTooltip({
          x: Math.min(Math.max(12, event.clientX - rect.left + 14), Math.max(12, rect.width - 248)),
          y: Math.min(Math.max(12, event.clientY - rect.top - 16), Math.max(12, rect.height - 145)),
          name: d.node.data.name,
          layerLabel,
          pathLabel: d.pathKey.replace(/\s*>\s*/g, ' / '),
          tokens,
          scopeSharePct: (tokens / Math.max(1, sunburstLayout.totalTokens)) * 100,
          orgSharePct: (tokens / Math.max(1, TOTAL_ORG_TOKENS)) * 100,
          estimatedSpendUsd,
          color: d.color,
        });
      })
      .on('mousemove', (event: MouseEvent) => {
        const wrapper = sunburstWrapperRef.current;
        if (!wrapper) return;
        const rect = wrapper.getBoundingClientRect();
        setTooltip((prev) =>
          prev
            ? {
                ...prev,
                x: Math.min(
                  Math.max(12, event.clientX - rect.left + 14),
                  Math.max(12, rect.width - 248)
                ),
                y: Math.min(
                  Math.max(12, event.clientY - rect.top - 16),
                  Math.max(12, rect.height - 145)
                ),
              }
            : null
        );
      })
      .on('mouseleave', () => {
        setHoveredPathKey(null);
        setTooltip(null);
      })
      .on('click', (_, d) => {
        setSelectedPathKey(d.pathKey);
      });

    // Update arc labels smoothly alongside slices
    const labelNodes = renderedNodes.filter(
      (d) => ((d.geom.innerR + d.geom.outerR) / 2 / radius) * (d.geom.x1 - d.geom.x0) > 0.36
    );

    const labelTransform = (geom: ArcGeom) => {
      const midAngleDeg = (((geom.x0 + geom.x1) / 2) * 180) / Math.PI;
      const midRadius = (geom.innerR + geom.outerR) / 2;
      return `rotate(${midAngleDeg - 90}) translate(${midRadius},0) rotate(${
        midAngleDeg < 180 ? 0 : 180
      })`;
    };

    const labelsG = rootG.select<SVGGElement>('g.sunburst-labels');
    labelsG
      .selectAll<SVGTextElement, RenderedSunburstNode>('text.sunburst-label')
      .data(labelNodes, (d) => d.key)
      .join(
        (enter) =>
          enter
            .append('text')
            .attr('class', 'sunburst-label')
            .attr('pointer-events', 'none')
            .attr('text-anchor', 'middle')
            .attr('dy', '0.35em')
            .attr('fill', '#ffffff')
            .attr('font-size', (d) => (d.node.depth === 1 ? '9px' : '8px'))
            .attr('font-weight', '600')
            .attr('opacity', 0)
            .attr('transform', (d) => labelTransform(d.geom))
            .text((d) =>
              d.node.data.name.length > 14
                ? `${d.node.data.name.slice(0, 12)}…`
                : d.node.data.name
            )
            .call((sel) => sel.transition(t).attr('opacity', 1)),
        (update) =>
          update
            .text((d) =>
              d.node.data.name.length > 14
                ? `${d.node.data.name.slice(0, 12)}…`
                : d.node.data.name
            )
            .call((sel) =>
              sel
                .transition(t)
                .attr('opacity', 1)
                .attr('font-size', (d) => (d.node.depth === 1 ? '9px' : '8px'))
                .attrTween('transform', (d) => {
                  const prevGeom = prevMap.get(d.key) ?? d.geom;
                  const interp = d3.interpolate(prevGeom, d.geom);
                  return (tick) => labelTransform(interp(tick));
                })
            ),
        (exit) =>
          exit.call((sel) => sel.transition(t).attr('opacity', 0).remove())
      );

    // Record latest geometries for next filter transition
    const nextMap = new Map<string, ArcGeom>();
    renderedNodes.forEach((rn) => nextMap.set(rn.key, rn.geom));
    prevArcGeomRef.current = nextMap;
    sunburstInitializedRef.current = true;
  }, [sunburstLayout, selectedDepartment, selectedUserTier]);

  // Lightweight hover/selection highlight + center readout update without rebuilding geometry
  useEffect(() => {
    const svgEl = sunburstSvgRef.current;
    if (!svgEl) return;

    const svg = d3.select(svgEl);
    const activeNode = sunburstLayout.nodeMap.get(activeNodeKey);

    const isHighlighted = (d: RenderedSunburstNode) => {
      if (!activeNode || activeNode.depth === 0) return true;
      return (
        d.node === activeNode ||
        d.node.ancestors().includes(activeNode) ||
        activeNode.ancestors().includes(d.node)
      );
    };

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    svg
      .selectAll<SVGPathElement, RenderedSunburstNode>('path.sunburst-slice')
      .transition()
      .duration(prefersReducedMotion ? 0 : 150)
      .attr('fill-opacity', (d) => (isHighlighted(d) ? 0.92 : 0.25));

    svg
      .select<SVGTextElement>('text.center-tokens')
      .text(formatCompactNumber(activeDetails.tokens));

    svg
      .select<SVGTextElement>('text.center-share')
      .text(
        selectedDepartment === 'all' && selectedUserTier === 'all'
          ? `${activeDetails.sharePct.toFixed(1)}% of org`
          : `${activeDetails.sharePct.toFixed(1)}% of scope`
      );
  }, [
    sunburstLayout,
    activeNodeKey,
    activeDetails,
    selectedDepartment,
    selectedUserTier,
  ]);

  const handleExportSunburstPng = () => {
    const svgEl = sunburstSvgRef.current;
    if (!svgEl || isExportingPng) return;

    setIsExportingPng(true);

    const clonedSvg = svgEl.cloneNode(true) as SVGSVGElement;
    clonedSvg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');

    const serializer = new XMLSerializer();
    const svgString = serializer.serializeToString(clonedSvg);
    const svgBlob = new Blob([svgString], {
      type: 'image/svg+xml;charset=utf-8',
    });
    const svgUrl = URL.createObjectURL(svgBlob);

    const img = new Image();
    img.onload = () => {
      const exportW = 1440;
      const exportH = 1280;
      const canvas = document.createElement('canvas');
      canvas.width = exportW;
      canvas.height = exportH;

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        URL.revokeObjectURL(svgUrl);
        setIsExportingPng(false);
        return;
      }

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, exportW, exportH);

      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, exportW, 118);
      ctx.fillStyle = '#0f766e';
      ctx.fillRect(0, 118, exportW, 6);

      const scopeParts = [
        selectedDepartment === 'all'
          ? 'All Departments'
          : selectedDepartment,
        selectedUserTier === 'all' ? null : selectedUserTier,
      ].filter(Boolean);
      const scopeTitle = scopeParts.join(' · ');

      ctx.fillStyle = '#99f6e4';
      ctx.font = '600 20px system-ui, -apple-system, sans-serif';
      ctx.fillText(
        `TOKENOPS ATLAS  ·  EXECUTIVE TOKEN CONSUMPTION SUNBURST`,
        56,
        48
      );

      ctx.fillStyle = '#ffffff';
      ctx.font = '700 32px system-ui, -apple-system, sans-serif';
      ctx.fillText(`${companyName} — ${scopeTitle}`, 56, 92);

      const chartSize = 960;
      const chartX = (exportW - chartSize) / 2;
      const chartY = 165;
      ctx.drawImage(img, chartX, chartY, chartSize, chartSize);

      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(56, 1168);
      ctx.lineTo(exportW - 56, 1168);
      ctx.stroke();

      ctx.fillStyle = '#334155';
      ctx.font = '600 22px system-ui, -apple-system, sans-serif';
      ctx.fillText(
        `Scope Volume: ${formatCompactNumber(
          sunburstLayout.totalTokens
        )} tokens   ·   Monthly Savings: ${formatCurrency(
          scopedMetrics.monthlySavingsUsd
        )}/mo   ·   Platform ROI: ${scopedMetrics.roiPct}%`,
        56,
        1216
      );

      ctx.fillStyle = '#64748b';
      ctx.font = '500 18px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(
        `Generated ${new Date().toISOString().slice(0, 10)}`,
        exportW - 280,
        1216
      );

      canvas.toBlob(
        (pngBlob) => {
          URL.revokeObjectURL(svgUrl);
          if (!pngBlob) {
            setIsExportingPng(false);
            return;
          }

          const scopeSlug = scopeParts
            .join('-')
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-');
          const filename = `tokenops-sunburst-${scopeSlug}-${new Date()
            .toISOString()
            .slice(0, 10)}.png`;

          const pngUrl = URL.createObjectURL(pngBlob);
          const link = document.createElement('a');
          link.href = pngUrl;
          link.download = filename;
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
          URL.revokeObjectURL(pngUrl);

          recordAuditEvent({
            category: 'Configuration Change',
            severity: 'Info',
            sourceModule: 'Executive Summary Dashboard',
            action: 'Exported High-Resolution Sunburst PNG',
            resource: filename,
            details: `Exported ${exportW}x${exportH}px presentation PNG scoped to ${scopeTitle} (${formatCompactNumber(
              sunburstLayout.totalTokens
            )} tokens).`,
          });

          setExportNotice(
            `Downloaded high-resolution PNG (${exportW}×${exportH}px) as ${filename}.`
          );
          setIsExportingPng(false);
        },
        'image/png',
        1.0
      );
    };

    img.onerror = () => {
      URL.revokeObjectURL(svgUrl);
      setIsExportingPng(false);
    };

    img.src = svgUrl;
  };

  const handleExportSunburstCsv = () => {
    const csvEscape = (val: string | number) => {
      const str = String(val);
      if (/[",\n]/.test(str)) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const rows: {
      department: string;
      tier: string;
      provider: string;
      path: string;
      tokens: number;
      compactTokens: string;
      scopeSharePct: string;
      orgSharePct: string;
      estimatedSpendUsd: string;
    }[] = [];

    const leaves = sunburstLayout.root.leaves();
    leaves.forEach((leaf) => {
      const tokens = leaf.value ?? 0;
      const ancestors = leaf.ancestors().reverse();
      const deptNode = ancestors.find((a) => a.data.layer === 'department');
      const tierNode = ancestors.find((a) => a.data.layer === 'tier');
      const department =
        deptNode?.data.name ??
        (selectedDepartment !== 'all' ? selectedDepartment : 'All Departments');
      const tier =
        tierNode?.data.name ??
        (selectedUserTier !== 'all' ? selectedUserTier : 'All Tiers');
      const provider = leaf.data.name;
      const ratePer1M = PROVIDER_COST_PER_1M[provider] ?? 1.25;
      const estSpend = (tokens / 1_000_000) * ratePer1M;

      rows.push({
        department,
        tier,
        provider,
        path: `${department} > ${tier} > ${provider}`,
        tokens,
        compactTokens: formatCompactNumber(tokens),
        scopeSharePct: ((tokens / Math.max(1, sunburstLayout.totalTokens)) * 100).toFixed(2),
        orgSharePct: ((tokens / Math.max(1, TOTAL_ORG_TOKENS)) * 100).toFixed(2),
        estimatedSpendUsd: estSpend.toFixed(2),
      });
    });

    const header = [
      'Department',
      'User Tier',
      'Model Provider',
      'Hierarchy Path',
      'Tokens (Exact)',
      'Tokens (Compact)',
      'Scope Share (%)',
      'Org Share (%)',
      'Estimated Monthly Spend (USD)',
    ];

    const csvLines = [
      header.map(csvEscape).join(','),
      ...rows.map((r) =>
        [
          r.department,
          r.tier,
          r.provider,
          r.path,
          r.tokens,
          r.compactTokens,
          r.scopeSharePct,
          r.orgSharePct,
          r.estimatedSpendUsd,
        ]
          .map(csvEscape)
          .join(',')
      ),
    ];

    const scopeParts = [
      selectedDepartment === 'all' ? 'all-departments' : selectedDepartment,
      selectedUserTier === 'all' ? null : selectedUserTier,
    ].filter(Boolean);
    const scopeSlug = scopeParts
      .join('-')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-');
    const filename = `tokenops-sunburst-dataset-${scopeSlug}-${new Date()
      .toISOString()
      .slice(0, 10)}.csv`;

    const blob = new Blob([csvLines.join('\r\n')], {
      type: 'text/csv;charset=utf-8;',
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
      sourceModule: 'Executive Summary Dashboard',
      action: 'Exported Sunburst Hierarchical CSV Dataset',
      resource: filename,
      details: `Exported ${rows.length} hierarchical consumption rows totaling ${formatCompactNumber(
        sunburstLayout.totalTokens
      )} tokens.`,
    });

    setExportNotice(
      `Exported ${rows.length} hierarchical token consumption rows to ${filename}.`
    );
  };

  useEffect(() => {
    try {
      window.localStorage.setItem(
        EXEC_SCHEDULE_STORAGE_KEY,
        JSON.stringify(execSchedule)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [execSchedule]);

  const parsedStakeholders = useMemo(
    () => parseEmailList(execSchedule.stakeholderEmails),
    [execSchedule.stakeholderEmails]
  );

  const nextWeeklyRunUtc = useMemo(
    () => computeNextWeeklyRunUtc(execSchedule.dayOfWeek, execSchedule.timeUtc),
    [execSchedule.dayOfWeek, execSchedule.timeUtc]
  );

  const activeScopeSummary = useMemo(() => {
    const deptLabel =
      selectedDepartment === 'all' ? 'All Departments' : selectedDepartment;
    const tierLabel =
      selectedUserTier === 'all' ? 'All Tiers' : selectedUserTier;
    return `${deptLabel} · ${tierLabel}`;
  }, [selectedDepartment, selectedUserTier]);

  const handleToggleWeeklySchedule = () => {
    const nextEnabled = !execSchedule.enabled;
    setExecSchedule((prev) => ({ ...prev, enabled: nextEnabled }));
    setScheduleError(null);

    recordAuditEvent({
      category: 'Configuration Change',
      severity: 'Info',
      sourceModule: 'Executive Summary Dashboard',
      action: nextEnabled
        ? 'Enabled Recurring Weekly Executive KPI Email Trigger'
        : 'Paused Recurring Weekly Executive KPI Email Trigger',
      resource: `${execSchedule.dayOfWeek} @ ${execSchedule.timeUtc} UTC`,
      details: `${nextEnabled ? 'Active' : 'Paused'} weekly KPI dispatch to ${parsedStakeholders.length} executive recipients (${activeScopeSummary}).`,
    });

    setExportNotice(
      nextEnabled
        ? `Weekly executive KPI email trigger enabled for every ${execSchedule.dayOfWeek} at ${execSchedule.timeUtc} UTC.`
        : 'Recurring weekly executive KPI email trigger paused.'
    );
  };

  const handleDispatchExecutiveDigestNow = () => {
    if (parsedStakeholders.length === 0) {
      setScheduleError(
        'Enter at least one valid executive email address before dispatching.'
      );
      return;
    }
    setScheduleError(null);

    const nowUtc = new Date().toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
    const newRecord: ExecDigestDispatchRecord = {
      id: `exec-digest-${Date.now()}`,
      timestampUtc: nowUtc,
      triggerType: 'Manual Dispatch',
      scope: activeScopeSummary,
      recipientsCount: parsedStakeholders.length,
      recipientsSummary: parsedStakeholders.join(', '),
      savingsSnapshot: `${formatCurrency(scopedMetrics.monthlySavingsUsd)}/mo (${scopedMetrics.savingsMomPct >= 0 ? '+' : ''}${scopedMetrics.savingsMomPct.toFixed(1)}% MoM)`,
      roiSnapshot: `${scopedMetrics.roiPct}% (${scopedMetrics.roiMomPct >= 0 ? '+' : ''}${scopedMetrics.roiMomPct.toFixed(1)}% MoM)`,
      status: '202 Accepted',
    };

    setExecSchedule((prev) => ({
      ...prev,
      dispatchHistory: [newRecord, ...prev.dispatchHistory].slice(0, 8),
    }));

    recordAuditEvent({
      category: 'Configuration Change',
      severity: 'Info',
      sourceModule: 'Executive Summary Dashboard',
      action: 'Dispatched Weekly Executive KPI Digest Email',
      resource: `${parsedStakeholders.length} Executive Stakeholders`,
      details: `Dispatched ${activeScopeSummary} KPIs (${newRecord.savingsSnapshot}, ROI ${newRecord.roiSnapshot}) to ${parsedStakeholders.join(', ')}.`,
    });

    setExportNotice(
      `Dispatched Executive KPI email digest (${activeScopeSummary}) to ${parsedStakeholders.length} stakeholders.`
    );
  };

  const handleDownloadExecutiveEml = () => {
    if (parsedStakeholders.length === 0) {
      setScheduleError(
        'Enter at least one valid executive email address to generate the KPI digest email.'
      );
      return;
    }
    setScheduleError(null);

    const subject = `[TokenOps Atlas] Weekly Executive KPI Digest — ${companyName} (${activeScopeSummary})`;
    const bodyLines = [
      `To: ${parsedStakeholders.join(', ')}`,
      `From: finops-automation@tokenops.atlas`,
      `Subject: ${subject}`,
      `Date: ${new Date().toUTCString()}`,
      `MIME-Version: 1.0`,
      `Content-Type: text/plain; charset=UTF-8`,
      '',
      `${companyName} — Weekly Executive AI FinOps KPI Digest`,
      `Scope: ${activeScopeSummary}`,
      `Schedule: Every ${execSchedule.dayOfWeek} at ${execSchedule.timeUtc} UTC (${execSchedule.enabled ? 'Active' : 'Paused'})`,
      '',
      '1. PRIMARY EXECUTIVE METRICS (WITH MONTH-OVER-MONTH GROWTH)',
      `- Total Monthly Savings (Run-Rate): ${formatCurrency(scopedMetrics.monthlySavingsUsd)} / mo (${scopedMetrics.savingsMomPct >= 0 ? '+' : ''}${scopedMetrics.savingsMomPct.toFixed(1)}% MoM)`,
      `- Platform ROI % (Annualized): ${scopedMetrics.roiPct}% (${scopedMetrics.roiMomPct >= 0 ? '+' : ''}${scopedMetrics.roiMomPct.toFixed(1)}% MoM)`,
      `- Cost vs Throughput Efficiency: ${scopedMetrics.throughputKps}k tok/sec (${scopedMetrics.throughputMomPct >= 0 ? '+' : ''}${scopedMetrics.throughputMomPct.toFixed(1)}% MoM; unit cost down ${scopedMetrics.unitCostReduction}/1M)`,
      '',
    ];

    if (execSchedule.includeSunburstSummary) {
      bodyLines.push('2. SCOPED TOKEN CONSUMPTION SUMMARY');
      bodyLines.push(
        `- Total Scoped Token Volume: ${formatCompactNumber(sunburstLayout.totalTokens)} tokens`
      );
      const topSegments = (sunburstLayout.root.children ?? []).slice(0, 5);
      topSegments.forEach((seg) => {
        const val = seg.value ?? 0;
        const pct = ((val / Math.max(1, sunburstLayout.totalTokens)) * 100).toFixed(1);
        bodyLines.push(`  • ${seg.data.name}: ${formatCompactNumber(val)} tokens (${pct}%)`);
      });
      bodyLines.push('');
    }

    bodyLines.push(`Next Scheduled Auto-Dispatch: ${nextWeeklyRunUtc}`);

    const blob = new Blob([bodyLines.join('\r\n')], {
      type: 'message/rfc822;charset=utf-8',
    });
    const filename = `tokenops-executive-kpi-digest-${new Date()
      .toISOString()
      .slice(0, 10)}.eml`;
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
      sourceModule: 'Executive Summary Dashboard',
      action: 'Exported Weekly KPI Digest Email (.eml)',
      resource: filename,
      details: `Generated RFC-5322 email digest for ${parsedStakeholders.length} stakeholders (${activeScopeSummary}).`,
    });

    setExportNotice(`Downloaded Executive KPI digest draft ${filename}.`);
  };

  useEffect(() => {
    try {
      window.localStorage.setItem(
        KPI_ALERT_STORAGE_KEY,
        JSON.stringify(kpiAlertState)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [kpiAlertState]);

  const evaluatedKpiRules = useMemo(() => {
    return kpiAlertState.rules.map((rule) => {
      const observedValue =
        rule.operator === 'mom_below'
          ? rule.metric === 'monthly_savings'
            ? scopedMetrics.savingsMomPct
            : rule.metric === 'platform_roi'
            ? scopedMetrics.roiMomPct
            : scopedMetrics.throughputMomPct
          : rule.metric === 'monthly_savings'
          ? scopedMetrics.monthlySavingsUsd
          : rule.metric === 'platform_roi'
          ? scopedMetrics.roiPct
          : scopedMetrics.throughputKps;

      const isBreached =
        rule.operator === 'above'
          ? observedValue > rule.thresholdValue
          : observedValue < rule.thresholdValue;

      const conditionSymbol =
        rule.operator === 'above'
          ? '>'
          : rule.operator === 'mom_below'
          ? 'MoM <'
          : '<';

      const conditionLabel = `${conditionSymbol} ${formatKpiThresholdValue(
        rule.metric,
        rule.operator,
        rule.thresholdValue
      )}`;

      const observedLabel = formatKpiThresholdValue(
        rule.metric,
        rule.operator,
        observedValue
      );

      return {
        rule,
        observedValue,
        observedLabel,
        conditionLabel,
        isBreached,
      };
    });
  }, [kpiAlertState.rules, scopedMetrics]);

  const breachedEnabledRulesCount = useMemo(
    () =>
      evaluatedKpiRules.filter((item) => item.rule.enabled && item.isBreached)
        .length,
    [evaluatedKpiRules]
  );

  const handleAddKpiAlertRule = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = newRuleName.trim();
    const trimmedChannel = newRuleSlackChannel.trim();
    const trimmedUrl = newRuleWebhookUrl.trim();
    const numericThreshold = Number(newRuleThreshold);

    if (!trimmedName) {
      setAlertBuilderError('Provide a descriptive name for the KPI alert rule.');
      return;
    }
    if (!Number.isFinite(numericThreshold)) {
      setAlertBuilderError('Enter a valid numeric threshold value.');
      return;
    }
    if (!trimmedChannel.startsWith('#') || trimmedChannel.length < 2) {
      setAlertBuilderError(
        'Slack channel must start with # (for example, #exec-finops-alerts).'
      );
      return;
    }
    if (!/^https:\/\/hooks\.slack\.com\/services\/.+/i.test(trimmedUrl)) {
      setAlertBuilderError(
        'Slack Incoming Webhook URL must start with https://hooks.slack.com/services/...'
      );
      return;
    }

    setAlertBuilderError(null);

    const createdRule: KpiThresholdAlertRule = {
      id: `kpi-rule-${Date.now()}`,
      name: trimmedName,
      metric: newRuleMetric,
      operator: newRuleOperator,
      thresholdValue: numericThreshold,
      severity: newRuleSeverity,
      slackChannel: trimmedChannel,
      slackWebhookUrl: trimmedUrl,
      enabled: true,
      lastTriggeredUtc: null,
    };

    setKpiAlertState((prev) => ({
      ...prev,
      rules: [createdRule, ...prev.rules],
    }));
    setNewRuleName('');

    recordAuditEvent({
      category: 'Configuration Change',
      severity: 'Info',
      sourceModule: 'Executive Summary Dashboard',
      action: 'Created Executive KPI Slack Threshold Rule',
      resource: createdRule.name,
      details: `Configured ${KPI_METRIC_META[createdRule.metric].shortLabel} (${KPI_OPERATOR_LABELS[createdRule.operator]} ${formatKpiThresholdValue(
        createdRule.metric,
        createdRule.operator,
        createdRule.thresholdValue
      )}) -> Slack ${createdRule.slackChannel}.`,
    });

    setExportNotice(
      `Created KPI threshold alert rule "${createdRule.name}" targeting Slack ${createdRule.slackChannel}.`
    );
  };

  const handleToggleKpiAlertRule = (ruleId: string) => {
    const target = kpiAlertState.rules.find((r) => r.id === ruleId);
    if (!target) return;
    const nextEnabled = !target.enabled;

    setKpiAlertState((prev) => ({
      ...prev,
      rules: prev.rules.map((r) =>
        r.id === ruleId ? { ...r, enabled: nextEnabled } : r
      ),
    }));

    recordAuditEvent({
      category: 'Configuration Change',
      severity: 'Info',
      sourceModule: 'Executive Summary Dashboard',
      action: nextEnabled
        ? 'Enabled Executive KPI Slack Threshold Rule'
        : 'Muted Executive KPI Slack Threshold Rule',
      resource: target.name,
      details: `${nextEnabled ? 'Enabled' : 'Muted'} Slack threshold trigger for ${target.slackChannel}.`,
    });
  };

  const handleDeleteKpiAlertRule = (ruleId: string) => {
    const target = kpiAlertState.rules.find((r) => r.id === ruleId);
    if (!target) return;

    setKpiAlertState((prev) => ({
      ...prev,
      rules: prev.rules.filter((r) => r.id !== ruleId),
    }));
    if (inspectedRuleId === ruleId) {
      setInspectedRuleId(null);
    }

    recordAuditEvent({
      category: 'Configuration Change',
      severity: 'Info',
      sourceModule: 'Executive Summary Dashboard',
      action: 'Deleted Executive KPI Slack Threshold Rule',
      resource: target.name,
      details: `Removed KPI threshold alert rule targeting ${target.slackChannel}.`,
    });
  };

  const handleTriggerSlackNotificationForRule = (ruleId: string) => {
    const evaluated = evaluatedKpiRules.find((item) => item.rule.id === ruleId);
    if (!evaluated) return;

    const nowUtc =
      new Date().toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
    const receipt: KpiSlackNotificationReceipt = {
      id: `SLACK-KPI-${Math.floor(405 + Math.random() * 590)}`,
      timestampUtc: nowUtc,
      ruleName: evaluated.rule.name,
      metricLabel: KPI_METRIC_META[evaluated.rule.metric].shortLabel,
      conditionLabel: evaluated.conditionLabel,
      observedLabel: evaluated.observedLabel,
      slackChannel: evaluated.rule.slackChannel,
      scope: activeScopeSummary,
      severity: evaluated.rule.severity,
      httpStatus: 200,
    };

    setKpiAlertState((prev) => ({
      rules: prev.rules.map((r) =>
        r.id === ruleId ? { ...r, lastTriggeredUtc: nowUtc } : r
      ),
      receipts: [receipt, ...prev.receipts].slice(0, 10),
    }));

    recordAuditEvent({
      category: 'System Alert',
      severity: evaluated.rule.severity === 'critical' ? 'Critical' : 'Warning',
      sourceModule: 'Executive Summary Dashboard',
      action: 'Dispatched Executive KPI Slack Threshold Alert',
      resource: evaluated.rule.slackChannel,
      details: `Rule "${evaluated.rule.name}" (${activeScopeSummary}): observed ${evaluated.observedLabel} vs threshold ${evaluated.conditionLabel}.`,
    });

    setExportNotice(
      `Slack notification dispatched to ${evaluated.rule.slackChannel} for "${evaluated.rule.name}" (HTTP 200 OK).`
    );
  };

  const handleDispatchAllBreachedSlackAlerts = () => {
    const breachedItems = evaluatedKpiRules.filter(
      (item) => item.rule.enabled && item.isBreached
    );

    if (breachedItems.length === 0) {
      setExportNotice(
        `All enabled KPI threshold rules are currently nominal for ${activeScopeSummary}. Select a specific department or tier or use "Send Slack Alert" on any rule to test delivery.`
      );
      return;
    }

    const nowUtc =
      new Date().toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
    const newReceipts: KpiSlackNotificationReceipt[] = breachedItems.map(
      (evaluated, idx) => ({
        id: `SLACK-KPI-${Math.floor(500 + Math.random() * 490) + idx}`,
        timestampUtc: nowUtc,
        ruleName: evaluated.rule.name,
        metricLabel: KPI_METRIC_META[evaluated.rule.metric].shortLabel,
        conditionLabel: evaluated.conditionLabel,
        observedLabel: evaluated.observedLabel,
        slackChannel: evaluated.rule.slackChannel,
        scope: activeScopeSummary,
        severity: evaluated.rule.severity,
        httpStatus: 200,
      })
    );

    const breachedIds = new Set(breachedItems.map((b) => b.rule.id));

    setKpiAlertState((prev) => ({
      rules: prev.rules.map((r) =>
        breachedIds.has(r.id) ? { ...r, lastTriggeredUtc: nowUtc } : r
      ),
      receipts: [...newReceipts, ...prev.receipts].slice(0, 10),
    }));

    recordAuditEvent({
      category: 'System Alert',
      severity: 'Warning',
      sourceModule: 'Executive Summary Dashboard',
      action: 'Batch Dispatched Breached KPI Slack Alerts',
      resource: `${breachedItems.length} Slack Channels`,
      details: `Dispatched ${breachedItems.length} breached KPI threshold alerts for scope ${activeScopeSummary}.`,
    });

    setExportNotice(
      `Dispatched ${breachedItems.length} breached KPI threshold alert${
        breachedItems.length === 1 ? '' : 's'
      } to Slack for scope ${activeScopeSummary}.`
    );
  };

  const inspectedEvaluatedRule = useMemo(
    () =>
      evaluatedKpiRules.find((item) => item.rule.id === inspectedRuleId) ??
      evaluatedKpiRules[0] ??
      null,
    [evaluatedKpiRules, inspectedRuleId]
  );

  const ringDescriptor = useMemo(() => {
    if (selectedDepartment === 'all' && selectedUserTier === 'all') {
      return {
        title:
          'Token Consumption Sunburst (Department → User Tier → Model Provider)',
        subtitle:
          'Inner ring: Department · Middle ring: User Tier · Outer ring: Model Provider. Switching filters animates allocation arcs smoothly.',
        innerLegendTitle: 'Departments (Inner Ring)',
      };
    }
    if (selectedDepartment === 'all' && selectedUserTier !== 'all') {
      return {
        title: `${selectedUserTier} Consumption Sunburst (Department → Model Provider)`,
        subtitle: `Scoped to ${selectedUserTier} across all organizational departments. Inner ring: Department · Outer ring: Model Provider.`,
        innerLegendTitle: 'Departments (Inner Ring)',
      };
    }
    if (selectedDepartment !== 'all' && selectedUserTier === 'all') {
      return {
        title: `${selectedDepartment} Sunburst (User Tier → Model Provider)`,
        subtitle:
          'Inner ring: User Tier · Outer ring: Model Provider. Hover or click any arc to inspect unit allocation.',
        innerLegendTitle: 'User Tiers (Inner Ring)',
      };
    }
    return {
      title: `${selectedDepartment} · ${selectedUserTier} (Model Provider Breakdown)`,
      subtitle:
        'Single-ring provider breakdown for the selected department and user tier.',
      innerLegendTitle: 'Model Providers',
    };
  }, [selectedDepartment, selectedUserTier]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500">
            {companyName} <span aria-hidden="true">·</span> Leadership &amp; Board Executive View
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            Executive Summary Dashboard
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            High-level business metrics visualizing cumulative monthly cost savings, platform ROI percentage, and multi-dimensional token allocation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs">
            <label
              htmlFor="exec-department-filter"
              className="font-medium text-slate-500 whitespace-nowrap"
            >
              Department:
            </label>
            <select
              id="exec-department-filter"
              aria-label="Filter by department"
              value={selectedDepartment}
              onChange={(e) => setSelectedDepartment(e.target.value)}
              className="bg-transparent font-medium text-slate-900 focus:outline-none"
            >
              <option value="all">All Departments</option>
              {DEPARTMENT_OPTIONS.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>
          </div>

          <div className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs">
            <label
              htmlFor="exec-tier-filter"
              className="font-medium text-slate-500 whitespace-nowrap"
            >
              User Tier:
            </label>
            <select
              id="exec-tier-filter"
              aria-label="Filter by user tier"
              value={selectedUserTier}
              onChange={(e) => setSelectedUserTier(e.target.value)}
              className="bg-transparent font-medium text-slate-900 focus:outline-none"
            >
              <option value="all">All Tiers</option>
              {availableTiers.map((tier) => (
                <option key={tier} value={tier}>
                  {tier}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => {
              document
                .getElementById('kpi-threshold-alert-builder')
                ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Bell className="h-3.5 w-3.5 text-teal-700" />
            <span>
              KPI Slack Alerts:{' '}
              <strong
                className={
                  breachedEnabledRulesCount > 0
                    ? 'text-amber-700'
                    : 'text-emerald-700'
                }
              >
                {breachedEnabledRulesCount > 0
                  ? `${breachedEnabledRulesCount} Breached`
                  : `${kpiAlertState.rules.filter((r) => r.enabled).length} Active`}
              </strong>
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              document
                .getElementById('weekly-kpi-email-schedule')
                ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Mail className="h-3.5 w-3.5 text-teal-700" />
            <span>
              Weekly KPI Email:{' '}
              <strong
                className={
                  execSchedule.enabled ? 'text-emerald-700' : 'text-slate-500'
                }
              >
                {execSchedule.enabled ? 'Active' : 'Paused'}
              </strong>
            </span>
          </button>

          {onNavigate && (
            <>
              <button
                type="button"
                onClick={() => onNavigate('overview')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <Activity className="h-3.5 w-3.5" />
                Margin Ledger
              </button>
              <button
                type="button"
                onClick={() => onNavigate('revenueattribution')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800 whitespace-nowrap shrink-0"
              >
                <TrendingUp className="h-3.5 w-3.5" />
                Revenue Attribution
              </button>
            </>
          )}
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

      {/* KPI Cards (Scoped by Department & User Tier Filters, with Animated MoM Sparklines) */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-medium text-slate-500">
            Primary Executive KPIs <span aria-hidden="true">·</span> Scope:{' '}
            <span className="font-semibold text-slate-800">
              {activeScopeSummary}
            </span>
          </p>
          <button
            type="button"
            onClick={() => setSparklineReplayTick((t) => t + 1)}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3 w-3 text-teal-700" />
            Replay Sparkline Animation
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {/* Card 1: Monthly Savings */}
          <div className="rounded-lg border border-slate-200 bg-white p-5 flex flex-col justify-between gap-3">
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-medium text-slate-500">
                Total Monthly Savings (Run-Rate)
              </p>
              <span
                className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums shrink-0 ${
                  scopedMetrics.savingsMomPct >= 0
                    ? 'bg-emerald-50 text-emerald-800'
                    : 'bg-rose-50 text-rose-800'
                }`}
              >
                {scopedMetrics.savingsMomPct >= 0 ? (
                  <ArrowUpRight className="h-3 w-3" />
                ) : (
                  <ArrowDownRight className="h-3 w-3" />
                )}
                {scopedMetrics.savingsMomPct >= 0 ? '+' : ''}
                {scopedMetrics.savingsMomPct.toFixed(1)}% MoM
              </span>
            </div>

            <div className="flex items-end justify-between gap-3">
              <p className="font-mono text-2xl xl:text-3xl font-semibold text-teal-700 tabular-nums leading-none">
                {formatCurrency(scopedMetrics.monthlySavingsUsd)} / mo
              </p>
              <KpiSparkline
                values={scopedMetrics.trendSeries.map((pt) => pt.savingsUsd)}
                strokeColor="#0f766e"
                fillColor="rgba(15, 118, 110, 0.12)"
                label="6-month monthly savings sparkline"
                animationTriggerKey={`savings-${selectedDepartment}-${selectedUserTier}-${sparklineReplayTick}`}
              />
            </div>

            <p className="text-xs text-slate-500 border-t border-slate-100 pt-2">
              {scopedMetrics.growthLabel}
            </p>
          </div>

          {/* Card 2: Platform ROI % */}
          <div className="rounded-lg border border-slate-200 bg-white p-5 flex flex-col justify-between gap-3">
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-medium text-slate-500">
                Platform ROI % (Annualized)
              </p>
              <span
                className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums shrink-0 ${
                  scopedMetrics.roiMomPct >= 0
                    ? 'bg-emerald-50 text-emerald-800'
                    : 'bg-rose-50 text-rose-800'
                }`}
              >
                {scopedMetrics.roiMomPct >= 0 ? (
                  <ArrowUpRight className="h-3 w-3" />
                ) : (
                  <ArrowDownRight className="h-3 w-3" />
                )}
                {scopedMetrics.roiMomPct >= 0 ? '+' : ''}
                {scopedMetrics.roiMomPct.toFixed(1)}% MoM
              </span>
            </div>

            <div className="flex items-end justify-between gap-3">
              <p className="font-mono text-2xl xl:text-3xl font-semibold text-slate-900 tabular-nums leading-none">
                {scopedMetrics.roiPct}%
              </p>
              <KpiSparkline
                values={scopedMetrics.trendSeries.map((pt) => pt.roiPct)}
                strokeColor="#0f172a"
                fillColor="rgba(15, 23, 42, 0.09)"
                label="6-month platform ROI percentage sparkline"
                animationTriggerKey={`roi-${selectedDepartment}-${selectedUserTier}-${sparklineReplayTick}`}
              />
            </div>

            <p className="text-xs text-emerald-700 border-t border-slate-100 pt-2">
              {scopedMetrics.roiTargetLabel}
            </p>
          </div>

          {/* Card 3: Cost vs Throughput Efficiency */}
          <div className="rounded-lg border border-slate-200 bg-white p-5 flex flex-col justify-between gap-3">
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-medium text-slate-500">
                Cost vs Throughput Efficiency
              </p>
              <span
                className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums shrink-0 ${
                  scopedMetrics.throughputMomPct >= 0
                    ? 'bg-emerald-50 text-emerald-800'
                    : 'bg-rose-50 text-rose-800'
                }`}
              >
                {scopedMetrics.throughputMomPct >= 0 ? (
                  <ArrowUpRight className="h-3 w-3" />
                ) : (
                  <ArrowDownRight className="h-3 w-3" />
                )}
                {scopedMetrics.throughputMomPct >= 0 ? '+' : ''}
                {scopedMetrics.throughputMomPct.toFixed(1)}% MoM
              </span>
            </div>

            <div className="flex items-end justify-between gap-3">
              <p className="font-mono text-2xl xl:text-3xl font-semibold text-slate-900 tabular-nums leading-none">
                {scopedMetrics.throughputKps}k tok/sec
              </p>
              <KpiSparkline
                values={scopedMetrics.trendSeries.map((pt) => pt.throughputKps)}
                strokeColor="#2563eb"
                fillColor="rgba(37, 99, 235, 0.11)"
                label="6-month throughput efficiency sparkline"
                animationTriggerKey={`throughput-${selectedDepartment}-${selectedUserTier}-${sparklineReplayTick}`}
              />
            </div>

            <p className="text-xs text-slate-500 border-t border-slate-100 pt-2">
              Cost per 1M tokens optimized down {scopedMetrics.unitCostReduction}
            </p>
          </div>
        </div>
      </div>

      {/* D3 Sunburst Breakdown */}
      <div className="rounded-lg border border-slate-200 bg-white p-6 space-y-5">
        <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-2">
            <PieChart className="h-4 w-4 text-teal-700" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                {ringDescriptor.title}
              </h2>
              <p className="text-xs text-slate-500">{ringDescriptor.subtitle}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(selectedPathKey !== rootName ||
              selectedDepartment !== 'all' ||
              selectedUserTier !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setSelectedDepartment('all');
                  setSelectedUserTier('all');
                  setSelectedPathKey('Total Org Consumption');
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Filters
              </button>
            )}

            <button
              type="button"
              onClick={handleExportSunburstCsv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-teal-700" />
              Export CSV Data
            </button>

            <button
              type="button"
              disabled={isExportingPng}
              onClick={handleExportSunburstPng}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              {isExportingPng ? 'Rendering PNG...' : 'Export Sunburst PNG'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-center">
          <div
            ref={sunburstWrapperRef}
            className="relative flex justify-center lg:col-span-5"
          >
            <svg
              ref={sunburstSvgRef}
              role="img"
              aria-label="D3 sunburst chart breaking down token consumption by department, user tier, and model provider"
              className="block max-w-full"
            />

            {tooltip && (
              <div
                role="status"
                aria-live="polite"
                className="pointer-events-none absolute z-20 w-60 rounded-lg border border-slate-200 bg-white/95 p-3 shadow-lg backdrop-blur-xs"
                style={{ left: `${tooltip.x}px`, top: `${tooltip.y}px` }}
              >
                <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-1.5">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 truncate">
                    <span
                      className="inline-block h-2.5 w-2.5 rounded-xs shrink-0"
                      style={{ backgroundColor: tooltip.color }}
                    />
                    <span className="truncate">{tooltip.name}</span>
                  </span>
                  <span className="text-[11px] font-medium text-slate-500 shrink-0">
                    {tooltip.layerLabel}
                  </span>
                </div>

                <p className="mt-1.5 truncate text-[11px] text-slate-500">
                  {tooltip.pathLabel}
                </p>

                <div className="mt-2 space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Token Volume</span>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {formatCompactNumber(tooltip.tokens)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Exact Tokens</span>
                    <span className="font-mono text-[11px] text-slate-700 tabular-nums">
                      {tooltip.tokens.toLocaleString()}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Scope / Org Share</span>
                    <span className="font-mono font-semibold text-teal-700 tabular-nums">
                      {tooltip.scopeSharePct.toFixed(1)}% /{' '}
                      {tooltip.orgSharePct.toFixed(1)}%
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-slate-100 pt-1">
                    <span className="text-slate-500">Est. Monthly Spend</span>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {formatCurrency(tooltip.estimatedSpendUsd)}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="space-y-5 lg:col-span-7">
            {/* Active Path Breadcrumb & Readout */}
            <div className="border-b border-slate-100 pb-4">
              <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                {activeDetails.path.map((segment, idx) => (
                  <React.Fragment key={`${segment}-${idx}`}>
                    {idx > 0 && <span aria-hidden="true">/</span>}
                    <span
                      className={
                        idx === activeDetails.path.length - 1
                          ? 'font-semibold text-slate-900'
                          : 'text-slate-600'
                      }
                    >
                      {segment}
                    </span>
                  </React.Fragment>
                ))}
              </div>

              <div className="mt-2 flex flex-wrap items-baseline gap-4">
                <span className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                  {formatCompactNumber(activeDetails.tokens)} tokens
                </span>
                <span className="font-mono text-xs font-semibold text-teal-700 tabular-nums">
                  {activeDetails.sharePct.toFixed(1)}% of{' '}
                  {formatCompactNumber(sunburstLayout.totalTokens)}{' '}
                  {selectedDepartment === 'all' && selectedUserTier === 'all'
                    ? 'total org volume'
                    : 'scoped volume'}
                </span>
              </div>
            </div>

            {/* Child Breakdown List */}
            {activeDetails.topBreakdown.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-700">
                  Sub-Segment Breakdown
                </p>
                <div className="divide-y divide-slate-100 border-y border-slate-100">
                  {activeDetails.topBreakdown.map((item) => (
                    <div
                      key={item.label}
                      className="flex items-center justify-between py-2 text-xs"
                    >
                      <span className="font-medium text-slate-800">
                        {item.label}
                      </span>
                      <div className="flex items-center gap-4 font-mono tabular-nums">
                        <span className="text-slate-700">
                          {formatCompactNumber(item.tokens)}
                        </span>
                        <span className="w-14 text-right font-semibold text-teal-700">
                          {item.sharePct.toFixed(1)}%
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Primary Ring & Provider Legend Summary */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 pt-1">
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-700">
                  {ringDescriptor.innerLegendTitle}
                </p>
                <div className="space-y-1.5 text-xs">
                  {primaryRingSummaries.map((item) => (
                    <button
                      key={item.name}
                      type="button"
                      onClick={() =>
                        setSelectedPathKey(`${rootName} > ${item.name}`)
                      }
                      className="flex w-full items-center justify-between rounded px-1.5 py-1 text-left hover:bg-slate-50"
                    >
                      <span className="inline-flex items-center gap-2 text-slate-700">
                        <span
                          className="inline-block h-2.5 w-2.5 rounded-xs shrink-0"
                          style={{ backgroundColor: item.color }}
                        />
                        {item.name}
                      </span>
                      <span className="font-mono text-slate-600 tabular-nums">
                        {item.sharePct.toFixed(1)}%
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-700">
                  Model Providers (Outer Ring)
                </p>
                <div className="space-y-1.5 text-xs">
                  {providerTotals.map((prov) => (
                    <div
                      key={prov.name}
                      className="flex items-center justify-between px-1.5 py-1"
                    >
                      <span className="inline-flex items-center gap-2 text-slate-700">
                        <span
                          className="inline-block h-2.5 w-2.5 rounded-xs shrink-0"
                          style={{ backgroundColor: prov.color }}
                        />
                        {prov.name}
                      </span>
                      <span className="font-mono text-slate-600 tabular-nums">
                        {formatCompactNumber(prov.tokens)} (
                        {prov.sharePct.toFixed(1)}%)
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* D3 Trend Chart */}
      <div className="rounded-lg border border-slate-200 bg-white p-6 space-y-5">
        <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-teal-700" />
            <h2 className="text-base font-semibold text-slate-900">
              6-Month Executive Value Trajectory
              {selectedDepartment !== 'all' || selectedUserTier !== 'all'
                ? ` (${[
                    selectedDepartment !== 'all' ? selectedDepartment : null,
                    selectedUserTier !== 'all' ? selectedUserTier : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')})`
                : ''}
            </h2>
          </div>

          <div
            role="group"
            aria-label="Executive metric trend selector"
            className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-1"
          >
            {(['savings', 'roi', 'throughput'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMetricMode(m)}
                className={`rounded-md px-3 py-1 text-xs font-medium uppercase transition-colors whitespace-nowrap shrink-0 ${
                  metricMode === m
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {m === 'savings'
                  ? 'Monthly Savings ($)'
                  : m === 'roi'
                  ? 'Platform ROI (%)'
                  : 'Throughput (tok/s)'}
              </button>
            ))}
          </div>
        </div>

        <div ref={chartContainerRef} className="w-full overflow-x-auto">
          <svg ref={svgRef} className="mx-auto block" />
        </div>
      </div>

      {/* Recurring Weekly Scheduled Executive KPI Email Trigger */}
      <div
        id="weekly-kpi-email-schedule"
        className="rounded-lg border border-slate-200 bg-white p-6 space-y-5"
      >
        <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-2.5">
            <Mail className="mt-0.5 h-4 w-4 text-teal-700 shrink-0" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold text-slate-900">
                  Recurring Weekly Executive KPI Email Trigger
                </h2>
                <span
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                    execSchedule.enabled
                      ? 'bg-emerald-50 text-emerald-800'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {execSchedule.enabled ? (
                    <CheckCircle2 className="h-3 w-3" />
                  ) : (
                    <PauseCircle className="h-3 w-3" />
                  )}
                  {execSchedule.enabled ? 'Schedule Active' : 'Schedule Paused'}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                Automatically dispatch weekly run-rate savings, annualized ROI %, throughput efficiency, and MoM deltas to executive stakeholders.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleToggleWeeklySchedule}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              {execSchedule.enabled ? (
                <>
                  <PauseCircle className="h-3.5 w-3.5 text-slate-600" />
                  Pause Schedule
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
                  Enable Schedule
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleDownloadExecutiveEml}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5 text-teal-700" />
              Download Digest (.eml)
            </button>

            <button
              type="button"
              onClick={handleDispatchExecutiveDigestNow}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-teal-800 whitespace-nowrap shrink-0"
            >
              <Send className="h-3.5 w-3.5" />
              Dispatch KPI Digest Now
            </button>
          </div>
        </div>

        {scheduleError && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
            {scheduleError}
          </div>
        )}

        {/* Schedule Configuration Controls */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="lg:col-span-3 space-y-1.5">
            <label
              htmlFor="exec-email-day"
              className="flex items-center gap-1.5 text-xs font-medium text-slate-700"
            >
              <Calendar className="h-3.5 w-3.5 text-slate-400" />
              Weekly Dispatch Day
            </label>
            <select
              id="exec-email-day"
              value={execSchedule.dayOfWeek}
              onChange={(e) =>
                setExecSchedule((prev) => ({
                  ...prev,
                  dayOfWeek: e.target.value as WeekdayName,
                }))
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-teal-600 focus:outline-none"
            >
              {WEEKDAY_OPTIONS.map((day) => (
                <option key={day} value={day}>
                  Every {day}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2 space-y-1.5">
            <label
              htmlFor="exec-email-time"
              className="flex items-center gap-1.5 text-xs font-medium text-slate-700"
            >
              <Clock className="h-3.5 w-3.5 text-slate-400" />
              Time (UTC)
            </label>
            <input
              id="exec-email-time"
              type="time"
              value={execSchedule.timeUtc}
              onChange={(e) =>
                setExecSchedule((prev) => ({
                  ...prev,
                  timeUtc: e.target.value || '08:00',
                }))
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs font-medium text-slate-900 tabular-nums focus:border-teal-600 focus:outline-none"
            />
          </div>

          <div className="lg:col-span-7 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="exec-email-recipients"
                className="text-xs font-medium text-slate-700"
              >
                Executive Stakeholder Recipients (comma-separated)
              </label>
              <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                {parsedStakeholders.length} valid recipient
                {parsedStakeholders.length === 1 ? '' : 's'}
              </span>
            </div>
            <input
              id="exec-email-recipients"
              type="text"
              value={execSchedule.stakeholderEmails}
              onChange={(e) => {
                setScheduleError(null);
                setExecSchedule((prev) => ({
                  ...prev,
                  stakeholderEmails: e.target.value,
                }));
              }}
              placeholder="cfo@company.com, cto@company.com, vp-finops@company.com"
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
            />
          </div>
        </div>

        {/* Payload Summary & Next Dispatch Strip */}
        <div className="flex flex-col gap-3 border-y border-slate-100 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={execSchedule.includeSunburstSummary}
              onChange={(e) =>
                setExecSchedule((prev) => ({
                  ...prev,
                  includeSunburstSummary: e.target.checked,
                }))
              }
              className="h-3.5 w-3.5 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
            />
            <span>
              Include scoped Sunburst token breakdown ({activeScopeSummary})
            </span>
          </label>

          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
            <span>
              Next Dispatch:{' '}
              <strong className="font-mono text-slate-900 tabular-nums">
                {execSchedule.enabled ? nextWeeklyRunUtc : 'Paused'}
              </strong>
            </span>
            <span className="font-mono text-[11px] text-slate-500 tabular-nums">
              Payload: {formatCurrency(scopedMetrics.monthlySavingsUsd)}/mo ·{' '}
              {scopedMetrics.roiPct}% ROI · {scopedMetrics.throughputKps}k tok/s
            </span>
          </div>
        </div>

        {/* Recent KPI Email Dispatch Log */}
        <div className="space-y-2.5">
          <p className="text-xs font-semibold text-slate-700">
            Recent Executive KPI Email Dispatches
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-medium uppercase tracking-wide text-slate-500">
                  <th className="py-2 pr-4">Timestamp (UTC)</th>
                  <th className="py-2 pr-4">Trigger</th>
                  <th className="py-2 pr-4">Scope</th>
                  <th className="py-2 pr-4">Recipients</th>
                  <th className="py-2 pr-4">KPI Snapshot</th>
                  <th className="py-2 text-right">Delivery</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {execSchedule.dispatchHistory.map((item) => (
                  <tr key={item.id} className="text-slate-700">
                    <td className="py-2.5 pr-4 font-mono text-[11px] text-slate-600 tabular-nums whitespace-nowrap">
                      {item.timestampUtc}
                    </td>
                    <td className="py-2.5 pr-4 whitespace-nowrap font-medium text-slate-900">
                      {item.triggerType}
                    </td>
                    <td className="py-2.5 pr-4 whitespace-nowrap text-slate-600">
                      {item.scope}
                    </td>
                    <td
                      className="py-2.5 pr-4 max-w-[220px] truncate font-mono text-[11px] text-slate-600"
                      title={item.recipientsSummary}
                    >
                      {item.recipientsCount} ({item.recipientsSummary})
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-[11px] text-slate-700 tabular-nums whitespace-nowrap">
                      {item.savingsSnapshot} · ROI {item.roiSnapshot}
                    </td>
                    <td className="py-2.5 text-right whitespace-nowrap">
                      <span className="inline-flex items-center rounded-md bg-emerald-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-800 tabular-nums">
                        {item.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Custom KPI Threshold Alert Builder & Slack Notification Triggers */}
      <div
        id="kpi-threshold-alert-builder"
        className="rounded-lg border border-slate-200 bg-white p-6 space-y-6"
      >
        <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-2.5">
            <Bell className="mt-0.5 h-4 w-4 text-teal-700 shrink-0" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold text-slate-900">
                  Primary KPI Custom Threshold Alert Builder &amp; Slack Triggers
                </h2>
                <span
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${
                    breachedEnabledRulesCount > 0
                      ? 'bg-amber-50 text-amber-800'
                      : 'bg-emerald-50 text-emerald-800'
                  }`}
                >
                  {breachedEnabledRulesCount > 0 ? (
                    <>
                      <AlertTriangle className="h-3 w-3" />
                      {breachedEnabledRulesCount} Rule
                      {breachedEnabledRulesCount === 1 ? '' : 's'} Breached in{' '}
                      {activeScopeSummary}
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-3 w-3" />
                      All Active Rules Nominal ({activeScopeSummary})
                    </>
                  )}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                Define custom threshold guardrails on Monthly Savings, Annualized ROI %, or Throughput Efficiency and dispatch Block Kit alerts to Slack channels.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDispatchAllBreachedSlackAlerts}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <Send className="h-3.5 w-3.5" />
              Dispatch Breached Rules to Slack ({breachedEnabledRulesCount})
            </button>
          </div>
        </div>

        {/* Custom Rule Builder Form */}
        <form
          onSubmit={handleAddKpiAlertRule}
          className="space-y-4 border-b border-slate-100 pb-5"
        >
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-800">
              Create Custom KPI Threshold Rule
            </p>
            <span className="text-[11px] text-slate-500">
              Evaluated dynamically against active Department &amp; User Tier scope
            </span>
          </div>

          {alertBuilderError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs text-rose-800">
              {alertBuilderError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12">
            <div className="lg:col-span-3 space-y-1">
              <label
                htmlFor="kpi-rule-name"
                className="block text-xs font-medium text-slate-700"
              >
                Rule Name
              </label>
              <input
                id="kpi-rule-name"
                type="text"
                value={newRuleName}
                onChange={(e) => {
                  setAlertBuilderError(null);
                  setNewRuleName(e.target.value);
                }}
                placeholder="e.g. Q4 Enterprise ROI Floor"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div className="lg:col-span-3 space-y-1">
              <label
                htmlFor="kpi-rule-metric"
                className="block text-xs font-medium text-slate-700"
              >
                Primary KPI Metric
              </label>
              <select
                id="kpi-rule-metric"
                value={newRuleMetric}
                onChange={(e) => {
                  const nextMetric = e.target.value as KpiAlertMetricKey;
                  setNewRuleMetric(nextMetric);
                  if (newRuleOperator !== 'mom_below') {
                    setNewRuleThreshold(
                      String(KPI_METRIC_META[nextMetric].defaultThreshold)
                    );
                  }
                }}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-900 focus:border-teal-600 focus:outline-none"
              >
                {(Object.keys(KPI_METRIC_META) as KpiAlertMetricKey[]).map(
                  (key) => (
                    <option key={key} value={key}>
                      {KPI_METRIC_META[key].label}
                    </option>
                  )
                )}
              </select>
            </div>

            <div className="lg:col-span-2 space-y-1">
              <label
                htmlFor="kpi-rule-operator"
                className="block text-xs font-medium text-slate-700"
              >
                Condition
              </label>
              <select
                id="kpi-rule-operator"
                value={newRuleOperator}
                onChange={(e) => {
                  const nextOp = e.target.value as KpiAlertOperator;
                  setNewRuleOperator(nextOp);
                  if (nextOp === 'mom_below') {
                    setNewRuleThreshold('15');
                  } else {
                    setNewRuleThreshold(
                      String(KPI_METRIC_META[newRuleMetric].defaultThreshold)
                    );
                  }
                }}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-900 focus:border-teal-600 focus:outline-none"
              >
                {(Object.keys(KPI_OPERATOR_LABELS) as KpiAlertOperator[]).map(
                  (op) => (
                    <option key={op} value={op}>
                      {KPI_OPERATOR_LABELS[op]}
                    </option>
                  )
                )}
              </select>
            </div>

            <div className="lg:col-span-2 space-y-1">
              <label
                htmlFor="kpi-rule-threshold"
                className="block text-xs font-medium text-slate-700"
              >
                Threshold (
                {newRuleOperator === 'mom_below'
                  ? '% MoM'
                  : KPI_METRIC_META[newRuleMetric].unit}
                )
              </label>
              <input
                id="kpi-rule-threshold"
                type="number"
                step="any"
                value={newRuleThreshold}
                onChange={(e) => {
                  setAlertBuilderError(null);
                  setNewRuleThreshold(e.target.value);
                }}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs text-slate-900 tabular-nums focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div className="lg:col-span-2 space-y-1">
              <label
                htmlFor="kpi-rule-severity"
                className="block text-xs font-medium text-slate-700"
              >
                Alert Severity
              </label>
              <select
                id="kpi-rule-severity"
                value={newRuleSeverity}
                onChange={(e) =>
                  setNewRuleSeverity(e.target.value as KpiAlertSeverity)
                }
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-900 focus:border-teal-600 focus:outline-none"
              >
                <option value="critical">Critical (P1)</option>
                <option value="warning">Warning (P2)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 items-end">
            <div className="sm:col-span-3 space-y-1">
              <label
                htmlFor="kpi-rule-channel"
                className="block text-xs font-medium text-slate-700"
              >
                Target Slack Channel
              </label>
              <input
                id="kpi-rule-channel"
                type="text"
                value={newRuleSlackChannel}
                onChange={(e) => {
                  setAlertBuilderError(null);
                  setNewRuleSlackChannel(e.target.value);
                }}
                placeholder="#exec-finops-alerts"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-6 space-y-1">
              <label
                htmlFor="kpi-rule-webhook"
                className="block text-xs font-medium text-slate-700"
              >
                Slack Incoming Webhook URL
              </label>
              <input
                id="kpi-rule-webhook"
                type="url"
                value={newRuleWebhookUrl}
                onChange={(e) => {
                  setAlertBuilderError(null);
                  setNewRuleWebhookUrl(e.target.value);
                }}
                placeholder="https://hooks.slack.com/services/T000/B000/XXXX"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-3 flex justify-end">
              <button
                type="submit"
                className="inline-flex w-full sm:w-auto items-center justify-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800 whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                Add KPI Threshold Rule
              </button>
            </div>
          </div>
        </form>

        {/* Configured KPI Threshold Rules Table */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold text-slate-800">
              Configured Primary KPI Threshold Rules ({evaluatedKpiRules.length})
            </p>
            <p className="text-xs text-slate-500">
              Live values reflect active scope:{' '}
              <strong className="text-slate-800">{activeScopeSummary}</strong>
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-medium uppercase tracking-wide text-slate-500">
                  <th className="py-2 pr-4">Rule Name</th>
                  <th className="py-2 pr-4">KPI Metric &amp; Condition</th>
                  <th className="py-2 pr-4 text-right">Live Scoped Value</th>
                  <th className="py-2 pr-4">Evaluation Status</th>
                  <th className="py-2 pr-4">Slack Target</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {evaluatedKpiRules.map(
                  ({
                    rule,
                    observedLabel,
                    conditionLabel,
                    isBreached,
                  }) => (
                    <tr
                      key={rule.id}
                      className={`transition-colors ${
                        !rule.enabled
                          ? 'opacity-60'
                          : isBreached
                          ? 'bg-amber-50/30'
                          : 'hover:bg-slate-50/70'
                      }`}
                    >
                      <td className="py-3 pr-4">
                        <div className="font-medium text-slate-900">
                          {rule.name}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500">
                          Severity:{' '}
                          <span
                            className={
                              rule.severity === 'critical'
                                ? 'font-semibold text-rose-700'
                                : 'font-semibold text-amber-700'
                            }
                          >
                            {rule.severity === 'critical'
                              ? 'Critical (P1)'
                              : 'Warning (P2)'}
                          </span>
                          {rule.lastTriggeredUtc && (
                            <>
                              {' '}
                              <span aria-hidden="true">·</span> Last sent{' '}
                              <span className="font-mono tabular-nums">
                                {rule.lastTriggeredUtc}
                              </span>
                            </>
                          )}
                        </div>
                      </td>

                      <td className="py-3 pr-4 whitespace-nowrap">
                        <div className="font-medium text-slate-800">
                          {KPI_METRIC_META[rule.metric].shortLabel}
                        </div>
                        <div className="font-mono text-[11px] text-slate-600 tabular-nums">
                          Trigger if {conditionLabel}
                        </div>
                      </td>

                      <td className="py-3 pr-4 text-right font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                        {observedLabel}
                      </td>

                      <td className="py-3 pr-4 whitespace-nowrap">
                        {!rule.enabled ? (
                          <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                            Muted
                          </span>
                        ) : isBreached ? (
                          <span
                            className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                              rule.severity === 'critical'
                                ? 'bg-rose-50 text-rose-800'
                                : 'bg-amber-50 text-amber-800'
                            }`}
                          >
                            <AlertTriangle className="h-3 w-3" />
                            Breached
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                            <CheckCircle2 className="h-3 w-3" />
                            Nominal
                          </span>
                        )}
                      </td>

                      <td className="py-3 pr-4 whitespace-nowrap">
                        <div className="font-mono text-xs font-semibold text-slate-800">
                          {rule.slackChannel}
                        </div>
                        <div className="font-mono text-[11px] text-slate-400 truncate max-w-[180px]">
                          {rule.slackWebhookUrl}
                        </div>
                      </td>

                      <td className="py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              handleTriggerSlackNotificationForRule(rule.id)
                            }
                            className="inline-flex items-center gap-1 rounded-md bg-teal-700 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-teal-800 whitespace-nowrap shrink-0"
                          >
                            <Send className="h-3 w-3" />
                            Send Slack Alert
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
                            onClick={() => handleToggleKpiAlertRule(rule.id)}
                            className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50 whitespace-nowrap shrink-0"
                          >
                            {rule.enabled ? 'Mute' : 'Enable'}
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDeleteKpiAlertRule(rule.id)}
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
        </div>

        {/* Slack Block Kit Payload Inspector & Recent Slack Trigger Log */}
        <div className="grid grid-cols-1 gap-6 border-t border-slate-100 pt-5 lg:grid-cols-12">
          <div className="lg:col-span-5 space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-slate-800">
                Slack Block Kit Webhook Payload Preview
              </p>
              {inspectedEvaluatedRule && (
                <span className="font-mono text-[11px] text-teal-700">
                  {inspectedEvaluatedRule.rule.slackChannel}
                </span>
              )}
            </div>
            <pre className="max-h-56 overflow-auto rounded-lg border border-slate-200 bg-slate-900 p-3.5 font-mono text-[11px] leading-relaxed text-slate-100 tabular-nums">
              {inspectedEvaluatedRule
                ? JSON.stringify(
                    {
                      channel: inspectedEvaluatedRule.rule.slackChannel,
                      username: 'TokenOps Atlas Executive Guardrail',
                      text: `[${inspectedEvaluatedRule.rule.severity.toUpperCase()}] ${inspectedEvaluatedRule.rule.name} (${activeScopeSummary})`,
                      blocks: [
                        {
                          type: 'header',
                          text: {
                            type: 'plain_text',
                            text: `Executive KPI Alert: ${inspectedEvaluatedRule.rule.name}`,
                          },
                        },
                        {
                          type: 'section',
                          fields: [
                            {
                              type: 'mrkdwn',
                              text: `*Metric:*\n${KPI_METRIC_META[inspectedEvaluatedRule.rule.metric].label}`,
                            },
                            {
                              type: 'mrkdwn',
                              text: `*Scope:*\n${activeScopeSummary}`,
                            },
                            {
                              type: 'mrkdwn',
                              text: `*Observed Value:*\n${inspectedEvaluatedRule.observedLabel}`,
                            },
                            {
                              type: 'mrkdwn',
                              text: `*Threshold Rule:*\n${inspectedEvaluatedRule.conditionLabel}`,
                            },
                          ],
                        },
                      ],
                    },
                    null,
                    2
                  )
                : '// No KPI threshold rule selected'}
            </pre>
          </div>

          <div className="lg:col-span-7 space-y-2">
            <p className="text-xs font-semibold text-slate-800">
              Recent Slack Notification Trigger Receipts
            </p>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-medium uppercase tracking-wide text-slate-500">
                    <th className="py-2 pr-3">Timestamp</th>
                    <th className="py-2 pr-3">Rule &amp; Scope</th>
                    <th className="py-2 pr-3">Observed vs Threshold</th>
                    <th className="py-2 pr-3">Channel</th>
                    <th className="py-2 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {kpiAlertState.receipts.map((rec) => (
                    <tr key={rec.id} className="text-slate-700">
                      <td className="py-2.5 pr-3 font-mono text-[11px] text-slate-600 tabular-nums whitespace-nowrap">
                        {rec.timestampUtc}
                      </td>
                      <td className="py-2.5 pr-3">
                        <div className="font-medium text-slate-900">
                          {rec.ruleName}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {rec.scope}
                        </div>
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-[11px] text-slate-700 tabular-nums whitespace-nowrap">
                        {rec.observedLabel}{' '}
                        <span className="text-slate-400">
                          ({rec.conditionLabel})
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-xs font-medium text-slate-800 whitespace-nowrap">
                        {rec.slackChannel}
                      </td>
                      <td className="py-2.5 text-right whitespace-nowrap">
                        <span className="inline-flex items-center rounded-md bg-emerald-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-800 tabular-nums">
                          HTTP {rec.httpStatus} OK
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
