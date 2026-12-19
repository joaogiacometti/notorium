import { cookies } from "next/headers";
import { getDocumentFolderIdForUser } from "@/features/documents/queries";
import { requireSession } from "@/lib/auth/auth";
import { getDocumentDetailHref } from "@/lib/navigation/detail-page-back-link";
import {
  LAST_DOCUMENT_COOKIE,
  parseLastDocument,
} from "@/lib/navigation/last-document";

/** Resolve the last document against a user's current folders. */
export async function getResumeHrefForUser(userId: string) {
  const cookieStore = await cookies();
  const last = parseLastDocument(cookieStore.get(LAST_DOCUMENT_COOKIE)?.value);
  const folderId = last ? await getDocumentFolderIdForUser(userId, last) : null;

  return last && folderId
    ? getDocumentDetailHref({ ...last, folderId })
    : undefined;
}

/** Resolve the last document against the signed-in user's current folders. */
export async function getResumeHref() {
  const session = await requireSession();
  return getResumeHrefForUser(session.user.id);
}
