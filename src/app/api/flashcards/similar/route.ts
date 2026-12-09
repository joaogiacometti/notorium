import { getSimilarFlashcardsForUser } from "@/features/flashcards/similar-queries";
import { similarFlashcardsQuerySchema } from "@/features/flashcards/validation";
import { readSearchParams, runUserReadRoute } from "@/lib/server/read-route";

/** Active cards whose front looks like the one being written. */
export async function GET(request: Request): Promise<Response> {
  return runUserReadRoute({
    logScope: "flashcards.similar",
    schema: similarFlashcardsQuerySchema,
    input: readSearchParams(request.url),
    read: (user, { front }) => getSimilarFlashcardsForUser(user.id, front),
  });
}
