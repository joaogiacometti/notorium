import { type SQL, sql } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";

/**
 * The local calendar day (YYYY-MM-DD) of a review time in the account time
 * zone. The column stores UTC wall time, so it is read as UTC first.
 *
 * @example localReviewDay(flashcardReviewLog.reviewedAt, "America/Sao_Paulo");
 */
export function localReviewDay(
  reviewedAt: AnyPgColumn,
  timeZone: string,
): SQL<string> {
  return sql<string>`to_char(${reviewedAt} at time zone 'UTC' at time zone ${timeZone}, 'YYYY-MM-DD')`;
}
