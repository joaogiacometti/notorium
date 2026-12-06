import type { InferSelectModel } from "drizzle-orm";
import type { flashcardReviewLog } from "@/db/schema";
import type { FlashcardSourceLink } from "@/features/flashcards/source-contract";
import type { FlashcardEntity } from "@/features/flashcards/types";
import type { ActionResult } from "@/lib/server/server-action-errors";

export type FlashcardSchedulingState =
  | "new"
  | "learning"
  | "review"
  | "relearning";

export interface FlashcardReviewSchedulingSnapshot {
  state: FlashcardSchedulingState;
  dueAt: string;
  stability: string | null;
  // Absent from snapshots taken before FSRS-7; those reviews cannot be undone
  // because their prior memory state has no fast trace.
  stabilityFast?: string | null;
  difficulty: string | null;
  intervalDays: number;
  learningStep: number | null;
  lastReviewedAt: string | null;
  reviewCount: number;
  lapseCount: number;
}

export type FlashcardReviewLogEntity = InferSelectModel<
  typeof flashcardReviewLog
>;
export type FlashcardReviewEntity = Pick<
  FlashcardEntity,
  | "id"
  | "front"
  | "speakFront"
  | "back"
  | "folderId"
  | "state"
  | "dueAt"
  | "stability"
  | "stabilityFast"
  | "difficulty"
  | "intervalDays"
  | "learningStep"
  | "lastReviewedAt"
  | "reviewCount"
  | "lapseCount"
  | "studyLaterAt"
> & {
  source?: FlashcardSourceLink | null;
  folderName?: string;
  folderPath?: string;
};

export interface FlashcardReviewSummary {
  dueCount: number;
  totalCount: number;
}

export interface FlashcardReviewSchedulerSettings {
  desiredRetention: number;
  weights: number[];
}

export interface FlashcardReviewState {
  cards: FlashcardReviewEntity[];
  summary: FlashcardReviewSummary;
  scheduler: FlashcardReviewSchedulerSettings;
}

export type ReviewFlashcardResult = ActionResult<{
  reviewedCardId: string;
  reviewLogId: string;
  flashcard: FlashcardReviewEntity;
}>;
export type UndoFlashcardReviewResult = ActionResult<{
  flashcard: FlashcardReviewEntity;
}>;

export interface ReviewActivityPoint {
  date: string;
  count: number;
}

export interface ReviewActivityStreak {
  current: number;
  longest: number;
}

/**
 * Daily review counts for the trailing year plus the derived study streaks.
 * Powers the "Review activity" heatmap on the home dashboard.
 */
export interface FlashcardReviewActivity {
  heatmap: ReviewActivityPoint[];
  streak: ReviewActivityStreak;
}
