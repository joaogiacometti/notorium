import type {
  ExplanationSelection,
  SelectionExplanation,
} from "@/features/assistant/selection-explanation-contract";
import { readAssistantIntentReply } from "@/lib/read-api/assistant-intent";
import { actionError } from "@/lib/server/server-action-errors";

/** Read a transient explanation through the shared AI streaming endpoint. */
export async function fetchSelectionExplanation(
  selection: ExplanationSelection,
  signal?: AbortSignal,
): Promise<SelectionExplanation> {
  const { reply, finishReason } = await readAssistantIntentReply(
    { intent: "explain-selection", selection },
    signal,
  );
  const text = reply?.parts
    .filter((part) => part.type === "text")
    .map((part) => part.text)
    .join("")
    .trim();
  if (finishReason !== "stop" || !text) {
    throw new Error(
      JSON.stringify(actionError("assistant.explanationUnavailable")),
    );
  }
  return { text };
}
