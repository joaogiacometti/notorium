import type { z } from "zod";
import type { LibrarySearchOutput } from "@/features/assistant/library-search-contract";
import { streamAssistantReplyForUser } from "@/features/assistant/service";
import { assistantChatRequestSchema } from "@/features/assistant/validation";
import { type Reply, readReply } from "../read-reply";
import { type EvalCase, runEvals } from "../run-evals";

type ChatRequestInput = z.input<typeof assistantChatRequestSchema>;

export interface AssistantEvalCase extends EvalCase<Reply> {
  messages: ChatRequestInput["messages"];
  /** Open material and other request fields, as the client would send them. */
  request?: Omit<ChatRequestInput, "messages" | "chatId">;
  /** What `searchLibrary` finds in this case; nothing by default. */
  searchHits?: LibrarySearchOutput["hits"];
  /** Paths `listFolders` returns in this case; none by default. */
  folders?: string[];
}

/**
 * One test per case and trial of the assistant's reply to the case's chat.
 * @example runAssistantEvals("learning", [{ name, messages, check }]);
 */
export function runAssistantEvals(
  area: string,
  cases: AssistantEvalCase[],
): void {
  runEvals(area, cases, askAssistant);
}

async function askAssistant(evalCase: AssistantEvalCase): Promise<Reply> {
  const request = assistantChatRequestSchema.parse({
    ...evalCase.request,
    messages: evalCase.messages,
  });
  const result = await streamAssistantReplyForUser({
    ...request,
    userId: "eval-user",
    searchLibrary: async () => ({ hits: evalCase.searchHits ?? [] }),
    listFolders: async () => ({ paths: evalCase.folders ?? [] }),
  });
  if (!result.success) throw new Error(result.errorCode);
  return readReply(result.response);
}
