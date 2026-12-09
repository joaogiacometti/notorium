import { and, eq } from "drizzle-orm";
import { getDb } from "@/db/index";
import { flashcard } from "@/db/schema";
import {
  type FlashcardFolderTarget,
  resolveFlashcardFolderTarget,
  writeFlashcardIntoFolder,
} from "@/features/flashcards/folder-target";
import { getInitialFlashcardSchedulingState } from "@/features/flashcards/fsrs";
import {
  countFlashcardsByFolderForUser,
  getFlashcardByIdForUser,
  getFlashcardRecordForUser,
} from "@/features/flashcards/queries";
import type {
  CreateFlashcardResult,
  DeleteFlashcardResult,
  EditFlashcardResult,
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
    async (writer, folderId) => {
      const [inserted] = await writer
        .insert(flashcard)
        .values(newFlashcardColumns(userId, folderId, data))
        .returning();
      return inserted;
    },
  );
  if ("errorCode" in written) return written;
  return { success: true, flashcard: written.value };
}

/** A new card's row: its content, unscheduled, in `folderId`. */
export function newFlashcardColumns(
  userId: string,
  folderId: string,
  data: CreateFlashcardForm,
) {
  const schedulingState = getInitialFlashcardSchedulingState();
  return {
    folderId,
    userId,
    ...flashcardContentColumns(data),
    state: schedulingState.state,
    dueAt: schedulingState.dueAt,
    stability: schedulingState.stability,
    stabilityFast: schedulingState.stabilityFast,
    difficulty: schedulingState.difficulty,
    intervalDays: schedulingState.intervalDays,
    learningStep: schedulingState.learningStep,
    lastReviewedAt: schedulingState.lastReviewedAt,
    reviewCount: schedulingState.reviewCount,
    lapseCount: schedulingState.lapseCount,
  };
}

/** The columns a card's content writes, with its derived text. */
export function flashcardContentColumns(data: CreateFlashcardForm) {
  return {
    front: data.front,
    frontText: documentText(data.front),
    frontNormalized: documentUniquenessText(data.front),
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
    async (writer, folderId) => {
      const [updated] = await writer
        .update(flashcard)
        .set({ folderId, ...flashcardContentColumns(data) })
        .where(and(eq(flashcard.id, data.id), eq(flashcard.userId, userId)))
        .returning();
      return updated;
    },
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
  const existingFlashcard = await getFlashcardRecordForUser(userId, data.id);

  if (!existingFlashcard) {
    return actionError("flashcards.notFound");
  }

  const now = new Date();
  const schedulingState = getInitialFlashcardSchedulingState(now);

  const updated = await getDb()
    .update(flashcard)
    .set({
      state: schedulingState.state,
      dueAt: schedulingState.dueAt,
      stability: schedulingState.stability,
      stabilityFast: schedulingState.stabilityFast,
      difficulty: schedulingState.difficulty,
      intervalDays: schedulingState.intervalDays,
      learningStep: schedulingState.learningStep,
      lastReviewedAt: schedulingState.lastReviewedAt,
      reviewCount: schedulingState.reviewCount,
      lapseCount: schedulingState.lapseCount,
      updatedAt: now,
    })
    .where(and(eq(flashcard.id, data.id), eq(flashcard.userId, userId)))
    .returning();

  return { success: true, flashcard: updated[0] };
}
