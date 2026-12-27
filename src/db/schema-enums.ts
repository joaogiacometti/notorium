import { pgEnum } from "drizzle-orm/pg-core";

/**
 * Postgres enum types shared across the Drizzle schema. Extracted from
 * `schema.ts` so table definitions and their value domains stay separately
 * focused. Re-exported from `schema.ts` because drizzle-kit reads only that
 * file (`drizzle.config.ts`) and must see every enum to generate migrations.
 */

export const userAccessStatusEnum = pgEnum("user_access_status", [
  "pending",
  "approved",
  "blocked",
]);

/** What a flashcard asks: its front, its cloze blanks, or hidden image areas. */
export const flashcardTypeEnum = pgEnum("flashcard_type", [
  "basic",
  "cloze",
  "image_occlusion",
]);

export const flashcardStateEnum = pgEnum("flashcard_state", [
  "new",
  "learning",
  "review",
  "relearning",
]);

export const flashcardReviewRatingEnum = pgEnum("flashcard_review_rating", [
  "again",
  "hard",
  "good",
  "easy",
]);

/** Format of an uploaded file; each type has its own reader. */
export const fileTypeEnum = pgEnum("file_type", ["pdf", "epub"]);
