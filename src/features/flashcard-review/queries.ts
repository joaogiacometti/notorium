import { and, eq, inArray, lte, not, or, type SQL, sql } from "drizzle-orm";
import { getDb } from "@/db/index";
import { flashcard, flashcardSchedule, folder } from "@/db/schema";
import {
  buildDueAtFilter,
  buildLearningLaterTodayFilter,
  newFlashcardFilter,
  reviewQueueGroupOrder,
  scheduledFlashcard,
  spreadSiblingsOrder,
  studyDayScanCutoff,
  studyLaterLastOrder,
} from "@/features/flashcard-review/due-filter";
import { getRemainingNewCardsForToday } from "@/features/flashcard-review/new-card-limit";
import type {
  FlashcardReviewEntity,
  FlashcardReviewScheduling,
  FlashcardReviewState,
  FlashcardReviewSummary,
} from "@/features/flashcard-review/types";
import { activeFlashcardFilter } from "@/features/flashcards/active-filter";
import { readFsrsSettings } from "@/features/flashcards/fsrs/settings-queries";
import { flashcardLastPart } from "@/features/flashcards/schedules";
import type { FlashcardEntity } from "@/features/flashcards/types";
import {
  getDescendantFolderIds,
  getFolderPathMapForUser,
} from "@/features/folders/queries";
import { LIMITS } from "@/lib/config/limits";

type ReviewableFlashcard = Pick<
  FlashcardEntity,
  "id" | "folderId" | "archivedAt"
> &
  FlashcardReviewScheduling & { part: number };

/** The columns a review schedules. */
export const schedulingColumns = {
  state: flashcardSchedule.state,
  dueAt: flashcardSchedule.dueAt,
  stability: flashcardSchedule.stability,
  stabilityFast: flashcardSchedule.stabilityFast,
  difficulty: flashcardSchedule.difficulty,
  intervalDays: flashcardSchedule.intervalDays,
  learningStep: flashcardSchedule.learningStep,
  lastReviewedAt: flashcardSchedule.lastReviewedAt,
  reviewCount: flashcardSchedule.reviewCount,
  lapseCount: flashcardSchedule.lapseCount,
};

const reviewEntityColumns = {
  id: flashcard.id,
  type: flashcard.type,
  front: flashcard.front,
  speakFront: flashcard.speakFront,
  back: flashcard.back,
  occlusion: flashcard.occlusion,
  folderId: flashcard.folderId,
  studyLaterAt: flashcard.studyLaterAt,
  part: flashcardSchedule.part,
  lastPart: flashcardLastPart(),
  ...schedulingColumns,
  folderName: folder.name,
};

export interface GetDueFlashcardsOptions {
  folderId?: string;
  folderIds?: string[];
  limit?: number;
}

