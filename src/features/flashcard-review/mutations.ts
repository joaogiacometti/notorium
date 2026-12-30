import { and, desc, eq } from "drizzle-orm";
import { getDb } from "@/db/index";
import { flashcardReviewLog, flashcardSchedule } from "@/db/schema";
import { isCardDueWithLearnAhead } from "@/features/flashcard-review/constants";
import {
  getReviewableFlashcardForUser,
  ownSchedule,
  schedulingColumns,
} from "@/features/flashcard-review/queries";
import {
  scheduleGradeAt,
  schedulingOf,
} from "@/features/flashcard-review/state";
import type {
  FlashcardReviewScheduling,
  FlashcardReviewSchedulingSnapshot,
  ReviewFlashcardResult,
  UndoFlashcardReviewResult,
} from "@/features/flashcard-review/types";
import type {
  ReviewFlashcardForm,
  UndoFlashcardReviewForm,
} from "@/features/flashcard-review/validation";
import type { scheduleFlashcardReview } from "@/features/flashcards/fsrs";
import { ensureFsrsSettings } from "@/features/flashcards/fsrs/settings-mutations";
import { actionError } from "@/lib/server/server-action-errors";

function getFlashcardReviewUpdateValues(
  nextState: ReturnType<typeof scheduleFlashcardReview>,
  reviewedAt: Date,
) {
  return {
    state: nextState.state,
    dueAt: nextState.dueAt,
    stability: nextState.stability,
    stabilityFast: nextState.stabilityFast,
    difficulty: nextState.difficulty,
    intervalDays: nextState.intervalDays,
    learningStep: nextState.learningStep,
    lastReviewedAt: reviewedAt,
    reviewCount: nextState.reviewCount,
    lapseCount: nextState.lapseCount,
    updatedAt: reviewedAt,
  };
}

function getPreviousSchedulingState(
  card: FlashcardReviewScheduling,
): FlashcardReviewSchedulingSnapshot {
  return {
    ...schedulingOf(card),
    dueAt: card.dueAt.toISOString(),
    lastReviewedAt: card.lastReviewedAt?.toISOString() ?? null,
  };
}

function canRestoreSchedulingState(
  snapshot: FlashcardReviewSchedulingSnapshot,
): boolean {
  return snapshot.state === "new" || snapshot.stabilityFast != null;
}

function restoreSchedulingState(
  snapshot: FlashcardReviewSchedulingSnapshot,
  restoredAt: Date,
) {
  return {
    state: snapshot.state,
    dueAt: new Date(snapshot.dueAt),
    stability: snapshot.stability,
    stabilityFast: snapshot.stabilityFast ?? null,
    difficulty: snapshot.difficulty,
    intervalDays: snapshot.intervalDays,
    learningStep: snapshot.learningStep,
    lastReviewedAt: snapshot.lastReviewedAt
      ? new Date(snapshot.lastReviewedAt)
      : null,
    reviewCount: snapshot.reviewCount,
    lapseCount: snapshot.lapseCount,
    updatedAt: restoredAt,
  };
}

async function hasAppliedClientReviewId(
  userId: string,
  clientReviewId: string,
): Promise<boolean> {
  const rows = await getDb()
    .select({ id: flashcardReviewLog.id })
    .from(flashcardReviewLog)
    .where(
      and(
        eq(flashcardReviewLog.userId, userId),
        eq(flashcardReviewLog.clientReviewId, clientReviewId),
      ),
    )
    .limit(1);

  return rows.length > 0;
}

