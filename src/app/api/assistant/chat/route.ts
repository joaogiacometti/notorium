import { z } from "zod";
import { streamSelectionExplanationForUser } from "@/features/assistant/selection-explanation";
import { selectionExplanationRequestSchema } from "@/features/assistant/selection-explanation-contract";
import { streamAssistantReplyForUser } from "@/features/assistant/service";
import { assistantChatRequestSchema } from "@/features/assistant/validation";
import {
  flashcardTriageRequestSchema,
  triageDraftRequestSchema,
} from "@/features/flashcard-triage/contract";
import {
  streamFlashcardTriageForUser,
  streamTriageDraftsForUser,
} from "@/features/flashcard-triage/service";
import { streamQuizGradeForUser } from "@/features/quizzes/grading";
import { quizGradeRequestSchema } from "@/features/quizzes/grading-contract";
import { getOptionalSession } from "@/lib/auth/auth";
import { logServerFailure } from "@/lib/server/log-failure";
import { actionError, type ErrorCode } from "@/lib/server/server-action-errors";

// The study assistant streams through this route handler rather than a Server
// Action: Server Actions run one at a time per client (a reply in flight would
// queue every other write behind it) and cannot stream a response body. It is
// the one sanctioned streaming AI endpoint; see AGENTS.md and
// docs/architecture.md. Besides chat it serves one-shot intents (selection
// explanations, flashcard triage and its drafts, quiz answer grades). It writes nothing:
// authenticate, validate, delegate.
export async function POST(request: Request): Promise<Response> {
  const session = await getOptionalSession();
  if (!session) {
    return Response.json(actionError("auth.forbidden"), { status: 401 });
  }

  const parsed = parseRequest(await readJsonOrNull(request));
  if (!parsed.success) {
    return Response.json(actionError("assistant.invalidData"), { status: 400 });
  }

  try {
    const userId = session.user.id;
    const input = parsed.data;
    const result =
      "intent" in input
        ? await streamIntent(userId, input, request.signal)
        : await streamAssistantReplyForUser({
            userId,
            messages: input.messages,
            chatId: input.chatId,
            draft: input.draft,
            documentDraft: input.documentDraft,
            context: input.context,
            bypassLearning: input.bypassLearning,
            historyTruncated: input.historyTruncated,
            abortSignal: request.signal,
          });

    if (!result.success) {
      return Response.json(actionError(result.errorCode), {
        status: refusalStatus(result.errorCode),
      });
    }

    return result.response;
  } catch (error) {
    logServerFailure("ai_chat_failed", "assistant.chat", error);
    return Response.json(actionError("assistant.unavailable"), { status: 500 });
  }
}

// One-shot requests name their intent; anything else is a chat turn.
const intentRequestSchema = z.discriminatedUnion("intent", [
  selectionExplanationRequestSchema,
  flashcardTriageRequestSchema,
  triageDraftRequestSchema,
  quizGradeRequestSchema,
]);

function parseRequest(body: unknown) {
  return typeof body === "object" && body !== null && "intent" in body
    ? intentRequestSchema.safeParse(body)
    : assistantChatRequestSchema.safeParse(body);
}

function streamIntent(
  userId: string,
  input: z.infer<typeof intentRequestSchema>,
  abortSignal: AbortSignal,
) {
  switch (input.intent) {
    case "triage-flashcards":
      return streamFlashcardTriageForUser({
        userId,
        request: input,
        abortSignal,
      });
    case "draft-triage-fix":
      return streamTriageDraftsForUser({
        userId,
        suggestion: input.suggestion,
        abortSignal,
      });
    case "grade-quiz-answer":
      return streamQuizGradeForUser({
        userId,
        request: input,
        abortSignal,
      });
    case "explain-selection":
      return streamSelectionExplanationForUser({
        userId,
        selection: input.selection,
        abortSignal,
      });
  }
}

// The daily AI budget is a rate limit; other refusals mean the request no
// longer fits the user's data, such as triage cards that changed.
function refusalStatus(errorCode: ErrorCode): number {
  return errorCode.startsWith("limits.") ? 429 : 409;
}

async function readJsonOrNull(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}
