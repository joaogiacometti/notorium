import { getFlashcardManageSelectionItemsForUser } from "@/features/flashcards/queries";
import { flashcardsManageIdsQuerySchema } from "@/features/flashcards/validation";
import { readSearchParams, runUserReadRoute } from "@/lib/server/read-route";

/** Ordered ids and mark flags for flashcards matching the manage filters. */
export async function GET(request: Request): Promise<Response> {
  return runUserReadRoute({
    logScope: "flashcards.manageIds",
    schema: flashcardsManageIdsQuerySchema,
    input: readSearchParams(request.url, {
      arrayKeys: ["folderIds"],
    }),
    read: (user, query) =>
      getFlashcardManageSelectionItemsForUser(user.id, query),
  });
}
