import {
  isCardDueWithLearnAhead,
  isLearningDueLaterToday,
  LEARN_AHEAD_STATES,
} from "@/features/flashcard-review/constants";
import {
  insertCardInQueue,
  orderReviewQueue,
  withAddedLearningLaterToday,
} from "@/features/flashcard-review/queue-order";
import { getStudyDayBounds } from "@/features/flashcard-review/study-day";
import type {
  FlashcardReviewEntity,
  FlashcardReviewSchedulerSettings,
  FlashcardReviewScheduling,
  FlashcardReviewState,
  FlashcardReviewSummary,
} from "@/features/flashcard-review/types";
import {
  type ReviewGrade,
  scheduleFlashcardReview,
} from "@/features/flashcards/fsrs";
import { flashcardParts } from "@/features/flashcards/parts";

const defaultReviewRefillThreshold = 5;

/**
 * Which queued cards a change touches: one question when `part` is given, as
 * grades are, or every queued question of the flashcard, as edits, archives,
 * and marks are.
 */
export interface ReviewCardRef {
  id: string;
  part?: number;
}

function refersTo(ref: ReviewCardRef, card: FlashcardReviewEntity): boolean {
  return (
    ref.id === card.id && (ref.part === undefined || ref.part === card.part)
  );
}

/**
 * Tells queued cards apart, as one flashcard can be queued once per question.
 *
 * @example <Card key={reviewCardKey(card)} />
 */
export function reviewCardKey(card: { id: string; part: number }): string {
  return `${card.id}:${card.part}`;
}

function countDueCards(
  cards: FlashcardReviewEntity[],
  now: Date,
  timeZone: string,
): number {
  return cards.filter((card) => isCardDueWithLearnAhead(card, now, timeZone))
    .length;
}

/**
 * Set or clear a card's study-later mark. Marking moves the card to the end
 * of the queue; clearing leaves it where it is.
 *
 * @example
 * commitReviewState(setFlashcardStudyLaterInState(state, card.id, new Date()));
 */
export function setFlashcardStudyLaterInState(
  state: FlashcardReviewState,
  cardId: string,
  studyLaterAt: Date | null,
): FlashcardReviewState {
  const cards = state.cards.map((card) =>
    card.id === cardId ? { ...card, studyLaterAt } : card,
  );
  return {
    ...state,
    cards: studyLaterAt
      ? [
          ...cards.filter((card) => card.id !== cardId),
          ...cards.filter((card) => card.id === cardId),
        ]
      : cards,
  };
}

/**
 * Take a graded card out of the queue, or put it back in its new place when it
 * is already due again.
 *
 * @example
 * commitReviewState(applyReviewedFlashcardToState(state, gradedCard, new Date()));
 */
export function applyReviewedFlashcardToState(
  state: FlashcardReviewState,
  graded: FlashcardReviewEntity,
  now: Date = new Date(),
  timeZone = "UTC",
): FlashcardReviewState {
  const remainingCards = state.cards.filter((card) => !refersTo(graded, card));
  const bounds = getStudyDayBounds(now, timeZone);

  if (isCardDueWithLearnAhead(graded, now, timeZone)) {
    return {
      ...state,
      cards: insertCardInQueue(remainingCards, graded, now, bounds),
    };
  }

  const baseSummary: FlashcardReviewSummary = {
    ...state.summary,
    dueCount: Math.max(0, state.summary.dueCount - 1),
  };

  return {
    ...state,
    cards: remainingCards,
    summary: isLearningDueLaterToday(graded, now, timeZone)
      ? withAddedLearningLaterToday(baseSummary, [graded.dueAt])
      : baseSummary,
  };
}

export function mergeFlashcardReviewStates(
  current: FlashcardReviewState,
  incoming: FlashcardReviewState,
  now: Date,
  timeZone = "UTC",
): FlashcardReviewState {
  if (current.cards.length === 0) {
    return {
      ...incoming,
      summary: {
        ...incoming.summary,
        dueCount: Math.max(
          incoming.summary.dueCount,
          countDueCards(incoming.cards, now, timeZone),
        ),
      },
    };
  }

  const seen = new Set(current.cards.map(reviewCardKey));
  const cards = [...current.cards];

  for (const card of incoming.cards) {
    if (seen.has(reviewCardKey(card))) {
      continue;
    }

    seen.add(reviewCardKey(card));
    cards.push(card);
  }

  const actualDueCount = countDueCards(cards, now, timeZone);

  return {
    cards: orderReviewQueue(cards, now, timeZone),
    summary: {
      ...incoming.summary,
      dueCount: Math.max(incoming.summary.dueCount, actualDueCount),
    },
    scheduler: incoming.scheduler,
  };
}

