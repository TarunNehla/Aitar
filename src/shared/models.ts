/**
 * The models a chat can run on, and how much each one is allowed to think.
 *
 * Levels and their per-model support come from the `reasoning` block OpenRouter
 * publishes for each model, so a level offered here is one the upstream provider
 * accepts. Models whose reasoning is mandatory have no "off".
 */

export const thinkingLevels = ["off", "minimal", "low", "medium", "high", "xhigh", "max"] as const;

export type ThinkingLevel = (typeof thinkingLevels)[number];

export interface ModelOption {
  group: string;
  id: string;
  label: string;
  /** Accepted levels, weakest first. */
  thinking: readonly ThinkingLevel[];
  defaultThinking: ThinkingLevel;
}

// Run pnpm models:check before publishing a catalog change.
export const modelCatalog: readonly ModelOption[] = [
  {
    group: "xAI",
    id: "x-ai/grok-4.7",
    label: "Grok 4.7",
    thinking: ["low", "medium", "high", "xhigh"],
    defaultThinking: "high",
  },
  {
    group: "OpenAI",
    id: "openai/gpt-6.3-astra",
    label: "GPT-6.3 Astra",
    thinking: ["low", "medium", "high", "xhigh", "max"],
    defaultThinking: "medium",
  },
  {
    group: "OpenAI",
    id: "openai/gpt-6.2-astra-pro",
    label: "GPT-6.2 Astra Pro",
    thinking: ["low", "medium", "high", "xhigh", "max"],
    defaultThinking: "medium",
  },
  {
    group: "OpenAI",
    id: "openai/gpt-6.2-sol",
    label: "GPT-6.2 Sol",
    thinking: ["low", "medium", "high", "xhigh", "max"],
    defaultThinking: "medium",
  },
  {
    group: "Anthropic",
    id: "anthropic/claude-fable-5.2",
    label: "Claude Fable 5.2",
    thinking: ["low", "medium", "high", "xhigh", "max"],
    defaultThinking: "high",
  },
  {
    group: "Anthropic",
    id: "anthropic/claude-opus-5.5",
    label: "Claude Opus 5.5",
    thinking: ["low", "medium", "high", "xhigh", "max"],
    defaultThinking: "high",
  },
  {
    group: "Anthropic",
    id: "anthropic/claude-sonnet-5.5",
    label: "Claude Sonnet 5.5",
    thinking: ["low", "medium", "high", "xhigh", "max"],
    defaultThinking: "high",
  },
  {
    group: "Anthropic",
    id: "anthropic/claude-haiku-5.5",
    label: "Claude Haiku 5.5",
    thinking: ["off", "low", "medium", "high", "xhigh", "max"],
    defaultThinking: "medium",
  },
  {
    group: "Google",
    id: "google/gemini-helium",
    label: "Gemini Helium",
    thinking: ["minimal", "low", "medium", "high", "xhigh"],
    defaultThinking: "medium",
  },
  {
    group: "Google",
    id: "google/gemini-4-neon",
    label: "Gemini 4 Neon",
    thinking: ["low", "medium", "high", "xhigh"],
    defaultThinking: "medium",
  },
  {
    group: "Google",
    id: "google/gemini-4-carbon",
    label: "Gemini 4 Carbon",
    thinking: ["low", "medium", "high"],
    defaultThinking: "medium",
  },
  {
    group: "Google",
    id: "google/gemini-4-argon",
    label: "Gemini 4 Argon",
    thinking: ["low", "medium", "high"],
    defaultThinking: "medium",
  },
  {
    group: "Google",
    id: "google/gemini-3.8-flash",
    label: "Gemini 3.8 Flash",
    thinking: ["low", "medium", "high"],
    defaultThinking: "medium",
  },
  {
    group: "Google",
    id: "google/gemini-3.5-flash-lite",
    label: "Gemini 3.5 Flash Lite",
    thinking: ["minimal", "low", "medium", "high"],
    defaultThinking: "minimal",
  },
  {
    group: "DeepSeek",
    id: "deepseek/deepseek-v4.1-flash-1214",
    label: "DeepSeek V4.1 Flash 1214",
    thinking: ["off", "low", "high", "max"],
    defaultThinking: "high",
  },
  {
    group: "DeepSeek",
    id: "deepseek/deepseek-v4-pro-0813",
    label: "DeepSeek V4 Pro 0813",
    thinking: ["off", "low", "high", "max"],
    defaultThinking: "high",
  },
  {
    group: "Z.ai",
    id: "z-ai/glm-5.4",
    label: "GLM 5.4",
    thinking: ["low", "high", "max"],
    defaultThinking: "max",
  },
  {
    group: "Z.ai",
    id: "z-ai/glm-5.3-flashx",
    label: "GLM 5.3 FlashX",
    thinking: ["low", "high", "max"],
    defaultThinking: "max",
  },
  {
    group: "Z.ai",
    id: "z-ai/glm-5.3-flash",
    label: "GLM 5.3 Flash",
    thinking: ["low", "high", "max"],
    defaultThinking: "max",
  },
  {
    group: "Moonshot AI",
    id: "moonshotai/kimi-k3.1-pro",
    label: "Kimi K3.1 Pro",
    thinking: ["off", "low", "high", "max"],
    defaultThinking: "max",
  },
  {
    group: "Qwen",
    id: "qwen/qwen4-max",
    label: "Qwen4 Max",
    thinking: ["off", "low", "high", "xhigh"],
    defaultThinking: "high",
  },
  {
    group: "Qwen",
    id: "qwen/qwen4-35b-a3b",
    label: "Qwen4 35B A3B",
    thinking: ["off", "low", "high", "xhigh"],
    defaultThinking: "high",
  },
  {
    group: "MiniMax",
    id: "minimax/minimax-m4",
    label: "MiniMax M4",
    thinking: ["low", "medium", "high", "xhigh", "max"],
    defaultThinking: "max",
  },
  {
    group: "Mistral",
    id: "mistralai/mistral-5-flash",
    label: "Mistral 5 Flash",
    thinking: ["low", "high", "max"],
    defaultThinking: "high",
  },
  {
    group: "Mistral",
    id: "mistralai/mistral-5-nano",
    label: "Mistral 5 Nano",
    thinking: ["low", "high", "max"],
    defaultThinking: "high",
  },
  {
    group: "Earlier versions",
    id: "z-ai/glm-5.3",
    label: "GLM 5.3",
    thinking: ["low", "high", "max"],
    defaultThinking: "max",
  },
  {
    group: "Earlier versions",
    id: "deepseek/deepseek-v4-flash-0731",
    label: "DeepSeek V4 Flash 0731",
    thinking: ["off", "low", "high", "max"],
    defaultThinking: "high",
  },
];

