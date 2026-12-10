import {
  DOCUMENT_ROUTE_SEGMENTS,
  type DocumentKind,
} from "@/features/documents/types";

type DetailPageBackLabel = "flashcards";

interface DetailPageBackLink {
  href: string;
  label: DetailPageBackLabel;
}

/**
 * Appends the non-empty params to a path; repeated keys keep every value.
 *
 * @example withSearchParams("/flashcards", { folderId: "f1" }) // "/flashcards?folderId=f1"
 */
export function withSearchParams(
  pathname: string,
  searchParams: Record<string, string | string[] | undefined>,
) {
  const params = new URLSearchParams();

  for (const [key, value] of Object.entries(searchParams)) {
    for (const item of [value ?? []].flat()) {
      if (item) {
        params.append(key, item);
      }
    }
  }

  const query = params.toString();

  return query.length > 0 ? `${pathname}?${query}` : pathname;
}

export function getFlashcardsHref(folderId?: string) {
  return withSearchParams("/flashcards", { folderId });
}

export function getFlashcardReviewSessionHref(folderId?: string) {
  return withSearchParams("/flashcards/review", { folderId });
}

/** True for the distraction-free review session route. */
export function isFlashcardSessionPath(pathname: string | null) {
  return pathname === "/flashcards/review";
}

/** A card's detail page; `folderId` is the list scope its back link returns to. */
export function getFlashcardDetailHref(flashcardId: string, folderId?: string) {
  return withSearchParams(`/flashcards/${flashcardId}`, { folderId });
}

export function getNoteDetailHref(folderId: string, noteId: string) {
  return getDocumentDetailHref({ kind: "note", folderId, id: noteId });
}

export function getDocumentDetailHref(item: {
  kind: DocumentKind;
  folderId: string;
  id: string;
}) {
  return `/folders/${item.folderId}/documents/${DOCUMENT_ROUTE_SEGMENTS[item.kind]}/${item.id}`;
}

export function resolveFlashcardDetailBackLink(input: {
  folderId?: string;
}): DetailPageBackLink {
  return { href: getFlashcardsHref(input.folderId), label: "flashcards" };
}
