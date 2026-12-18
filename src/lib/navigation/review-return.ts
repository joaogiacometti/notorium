import {
  getFlashcardsHref,
  isReviewSessionPath,
} from "@/lib/navigation/detail-page-back-link";

/** sessionStorage key keeping the last non-review app URL across reloads. */
const REVIEW_RETURN_STORAGE_KEY = "notorium:review-return-href";

export type ReviewExitTarget =
  | { kind: "back" }
  | { kind: "replace"; href: string };

/**
 * Accepts only relative in-app URLs outside the review session.
 *
 * @example parseReviewReturnHref("/folders/f1/documents/notes/n1")
 */
export function parseReviewReturnHref(
  value: string | null | undefined,
): string | null {
  if (
    !value?.startsWith("/") ||
    value.startsWith("//") ||
    value.startsWith("/\\")
  ) {
    return null;
  }

  const pathname = stripQueryAndHash(value);
  if (isReviewSessionPath(pathname)) {
    return null;
  }

  return value;
}

/**
 * Chooses how exiting a review session navigates back to the app:
 * - `back` when the user entered `/review` from a non-review in-app page in
 *   this SPA session (and that page is not a flashcard deleted during review),
 * - `replace` to the remembered non-review page when reloaded or navigated
 *   across review scopes,
 * - `replace` to `/flashcards` (scoped by `folderId`) when there is no safe
 *   prior page.
 *
 * @example
 * resolveReviewExitTarget({ canGoBack: true, returnHref: "/folders/f1/documents/notes/n1" })
 */
export function resolveReviewExitTarget(input: {
  canGoBack: boolean;
  returnHref: string | null;
  folderId?: string;
  deletedCardIds?: ReadonlySet<string>;
}): ReviewExitTarget {
  const safeHref = parseReviewReturnHref(input.returnHref);
  const usableHref =
    safeHref && !pointsToDeletedFlashcard(safeHref, input.deletedCardIds)
      ? safeHref
      : null;

  if (usableHref && input.canGoBack) {
    return { kind: "back" };
  }

  return {
    kind: "replace",
    href: usableHref ?? getFlashcardsHref({ folderId: input.folderId }),
  };
}

export function readStoredReviewReturnHref(): string | null {
  if (typeof window === "undefined") {
    return null;
  }

  try {
    return parseReviewReturnHref(
      window.sessionStorage.getItem(REVIEW_RETURN_STORAGE_KEY),
    );
  } catch {
    return null;
  }
}

export function writeStoredReviewReturnHref(href: string): void {
  const safeHref = parseReviewReturnHref(href);
  if (!safeHref || typeof window === "undefined") {
    return;
  }

  try {
    window.sessionStorage.setItem(REVIEW_RETURN_STORAGE_KEY, safeHref);
  } catch {
    // Storage may be unavailable in restricted browsing modes; in-memory
    // tracking still covers the active session.
  }
}

function stripQueryAndHash(href: string): string {
  return href.split(/[?#]/, 1)[0] ?? "";
}

function pointsToDeletedFlashcard(
  href: string,
  deletedCardIds?: ReadonlySet<string>,
): boolean {
  if (!deletedCardIds || deletedCardIds.size === 0) {
    return false;
  }

  const pathname = stripQueryAndHash(href);
  if (!pathname.startsWith("/flashcards/")) {
    return false;
  }

  const flashcardId = pathname.slice("/flashcards/".length);
  return flashcardId.length > 0 && !flashcardId.includes("/")
    ? deletedCardIds.has(flashcardId)
    : false;
}
