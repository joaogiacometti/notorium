import "server-only";

import type { Tool } from "ai";
import { type ResolvedAiSettings, resolveAiSettings } from "@/lib/ai/config";
import { streamChatResponse } from "@/lib/ai/stream-chat";

/**
 * Require a single call to `toolName` and stream its server-side result.
 *
 * @example
 * return streamForcedToolCall({ logScope, instructions, text, maxOutputTokens, toolName, tool });
 */
export async function streamForcedToolCall({
  adjustSettings = (settings) => settings,
  logScope,
  instructions,
  text,
  maxOutputTokens,
  toolName,
  tool,
  maxModelSteps = 1,
  abortSignal,
}: {
  adjustSettings?: (settings: ResolvedAiSettings) => ResolvedAiSettings;
  logScope: string;
  instructions: string;
  text: string;
  maxOutputTokens: number;
  toolName: string;
  tool: Tool;
  maxModelSteps?: number;
  abortSignal?: AbortSignal;
}) {
  const response = await streamChatResponse({
    settings: adjustSettings(resolveAiSettings()),
    logScope,
    instructions,
    messages: [{ id: toolName, role: "user", parts: [{ type: "text", text }] }],
    maxOutputTokens,
    tools: { [toolName]: tool },
    toolChoice: { type: "tool", toolName },
    maxModelSteps,
    stopAfterTools: [toolName],
    abortSignal,
  });
  return { success: true as const, response };
}