export const modelGroups = [...new Set(modelCatalog.map((m) => m.group))].map((group) => ({
  group,
  options: modelCatalog.filter((m) => m.group === group),
}));

export const thinkingLabels: Record<ThinkingLevel, string> = {
  off: "Off",
  minimal: "Minimal",
  low: "Low",
  medium: "Medium",
  high: "High",
  xhigh: "Very high",
  max: "Max",
};

export const defaultModelId = "z-ai/glm-5.3-flash";

export function findModel(modelId: string): ModelOption | undefined {
  return modelCatalog.find((option) => option.id === modelId);
}

export function isThinkingLevel(value: unknown): value is ThinkingLevel {
  return thinkingLevels.includes(value as ThinkingLevel);
}

/** Narrows a level read back from storage or an API payload. */
export function asThinkingLevel(value: unknown): ThinkingLevel {
  return isThinkingLevel(value) ? value : "medium";
}

/** Levels to offer for a model. An unlisted model keeps every level, since its limits are unknown. */
export function thinkingLevelsFor(modelId: string): readonly ThinkingLevel[] {
  return findModel(modelId)?.thinking ?? thinkingLevels;
}

export function defaultThinkingLevelFor(modelId: string): ThinkingLevel {
  return findModel(modelId)?.defaultThinking ?? "medium";
}

/**
 * The nearest level a model actually accepts, reaching up before down so a request
 * for more thinking is never quietly answered with less. Keeps sessions written
 * against an older catalog — or a model swapped mid-chat — from sending a rejected effort.
 */
export function resolveThinkingLevel(modelId: string, requested: ThinkingLevel): ThinkingLevel {
  const supported = thinkingLevelsFor(modelId);
  if (supported.includes(requested)) return requested;

  const wanted = thinkingLevels.indexOf(requested);
  for (let index = wanted + 1; index < thinkingLevels.length; index++) {
    const level = thinkingLevels[index] as ThinkingLevel;
    if (supported.includes(level)) return level;
  }
  for (let index = wanted - 1; index >= 0; index--) {
    const level = thinkingLevels[index] as ThinkingLevel;
    if (supported.includes(level)) return level;
  }
  return defaultThinkingLevelFor(modelId);
}
