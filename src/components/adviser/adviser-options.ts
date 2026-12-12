export const adviserOptions = {
  volume: [
    ["pilot", "Pilot"],
    ["moderate", "Moderate"],
    ["high", "High"],
    ["very-high", "Very high"],
  ],
  contextSize: [
    ["small", "Small"],
    ["medium", "Medium"],
    ["large", "Large"],
    ["very-large", "Very large"],
  ],
  latency: [
    ["interactive", "Interactive"],
    ["seconds", "Seconds"],
    ["minutes", "Minutes"],
    ["batch", "Batch"],
  ],
  risk: [
    ["low", "Low"],
    ["medium", "Medium"],
    ["high", "High"],
    ["regulated", "Regulated"],
  ],
  priority: [
    ["lowest-cost", "Lowest cost"],
    ["balanced", "Balanced"],
    ["highest-quality", "Highest quality"],
  ],
} as const;
