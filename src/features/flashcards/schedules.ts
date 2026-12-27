import {
  and,
  eq,
  inArray,
  isNotNull,
  isNull,
  notInArray,
  type SQL,
  sql,
} from "drizzle-orm";
import type { getDb } from "@/db/index";
import { flashcard, flashcardSchedule } from "@/db/schema";
import { getInitialFlashcardSchedulingState } from "@/features/flashcards/fsrs";
import {
  type FlashcardQuestions,
  flashcardParts,
} from "@/features/flashcards/parts";

type ScheduleWriter = Pick<ReturnType<typeof getDb>, "insert" | "update">;

/**
 * Bring a saved card's schedules in step with its questions: the ones that
 * stay keep their progress, a removed one stops being asked, and an added one
 * starts as a new card or, if it is back, where it was. Call it in the
 * transaction that writes the card.
 *
 * @example await syncFlashcardSchedules(tx, userId, savedCard);
 */
export async function syncFlashcardSchedules(
  writer: ScheduleWriter,
  userId: string,
  card: FlashcardQuestions & { id: string },
): Promise<void> {
  // Kept, not deleted: autosave can catch a question between its deletion and
  // the undo that brings it back.
  await writer
    .update(flashcardSchedule)
    .set({ removedAt: new Date() })
    .where(
      and(
        eq(flashcardSchedule.flashcardId, card.id),
        eq(flashcardSchedule.userId, userId),
        notInArray(flashcardSchedule.part, flashcardParts(card)),
        isNull(flashcardSchedule.removedAt),
      ),
    );
  await insertFlashcardSchedules(writer, userId, card);
}

/**
 * Start a schedule for each of a card's questions that has none yet, and
 * resume those of questions that were removed before.
 *
 * @example await insertFlashcardSchedules(tx, userId, insertedCard);
 */
export async function insertFlashcardSchedules(
  writer: Pick<ScheduleWriter, "insert">,
  userId: string,
  card: FlashcardQuestions & { id: string },
): Promise<void> {
  const scheduling = getInitialFlashcardSchedulingState();
  await writer
    .insert(flashcardSchedule)
    .values(
      flashcardParts(card).map((part) => ({
        ...scheduling,
        flashcardId: card.id,
        part,
        userId,
      })),
    )
    .onConflictDoUpdate({
      target: [flashcardSchedule.flashcardId, flashcardSchedule.part],
      set: { removedAt: null },
      setWhere: isNotNull(flashcardSchedule.removedAt),
    });
}

/**
 * The highest question number a card ever had. New questions are numbered
 * after it, so none takes over the history of one that was removed.
 *
 * @example .select({ id: flashcard.id, lastPart: flashcardLastPart() })
 */
export function flashcardLastPart(): SQL<number> {
  return sql<number>`(
    select max(${flashcardSchedule.part}) from ${flashcardSchedule}
    where ${flashcardSchedule.flashcardId} = ${flashcard.id}
  )`.mapWith(Number);
}

/**
 * Forget the progress of every question on the given cards, returning the
 * schedules that were reset: none when no card is the user's.
 *
 * @example await resetFlashcardSchedules(getDb(), userId, ids);
 */
export async function resetFlashcardSchedules(
  writer: Pick<ScheduleWriter, "update">,
  userId: string,
  flashcardIds: string[],
): Promise<Array<{ flashcardId: string }>> {
  return writer
    .update(flashcardSchedule)
    .set(getInitialFlashcardSchedulingState())
    .where(
      and(
        inArray(flashcardSchedule.flashcardId, flashcardIds),
        eq(flashcardSchedule.userId, userId),
      ),
    )
    .returning({ flashcardId: flashcardSchedule.flashcardId });
}
