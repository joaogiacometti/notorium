import { and, desc, eq } from "drizzle-orm";
import { getDb } from "@/db/index";
import { flashcard, flashcardReviewLog } from "@/db/schema";
import { isCardDueWithLearnAhead } from "@/features/flashcard-review/constants";
import { getReviewableFlashcardForUser } from "@/features/flashcard-review/queries";
import {
  scheduleGradeAt,
  schedulingOf,
} from "@/features/flashcard-review/state";
import type {
  FlashcardReviewEntity,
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

const flashcardReviewSelection = {
  id: flashcard.id,
  front: flashcard.front,
  speakFront: flashcard.speakFront,
  back: flashcard.back,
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
  studyLaterAt: flashcard.studyLaterAt,
  folderId: flashcard.folderId,
};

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
): Promise<ReviewFlashcardResult> {
  // Independent reads: run them together so a grade waits on one round-trip.
  const [alreadyApplied, settings, existingCard] = await Promise.all([
    data.clientReviewId
      ? hasAppliedClientReviewId(userId, data.clientReviewId)
      : false,
    ensureFsrsSettings(userId),
    getReviewableFlashcardForUser(userId, data.id),
  ]);

  if (alreadyApplied || !existingCard) {
    return actionError("flashcards.review.notFound");
  }

  // A session opened before the card was archived may still show it.
  if (existingCard.archivedAt) {
    return actionError("flashcards.review.archived");
  }

  if (!isCardDueWithLearnAhead(existingCard, reviewedAt)) {
    return actionError("flashcards.review.notDue");
  }

  const nextState = scheduleGradeAt({
    card: existingCard,
    grade: data.grade,
    scheduler: settings,
    reviewedAt,
  });

  let updatedCard: FlashcardReviewEntity | undefined;

  try {
    updatedCard = await getDb().transaction(async (tx) => {
      const updatedCards = await tx
        .update(flashcard)
        .set(getFlashcardReviewUpdateValues(nextState, reviewedAt))
        .where(
          and(
            eq(flashcard.id, existingCard.id),
            eq(flashcard.userId, userId),
            eq(flashcard.reviewCount, existingCard.reviewCount),
          ),
        )
        .returning(flashcardReviewSelection);

      const updatedCard = updatedCards[0];
      if (!updatedCard) {
        throw new Error(
          `Flashcard review conflict for ${existingCard.id}; expected reviewCount ${existingCard.reviewCount}`,
        );
      }

      await tx.insert(flashcardReviewLog).values({
        id: crypto.randomUUID(),
        flashcardId: existingCard.id,
        folderId: existingCard.folderId,
        userId,
        clientReviewId: data.clientReviewId,
        reviewCountAfter: nextState.reviewCount,
        previousSchedulingState: getPreviousSchedulingState(existingCard),
        rating: data.grade,
        reviewedAt,
      });

      return updatedCard;
    });
  } catch {
    return actionError("flashcards.review.unavailable");
  }

  if (!updatedCard) {
    return actionError("flashcards.review.notFound");
  }

  return {
    success: true,
    flashcard: updatedCard,
  };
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
        .update(flashcard)
        .set(
          restoreSchedulingState(
            latestReview.previousSchedulingState,
            restoredAt,
          ),
        )
        .where(
          and(
            eq(flashcard.id, data.id),
            eq(flashcard.userId, userId),
            eq(flashcard.reviewCount, latestReview.reviewCountAfter),
            eq(flashcard.lastReviewedAt, latestReview.reviewedAt),
          ),
        )
        .returning({ id: flashcard.id });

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
): Promise<ReviewFlashcardResult> {
  return applyFlashcardReviewForUser(userId, data, new Date());
}
