/**
 * Browser-safe KV-Cache VRAM, Quantization & Concurrency Hardware Sizer.
 * Follows AGENTS.md: never treats unavailable self-hosted token prices as zero —
 * derives implied $/1M tokens strictly from user-supplied GPU rate, utilization,
 * and expected throughput (returning null when throughput or utilization is zero).
 */

export type QuantizationMode = "fp16" | "fp8" | "int4";

export interface GpuHardwarePreset {
  id: string;
  label: string;
  vramPerGpuGb: number;
  defaultHourlyUsd: number;
  bandwidthTbPerSec: number;
}

export interface ModelArchPreset {
  id: string;
  label: string;
  paramsBillions: number;
  layers: number;
  kvHeads: number;
  headDim: number;
  defaultThroughputTokPerSecPerGpu: number;
}

export const GPU_HARDWARE_PRESETS: readonly GpuHardwarePreset[] = [
  {
    id: "h100-80",
    label: "NVIDIA H100 SXM (80 GB)",
    vramPerGpuGb: 80,
    defaultHourlyUsd: 2.95,
    bandwidthTbPerSec: 3.35,
  },
  {
    id: "h200-141",
    label: "NVIDIA H200 (141 GB)",
    vramPerGpuGb: 141,
    defaultHourlyUsd: 3.85,
    bandwidthTbPerSec: 4.8,
  },
  {
    id: "b200-192",
    label: "NVIDIA B200 (192 GB)",
    vramPerGpuGb: 192,
    defaultHourlyUsd: 5.5,
    bandwidthTbPerSec: 8.0,
  },
  {
    id: "mi300x-192",
    label: "AMD MI300X (192 GB)",
    vramPerGpuGb: 192,
    defaultHourlyUsd: 3.2,
    bandwidthTbPerSec: 5.3,
  },
  {
    id: "a100-80",
    label: "NVIDIA A100 (80 GB)",
    vramPerGpuGb: 80,
    defaultHourlyUsd: 1.65,
    bandwidthTbPerSec: 2.0,
  },
];

export const MODEL_ARCH_PRESETS: readonly ModelArchPreset[] = [
  {
    id: "llama-8b",
    label: "8B Dense (GQA-8)",
    paramsBillions: 8,
    layers: 32,
    kvHeads: 8,
    headDim: 128,
    defaultThroughputTokPerSecPerGpu: 3_800,
  },
  {
    id: "qwen-32b",
    label: "32B Dense (GQA-8)",
    paramsBillions: 32,
    layers: 64,
    kvHeads: 8,
    headDim: 128,
    defaultThroughputTokPerSecPerGpu: 1_450,
  },
  {
    id: "llama-70b",
    label: "70B Dense (GQA-8)",
    paramsBillions: 70,
    layers: 80,
    kvHeads: 8,
    headDim: 128,
    defaultThroughputTokPerSecPerGpu: 720,
  },
  {
    id: "deepseek-r1-671b",
    label: "671B MoE (MLA/Compressed)",
    paramsBillions: 671,
    layers: 61,
    kvHeads: 4,
    headDim: 128,
    defaultThroughputTokPerSecPerGpu: 110,
  },
];

export const QUANT_BYTES_PER_PARAM: Record<
  QuantizationMode,
  { label: string; bytes: number; kvBytes: number }
> = {
  fp16: { label: "FP16 / BF16 (2.0 B/param)", bytes: 2.0, kvBytes: 2.0 },
  fp8: { label: "FP8 (1.0 B/param + FP8 KV)", bytes: 1.0, kvBytes: 1.0 },
  int4: { label: "AWQ / INT4 (0.55 B/param + FP8 KV)", bytes: 0.55, kvBytes: 1.0 },
};

export interface KvCacheSizerInput {
  gpuId: string;
  gpuCount: number;
  hourlyUsdPerGpu: number;
  modelArchId: string;
  quantization: QuantizationMode;
  targetContextTokens: number;
  targetConcurrency: number;
  utilizationPct: number;
  expectedTokPerSecPerGpu: number;
  activationOverheadPct: number;
}

export interface KvCacheSizerResult {
  gpu: GpuHardwarePreset;
  arch: ModelArchPreset;
  totalClusterVramGb: number;
  modelWeightsVramGb: number;
  activationOverheadGb: number;
  kvCachePerSeqGb: number;
  totalKvCacheRequiredGb: number;
  totalVramRequiredGb: number;
  headroomVramGb: number;
  fitsInCluster: boolean;
  maxSupportedConcurrency: number;
  recommendedMinGpus: number;
  hourlyClusterCostUsd: number;
  monthlyClusterCostUsd: number;
  impliedUsdPerMillionTokens: number | null;
}

