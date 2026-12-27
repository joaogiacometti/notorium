import { type SQL, sql } from "drizzle-orm";
import { flashcard, flashcardReviewLog, flashcardSchedule } from "@/db/schema";
import type { ReviewGrade } from "@/features/flashcards/fsrs/types";

/**
 * Struggling cards (leeches): lapsed at least STRUGGLING_LAPSE_THRESHOLD times,
 * matching Anki's first leech warning (half its default threshold of 8). A card
 * stops counting once its last STRUGGLING_RECOVERY_STREAK reviews are all
 * passing grades, so an improved card drops off after it proves itself.
 */
export const STRUGGLING_LAPSE_THRESHOLD = 4;
export const STRUGGLING_RECOVERY_STREAK = 3;
const STRUGGLING_PASS_GRADES = [
  "good",
  "easy",
] as const satisfies readonly ReviewGrade[];

/**
 * Manage-table condition matching the user's struggling flashcards: those with
 * a struggling question, however well the others go.
 *
 * Example: filters.push(buildStrugglingFlashcardFilter(userId));
 */
export function buildStrugglingFlashcardFilter(userId: string): SQL {
  const recentRatings = sql`
    select ${flashcardReviewLog.rating} as rating
    from ${flashcardReviewLog}
    where ${flashcardReviewLog.userId} = ${userId}
      and ${flashcardReviewLog.flashcardId} = ${flashcardSchedule.flashcardId}
      and ${flashcardReviewLog.part} = ${flashcardSchedule.part}
    order by ${flashcardReviewLog.reviewedAt} desc, ${flashcardReviewLog.createdAt} desc
    limit ${STRUGGLING_RECOVERY_STREAK}`;
  const passGrades = sql.join(
    STRUGGLING_PASS_GRADES.map((grade) => sql`${grade}`),
    sql`, `,
  );

  return sql`exists (
    select 1 from ${flashcardSchedule}
    where ${flashcardSchedule.flashcardId} = ${flashcard.id}
      and ${flashcardSchedule.removedAt} is null
      and ${flashcardSchedule.lapseCount} >= ${STRUGGLING_LAPSE_THRESHOLD}
      and (
        select count(*) from (${recentRatings}) recent
        where recent.rating in (${passGrades})
      ) < ${STRUGGLING_RECOVERY_STREAK}
  )`;
}

/**
 * How often a card was forgotten, by its hardest question.
 *
 * @example .select({ id: flashcard.id, lapseCount: flashcardLapseCount() })
 */
export function flashcardLapseCount(): SQL<number> {
  return sql<number>`(
    select coalesce(max(${flashcardSchedule.lapseCount}), 0) from ${flashcardSchedule}
    where ${flashcardSchedule.flashcardId} = ${flashcard.id}
      and ${flashcardSchedule.removedAt} is null
  )`.mapWith(Number);
}
