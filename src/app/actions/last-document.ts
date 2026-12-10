"use server";

import { cookies } from "next/headers";
import {
  LAST_DOCUMENT_COOKIE,
  type LastDocument,
  lastDocumentSchema,
  serializeLastDocument,
} from "@/lib/navigation/last-document";
import { PERSISTENT_COOKIE_OPTIONS } from "@/lib/server/cookies";

/**
 * Remember the document just opened so `/` can reopen it next time. The cookie
 * holds only the kind and id, so the client may read it to skip repeat writes;
 * `/` checks ownership before redirecting.
 *
 * @example
 * await rememberLastDocument({ kind: "note", id: noteId });
 */
export async function rememberLastDocument(
  document: LastDocument,
): Promise<void> {
  const parsed = lastDocumentSchema.parse(document);
  const cookieStore = await cookies();
  cookieStore.set(
    LAST_DOCUMENT_COOKIE,
    serializeLastDocument(parsed),
    PERSISTENT_COOKIE_OPTIONS,
  );
}
