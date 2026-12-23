export interface GpuHardwarePreset {
  id: string;
  label: string;
  vramGb: number;
  hourlyRateUsd: number;
  typicalTokPerSecPerGpu: number;
  recommendedGpusPerReplica: number;
}

export const GPU_HARDWARE_PRESETS: readonly GpuHardwarePreset[] = [
  {
    id: "h100-80gb",
    label: "NVIDIA H100 80GB SXM",
    vramGb: 80,
    hourlyRateUsd: 2.85,
    typicalTokPerSecPerGpu: 95,
    recommendedGpusPerReplica: 4,
  },
  {
    id: "h200-141gb",
    label: "NVIDIA H200 141GB",
    vramGb: 141,
    hourlyRateUsd: 3.75,
    typicalTokPerSecPerGpu: 125,
    recommendedGpusPerReplica: 2,
  },
  {
    id: "b200-192gb",
    label: "NVIDIA B200 192GB",
    vramGb: 192,
    hourlyRateUsd: 5.9,
    typicalTokPerSecPerGpu: 210,
    recommendedGpusPerReplica: 2,
  },
  {
    id: "a100-80gb",
    label: "NVIDIA A100 80GB",
    vramGb: 80,
    hourlyRateUsd: 1.65,
    typicalTokPerSecPerGpu: 55,
    recommendedGpusPerReplica: 4,
  },
];

export interface GpuBreakEvenInput {
  gpusPerReplica: number;
  replicas: number;
  gpuHourlyRateUsd: number;
  sustainedUtilizationPct: number;
  throughputTokPerSecPerGpu: number;
  monthlyOpsOverheadUsd: number;
  monthlyTokenVolumeMillions: number;
  inputSharePct: number;
  hostedInputUsdPerMtok: number;
  hostedOutputUsdPerMtok: number;
  enterpriseDiscountPct: number;
}

export interface GpuUtilizationPoint {
  utilizationPct: number;
  selfHostedPerMtokUsd: number;
  hostedBlendedPerMtokUsd: number;
  capacityMillions: number;
}

export interface GpuBreakEvenResult {
  totalGpus: number;
  monthlyGpuComputeUsd: number;
  totalMonthlySelfHostedUsd: number;
  monthlyHostedApiUsd: number;
  monthlySavingsUsd: number;
  effectiveCapacityMillionTokens: number;
  fleetUtilizationNeededPct: number;
  overCapacity: boolean;
  selfHostedEffectivePerMtokUsd: number;
  hostedBlendedPerMtokUsd: number;
  breakEvenMillionTokensPerMonth: number | null;
  verdict: "self-hosted-wins" | "hosted-wins" | "near-parity";
  utilizationCurve: GpuUtilizationPoint[];
}

const HOURS_PER_MONTH = 730;
const SECONDS_PER_MONTH = 730 * 3600;

export function calculateGpuApiBreakEven(input: GpuBreakEvenInput): GpuBreakEvenResult {
  const gpusPerReplica = Math.max(1, Math.round(input.gpusPerReplica));
  const replicas = Math.max(1, Math.round(input.replicas));
  const totalGpus = gpusPerReplica * replicas;
  const gpuRate = Math.max(0.1, input.gpuHourlyRateUsd);
  const utilization = Math.min(100, Math.max(5, input.sustainedUtilizationPct));
  const tokPerSec = Math.max(5, input.throughputTokPerSecPerGpu);
  const opsUsd = Math.max(0, input.monthlyOpsOverheadUsd);
  const volumeM = Math.max(1, input.monthlyTokenVolumeMillions);
  const inputShare = Math.min(100, Math.max(0, input.inputSharePct)) / 100;
  const outputShare = 1 - inputShare;
  const discountFactor = 1 - Math.min(60, Math.max(0, input.enterpriseDiscountPct)) / 100;

  const hostedBlendedPerMtokUsd =
    (Math.max(0, input.hostedInputUsdPerMtok) * inputShare +
      Math.max(0, input.hostedOutputUsdPerMtok) * outputShare) *
    discountFactor;

  const monthlyGpuComputeUsd = totalGpus * gpuRate * HOURS_PER_MONTH;
  const totalMonthlySelfHostedUsd = monthlyGpuComputeUsd + opsUsd;

  const theoreticalMaxMtok = (totalGpus * tokPerSec * SECONDS_PER_MONTH) / 1_000_000;
  const effectiveCapacityMillionTokens = theoreticalMaxMtok * (utilization / 100);
  const overCapacity = volumeM > effectiveCapacityMillionTokens;
  const fleetUtilizationNeededPct =
    theoreticalMaxMtok > 0 ? Math.min(999, (volumeM / theoreticalMaxMtok) * 100) : 999;

  const billedSelfHostedTokensM = Math.max(1, volumeM);
  const selfHostedEffectivePerMtokUsd = totalMonthlySelfHostedUsd / billedSelfHostedTokensM;
  const monthlyHostedApiUsd = volumeM * hostedBlendedPerMtokUsd;
  const monthlySavingsUsd = monthlyHostedApiUsd - totalMonthlySelfHostedUsd;

  const breakEvenMillionTokensPerMonth =
    hostedBlendedPerMtokUsd > 0 ? totalMonthlySelfHostedUsd / hostedBlendedPerMtokUsd : null;

  const relativeDiff =
    monthlyHostedApiUsd > 0 ? Math.abs(monthlySavingsUsd) / monthlyHostedApiUsd : 0;
  const verdict: GpuBreakEvenResult["verdict"] =
    overCapacity || monthlySavingsUsd < 0
      ? relativeDiff < 0.05 && !overCapacity
        ? "near-parity"
        : "hosted-wins"
      : relativeDiff < 0.05
        ? "near-parity"
        : "self-hosted-wins";

  const utilizationCurve: GpuUtilizationPoint[] = [20, 40, 60, 80, 100].map((pct) => {
    const capM = Math.max(1, theoreticalMaxMtok * (pct / 100));
    return {
      utilizationPct: pct,
      selfHostedPerMtokUsd: Number((totalMonthlySelfHostedUsd / capM).toFixed(2)),
      hostedBlendedPerMtokUsd: Number(hostedBlendedPerMtokUsd.toFixed(2)),
      capacityMillions: Number(capM.toFixed(1)),
    };
  });

  return {
    totalGpus,
    monthlyGpuComputeUsd,
    totalMonthlySelfHostedUsd,
    monthlyHostedApiUsd,
    monthlySavingsUsd,
    effectiveCapacityMillionTokens,
    fleetUtilizationNeededPct,
    overCapacity,
    selfHostedEffectivePerMtokUsd,
    hostedBlendedPerMtokUsd,
    breakEvenMillionTokensPerMonth,
    verdict,
    utilizationCurve,
  };
}
