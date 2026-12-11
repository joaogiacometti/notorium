import { getQuizSourcesForUser } from "@/features/quizzes/queries";
import { runUserReadRoute } from "@/lib/server/read-route";
import { idSchema } from "@/lib/validations/schemas";

interface QuizSourcesRouteContext {
  params: Promise<{ folderId: string }>;
}

/**
 * The notes and PDFs a quiz in this folder can be generated from: the
 * folder's and its subfolders'. Ownership is enforced by `userId`.
 */
export async function GET(
  _request: Request,
  context: QuizSourcesRouteContext,
): Promise<Response> {
  const { folderId } = await context.params;
  return runUserReadRoute({
    logScope: "quizzes.sources",
    schema: idSchema,
    input: folderId,
    read: (user, id) => getQuizSourcesForUser(user.id, id),
  });
}
