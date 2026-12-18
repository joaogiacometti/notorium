import {
  DOCUMENT_ROUTE_SEGMENTS,
  type DocumentKind,
} from "@/features/documents/types";
import {
  type FlashcardManageFilter,
  resolveFlashcardManageFilter,
} from "@/features/flashcards/manage-filter";
import { LIMITS } from "@/lib/config/limits";
import { DEFAULT_PAGE_SIZE, resolvePageSize } from "@/lib/pagination/page-size";
import { type PageParams, pageSearchParams } from "./page-params";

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
export function withSearchParams(pathname: string, searchParams: PageParams) {
  const params = pageSearchParams(searchParams);
  for (const key of new Set(params.keys())) params.delete(key, "");
  const query = params.toString();
  return query ? `${pathname}?${query}` : pathname;
}

export interface FlashcardListContext {
  folderId?: string;
  search?: string;
  filter?: FlashcardManageFilter;
  pageSize?: number;
  pageIndex?: number;
}

/** Public page numbers start at one. The table and database use zero-based indexes. */
export function readFlashcardList(params: Pick<URLSearchParams, "get">) {
  const pageSize = resolvePageSize(params.get("pageSize") ?? undefined);
  const page = Number(params.get("page"));
  return {
    folderId: params.get("folderId") || undefined,
    search:
      params.get("search")?.trim().slice(0, LIMITS.searchQueryMax) || undefined,
    filter: resolveFlashcardManageFilter(params.get("filter") ?? undefined),
    pageSize,
    pageIndex:
      Number.isSafeInteger(page * pageSize) &&
      Number.isInteger(page) &&
      page > 0
        ? page - 1
        : 0,
  };
}

function listParams({
  folderId,
  search,
  filter,
  pageSize,
  pageIndex,
}: FlashcardListContext) {
  return {
    folderId,
    search: search?.trim(),
    filter,
    pageSize:
      pageSize && pageSize !== DEFAULT_PAGE_SIZE ? String(pageSize) : undefined,
    page: pageIndex ? String(pageIndex + 1) : undefined,
  };
}

export function getFlashcardsHref(context: FlashcardListContext = {}) {
  return withSearchParams("/flashcards", listParams(context));
}

export function getReviewSessionHref(folderId?: string) {
  return withSearchParams("/review", { folderId });
}

/** True for the distraction-free review session route. */
export function isReviewSessionPath(pathname: string | null) {
  return pathname === "/review";
}

export function getFlashcardDetailHref(
  flashcardId: string,
  context: FlashcardListContext = {},
) {
  return withSearchParams(`/flashcards/${flashcardId}`, listParams(context));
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

export function resolveFlashcardDetailBackLink(
  input: FlashcardListContext,
): DetailPageBackLink {
  return { href: getFlashcardsHref(input), label: "flashcards" };
}
