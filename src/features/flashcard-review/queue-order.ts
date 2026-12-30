import {
  isInterdayDueCard,
  isLearnAheadState,
} from "@/features/flashcard-review/constants";
import {
  getStudyDayBounds,
  type StudyDayBounds,
} from "@/features/flashcard-review/study-day";
import type {
  FlashcardReviewEntity,
  FlashcardReviewSummary,
} from "@/features/flashcard-review/types";

function isStudyLater(card: FlashcardReviewEntity): boolean {
  return card.studyLaterAt !== null;
}

// Queue groups in order: started cards due now or due today from an earlier
// study day, new cards, same-day learning cards shown ahead of time; then the
// same three for study-later cards. Mirrors the server's `studyLaterLastOrder`
// and `reviewQueueGroupOrder`.
function queueGroup(
  card: FlashcardReviewEntity,
  now: Date,
  bounds: StudyDayBounds,
): number {
  let group = 0;
  if (card.state === "new") {
    group = 1;
  } else if (
    isLearnAheadState(card.state) &&
    card.dueAt.getTime() > now.getTime() &&
    !isInterdayDueCard(card, bounds)
  ) {
    group = 2;
  }
  return (isStudyLater(card) ? 3 : 0) + group;
}

function shouldQueueBefore(
  card: FlashcardReviewEntity,
  candidate: FlashcardReviewEntity,
  now: Date,
  bounds: StudyDayBounds,
): boolean {
  const cardGroup = queueGroup(card, now, bounds);
  const candidateGroup = queueGroup(candidate, now, bounds);
  if (cardGroup !== candidateGroup) {
    return candidateGroup > cardGroup;
  }

  return candidate.dueAt.getTime() > card.dueAt.getTime();
}

export function insertCardInQueue(
  cards: FlashcardReviewEntity[],
  card: FlashcardReviewEntity,
  now: Date,
  bounds: StudyDayBounds,
): FlashcardReviewEntity[] {
  const nextCards = [...cards];
  const insertIndex = nextCards.findIndex((candidate) =>
    shouldQueueBefore(card, candidate, now, bounds),
  );

  if (insertIndex === -1) {
    nextCards.push(card);
    return nextCards;
  }

  nextCards.splice(insertIndex, 0, card);
  return nextCards;
}

function earliestDate(
  a: Date | null | undefined,
  b: Date | null | undefined,
): Date | null {
  if (!a) return b ?? null;
  if (!b) return a;
  return a.getTime() <= b.getTime() ? a : b;
}

/**
 * Adds locally scheduled same-day returning learning cards into a review
 * summary so the session end screen reflects them before their saves land.
 */
export function withAddedLearningLaterToday(
  summary: FlashcardReviewSummary,
  dueDates: readonly Date[],
): FlashcardReviewSummary {
  if (dueDates.length === 0) {
    return summary;
  }

  let nextDue = summary.nextLearningDueAt ?? null;
  for (const dueAt of dueDates) {
    nextDue = earliestDate(nextDue, dueAt);
  }

  return {
    ...summary,
    learningLaterTodayCount:
      (summary.learningLaterTodayCount ?? 0) + dueDates.length,
    nextLearningDueAt: nextDue,
  };
}

/**
 * Stable sort into queue groups: started cards due now or today, new cards,
 * same-day learning cards shown ahead of time, then study-later cards,
 * matching the server's review-queue sort. Order within a group is kept.
 *
 * @example
 * const cards = orderReviewQueue([...current.cards, ...incoming.cards], new Date());
 */
export function orderReviewQueue(
  cards: FlashcardReviewEntity[],
  now: Date,
  timeZone = "UTC",
): FlashcardReviewEntity[] {
  const bounds = getStudyDayBounds(now, timeZone);
  return [...cards].sort(
    (a, b) => queueGroup(a, now, bounds) - queueGroup(b, now, bounds),
  );
}
