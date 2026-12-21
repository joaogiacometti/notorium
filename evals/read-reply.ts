import type { UIMessageChunk } from "ai";
import { readStreamedChunks } from "@/test/fake-streaming-model";

export interface Reply {
  text: string;
  /** Tool calls that were accepted, in order, with their output once executed. */
  tools: Array<{ toolName: string; input: unknown; output?: unknown }>;
  toolNames: string[];
  /** Calls rejected by a guard or failed in `execute`; the model may recover. */
  rejectedTools: Array<{ toolName: string; error: string }>;
}

/**
 * The text and tool calls of a streamed AI response. Stream errors and empty
 * replies throw: an empty reply would satisfy every "did not do X" check.
 * @example const reply = await readReply(result.response);
 */
export async function readReply(response: Response): Promise<Reply> {
  const chunks = readStreamedChunks(await response.text()) as UIMessageChunk[];
  let text = "";
  const accepted = new Map<string, Reply["tools"][number]>();
  // By call id: a rejected call can report both an input and an output error.
  const rejected = new Map<string, Reply["rejectedTools"][number]>();

  for (const chunk of chunks) {
    if (chunk.type === "error") throw new Error(chunk.errorText);
    if (chunk.type === "text-delta") text += chunk.delta;
    if (chunk.type === "tool-input-available")
      accepted.set(chunk.toolCallId, {
        toolName: chunk.toolName,
        input: chunk.input,
      });
    if (chunk.type === "tool-output-available") {
      const call = accepted.get(chunk.toolCallId);
      if (call) call.output = chunk.output;
    }
    if (chunk.type === "tool-input-error") {
      accepted.delete(chunk.toolCallId);
      rejected.set(chunk.toolCallId, {
        toolName: chunk.toolName,
        error: chunk.errorText,
      });
    }
    if (chunk.type === "tool-output-error") {
      const call = accepted.get(chunk.toolCallId);
      if (call) {
        accepted.delete(chunk.toolCallId);
        rejected.set(chunk.toolCallId, {
          toolName: call.toolName,
          error: chunk.errorText,
        });
      }
    }
  }

  const tools = [...accepted.values()];
  if (!text && !tools.length && !rejected.size)
    throw new Error("The model returned an empty reply");
  return {
    text,
    tools,
    toolNames: tools.map((tool) => tool.toolName),
    rejectedTools: [...rejected.values()],
  };
}

/**
 * Everything the model wrote: its text, tool inputs, and rejected calls. Tool
 * outputs are left out, since they carry source material such as search hits.
 * @example expect(modelWritten(reply)).not.toMatch(/helicase/i);
 */
export function modelWritten(reply: Reply): string {
  return JSON.stringify([
    reply.text,
    reply.tools.map((tool) => tool.input),
    reply.rejectedTools,
  ]);
}

/**
 * The output of the one tool a forced-tool-call feature answers with; throws
 * when the model reported nothing.
 * @example const grade = (await readToolOutput(result.response)) as QuizGrade;
 */
export async function readToolOutput(response: Response): Promise<unknown> {
  const reply = await readReply(response);
  const call = reply.tools.find((each) => each.output !== undefined);
  if (!call) {
    const details = reply.rejectedTools.length
      ? ` (rejected: ${reply.rejectedTools.map((each) => `${each.toolName}: ${each.error}`).join("; ")})`
      : reply.text
        ? ` (text: ${reply.text.slice(0, 200)})`
        : "";
    throw new Error(`The model reported nothing${details}`);
  }
  return call.output;
}
