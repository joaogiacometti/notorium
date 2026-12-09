import { and, count, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "@/db/index";
import { flashcard } from "@/db/schema";
import type {
  MergeFlashcardsResult,
  ReplaceFlashcardFailure,
  ReplaceFlashcardResult,
} from "@/features/flashcard-triage/contract";
import type {
  MergeFlashcardsForm,
  ReplaceFlashcardForm,
} from "@/features/flashcard-triage/validation";
import { activeFlashcardFilter } from "@/features/flashcards/active-filter";
import {
  type FlashcardFolderTarget,
  resolveFlashcardFolderTarget,
  writeFlashcardIntoFolder,
} from "@/features/flashcards/folder-target";
import {
  flashcardContentColumns,
  newFlashcardColumns,
} from "@/features/flashcards/mutations";
import type { FlashcardEntity } from "@/features/flashcards/types";
import { LIMITS } from "@/lib/config/limits";
import {
  type ActionErrorResult,
  actionError,
} from "@/lib/server/server-action-errors";
import { uniqueItems } from "@/lib/utils";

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

type Transaction = Parameters<
  Parameters<ReturnType<typeof getDb>["transaction"]>[0]
>[0];

// Carries a step's public error out of the transaction, rolling it back.
class TriageWriteFailure extends Error {
  constructor(readonly result: ReplaceFlashcardFailure) {
    super(result.errorCode);
  }
}

async function inTransaction<T>(
  run: (tx: Transaction) => Promise<T>,
): Promise<T | ReplaceFlashcardFailure> {
  try {
    return await getDb().transaction(run);
  } catch (error) {
    if (error instanceof TriageWriteFailure) return error.result;
    throw error;
  }
}

function written<T>(result: { value: T } | ActionErrorResult): T {
  if ("errorCode" in result) throw new TriageWriteFailure(result);
  return result.value;
}

// Folders that gained cards must stay within the per-folder limit; checked
// after the writes, so several cards into one folder all count.
async function assertFolderRoom(
  tx: Transaction,
  userId: string,
  folderIds: string[],
): Promise<void> {
  if (folderIds.length === 0) return;
  const totals = await tx
    .select({ total: count() })
    .from(flashcard)
    .where(
      and(eq(flashcard.userId, userId), inArray(flashcard.folderId, folderIds)),
    )
    .groupBy(flashcard.folderId);
  if (totals.some(({ total }) => total > LIMITS.maxFlashcardsPerFolder)) {
    throw new TriageWriteFailure(
      actionError("limits.flashcardLimit", {
        errorParams: { max: LIMITS.maxFlashcardsPerFolder },
      }),
    );
  }
}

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
  const target = await resolveFlashcardFolderTarget(userId, data.card);
  if ("errorCode" in target) return target;
  const ids = [data.keepId, ...data.duplicateIds];

  return inTransaction(async (tx) => {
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
      throw new TriageWriteFailure(
        actionError("flashcards.triage.mergeChanged"),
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
): Promise<ReplaceFlashcardResult> {
  const targets: FlashcardFolderTarget[] = [];
  for (const card of data.cards) {
    const target = await resolveFlashcardFolderTarget(userId, card);
    if ("errorCode" in target) return target;
    targets.push(target);
  }

  return inTransaction(async (tx) => {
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
    if (!old) throw new TriageWriteFailure(actionError("flashcards.notFound"));

    const created: FlashcardEntity[] = [];
    const failedDrafts: Array<{ index: number; error: ActionErrorResult }> = [];
    for (const [index, card] of data.cards.entries()) {
      const target = targets[index];
      if (!target) continue;
      // Each card in its own savepoint, so one failure still lets the rest
      // report theirs before everything rolls back.
      const result = await tx
        .transaction(async (step) =>
          written(
            await writeFlashcardIntoFolder(
              step,
              userId,
              target,
              async (writer, folderId) => {
                const [inserted] = await writer
                  .insert(flashcard)
                  .values(newFlashcardColumns(userId, folderId, card))
                  .returning();
                return inserted;
              },
            ),
          ),
        )
        .catch((error: unknown) => {
          if (error instanceof TriageWriteFailure) return error.result;
          throw error;
        });
      if ("errorCode" in result) failedDrafts.push({ index, error: result });
      else created.push(result);
    }
    const [firstFailure] = failedDrafts;
    if (firstFailure) {
      throw new TriageWriteFailure({ ...firstFailure.error, failedDrafts });
    }
    await assertFolderRoom(
      tx,
      userId,
      uniqueItems(created.map((card) => card.folderId)),
    );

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
