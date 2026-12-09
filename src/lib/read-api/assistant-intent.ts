import {
  DefaultChatTransport,
  readUIMessageStream,
  type UIMessage,
  type UIMessageChunk,
} from "ai";

/**
 * Send a one-off intent to the shared AI streaming endpoint and read its whole
 * reply. A refused request throws the route's error body as the message, for
 * `readAssistantErrorMessage`.
 *
 * @example
 * const { reply, finishReason } = await readAssistantIntentReply({ intent: "explain-selection", selection });
 */
export async function readAssistantIntentReply(
  body: { intent: string } & Record<string, unknown>,
  signal?: AbortSignal,
): Promise<{ reply?: UIMessage; finishReason?: string }> {
  const transport = new DefaultChatTransport({
    api: "/api/assistant/chat",
    prepareSendMessagesRequest: () => ({ body }),
  });
  const stream = await transport.sendMessages({
    trigger: "submit-message",
    // The request body above replaces the chat fields; nothing reads this id.
    chatId: body.intent,
    messageId: undefined,
    messages: [],
    abortSignal: signal,
  });
  let reply: UIMessage | undefined;
  let finishReason: string | undefined;
  const checkedStream = stream.pipeThrough(
    new TransformStream<UIMessageChunk, UIMessageChunk>({
      transform(chunk, controller) {
        if (chunk.type === "finish") finishReason = chunk.finishReason;
        controller.enqueue(chunk);
      },
    }),
  );
  for await (const message of readUIMessageStream({
    stream: checkedStream,
    terminateOnError: true,
  })) {
    reply = message;
  }
  signal?.throwIfAborted();
  return { reply, finishReason };
}

/**
 * Send a one-off intent whose answer is a server-run tool call, and return
 * that tool's output, or `undefined` when the reply ended without it.
 *
 * @example
 * const output = await readAssistantToolOutput(body, "reportTriage");
 */
export async function readAssistantToolOutput(
  body: { intent: string } & Record<string, unknown>,
  toolName: string,
  signal?: AbortSignal,
): Promise<unknown> {
  const { reply } = await readAssistantIntentReply(body, signal);
  const part = reply?.parts.find(
    (candidate) =>
      candidate.type === `tool-${toolName}` &&
      "state" in candidate &&
      candidate.state === "output-available",
  );
  return part && "output" in part ? part.output : undefined;
}
