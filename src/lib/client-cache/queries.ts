import { queryOptions } from "@tanstack/react-query";
import type { FlashcardsManageQueryInput } from "@/features/flashcards/validation";
import { fetchAccountSettings } from "@/lib/read-api/account";
import {
  fetchFolderDocuments,
  fetchNoteConnections,
} from "@/lib/read-api/documents";
import {
  fetchFlashcardsManagePage,
  fetchFlashcardVersions,
  fetchSimilarFlashcards,
} from "@/lib/read-api/flashcards";
import {
  fetchFolderDeletionSummary,
  fetchFolderOptions,
} from "@/lib/read-api/folders";
import { fetchQuizSources } from "@/lib/read-api/quizzes";

// The authenticated layout owns a QueryClient per user. Keys describe resources,
// not the component displaying them, so every consumer sees the same updates.
export const libraryKeys = {
  folders: ["folders"] as const,
  folderOptions: ["folders", "options"] as const,
  // Outside the `folders` prefix: folder invalidation after a delete must not
  // refetch the deleted folder's summary while its dialog is closing.
  folderDeletionSummary: (folderId: string) =>
    ["folder-deletion-summary", folderId] as const,
  quizSources: (folderId: string) => ["quiz-sources", folderId] as const,
  /** A stored PDF never changes, so its URL and page range key its text for good. */
  quizPdfText: (url: string, rangeKey = "all") =>
    ["quiz-pdf-text", url, rangeKey] as const,
  /** A stored EPUB never changes, so its URL keys its text for good. */
  quizEpubText: (url: string) => ["quiz-epub-text", url] as const,
  documents: ["folder-documents"] as const,
  folderDocuments: (folderId: string) =>
    ["folder-documents", folderId] as const,
  search: ["search-data"] as const,
  searchResults: (userId: string, query: string) =>
    ["search-data", userId, query] as const,
  noteConnections: ["note-connections"] as const,
  connections: (noteId: string) => ["note-connections", noteId] as const,
  flashcards: ["flashcards-manage-page"] as const,
  accountSettings: ["account-settings"] as const,
};

export function accountSettingsQuery() {
  return queryOptions({
    queryKey: libraryKeys.accountSettings,
    queryFn: () => fetchAccountSettings(),
    staleTime: 30 * 1000,
    retry: false,
  });
}

export function folderOptionsQuery() {
  return queryOptions({
    queryKey: libraryKeys.folderOptions,
    queryFn: () => fetchFolderOptions(),
    staleTime: 5 * 60 * 1000,
    gcTime: 15 * 60 * 1000,
    retry: false,
  });
}

/** Always refetched: contents may have changed since the dialog last opened. */
export function folderDeletionSummaryQuery(folderId: string) {
  return queryOptions({
    queryKey: libraryKeys.folderDeletionSummary(folderId),
    queryFn: () => fetchFolderDeletionSummary(folderId),
    staleTime: 0,
    refetchOnWindowFocus: false,
    retry: false,
  });
}

/** Always refetched: notes may have changed since the dialog last opened. */
export function quizSourcesQuery(folderId: string) {
  return queryOptions({
    queryKey: libraryKeys.quizSources(folderId),
    queryFn: () => fetchQuizSources(folderId),
    staleTime: 0,
    refetchOnWindowFocus: false,
    retry: false,
  });
}

export function folderDocumentsQuery(folderId: string) {
  return queryOptions({
    queryKey: libraryKeys.folderDocuments(folderId),
    queryFn: () => fetchFolderDocuments(folderId),
    staleTime: 5 * 60 * 1000,
    retry: false,
  });
}

export function noteConnectionsQuery(noteId: string) {
  return queryOptions({
    queryKey: libraryKeys.connections(noteId),
    queryFn: () => fetchNoteConnections(noteId),
    staleTime: 0,
  });
}

export function flashcardsManageQuery(input: FlashcardsManageQueryInput) {
  return queryOptions({
    queryKey: [...libraryKeys.flashcards, input],
    queryFn: () => fetchFlashcardsManagePage(input),
    staleTime: 20 * 1000,
    retry: false,
  });
}

/**
 * When the given cards last changed, with the ids it read, so a card missing
 * from the result is known gone. One key whatever the ids: it is read again
 * only on a card write (under the flashcards prefix) or a return to the tab,
 * never just because the ids changed.
 */
export function flashcardVersionsQuery(flashcardIds: readonly string[]) {
  return queryOptions({
    queryKey: [...libraryKeys.flashcards, "versions"] as const,
    queryFn: async () => ({
      ids: flashcardIds,
      versions: await fetchFlashcardVersions(flashcardIds),
    }),
    staleTime: Number.POSITIVE_INFINITY,
    refetchOnWindowFocus: "always",
    retry: false,
  });
}

/** Under the flashcards prefix, so card writes refresh the hint. */
export function similarFlashcardsQuery(front: string) {
  return queryOptions({
    queryKey: [...libraryKeys.flashcards, "similar", front] as const,
    queryFn: () => fetchSimilarFlashcards(front),
    staleTime: 60 * 1000,
    retry: false,
  });
}
