import { isReviewSessionPath } from "@/lib/navigation/detail-page-back-link";
import { ShortcutCategory } from "@/lib/shortcuts/shortcut";

/**
 * Categories whose shortcuts can fire on the given route, so the help dialog
 * can emphasize what is usable on the current page. Global always applies.
 *
 * @example
 * getActiveShortcutCategories("/review"); // [Global, FlashcardReview]
 */
export function getActiveShortcutCategories(
  pathname: string,
): ShortcutCategory[] {
  const active = [ShortcutCategory.Global];
  if (pathname.includes("/documents/notes/")) {
    active.push(ShortcutCategory.NotesEditor);
  }
  // Creating a card opens from the list and from folders; one opens at its page.
  if (pathname.startsWith("/flashcards")) {
    active.push(ShortcutCategory.FlashcardEditor);
  }
  if (isReviewSessionPath(pathname)) {
    active.push(ShortcutCategory.FlashcardReview);
  }
  // Files share one route; the EPUB-only keys simply do nothing in a PDF.
  if (pathname.includes("/documents/files/")) {
    active.push(ShortcutCategory.BookReader);
  }
  if (pathname.includes("/documents/quizzes/")) {
    active.push(ShortcutCategory.Quiz);
  }
  if (pathname.includes("/documents/maps/")) {
    active.push(ShortcutCategory.ConceptMap);
  }
  return active;
}
