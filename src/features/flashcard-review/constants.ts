import {
  getStudyDayBounds,
  type StudyDayBounds,
} from "@/features/flashcard-review/study-day";
import type { FlashcardReviewEntity } from "@/features/flashcard-review/types";

export const LEARN_AHEAD_WINDOW_MS = 20 * 60 * 1000;

export const LEARN_AHEAD_STATES = ["learning", "relearning"] as const;

type LearnAheadState = (typeof LEARN_AHEAD_STATES)[number];
const learnAheadStates: ReadonlySet<LearnAheadState> = new Set(
  LEARN_AHEAD_STATES,
);

export type DueCheckCard = Pick<
  FlashcardReviewEntity,
  "state" | "dueAt" | "lastReviewedAt"
>;

export function isLearnAheadState(state: string): boolean {
  return learnAheadStates.has(state as LearnAheadState);
}

/**
 * Whether a started card reviewed on an earlier study day is due for today's
 * study day. Keeping exact `dueAt` timestamps in storage while unlocking
 * interday cards at the 04:00 study-day rollover stops multi-day reviews from
 * trickling in minute by minute without distorting FSRS-7's fractional timing.
 */
export function isInterdayDueCard(
  card: DueCheckCard,
  bounds: StudyDayBounds,
): boolean {
  return (
    card.state !== "new" &&
    card.lastReviewedAt !== null &&
    card.lastReviewedAt !== undefined &&
    card.lastReviewedAt.getTime() < bounds.start.getTime() &&
    card.dueAt.getTime() < bounds.end.getTime()
  );
}

/**
 * Whether a learning or relearning card reviewed today will become due again
 * later in the same study day, outside the 20-minute learn-ahead window.
 */
export function isLearningDueLaterToday(
  card: DueCheckCard,
  now: Date,
  timeZone = "UTC",
): boolean {
  if (!isLearnAheadState(card.state)) {
    return false;
  }

  const bounds = getStudyDayBounds(now, timeZone);
  if (isInterdayDueCard(card, bounds)) {
    return false;
  }

  const dueMs = card.dueAt.getTime();
  return (
    dueMs > now.getTime() + LEARN_AHEAD_WINDOW_MS &&
    dueMs < bounds.end.getTime()
  );
}

/**
 * Single client/server rule for whether a card is due right now:
 * 1. Its exact due instant has passed (`dueAt <= now`),
 * 2. It is a learning/relearning card within the 20-minute learn-ahead window,
 * 3. It is a started card reviewed on an earlier study day whose `dueAt` falls
 *    within today's study day (before the next 04:00 rollover).
 */
export function isCardDueWithLearnAhead(
  card: DueCheckCard,
  now: Date,
  timeZone = "UTC",
): boolean {
  if (card.dueAt.getTime() <= now.getTime()) {
    return true;
  }

  if (
    isLearnAheadState(card.state) &&
    card.dueAt.getTime() <= now.getTime() + LEARN_AHEAD_WINDOW_MS
  ) {
    return true;
  }

  return isInterdayDueCard(card, getStudyDayBounds(now, timeZone));
}
