import {
  and,
  eq,
  gt,
  gte,
  inArray,
  isNull,
  lt,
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
import {
  getStudyDayBounds,
  type StudyDayBounds,
} from "@/features/flashcard-review/study-day";
import { activeFlashcardFilter } from "@/features/flashcards/active-filter";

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
  const bounds = getStudyDayBounds(now, timeZone);
  return and(
    activeFlashcardFilter(),
    scheduleDueFilter(flashcardSchedule, now, bounds),
    not(waitsForSiblingFilter(now, timeZone, bounds)),
  ) as SQL<unknown>;
}

/**
 * Upper bound on `dueAt` covering every card due now (including interday cards
 * due before the next 04:00 rollover and learning cards inside learn-ahead) as
 * well as learning cards returning later in the same study day.
 */
export function studyDayScanCutoff(now: Date, timeZone: string): Date {
  const aheadCutoff = now.getTime() + LEARN_AHEAD_WINDOW_MS;
  const nextDayStart = getStudyDayBounds(now, timeZone).end.getTime();
  return new Date(Math.max(aheadCutoff, nextDayStart));
}

/**
 * Learning/relearning cards reviewed today that leave the current session
 * because their next step is past the 20-minute learn-ahead window, yet still
 * falls before the next 04:00 study-day rollover.
 */
export function buildLearningLaterTodayFilter(
  now: Date,
  timeZone: string,
): SQL<unknown> {
  const bounds = getStudyDayBounds(now, timeZone);
  const aheadCutoff = new Date(now.getTime() + LEARN_AHEAD_WINDOW_MS);
  return and(
    activeFlashcardFilter(),
    inArray(flashcardSchedule.state, LEARN_AHEAD_STATES),
    gt(flashcardSchedule.dueAt, aheadCutoff),
    lt(flashcardSchedule.dueAt, bounds.end),
    or(
      isNull(flashcardSchedule.lastReviewedAt),
      gte(flashcardSchedule.lastReviewedAt, bounds.start),
    ),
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
 * learn-ahead window and started cards from earlier study days due before the
 * next 04:00 rollover. The outer `dueAt <= maxCutoff` bound is implied by all
 * three branches; stating it lets Postgres range-scan the (userId, dueAt)
 * index instead of scanning the OR.
 */
function scheduleDueFilter(
  schedule: ScheduleTable,
  now: Date,
  bounds: StudyDayBounds,
): SQL {
  const aheadCutoff = new Date(now.getTime() + LEARN_AHEAD_WINDOW_MS);
  const maxCutoff = new Date(
    Math.max(aheadCutoff.getTime(), bounds.end.getTime()),
  );
  return and(
    lte(schedule.dueAt, maxCutoff),
    or(
      lte(schedule.dueAt, now),
      and(
        lte(schedule.dueAt, aheadCutoff),
        inArray(schedule.state, LEARN_AHEAD_STATES),
      ),
      interdayDueFilter(schedule, bounds),
    ),
  ) as SQL;
}

function interdayDueFilter(
  schedule: ScheduleTable,
  bounds: StudyDayBounds,
): SQL {
  return and(
    ne(schedule.state, "new"),
    lt(schedule.lastReviewedAt, bounds.start),
    lt(schedule.dueAt, bounds.end),
  ) as SQL;
}

// Like Anki's sibling burying: a question waits while another of its card was
// reviewed today or is due ahead of it. Seeing one would jog the memory of the
// next, and FSRS would take the easy answer for a lasting memory. One in
// learning never waits, since its steps are minutes long.
function waitsForSiblingFilter(
  now: Date,
  timeZone: string,
  bounds: StudyDayBounds,
): SQL {
  return sql`(
    ${partsTakeTurnsFilter()}
    and ${not(inArray(flashcardSchedule.state, LEARN_AHEAD_STATES))}
    and exists (
      select 1 from ${flashcardSchedule} ${sql.identifier("sibling")}
      where ${eq(sibling.flashcardId, flashcardSchedule.flashcardId)}
        and ${ne(sibling.part, flashcardSchedule.part)}
        and ${isNull(sibling.removedAt)}
        and (
          ${localReviewDay(sibling.lastReviewedAt, timeZone)} = ${bounds.day}
          or (
            ${scheduleDueFilter(sibling, now, bounds)}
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
 * Review-queue sort term after `studyLaterLastOrder`: started cards due now or
 * due today from an earlier study day (0), then new cards (1), then same-day
 * learning cards inside the learn-ahead window (2), so started cards are never
 * crowded out by new ones and a short learning step is only shown early when
 * nothing else is left. Mirrors `orderReviewQueue` on the client.
 *
 * @example
 * .orderBy(studyLaterLastOrder(), reviewQueueGroupOrder(now, "UTC"), asc(flashcardSchedule.dueAt))
 */
export function reviewQueueGroupOrder(
  now: Date,
  timeZone = "UTC",
): SQL<number> {
  const bounds = getStudyDayBounds(now, timeZone);
  return sql<number>`case when ${newFlashcardFilter()} then 1 when ${and(
    inArray(flashcardSchedule.state, LEARN_AHEAD_STATES),
    gt(flashcardSchedule.dueAt, now),
    or(
      isNull(flashcardSchedule.lastReviewedAt),
      gte(flashcardSchedule.lastReviewedAt, bounds.start),
    ),
  )} then 2 else 0 end`;
}

/**
 * Review-queue sort terms within a group: the first due question of every
 * card, then the second ones, so questions on the same picture are spread
 * across the session instead of coming back to back.
 *
 * @example
 * .orderBy(studyLaterLastOrder(), reviewQueueGroupOrder(now, "UTC"), ...spreadSiblingsOrder(now, "UTC"))
 */
export function spreadSiblingsOrder(now: Date, timeZone = "UTC"): SQL[] {
  const { flashcardId, dueAt, part } = flashcardSchedule;
  return [
    sql`row_number() over (partition by ${flashcardId} order by ${reviewQueueGroupOrder(now, timeZone)}, ${dueAt}, ${part})`,
    sql`${dueAt}`,
    sql`${flashcard.createdAt}`,
    sql`${part}`,
  ];
}