/** A saved edit, as the review session reads it. */
export type EditedFlashcard = Omit<
  FlashcardReviewEntity,
  | "part"
  | "lastPart"
  | "folderName"
  | "folderPath"
  | keyof FlashcardReviewScheduling
>;

/**
 * A question with its flashcard's edited content and its own scheduling, or
 * null when the edit removed the question. Other flashcards stay as they are.
 * A card moved to another folder loses its path, so its label comes from the
 * folder list.
 *
 * @example const shown = withEditedContent(card, savedFlashcard);
 */
export function withEditedContent(
  card: FlashcardReviewEntity,
  edited: EditedFlashcard,
): FlashcardReviewEntity | null {
  if (card.id !== edited.id) return card;
  const parts = flashcardParts(edited);
  if (!parts.includes(card.part)) return null;
  const { type, front, back, occlusion, speakFront, folderId } = edited;
  return {
    ...card,
    type,
    front,
    back,
    occlusion,
    speakFront,
    folderId,
    lastPart: Math.max(card.lastPart, ...parts),
    folderPath: card.folderId === folderId ? card.folderPath : undefined,
  };
}

/**
 * Show an edited flashcard's new content on each of its queued questions, drop
 * those it no longer asks, and drop queued siblings that now take turns (e.g.
 * turning off "keep the others covered" on a picture).
 *
 * @example
 * commitReviewState(updateFlashcardInReviewState(state, savedFlashcard));
 */
export function updateFlashcardInReviewState(
  state: FlashcardReviewState,
  edited: EditedFlashcard,
): FlashcardReviewState {
  const siblingsTakeTurns =
    edited.type === "cloze" ||
    (edited.type === "image_occlusion" && edited.occlusion?.hideAll === false);
  let keptSibling = false;
  const cards = state.cards.flatMap((card) => {
    const updated = withEditedContent(card, edited);
    if (!updated) return [];
    if (siblingsTakeTurns && updated.id === edited.id) {
      const learning = (LEARN_AHEAD_STATES as readonly string[]).includes(
        updated.state,
      );
      if (keptSibling && !learning) return [];
      keptSibling = true;
    }
    return [updated];
  });
  const removed = state.cards.length - cards.length;
  return {
    ...state,
    cards,
    summary: {
      ...state.summary,
      dueCount: Math.max(0, state.summary.dueCount - removed),
    },
  };
}

/**
 * Give queued cards new scheduling where they stand in the queue: the server's
 * answer to a grade, or a reset of every question of a flashcard.
 *
 * @example
 * commitReviewState(rescheduleInReviewState(state, gradedCard, result.scheduling));
 */
export function rescheduleInReviewState(
  state: FlashcardReviewState,
  ref: ReviewCardRef,
  scheduling: FlashcardReviewScheduling,
): FlashcardReviewState {
  return {
    ...state,
    cards: state.cards.map((card) =>
      refersTo(ref, card) ? { ...card, ...schedulingOf(scheduling) } : card,
    ),
  };
}

export function shouldRefillFlashcardReviewState(
  state: FlashcardReviewState,
  threshold: number = defaultReviewRefillThreshold,
): boolean {
  return (
    state.summary.dueCount > state.cards.length &&
    state.cards.length <= threshold
  );
}

/**
 * Remove cards from the local review state, lowering the due count for those
 * still queued: an archived card, or one deleted or moved out of scope when
 * the server state cannot be re-read.
 *
 * @example
 * commitReviewState(removeFlashcardsFromReviewState(state, [{ id: deletedId }]));
 */
export function removeFlashcardsFromReviewState(
  state: FlashcardReviewState,
  removed: readonly ReviewCardRef[],
): FlashcardReviewState {
  const cards = state.cards.filter(
    (card) => !removed.some((ref) => refersTo(ref, card)),
  );
  const removedCount = state.cards.length - cards.length;
  return {
    ...state,
    cards,
    summary: {
      ...state.summary,
      dueCount: Math.max(0, state.summary.dueCount - removedCount),
    },
  };
}

/**
 * Schedule a grade the way the server persists it. A learning card graded
 * inside its learn-ahead window is scheduled from the actual review time:
 * FSRS-7 models sub-day intervals, so an early recall earns a smaller
 * stability gain instead of being credited with the full planned delay.
 * Shared by the server mutation and the client's optimistic grade so both
 * compute the same next state.
 *
 * @example
 * const next = scheduleGradeAt({ card, grade: "good", scheduler, reviewedAt: new Date() });
 */