async function applyFlashcardReviewForUser(
  userId: string,
  data: ReviewFlashcardForm,
  reviewedAt: Date,
  timeZone: string,
): Promise<ReviewFlashcardResult> {
  // Independent reads: run them together so a grade waits on one round-trip.
  const [alreadyApplied, settings, existingCard] = await Promise.all([
    data.clientReviewId
      ? hasAppliedClientReviewId(userId, data.clientReviewId)
      : false,
    ensureFsrsSettings(userId),
    getReviewableFlashcardForUser(userId, data),
  ]);

  if (alreadyApplied || !existingCard) {
    return actionError("flashcards.review.notFound");
  }

  // A session opened before the card was archived may still show it.
  if (existingCard.archivedAt) {
    return actionError("flashcards.review.archived");
  }

  if (!isCardDueWithLearnAhead(existingCard, reviewedAt, timeZone)) {
    return actionError("flashcards.review.notDue");
  }

  const nextState = scheduleGradeAt({
    card: existingCard,
    grade: data.grade,
    scheduler: settings,
    reviewedAt,
  });

  try {
    const scheduling = await getDb().transaction(async (tx) => {
      const [updated] = await tx
        .update(flashcardSchedule)
        .set(getFlashcardReviewUpdateValues(nextState, reviewedAt))
        .where(
          and(
            ownSchedule(userId, existingCard),
            eq(flashcardSchedule.reviewCount, existingCard.reviewCount),
          ),
        )
        .returning(schedulingColumns);

      if (!updated) {
        throw new Error(
          `Flashcard review conflict for ${existingCard.id} part ${existingCard.part}; expected reviewCount ${existingCard.reviewCount}`,
        );
      }

      await tx.insert(flashcardReviewLog).values({
        id: crypto.randomUUID(),
        flashcardId: existingCard.id,
        part: existingCard.part,
        folderId: existingCard.folderId,
        userId,
        clientReviewId: data.clientReviewId,
        reviewCountAfter: nextState.reviewCount,
        previousSchedulingState: getPreviousSchedulingState(existingCard),
        rating: data.grade,
        reviewedAt,
      });

      return updated;
    });
    return { success: true, scheduling };
  } catch {
    return actionError("flashcards.review.unavailable");
  }
}

async function getLatestReviewForUndo(
  tx: Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0],
  userId: string,
  data: UndoFlashcardReviewForm,
) {
  const rows = await tx
    .select({
      id: flashcardReviewLog.id,
      clientReviewId: flashcardReviewLog.clientReviewId,
      reviewedAt: flashcardReviewLog.reviewedAt,
      reviewCountAfter: flashcardReviewLog.reviewCountAfter,
      previousSchedulingState: flashcardReviewLog.previousSchedulingState,
    })
    .from(flashcardReviewLog)
    .where(
      and(
        eq(flashcardReviewLog.userId, userId),
        eq(flashcardReviewLog.flashcardId, data.id),
        eq(flashcardReviewLog.part, data.part),
      ),
    )
    .orderBy(
      desc(flashcardReviewLog.reviewedAt),
      desc(flashcardReviewLog.createdAt),
    )
    .limit(1);

  const latestReview = rows[0];
  if (!latestReview || latestReview.clientReviewId !== data.clientReviewId) {
    return null;
  }

  return latestReview;
}

export async function undoFlashcardReviewForUser(
  userId: string,
  data: UndoFlashcardReviewForm,
): Promise<UndoFlashcardReviewResult> {
  const restoredAt = new Date();

  try {
    const restored = await getDb().transaction(async (tx) => {
      const latestReview = await getLatestReviewForUndo(tx, userId, data);
      if (
        !latestReview?.previousSchedulingState ||
        latestReview.reviewCountAfter === null ||
        !canRestoreSchedulingState(latestReview.previousSchedulingState)
      ) {
        return false;
      }

      const updatedCards = await tx
        .update(flashcardSchedule)
        .set(
          restoreSchedulingState(
            latestReview.previousSchedulingState,
            restoredAt,
          ),
        )
        .where(
          and(
            ownSchedule(userId, data),
            eq(flashcardSchedule.reviewCount, latestReview.reviewCountAfter),
            eq(flashcardSchedule.lastReviewedAt, latestReview.reviewedAt),
          ),
        )
        .returning({ part: flashcardSchedule.part });

      if (updatedCards.length === 0) {
        return false;
      }

      await tx
        .delete(flashcardReviewLog)
        .where(
          and(
            eq(flashcardReviewLog.id, latestReview.id),
            eq(flashcardReviewLog.userId, userId),
          ),
        );

      return true;
    });

    if (!restored) {
      return actionError("flashcards.review.undoUnavailable");
    }

    return { success: true };
  } catch {
    return actionError("flashcards.review.undoUnavailable");
  }
}

export async function reviewFlashcardForUser(
  userId: string,
  data: ReviewFlashcardForm,
  timeZone = "UTC",
): Promise<ReviewFlashcardResult> {
  return applyFlashcardReviewForUser(userId, data, new Date(), timeZone);
}
