import { and, eq, inArray, sql } from "drizzle-orm";
import { flashcard } from "@/db/schema";
import type { MergeFlashcardsResult } from "@/features/flashcard-triage/contract";
import type {
  MergeFlashcardsForm,
  ReplaceFlashcardForm,
} from "@/features/flashcard-triage/validation";
import { activeFlashcardFilter } from "@/features/flashcards/active-filter";
import {
  assertFolderRoom,
  inFlashcardTransaction,
  insertFlashcards,
  resolveFlashcardBatchTargets,
  written,
} from "@/features/flashcards/batch-mutations";
import {
  FlashcardWriteFailure,
  writeFlashcardIntoFolder,
} from "@/features/flashcards/folder-target";
import { flashcardContentColumns } from "@/features/flashcards/mutations";
import type { CreateFlashcardsResult } from "@/features/flashcards/types";
import { actionError } from "@/lib/server/server-action-errors";

const schedulingColumns = {
  state: flashcard.state,
  dueAt: flashcard.dueAt,
  stability: flashcard.stability,
  stabilityFast: flashcard.stabilityFast,
  difficulty: flashcard.difficulty,
  intervalDays: flashcard.intervalDays,
  learningStep: flashcard.learningStep,
  lastReviewedAt: flashcard.lastReviewedAt,
  reviewCount: flashcard.reviewCount,
  lapseCount: flashcard.lapseCount,
};

type MergeRow = {
  id: string;
  folderId: string;
} & {
  [Key in keyof typeof schedulingColumns]: (typeof flashcard.$inferSelect)[Key];
};

/**
 * Merge duplicate cards into one, in a single transaction: the kept card
 * takes the most advanced scheduling of the group, so remembering it does
 * not start over, and the merged content the user saved; the duplicates are
 * deleted (their review logs remain). Every card must still be active; if
 * any step fails, nothing changes.
 *
 * @example
 * await mergeFlashcardsForUser(userId, { keepId: "a", duplicateIds: ["b"], card });
 */
export async function mergeFlashcardsForUser(
  userId: string,
  data: MergeFlashcardsForm,
): Promise<MergeFlashcardsResult> {
  const targets = await resolveFlashcardBatchTargets(userId, [data.card]);
  if ("errorCode" in targets) return targets;
  const [target] = targets;
  const ids = [data.keepId, ...data.duplicateIds];

  return inFlashcardTransaction(async (tx) => {
    // Locked so a review graded meanwhile cannot be lost by copying stale state.
    const rows: MergeRow[] = await tx
      .select({
        id: flashcard.id,
        folderId: flashcard.folderId,
        ...schedulingColumns,
      })
      .from(flashcard)
      .where(
        and(
          inArray(flashcard.id, ids),
          eq(flashcard.userId, userId),
          activeFlashcardFilter(),
        ),
      )
      .for("update");

    const kept = rows.find((row) => row.id === data.keepId);
    if (!kept || rows.length !== ids.length) {
      throw new FlashcardWriteFailure(
        actionError("flashcards.triage.cardsChanged"),
      );
    }

    // Deleted first, so the merged card may take a duplicate's front.
    await tx
      .delete(flashcard)
      .where(
        and(
          inArray(flashcard.id, data.duplicateIds),
          eq(flashcard.userId, userId),
        ),
      );

    const {
      id: _id,
      folderId: _folderId,
      ...scheduling
    } = mostAdvancedScheduling(rows);
    const saved = written(
      await writeFlashcardIntoFolder(
        tx,
        userId,
        target,
        async (writer, folderId) => {
          const [updated] = await writer
            .update(flashcard)
            .set({
              ...scheduling,
              folderId,
              ...flashcardContentColumns(data.card),
            })
            .where(and(eq(flashcard.id, kept.id), eq(flashcard.userId, userId)))
            .returning();
          return updated;
        },
      ),
    );
    if (saved.folderId !== kept.folderId) {
      await assertFolderRoom(tx, userId, [saved.folderId]);
    }
    return { success: true as const, flashcard: saved };
  });
}

/**
 * Replace a card with the cards it was rewritten or split into, in a single
 * transaction: the new cards are created and the old one archived (its
 * history stays). If any new card cannot be saved, nothing changes and
 * `failedDrafts` says which, by index.
 *
 * @example
 * await replaceFlashcardForUser(userId, { cardId: "a", cards: [first, second] });
 */
export async function replaceFlashcardForUser(
  userId: string,
  data: ReplaceFlashcardForm,
): Promise<CreateFlashcardsResult> {
  const targets = await resolveFlashcardBatchTargets(userId, data.cards);
  if ("errorCode" in targets) return targets;

  return inFlashcardTransaction(async (tx) => {
    const [old] = await tx
      .select({ id: flashcard.id })
      .from(flashcard)
      .where(
        and(
          eq(flashcard.id, data.cardId),
          eq(flashcard.userId, userId),
          activeFlashcardFilter(),
        ),
      )
      .for("update");
    if (!old)
      throw new FlashcardWriteFailure(actionError("flashcards.notFound"));

    const created = await insertFlashcards(tx, userId, data.cards, targets);

    await tx
      .update(flashcard)
      .set({
        archivedAt: new Date(),
        studyLaterAt: null,
        // Archiving is not a content edit: keep the manage table's order.
        updatedAt: sql`${flashcard.updatedAt}`,
      })
      .where(and(eq(flashcard.id, old.id), eq(flashcard.userId, userId)));

    return { success: true as const, flashcards: created };
  });
}

/** The card whose memory is strongest: highest stability, then most reviews. */
export function mostAdvancedScheduling<
  T extends Pick<MergeRow, "stability" | "reviewCount">,
>(rows: readonly T[]): T {
  const strength = (row: T) =>
    row.stability === null ? Number.NEGATIVE_INFINITY : Number(row.stability);
  return rows.reduce((best, row) =>
    strength(row) > strength(best) ||
    (strength(row) === strength(best) && row.reviewCount > best.reviewCount)
      ? row
      : best,
  );
}
