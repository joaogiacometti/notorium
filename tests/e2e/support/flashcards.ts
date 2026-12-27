import { getDb } from "@/db/index";
import { flashcard, flashcardSchedule } from "@/db/schema";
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
    })
    .returning({ id: flashcard.id });
  await getDb()
    .insert(flashcardSchedule)
    .values({ userId, flashcardId: newFlashcard.id, part: 1, dueAt });

  return newFlashcard;
}
