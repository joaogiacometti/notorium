import type { FlashcardReviewState } from "@/features/flashcard-review/types";
import type { FlashcardReviewStateQueryInput } from "@/features/flashcard-review/validation";
import type {
  FlashcardContentItem,
  FlashcardManagePage,
  FlashcardSelectionItem,
  FlashcardVersion,
  SimilarFlashcard,
} from "@/features/flashcards/types";
import type {
  FlashcardsManageIdsQueryInput,
  FlashcardsManageQueryInput,
} from "@/features/flashcards/validation";
import { LIMITS } from "@/lib/config/limits";
import { fetchReadApi } from "@/lib/read-api/read-api-client";

/**
 * Load one page of the flashcard manage table.
 *
 * @example
 * const page = await fetchFlashcardsManagePage({ pageIndex: 0, pageSize: 25 });
 */
export function fetchFlashcardsManagePage(
  query: FlashcardsManageQueryInput,
): Promise<FlashcardManagePage> {
  return fetchReadApi<FlashcardManagePage>(
    "/api/flashcards/manage-page",
    query,
  );
}

/**
 * Load ordered ids and mark flags for flashcards matching the manage filters,
 * used by "Select all" across pages.
 *
 * @example
 * const items = await fetchFlashcardManageSelectionItems({ folderId, filter });
 */
export function fetchFlashcardManageSelectionItems(
  query: FlashcardsManageIdsQueryInput,
): Promise<FlashcardSelectionItem[]> {
  return fetchReadApi<FlashcardSelectionItem[]>(
    "/api/flashcards/manage-ids",
    query,
  );
}

/**
 * Load the full content of the given flashcards for copying, in the order of
 * `flashcardIds`. Ids go out in chunks so a 500-card selection stays within URL
 * length limits; cards deleted in the meantime are skipped. Any failed chunk
 * rejects the whole load.
 *
 * @example
 * const cards = await fetchFlashcardContents(selectedFlashcardIds);
 */
export async function fetchFlashcardContents(
  flashcardIds: readonly string[],
): Promise<FlashcardContentItem[]> {
  const contents = await fetchInIdChunks<FlashcardContentItem>(
    "/api/flashcards/contents",
    flashcardIds,
  );
  const contentsById = new Map(contents.map((item) => [item.id, item]));
  return flashcardIds.flatMap((id) => contentsById.get(id) ?? []);
}

/**
 * Load when each of the given active flashcards last changed, in URL-sized
 * chunks. Cards deleted or archived in the meantime are left out. Any failed
 * chunk rejects the whole load.
 *
 * @example
 * const versions = await fetchFlashcardVersions(suggestedCardIds);
 */
export function fetchFlashcardVersions(
  flashcardIds: readonly string[],
): Promise<FlashcardVersion[]> {
  return fetchInIdChunks<FlashcardVersion>(
    "/api/flashcards/versions",
    flashcardIds,
  );
}

/**
 * Load the due cards, counts, and scheduler settings for a review session.
 *
 * @example
 * const state = await fetchFlashcardReviewState({ folderId, limit: 50 });
 */
export function fetchFlashcardReviewState(
  query: FlashcardReviewStateQueryInput = {},
): Promise<FlashcardReviewState> {
  return fetchReadApi<FlashcardReviewState>(
    "/api/flashcards/review-state",
    query,
  );
}

/**
 * Load the user's active cards whose front looks like `front`.
 *
 * @example
 * const similar = await fetchSimilarFlashcards("What does DNS resolve?");
 */
export function fetchSimilarFlashcards(
  front: string,
): Promise<SimilarFlashcard[]> {
  return fetchReadApi<SimilarFlashcard[]>("/api/flashcards/similar", { front });
}

// Ids go out in URL-sized chunks; any failed chunk rejects the whole read.
async function fetchInIdChunks<T>(
  path: string,
  flashcardIds: readonly string[],
): Promise<T[]> {
  const chunkResults = await Promise.all(
    chunkFlashcardIds(flashcardIds).map((ids) =>
      fetchReadApi<T[]>(path, { ids }),
    ),
  );
  return chunkResults.flat();
}

function chunkFlashcardIds(flashcardIds: readonly string[]): string[][] {
  const chunkSize = LIMITS.flashcardContentsReadMax;
  const chunks: string[][] = [];
  for (let start = 0; start < flashcardIds.length; start += chunkSize) {
    chunks.push(flashcardIds.slice(start, start + chunkSize));
  }
  return chunks;
}
