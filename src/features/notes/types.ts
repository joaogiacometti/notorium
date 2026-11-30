import type { InferSelectModel } from "drizzle-orm";
import type { note } from "@/db/schema";

export type NoteEntity = Omit<InferSelectModel<typeof note>, "contentText">;
/** Enough of a note to title and link to it. */
export type NoteLinkTarget = Pick<NoteEntity, "id" | "title" | "folderId">;
/** Links in and out of one note. */
export type NoteConnections = {
  backlinks: NoteLinkTarget[];
  outgoing: NoteLinkTarget[];
  missingIds: string[];
};
