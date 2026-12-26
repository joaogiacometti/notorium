import type { QueryClient } from "@tanstack/react-query";
import type { DocumentListItem } from "@/features/documents/types";
import type {
  FlashcardManageItem,
  FlashcardManagePage,
} from "@/features/flashcards/types";
import { libraryKeys } from "@/lib/client-cache/queries";

async function refreshQueries(
  client: QueryClient,
  queryKey: readonly string[],
): Promise<void> {
  // Cancel even an initial load: its pre-write snapshot must not become the
  // cached result after a successful mutation, including when it resolves late.
  await client.cancelQueries({ queryKey });
  await client.invalidateQueries({ queryKey });
}

/** Client query dependencies of a folder create, rename, move, or deletion. */
export async function invalidateFolderViews(
  client: QueryClient,
): Promise<void> {
  await Promise.all([
    refreshQueries(client, libraryKeys.folders),
    invalidateDocumentViews(client),
    refreshQueries(client, libraryKeys.flashcards),
  ]);
}

/** Omit folder IDs for changes whose result does not carry the owning folder. */
export async function invalidateDocumentViews(
  client: QueryClient,
  folderIds?: readonly string[],
): Promise<void> {
  await Promise.all([
    refreshQueries(client, libraryKeys.search),
    // A note may add/remove links to any other note; all connection views depend on it.
    refreshQueries(client, libraryKeys.noteConnections),
    ...(folderIds
      ? [...new Set(folderIds)].map((id) =>
          refreshQueries(client, libraryKeys.folderDocuments(id)),
        )
      : [refreshQueries(client, libraryKeys.documents)]),
  ]);
}

/**
 * Syncs client views after an in-editor note autosave: updates the note's
 * cached sidebar row in place without refetching all folder documents, expires
 * search, and only refreshes note connections when the title or outgoing
 * `[[noteLink]]` targets changed.
 */
export async function syncSavedNoteViews(
  client: QueryClient,
  options: {
    folderId: string;
    noteId: string;
    title: string;
    titleChanged: boolean;
    linksChanged: boolean;
  },
): Promise<void> {
  const savedAt = new Date();
  client.setQueryData<DocumentListItem[]>(
    libraryKeys.folderDocuments(options.folderId),
    (items) => {
      if (
        !items?.some(
          (item) => item.kind === "note" && item.id === options.noteId,
        )
      ) {
        return items;
      }
      const next = items.map((item) =>
        item.kind === "note" && item.id === options.noteId
          ? { ...item, title: options.title, updatedAt: savedAt }
          : item,
      );
      return next.sort(
        (left, right) => right.updatedAt.getTime() - left.updatedAt.getTime(),
      );
    },
  );

  await Promise.all([
    refreshQueries(client, libraryKeys.search),
    ...(options.titleChanged || options.linksChanged
      ? [refreshQueries(client, libraryKeys.noteConnections)]
      : []),
  ]);
}

export async function invalidateFlashcardViews(
  client: QueryClient,
): Promise<void> {
  await Promise.all([
    refreshQueries(client, libraryKeys.search),
    refreshQueries(client, libraryKeys.flashcards),
  ]);
}

/**
 * Writes a saved Study later or Archive mark into the cached flashcard list
 * pages. A later card write cancels any refetch still in flight, so without
 * this a list could show the card's old mark until the next read lands.
 */
export function setCachedFlashcardMark(
  client: QueryClient,
  mark: Pick<FlashcardManageItem, "id"> &
    Partial<Pick<FlashcardManageItem, "studyLaterAt" | "archivedAt">>,
): void {
  client.setQueriesData<FlashcardManagePage>(
    {
      queryKey: libraryKeys.flashcards,
      // List pages are keyed by their query input; the versions and similar
      // card reads under the same prefix hold other data.
      predicate: (query) => typeof query.queryKey[1] === "object",
    },
    (page) =>
      page && {
        ...page,
        items: page.items.map((item) =>
          item.id === mark.id ? { ...item, ...mark } : item,
        ),
      },
  );
}

/** The settings dialog reads its data from the client cache, not Server Components. */
export async function invalidateAccountSettings(
  client: QueryClient,
): Promise<void> {
  await refreshQueries(client, libraryKeys.accountSettings);
}