export function scheduleGradeAt({
  card,
  grade,
  scheduler,
  reviewedAt,
}: {
  card: Parameters<typeof scheduleFlashcardReview>[0]["card"];
  grade: ReviewGrade;
  scheduler: FlashcardReviewSchedulerSettings;
  reviewedAt: Date;
}): ReturnType<typeof scheduleFlashcardReview> {
  return scheduleFlashcardReview({
    card,
    grade,
    now: reviewedAt,
    desiredRetention: scheduler.desiredRetention,
    weights: scheduler.weights,
  });
}

/**
 * Only the fields a review schedules, without the card's content or marks.
 *
 * @example
 * const undone = { ...editedCard, ...schedulingOf(cardBeforeGrade) };
 */
export function schedulingOf({
  state,
  dueAt,
  stability,
  stabilityFast,
  difficulty,
  intervalDays,
  learningStep,
  lastReviewedAt,
  reviewCount,
  lapseCount,
}: FlashcardReviewScheduling): FlashcardReviewScheduling {
  return {
    state,
    dueAt,
    stability,
    stabilityFast,
    difficulty,
    intervalDays,
    learningStep,
    lastReviewedAt,
    reviewCount,
    lapseCount,
  };
}

/**
 * The card as it will look after the server applies the grade, so the review
 * queue can advance before the save round-trip finishes.
 *
 * @example
 * const graded = gradeFlashcardLocally(card, "again", state.scheduler, new Date());
 */
export function gradeFlashcardLocally(
  card: FlashcardReviewEntity,
  grade: ReviewGrade,
  scheduler: FlashcardReviewSchedulerSettings,
  reviewedAt: Date,
): FlashcardReviewEntity {
  const next = scheduleGradeAt({ card, grade, scheduler, reviewedAt });
  return {
    ...card,
    ...schedulingOf({ ...next, lastReviewedAt: reviewedAt }),
  };
}

/**
 * Put a card back at the front of the queue: a grade that failed to save (in
 * its pre-grade form), or an archive that failed or was undone. Restores the
 * due count when the card had left the queue.
 *
 * @example
 * commitReviewState(restoreFlashcardToFront(state, cardBeforeGrade));
 */
export function restoreFlashcardToFront(
  state: FlashcardReviewState,
  card: FlashcardReviewEntity,
): FlashcardReviewState {
  const others = state.cards.filter((queued) => !refersTo(card, queued));
  const returned = others.length === state.cards.length ? 1 : 0;
  return {
    ...state,
    cards: [card, ...others],
    summary: {
      ...state.summary,
      dueCount: state.summary.dueCount + returned,
    },
  };
}

/**
 * Put a card back at the front as it was before a grade. One still queued
 * (graded Again) only gets its scheduling back, keeping any edit, move, or
 * study-later mark made since.
 *
 * @example
 * commitReviewState(undoGradeLocally(state, cardBeforeGrade));
 */
export function undoGradeLocally(
  state: FlashcardReviewState,
  before: FlashcardReviewEntity,
): FlashcardReviewState {
  const queued = state.cards.find((card) => refersTo(before, card));
  return restoreFlashcardToFront(state, {
    ...before,
    ...queued,
    ...schedulingOf(before),
  });
}

export interface UnsavedLearningLater {
  card: ReviewCardRef;
  dueAt: Date;
}

/**
 * Lay the local queue over a fetched state for cards with a write the server
 * may not have reflected: one that left the queue (graded, archived) stays
 * out, and one still queued (an undone archive) stays in, ahead of its queue
 * group. Unsaved cards scheduled for later today are added to the returning
 * summary only when the server's batch still listed them as due (meaning the
 * save had not committed yet, avoiding double-counting).
 *
 * @example
 * const fresh = keepUnsavedFlashcards(fetched, current.cards, [gradedCard], new Date());
 */
export function keepUnsavedFlashcards(
  fetched: FlashcardReviewState,
  queue: FlashcardReviewEntity[],
  written: readonly ReviewCardRef[],
  now: Date,
  timeZone = "UTC",
  unsavedLearningLater: readonly UnsavedLearningLater[] = [],
): FlashcardReviewState {
  const saved = removeFlashcardsFromReviewState(fetched, written);
  const unsaved = queue.filter((card) =>
    written.some((ref) => refersTo(ref, card)),
  );
  const unreflectedReturningDueAt = unsavedLearningLater
    .filter(({ card }) =>
      fetched.cards.some((queued) => refersTo(card, queued)),
    )
    .map(({ dueAt }) => dueAt);
  return {
    ...saved,
    cards: orderReviewQueue([...unsaved, ...saved.cards], now, timeZone),
    summary: withAddedLearningLaterToday(
      {
        ...saved.summary,
        dueCount: saved.summary.dueCount + unsaved.length,
      },
      unreflectedReturningDueAt,
    ),
  };
}
