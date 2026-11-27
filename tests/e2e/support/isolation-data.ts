import { asc, eq } from "drizzle-orm";
import { getDb } from "@/db/index";
import { flashcard, folder, note, pdfDocument } from "@/db/schema";
import { createFlashcardForUser } from "@/features/flashcards/mutations";
import { MEDIA_STORAGE_CONTEXTS } from "@/lib/media-storage/storage-pathname";
import { testDocument } from "@/test/document";
import { createFolder, createNote } from "./db";
import { buildBlankPdf } from "./pdf-file";

export async function seedIsolationData(userId: string, name: string) {
  const home = await createFolder(userId, name);
  const destination = await createFolder(userId, `${name} destination`);
  const createdNote = await createNote(
    userId,
    home.id,
    `${name} note`,
    `<p>${name} private note content</p>`,
  );
  const card = await createFlashcardForUser(userId, {
    folderId: home.id,
    front: testDocument(`<p>${name} question</p>`),
    back: testDocument(`<p>${name} private answer</p>`),
  });
  if (!card.success) throw new Error("Could not seed isolation flashcard");
  await getDb()
    .update(flashcard)
    .set({ sourceNoteId: createdNote.id })
    .where(eq(flashcard.id, card.flashcard.id));
  const media = MEDIA_STORAGE_CONTEXTS.map((context) => ({
    pathname: `notorium/${context}/${userId}/${name}.${context === "pdfs" ? "pdf" : "png"}`,
    bytes:
      context === "pdfs"
        ? buildBlankPdf(2)
        : Buffer.from(`${name} private ${context} image`),
    contentType: context === "pdfs" ? "application/pdf" : "image/png",
  }));
  const pdfBlob = media[2];
  const [pdf] = await getDb()
    .insert(pdfDocument)
    .values({
      userId,
      folderId: home.id,
      title: `${name} PDF`,
      fileName: "private.pdf",
      blobPathname: pdfBlob.pathname,
      sizeBytes: pdfBlob.bytes.length,
      pageCount: 2,
    })
    .returning();
  return {
    folderId: home.id,
    destinationId: destination.id,
    noteId: createdNote.id,
    cardId: card.flashcard.id,
    pdfId: pdf.id,
    media,
  };
}

// Read the stored rows directly, not through the ownership helpers under test.
export async function snapshotIsolationData(userId: string) {
  const db = getDb();
  const [folders, notes, cards, pdfs] = await Promise.all([
    db
      .select()
      .from(folder)
      .where(eq(folder.userId, userId))
      .orderBy(asc(folder.id)),
    db.select().from(note).where(eq(note.userId, userId)).orderBy(asc(note.id)),
    db
      .select()
      .from(flashcard)
      .where(eq(flashcard.userId, userId))
      .orderBy(asc(flashcard.id)),
    db
      .select()
      .from(pdfDocument)
      .where(eq(pdfDocument.userId, userId))
      .orderBy(asc(pdfDocument.id)),
  ]);
  return { folders, notes, cards, pdfs };
}
