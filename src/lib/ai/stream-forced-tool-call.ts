import "server-only";

import type { Tool } from "ai";
import type { ResolvedAiSettings } from "@/lib/ai/config";
import { streamChatResponse } from "@/lib/ai/stream-chat";
import { acquireUserAiSettings } from "@/lib/ai/user-ai-access";
import { LIMITS } from "@/lib/config/limits";
import { actionError } from "@/lib/server/server-action-errors";

/**
 * One model call on the user's daily assistant budget whose only answer is a
 * call to `toolName`; the tool's server-side output is the result, streamed
 * to the client.
 *
 * @example
 * return streamForcedToolCall({ userId, logScope, instructions, text, maxOutputTokens, toolName, tool });
 */
export async function streamForcedToolCall({
  userId,
  adjustSettings = (settings) => settings,
  logScope,
  instructions,
  text,
  maxOutputTokens,
  toolName,
  tool,
  abortSignal,
}: {
  userId: string;
  adjustSettings?: (settings: ResolvedAiSettings) => ResolvedAiSettings;
  logScope: string;
  instructions: string;
  text: string;
  maxOutputTokens: number;
  toolName: string;
  tool: Tool;
  abortSignal?: AbortSignal;
}) {
  const access = await acquireUserAiSettings(userId, {
    prefix: LIMITS.aiAssistantRateLimitPrefix,
    limit: LIMITS.aiAssistantRateLimitPerDay,
  });
  if (!access.granted) {
    return actionError("limits.aiAssistantPerDay");
  }

  const response = await streamChatResponse({
    settings: adjustSettings(access.settings),
    logScope,
    instructions,
    messages: [{ id: toolName, role: "user", parts: [{ type: "text", text }] }],
    maxOutputTokens,
    tools: { [toolName]: tool },
    toolChoice: { type: "tool", toolName },
    stopAfterTools: [toolName],
    abortSignal,
  });
  return { success: true as const, response };
}