export const DEFAULT_KV_CACHE_INPUT: KvCacheSizerInput = {
  gpuId: "h100-80",
  gpuCount: 2,
  hourlyUsdPerGpu: 2.95,
  modelArchId: "llama-70b",
  quantization: "fp8",
  targetContextTokens: 16_384,
  targetConcurrency: 24,
  utilizationPct: 55,
  expectedTokPerSecPerGpu: 720,
  activationOverheadPct: 12,
};

export function calculateKvCacheSizing(input: KvCacheSizerInput): KvCacheSizerResult {
  const gpu = GPU_HARDWARE_PRESETS.find((g) => g.id === input.gpuId) ?? GPU_HARDWARE_PRESETS[0];
  const arch = MODEL_ARCH_PRESETS.find((a) => a.id === input.modelArchId) ?? MODEL_ARCH_PRESETS[2];
  const quant = QUANT_BYTES_PER_PARAM[input.quantization] ?? QUANT_BYTES_PER_PARAM.fp8;

  const gpuCount = Math.max(1, Math.round(input.gpuCount));
  const contextTokens = Math.max(256, Math.round(input.targetContextTokens));
  const concurrency = Math.max(1, Math.round(input.targetConcurrency));
  const overheadFrac = Math.min(40, Math.max(5, input.activationOverheadPct)) / 100;

  const totalClusterVramGb = gpuCount * gpu.vramPerGpuGb;
  // 1B params * bytes/param ≈ GB (using 1e9 decimal bytes converted to GiB-like 1.074 factor ≈ 0.931)
  const modelWeightsVramGb = (arch.paramsBillions * 1e9 * quant.bytes) / 1024 ** 3;
  // KV cache per token: 2 (K & V) * layers * kvHeads * headDim * kvBytes
  const kvBytesPerToken = 2 * arch.layers * arch.kvHeads * arch.headDim * quant.kvBytes;
  const kvCachePerSeqGb = (kvBytesPerToken * contextTokens) / 1024 ** 3;
  const totalKvCacheRequiredGb = kvCachePerSeqGb * concurrency;
  const activationOverheadGb = (modelWeightsVramGb + totalKvCacheRequiredGb) * overheadFrac;
  const totalVramRequiredGb = modelWeightsVramGb + totalKvCacheRequiredGb + activationOverheadGb;
  const headroomVramGb = totalClusterVramGb - totalVramRequiredGb;
  const fitsInCluster = headroomVramGb >= 0;

  const usableVramAfterWeights = totalClusterVramGb / (1 + overheadFrac) - modelWeightsVramGb;
  const maxSupportedConcurrency =
    usableVramAfterWeights > 0 && kvCachePerSeqGb > 0
      ? Math.floor(usableVramAfterWeights / kvCachePerSeqGb)
      : 0;

  const recommendedMinGpus = Math.max(1, Math.ceil(totalVramRequiredGb / gpu.vramPerGpuGb));

  const hourlyClusterCostUsd = gpuCount * Math.max(0, input.hourlyUsdPerGpu);
  const monthlyClusterCostUsd = hourlyClusterCostUsd * 730;

  const effectiveUtil = Math.min(100, Math.max(0, input.utilizationPct)) / 100;
  const effectiveTokPerSec = gpuCount * Math.max(0, input.expectedTokPerSecPerGpu) * effectiveUtil;
  const tokensPerHour = effectiveTokPerSec * 3_600;

  // Per AGENTS.md: return null rather than zero if self-hosted throughput/utilization unavailable
  const impliedUsdPerMillionTokens =
    tokensPerHour > 0 && hourlyClusterCostUsd > 0
      ? (hourlyClusterCostUsd / tokensPerHour) * 1_000_000
      : null;

  return {
    gpu,
    arch,
    totalClusterVramGb,
    modelWeightsVramGb,
    activationOverheadGb,
    kvCachePerSeqGb,
    totalKvCacheRequiredGb,
    totalVramRequiredGb,
    headroomVramGb,
    fitsInCluster,
    maxSupportedConcurrency,
    recommendedMinGpus,
    hourlyClusterCostUsd,
    monthlyClusterCostUsd,
    impliedUsdPerMillionTokens,
  };
}
