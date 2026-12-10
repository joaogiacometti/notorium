import { revalidatePath } from "next/cache";
import type { DocumentKind } from "@/features/documents/types";
import { getDocumentDetailHref } from "@/lib/navigation/detail-page-back-link";

/**
 * Refreshes the app shell rendered by the `(app)` layout: the sidebar folder
 * tree, its document counts, and its due-card review badges. Targeting the
 * root layout also invalidates every page under it, so callers need no extra
 * page-level revalidation. Call after any write that changes folders,
 * document counts, or flashcards (create, edit, move, delete, reset). Review
 * grades are the exception; see `use-app-shell-refresh-after-review.ts`.
 *
 * @example
 * if (result.success) revalidateAppShell();
 */
export function revalidateAppShell(): void {
  revalidatePath("/", "layout");
}

/**
 * Refreshes one document page after an edit only that page shows, such as a
 * note's content or a quiz's questions.
 *
 * @example
 * revalidateDocumentPage("note", result.folderId, data.id);
 */
export function revalidateDocumentPage(
  kind: DocumentKind,
  folderId: string,
  documentId: string,
): void {
  revalidatePath(getDocumentDetailHref({ kind, folderId, id: documentId }));
}
