import type { ThinkingLevelMap } from "@earendil-works/pi-ai";
import { findModel, thinkingLevels } from "../../../shared/models.js";

/** Pi needs explicit mappings to forward xhigh and max for new OpenRouter IDs. */
export function routerEfforts(id: string, fallback?: ThinkingLevelMap): ThinkingLevelMap | undefined {
  const option = findModel(id);
  if (!option) return fallback;
  const map: ThinkingLevelMap = {};
  for (const level of thinkingLevels) {
    map[level] = option.thinking.includes(level) ? (level === "off" ? "none" : level) : null;
  }
  return map;
}
