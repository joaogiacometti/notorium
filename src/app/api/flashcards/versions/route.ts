import { getActiveFlashcardVersionsForUser } from "@/features/flashcards/queries";
import { flashcardIdsQuerySchema } from "@/features/flashcards/validation";
import { readSearchParams, runUserReadRoute } from "@/lib/server/read-route";

/** When each requested owned, active flashcard last changed. */
export async function GET(request: Request): Promise<Response> {
  return runUserReadRoute({
    logScope: "flashcards.versions",
    schema: flashcardIdsQuerySchema,
    input: readSearchParams(request.url, { arrayKeys: ["ids"] }),
    read: (user, { ids }) => getActiveFlashcardVersionsForUser(user.id, ids),
  });
}