function parseNullableUtcTimestamp(value: unknown): Date | null {
  if (value === null || value === undefined) {
    return null;
  }
  if (value instanceof Date) {
    return value;
  }
  const raw = String(value).trim();
  const hasZone = raw.endsWith("Z") || /[+-]\d{2}:?\d{2}$/.test(raw);
  const iso = hasZone ? raw.replace(" ", "T") : `${raw.replace(" ", "T")}Z`;
  const parsed = new Date(iso);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

async function getScopedFilters(
  userId: string,
  options: Pick<GetDueFlashcardsOptions, "folderId" | "folderIds"> = {},
): Promise<SQL<unknown>[]> {
  const filters: SQL<unknown>[] = [
    eq(flashcardSchedule.userId, userId),
    activeFlashcardFilter(),
  ];

  if (options.folderIds && options.folderIds.length > 0) {
    filters.push(inArray(flashcard.folderId, options.folderIds));
  } else if (options.folderId) {
    const descendantFolderIds = await getDescendantFolderIds(
      userId,
      options.folderId,
    );
    filters.push(inArray(flashcard.folderId, descendantFolderIds));
  }

  return filters;
}

function resolveDueLimit(limit: number | undefined): number {
  return limit && limit > 0
    ? Math.min(limit, LIMITS.reviewDueLimitMax)
    : LIMITS.reviewDueLimitDefault;
}

/**
 * Due cards a session may show: every started card, plus the first
 * `newCardAllowance` new cards in queue order.
 */
function buildQueueableFilter(
  scopeFilters: SQL<unknown>[],
  dueFilter: SQL<unknown>,
  now: Date,
  timeZone: string,
  newCardAllowance: number,
): SQL<unknown> {
  if (newCardAllowance <= 0) {
    return and(...scopeFilters, dueFilter, not(newFlashcardFilter())) as SQL;
  }

  const allowedNewCards = getDb()
    .select({
      flashcardId: flashcardSchedule.flashcardId,
      part: flashcardSchedule.part,
    })
    .from(flashcardSchedule)
    .innerJoin(flashcard, scheduledFlashcard())
    .where(and(...scopeFilters, dueFilter, newFlashcardFilter()))
    .orderBy(studyLaterLastOrder(), ...spreadSiblingsOrder(now, timeZone))
    .limit(newCardAllowance);

  return and(
    ...scopeFilters,
    dueFilter,
    or(
      not(newFlashcardFilter()),
      sql`(${flashcardSchedule.flashcardId}, ${flashcardSchedule.part}) in ${allowedNewCards}`,
    ),
  ) as SQL;
}

async function selectDueFlashcards(
  queueableFilter: SQL<unknown>,
  folderPathMap: Map<string, string>,
  now: Date,
  timeZone: string,
  limit: number,
): Promise<FlashcardReviewEntity[]> {
  const rows = await getDb()
    .select(reviewEntityColumns)
    .from(flashcardSchedule)
    .innerJoin(flashcard, scheduledFlashcard())
    .innerJoin(folder, eq(flashcard.folderId, folder.id))
    .where(queueableFilter)
    .orderBy(
      studyLaterLastOrder(),
      reviewQueueGroupOrder(now, timeZone),
      ...spreadSiblingsOrder(now, timeZone),
    )
    .limit(limit);

  return rows.map((row) => ({
    ...row,
    folderPath: folderPathMap.get(row.folderId) ?? row.folderName,
  }));
}

async function countScopedFlashcards(
  scopeFilters: SQL<unknown>[],
  dueFilter: SQL<unknown>,
  learningLaterFilter: SQL<unknown>,
  scanCutoff: Date,
  newCardAllowance: number,
): Promise<FlashcardReviewSummary> {
  const rows = await getDb()
    .select({
      dueStarted:
        sql<number>`count(*) filter (where not ${newFlashcardFilter()} and ${dueFilter})`.mapWith(
          Number,
        ),
      dueNew:
        sql<number>`count(*) filter (where ${newFlashcardFilter()} and ${dueFilter})`.mapWith(
          Number,
        ),
      learningLaterTodayCount:
        sql<number>`count(*) filter (where ${learningLaterFilter})`.mapWith(
          Number,
        ),
      nextLearningDueAt:
        sql<Date | null>`min(${flashcardSchedule.dueAt}) filter (where ${learningLaterFilter})`.mapWith(
          parseNullableUtcTimestamp,
        ),
    })
    .from(flashcardSchedule)
    .innerJoin(flashcard, scheduledFlashcard())
    .where(and(...scopeFilters, lte(flashcardSchedule.dueAt, scanCutoff)));

  const row = rows[0];
  const learningLaterTodayCount = row?.learningLaterTodayCount ?? 0;
  const nextLearningDueAt =
    learningLaterTodayCount > 0 ? (row?.nextLearningDueAt ?? null) : null;

  return {
    dueCount:
      (row?.dueStarted ?? 0) + Math.min(row?.dueNew ?? 0, newCardAllowance),
    ...(learningLaterTodayCount > 0
      ? { learningLaterTodayCount, nextLearningDueAt }
      : {}),
  };
}

/**
 * The due-card batch, counts, and scheduler settings for a review session.
 * Started cards come before new ones, and new cards stop at today's limit.
 * Scope filters are resolved once and shared by the card and count queries.
 *
 * @example
 * const state = await getFlashcardReviewStateForUser(userId, "UTC", { limit: 50 });
 */
export async function getFlashcardReviewStateForUser(
  userId: string,
  timeZone: string,
  options: GetDueFlashcardsOptions = {},
): Promise<FlashcardReviewState> {
  const now = new Date();
  const [settings, scopeFilters, folderPathMap] = await Promise.all([
    readFsrsSettings(userId),
    getScopedFilters(userId, options),
    getFolderPathMapForUser(userId),
  ]);
  const newCardAllowance = await getRemainingNewCardsForToday(
    userId,
    now,
    timeZone,
    settings.newCardsPerDay,
  );
  const dueFilter = buildDueAtFilter(now, timeZone);
  const learningLaterFilter = buildLearningLaterTodayFilter(now, timeZone);
  const scanCutoff = studyDayScanCutoff(now, timeZone);
  const [cards, summary] = await Promise.all([
    selectDueFlashcards(
      buildQueueableFilter(
        scopeFilters,
        dueFilter,
        now,
        timeZone,
        newCardAllowance,
      ),
      folderPathMap,
      now,
      timeZone,
      resolveDueLimit(options.limit),
    ),
    countScopedFlashcards(
      scopeFilters,
      dueFilter,
      learningLaterFilter,
      scanCutoff,
      newCardAllowance,
    ),
  ]);

  return {
    cards,
    summary,
    scheduler: {
      desiredRetention: settings.desiredRetention,
      weights: settings.weights,
    },
  };
}

/**
 * One question's schedule; the only row a grade or its undo writes.
 *
 * @example tx.update(flashcardSchedule).set(values).where(ownSchedule(userId, card));
 */
export function ownSchedule(
  userId: string,
  { id, part }: { id: string; part: number },
): SQL | undefined {
  return and(
    eq(flashcardSchedule.flashcardId, id),
    eq(flashcardSchedule.part, part),
    eq(flashcardSchedule.userId, userId),
  );
}

/**
 * Load only the columns a grade needs: ownership, folder, and scheduling
 * state. The client already holds the card's folder name and path, so no
 * folder join or path lookup runs on the grading hot path.
 *
 * @example
 * const card = await getReviewableFlashcardForUser(userId, { id: flashcardId, part: 1 });
 */
export async function getReviewableFlashcardForUser(
  userId: string,
  question: { id: string; part: number },
): Promise<ReviewableFlashcard | null> {
  const rows = await getDb()
    .select({
      id: flashcard.id,
      part: flashcardSchedule.part,
      folderId: flashcard.folderId,
      ...schedulingColumns,
      archivedAt: flashcard.archivedAt,
    })
    .from(flashcardSchedule)
    .innerJoin(flashcard, scheduledFlashcard())
    .where(ownSchedule(userId, question))
    .limit(1);

  return rows[0] ?? null;
}
