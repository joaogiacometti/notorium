import { type SQL, sql } from "drizzle-orm";
import { flashcardReviewLog } from "@/db/schema";

/**
 * A review log's local calendar day (YYYY-MM-DD) in the account time zone.
 * `reviewed_at` stores UTC wall time, so it is read as UTC first.
 */
export function localReviewDay(timeZone: string): SQL<string> {
  return sql<string>`to_char(${flashcardReviewLog.reviewedAt} at time zone 'UTC' at time zone ${timeZone}, 'YYYY-MM-DD')`;
}
