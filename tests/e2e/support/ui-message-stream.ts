import type { Route } from "@playwright/test";
import type { UIMessageChunk } from "ai";

/**
 * Answers an intercepted AI request with `chunks` as the AI SDK's UI message
 * stream, the way `/api/assistant/chat` streams a reply.
 *
 * @example await fulfillUIMessageStream(route, [{ type: "start" }, { type: "finish" }]);
 */
export async function fulfillUIMessageStream(
  route: Route,
  chunks: UIMessageChunk[],
): Promise<void> {
  await route.fulfill({
    status: 200,
    contentType: "text/event-stream",
    headers: { "x-vercel-ai-ui-message-stream": "v1" },
    body: `${chunks.map((chunk) => `data: ${JSON.stringify(chunk)}\n\n`).join("")}data: [DONE]\n\n`,
  });
}
