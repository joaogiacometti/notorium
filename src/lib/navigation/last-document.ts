import { z } from "zod";
import { DOCUMENT_KINDS } from "@/features/documents/types";
import { idSchema } from "@/lib/validations/schemas";

/** Cookie naming the document this browser opened last; `/` reopens it. */
export const LAST_DOCUMENT_COOKIE = "notorium:last-document";

export const lastDocumentSchema = z.object({
  kind: z.enum(DOCUMENT_KINDS),
  id: idSchema,
});

export type LastDocument = z.infer<typeof lastDocumentSchema>;

/**
 * @example serializeLastDocument({ kind: "note", id: "n1" }) // "note:n1"
 */
export function serializeLastDocument(document: LastDocument): string {
  return `${document.kind}:${document.id}`;
}

/**
 * Reads the cookie value back, or null when it is missing or malformed.
 * The id is not trusted: callers still look it up scoped to the user.
 *
 * @example parseLastDocument("file:f1") // { kind: "file", id: "f1" }
 */
export function parseLastDocument(
  value: string | undefined,
): LastDocument | null {
  const [kind, id] = value?.split(":") ?? [];
  return lastDocumentSchema.safeParse({ kind, id }).data ?? null;
}
