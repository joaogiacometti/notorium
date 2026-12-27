import {
  and,
  eq,
  gt,
  inArray,
  isNull,
  lte,
  ne,
  not,
  or,
  type SQL,
  sql,
} from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { flashcard, flashcardSchedule } from "@/db/schema";
import {
  LEARN_AHEAD_STATES,
  LEARN_AHEAD_WINDOW_MS,
} from "@/features/flashcard-review/constants";
import { localReviewDay } from "@/features/flashcard-review/local-review-day";
import { activeFlashcardFilter } from "@/features/flashcards/active-filter";
import { calendarDay } from "@/lib/dates/format";

// Another question of the same card.
const sibling = alias(flashcardSchedule, "sibling");

type ScheduleTable = typeof flashcardSchedule | typeof sibling;

/**
 * The single "is this question due" rule shared by the review queue and the
 * sidebar due badge, so both always count the same cards. Read from
 * `flashcard_schedule` joined to its `flashcard`. Archived cards are never due,
 * and questions that give each other away take turns, one a day.
 *
 * @example
 * db.select().from(flashcardSchedule).innerJoin(flashcard, scheduledFlashcard())
 *   .where(and(eq(flashcardSchedule.userId, id), buildDueAtFilter(new Date(), "UTC")));
 */
export function buildDueAtFilter(now: Date, timeZone: string): SQL<unknown> {
  return and(
    activeFlashcardFilter(),
    scheduleDueFilter(flashcardSchedule, now),
    not(waitsForSiblingFilter(now, timeZone)),
  ) as SQL<unknown>;
}

/** Joins a card to the schedules of the questions it asks. */
export function scheduledFlashcard(): SQL {
  return and(
    eq(flashcardSchedule.flashcardId, flashcard.id),
    isNull(flashcardSchedule.removedAt),
  ) as SQL;
}

/**
 * SQL twin of `isCardDueWithLearnAhead`, including learning cards inside the
 * learn-ahead window. The outer `dueAt <= cutoff` bound is implied by both
 * branches; stating it lets Postgres range-scan the (userId, dueAt) index
 * instead of the OR.
 */
function scheduleDueFilter(schedule: ScheduleTable, now: Date): SQL {
  const aheadCutoff = new Date(now.getTime() + LEARN_AHEAD_WINDOW_MS);
  return and(
    lte(schedule.dueAt, aheadCutoff),
    or(lte(schedule.dueAt, now), inArray(schedule.state, LEARN_AHEAD_STATES)),
  ) as SQL;
}

// Like Anki's sibling burying: a question waits while another of its card was
// reviewed today or is due ahead of it. Seeing one would jog the memory of the
// next, and FSRS would take the easy answer for a lasting memory. One in
// learning never waits, since its steps are minutes long.
function waitsForSiblingFilter(now: Date, timeZone: string): SQL {
  return sql`(
    ${partsTakeTurnsFilter()}
    and ${not(inArray(flashcardSchedule.state, LEARN_AHEAD_STATES))}
    and exists (
      select 1 from ${flashcardSchedule} ${sql.identifier("sibling")}
      where ${eq(sibling.flashcardId, flashcardSchedule.flashcardId)}
        and ${ne(sibling.part, flashcardSchedule.part)}
        and ${isNull(sibling.removedAt)}
        and (
          ${localReviewDay(sibling.lastReviewedAt, timeZone)} = ${calendarDay(now, timeZone)}
          or (
            ${scheduleDueFilter(sibling, now)}
            and ${turnOrder(sibling)} < ${turnOrder(flashcardSchedule)}
          )
        )
    )
  )`;
}

// Whether seeing one question of a card gives away the others: a cloze shows
// its other answers as text, and so does a picture with only one area covered.
function partsTakeTurnsFilter(): SQL {
  return sql`(${flashcard.type} = 'cloze' or (${flashcard.type} = 'image_occlusion' and ${flashcard.occlusion}->>'hideAll' = 'false'))`;
}

// Learning first, then reviews, then new; within each, the longest waiting.
function turnOrder(schedule: ScheduleTable): SQL {
  return sql`(case ${schedule.state} when 'new' then 2 when 'review' then 1 else 0 end, ${schedule.dueAt}, ${schedule.part})`;
}

/**
 * Leading review-queue sort term: unmarked cards (`false`) before cards marked
 * study later (`true`), so deferred cards come after every other due card even
 * across batches. Mirrors `orderReviewQueue` on the client.
 *
 * @example
 * .orderBy(studyLaterLastOrder(), asc(flashcardSchedule.dueAt))
 */
export function studyLaterLastOrder(): SQL<boolean> {
  return sql<boolean>`${flashcard.studyLaterAt} is not null`;
}

/** Cards never graded yet; these count against the daily new-card limit. */
export function newFlashcardFilter(): SQL<unknown> {
  return eq(flashcardSchedule.state, "new");
}

/**
 * Review-queue sort term after `studyLaterLastOrder`: started cards due now
 * (0), then new cards (1), then learning cards inside the learn-ahead window
 * (2), so started cards are never crowded out by new ones and a short
 * learning step is only shown early when nothing else is left. Mirrors
 * `orderReviewQueue` on the client.
 *
 * @example
 * .orderBy(studyLaterLastOrder(), reviewQueueGroupOrder(now), asc(flashcardSchedule.dueAt))
 */
export function reviewQueueGroupOrder(now: Date): SQL<number> {
  return sql<number>`case when ${newFlashcardFilter()} then 1 when ${gt(flashcardSchedule.dueAt, now)} then 2 else 0 end`;
}

/**
 * Review-queue sort terms within a group: the first due question of every
 * card, then the second ones, so questions on the same picture are spread
 * across the session instead of coming back to back.
 *
 * @example
 * .orderBy(studyLaterLastOrder(), reviewQueueGroupOrder(now), ...spreadSiblingsOrder(now))
 */
export function spreadSiblingsOrder(now: Date): SQL[] {
  const { flashcardId, dueAt, part } = flashcardSchedule;
  return [
    sql`row_number() over (partition by ${flashcardId} order by ${reviewQueueGroupOrder(now)}, ${dueAt}, ${part})`,
    sql`${dueAt}`,
    sql`${flashcard.createdAt}`,
    sql`${part}`,
  ];
}
