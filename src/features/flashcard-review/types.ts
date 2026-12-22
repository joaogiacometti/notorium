import type { InferSelectModel } from "drizzle-orm";
import type { flashcardReviewLog } from "@/db/schema";
import type { FlashcardEntity } from "@/features/flashcards/types";
import type {
  ActionResult,
  MutationResult,
} from "@/lib/server/server-action-errors";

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
  folderName?: string;
  folderPath?: string;
};

/** What a review schedules, apart from the card's content and marks. */
export type FlashcardReviewScheduling = Pick<
  FlashcardReviewEntity,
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
>;

export interface FlashcardReviewSummary {
  dueCount: number;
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
  flashcard: FlashcardReviewEntity;
}>;
export type UndoFlashcardReviewResult = MutationResult;
