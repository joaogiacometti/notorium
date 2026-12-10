import { after } from "next/server";
import { generateQuizForUser } from "@/features/quizzes/generation-mutations";
import type { GenerateQuizResult } from "@/features/quizzes/types";
import {
  type GenerateQuizRequest,
  generateQuizRequestSchema,
} from "@/features/quizzes/validation";
import { getOptionalSession } from "@/lib/auth/auth";
import { logServerFailure } from "@/lib/server/action-failure";
import { revalidateAppShell } from "@/lib/server/revalidate-views";
import { actionError, type ErrorCode } from "@/lib/server/server-action-errors";

// A generation (two model attempts with thinking, up to 25 questions) can run
// for minutes; the default function limit would cut it off.
export const maxDuration = 300;

// Quiz generation writes, so it is a route handler rather than a Server
// Action: actions run one at a time per client, and a minute-long generation
// would queue every other write behind it. Authenticate, validate, delegate.
export async function POST(request: Request): Promise<Response> {
  const session = await getOptionalSession();
  if (!session) {
    return Response.json(actionError("auth.forbidden"), { status: 401 });
  }

  const parsed = generateQuizRequestSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success) {
    return Response.json(actionError("quizzes.invalidData"), { status: 400 });
  }

  // Not tied to request.signal: leaving the page does not cancel a paid
  // generation, and after() keeps the function alive until the quiz is saved.
  const generation = generateAndRevalidate(session.user.id, parsed.data);
  after(generation);
  const result = await generation;
  return Response.json(result, {
    status: result.success ? 200 : failureStatus(result.errorCode),
  });
}

async function generateAndRevalidate(
  userId: string,
  data: GenerateQuizRequest,
): Promise<GenerateQuizResult> {
  try {
    const result = await generateQuizForUser(userId, data);
    if (result.success) {
      revalidateAppShell();
    }
    return result;
  } catch (error) {
    logServerFailure("ai_task_failed", "quizzes.generate", error);
    return actionError("common.generic");
  }
}

function failureStatus(errorCode: ErrorCode): number {
  if (errorCode.startsWith("limits.")) return 429;
  if (errorCode === "folders.notFound") return 404;
  if (errorCode.startsWith("quizzes.material")) return 422;
  return 500;
}
