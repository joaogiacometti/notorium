import { type SQL, sql } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { STUDY_DAY_START_HOUR } from "@/features/flashcard-review/study-day";

/**
 * The local study day (YYYY-MM-DD) of a review time in the account time zone,
 * rolling over at 04:00 local time. The column stores UTC wall time, so it is
 * read as UTC first; subtracting hours from the resulting wall-clock timestamp
 * stays accurate across DST transitions.
 *
 * @example localReviewDay(flashcardReviewLog.reviewedAt, "America/Sao_Paulo");
 */
export function localReviewDay(
  reviewedAt: AnyPgColumn,
  timeZone: string,
): SQL<string> {
  return sql<string>`to_char((${reviewedAt} at time zone 'UTC' at time zone ${timeZone}) - (${STUDY_DAY_START_HOUR} * interval '1 hour'), 'YYYY-MM-DD')`;
}
