import { eq } from "drizzle-orm";
import { getDb } from "@/db/index";
import { flashcard } from "@/db/schema";
import { documentText } from "@/lib/editor/document";
import { documentUniquenessText } from "@/lib/editor/document-content";
import { testDocument } from "@/test/document";

export async function createFlashcardForFolder(
  userId: string,
  folderId: string,
  front: string,
  back: string,
  dueAt: Date = new Date(Date.now() - 86_400_000),
): Promise<{ id: string }> {
  const [newFlashcard] = await getDb()
    .insert(flashcard)
    .values({
      userId,
      folderId,
      front: testDocument(front),
      frontText: documentText(testDocument(front)),
      frontNormalized: documentUniquenessText(testDocument(front)),
      back: testDocument(back),
      backText: documentText(testDocument(back)),
      dueAt,
    })
    .returning({ id: flashcard.id });

  return newFlashcard;
}

/** Links a card to the note it came from, as cards made before sources stopped being recorded are. */
export async function setFlashcardSourceNote(
  flashcardId: string,
  noteId: string,
): Promise<void> {
  await getDb()
    .update(flashcard)
    .set({ sourceNoteId: noteId })
    .where(eq(flashcard.id, flashcardId));
}
