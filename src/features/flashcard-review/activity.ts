import { and, count, eq, gte, lte, sql } from "drizzle-orm";
import { getDb } from "@/db/index";
import { flashcardReviewLog } from "@/db/schema";
import { localReviewDay } from "@/features/flashcard-review/local-review-day";
import { studyDay } from "@/features/flashcard-review/study-day";

const dayMs = 86_400_000;
const historyLength = 28;

export interface ReviewDay {
  date: string;
  reviews: number;
}

/** Step over calendar labels in UTC, so 23- and 25-hour local days each get one slot. */
export function reviewCalendar(
  today: string,
  rows: readonly ReviewDay[],
): ReviewDay[] {
  const totals = new Map(rows.map(({ date, reviews }) => [date, reviews]));
  const end = Date.parse(today);
  return Array.from({ length: historyLength }, (_, index) => {
    const date = new Date(end - (historyLength - index - 1) * dayMs)
      .toISOString()
      .slice(0, 10);
    return { date, reviews: totals.get(date) ?? 0 };
  });
}

/** Logs survive deletion. Undo removes the log so the next read also removes its credit. */
export async function getReviewActivityForUser(
  userId: string,
  timeZone: string,
  now = new Date(),
) {
  const rows = await getDb()
    .select({
      date: localReviewDay(flashcardReviewLog.reviewedAt, timeZone),
      reviews: count(),
    })
    .from(flashcardReviewLog)
    .where(
      and(
        eq(flashcardReviewLog.userId, userId),
        // Bound the index scan conservatively. The calendar drops any extra days.
        gte(
          flashcardReviewLog.reviewedAt,
          new Date(now.getTime() - (historyLength + 2) * dayMs),
        ),
        lte(flashcardReviewLog.reviewedAt, now),
      ),
    )
    .groupBy(sql`1`);
  return reviewCalendar(studyDay(now, timeZone), rows);
}
