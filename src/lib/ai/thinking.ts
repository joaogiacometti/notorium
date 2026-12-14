import type { AiReasoningEffort, ResolvedAiSettings } from "@/lib/ai/config";

/**
 * Settings for a feature that needs thinking: `effort` when the instance
 * turned thinking off, otherwise the configured level.
 *
 * @example getAiModel(withThinking(settings, "low"));
 */
export function withThinking(
  settings: ResolvedAiSettings,
  effort: Exclude<AiReasoningEffort, "none">,
): ResolvedAiSettings {
  return settings.reasoningEffort === "none"
    ? { ...settings, reasoningEffort: effort }
    : settings;
}
