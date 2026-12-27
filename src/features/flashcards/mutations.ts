import { and, eq } from "drizzle-orm";
import { getDb } from "@/db/index";
import { flashcard } from "@/db/schema";
import {
  type FlashcardFolderTarget,
  resolveFlashcardFolderTarget,
  writeFlashcardIntoFolder,
} from "@/features/flashcards/folder-target";
import {
  countFlashcardsByFolderForUser,
  getFlashcardByIdForUser,
} from "@/features/flashcards/queries";
import {
  insertFlashcardSchedules,
  resetFlashcardSchedules,
  syncFlashcardSchedules,
} from "@/features/flashcards/schedules";
import type {
  CreateFlashcardResult,
  DeleteFlashcardResult,
  EditFlashcardResult,
  FlashcardEntity,
  ResetFlashcardResult,
} from "@/features/flashcards/types";
import type {
  CreateFlashcardForm,
  DeleteFlashcardForm,
  EditFlashcardForm,
  ResetFlashcardForm,
} from "@/features/flashcards/validation";
import { getFolderRecordForUser } from "@/features/folders/queries";
import { LIMITS } from "@/lib/config/limits";
import { documentText } from "@/lib/editor/document";
import { documentUniquenessText } from "@/lib/editor/document-content";
import {
  type ActionErrorResult,
  actionError,
} from "@/lib/server/server-action-errors";

// A card may join an existing folder only while it has room; a folder the
// save creates is empty.
async function validateFolderTarget(
  userId: string,
  target: FlashcardFolderTarget,
  currentFolderId: string | null,
): Promise<ActionErrorResult | null> {
  if (!("folderId" in target) || target.folderId === currentFolderId) {
    return null;
  }
  const [existingFolder, currentCount] = await Promise.all([
    getFolderRecordForUser(userId, target.folderId),
    countFlashcardsByFolderForUser(userId, target.folderId),
  ]);
  if (!existingFolder) return actionError("folders.notFound");
  if (currentCount >= LIMITS.maxFlashcardsPerFolder) {
    return actionError("limits.flashcardLimit", {
      errorParams: { max: LIMITS.maxFlashcardsPerFolder },
    });
  }
  return null;
}

export async function createFlashcardForUser(
  userId: string,
  data: CreateFlashcardForm,
): Promise<CreateFlashcardResult> {
  const target = await resolveFlashcardFolderTarget(userId, data);
  if ("errorCode" in target) return target;
  const folderError = await validateFolderTarget(userId, target, null);
  if (folderError) return folderError;

  const written = await writeFlashcardIntoFolder(
    getDb(),
    userId,
    target,
    (writer, folderId) => insertFlashcard(writer, userId, folderId, data),
  );
  if ("errorCode" in written) return written;
  return { success: true, flashcard: written.value };
}

/**
 * Insert one card into `folderId` with a new schedule for each question it
 * asks. Call it inside a transaction.
 *
 * @example await insertFlashcard(tx, userId, folderId, data);
 */
export async function insertFlashcard(
  writer: Pick<ReturnType<typeof getDb>, "insert">,
  userId: string,
  folderId: string,
  data: CreateFlashcardForm,
): Promise<FlashcardEntity | undefined> {
  const [inserted] = await writer
    .insert(flashcard)
    .values({ folderId, userId, ...flashcardContentColumns(data) })
    .returning();
  if (inserted) await insertFlashcardSchedules(writer, userId, inserted);
  return inserted;
}

/**
 * Write a card's folder and content, keeping its schedules in step with the
 * questions it now asks. Call it inside a transaction.
 *
 * @example await updateFlashcardContent(tx, userId, id, folderId, data);
 */
export async function updateFlashcardContent(
  writer: Pick<ReturnType<typeof getDb>, "insert" | "update">,
  userId: string,
  flashcardId: string,
  folderId: string,
  data: CreateFlashcardForm,
): Promise<FlashcardEntity | undefined> {
  const [updated] = await writer
    .update(flashcard)
    .set({ folderId, ...flashcardContentColumns(data) })
    .where(and(eq(flashcard.id, flashcardId), eq(flashcard.userId, userId)))
    .returning();
  if (updated) await syncFlashcardSchedules(writer, userId, updated);
  return updated;
}

/** The columns a card's content writes, with its derived text. */
function flashcardContentColumns(data: CreateFlashcardForm) {
  return {
    type: data.type,
    occlusion: data.occlusion,
    front: data.front,
    frontText: documentText(data.front),
    // A picture card has no words, so its picture tells it apart.
    frontNormalized: data.occlusion
      ? `image:${data.occlusion.image.src}`
      : documentUniquenessText(data.front),
    back: data.back,
    backText: documentText(data.back),
    speakFront: data.speakFront,
  };
}

export async function editFlashcardForUser(
  userId: string,
  data: EditFlashcardForm,
): Promise<EditFlashcardResult> {
  const [existingFlashcard, target] = await Promise.all([
    getFlashcardByIdForUser(userId, data.id),
    resolveFlashcardFolderTarget(userId, data),
  ]);
  if (!existingFlashcard) {
    return actionError("flashcards.notFound");
  }
  if (data.type !== existingFlashcard.type) {
    return actionError("flashcards.invalidData");
  }
  if ("errorCode" in target) return target;
  const folderError = await validateFolderTarget(
    userId,
    target,
    existingFlashcard.folderId,
  );
  if (folderError) return folderError;

  const written = await writeFlashcardIntoFolder(
    getDb(),
    userId,
    target,
    (writer, folderId) =>
      updateFlashcardContent(writer, userId, data.id, folderId, data),
  );
  if ("errorCode" in written) return written;

  return {
    success: true,
    flashcard: written.value,
    previousFolderId: existingFlashcard.folderId,
  };
}

export async function deleteFlashcardForUser(
  userId: string,
  data: DeleteFlashcardForm,
): Promise<DeleteFlashcardResult> {
  const existingFlashcard = await getFlashcardByIdForUser(userId, data.id);

  if (!existingFlashcard) {
    return actionError("flashcards.notFound");
  }

  await getDb()
    .delete(flashcard)
    .where(and(eq(flashcard.id, data.id), eq(flashcard.userId, userId)));

  return {
    success: true,
    id: data.id,
    folderId: existingFlashcard.folderId,
  };
}

export {
  bulkDeleteFlashcardsForUser,
  bulkMoveFlashcardsForUser,
  bulkResetFlashcardsForUser,
} from "@/features/flashcards/bulk-mutations";

export async function resetFlashcardForUser(
  userId: string,
  data: ResetFlashcardForm,
): Promise<ResetFlashcardResult> {
  const reset = await resetFlashcardSchedules(getDb(), userId, [data.id]);
  return reset.length > 0
    ? { success: true }
    : actionError("flashcards.notFound");
}
