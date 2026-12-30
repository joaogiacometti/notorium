import type { InferSelectModel } from "drizzle-orm";
import type { flashcardReviewLog, flashcardSchedule } from "@/db/schema";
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

/** What a review schedules, apart from the card's content and marks. */
export type FlashcardReviewScheduling = Pick<
  InferSelectModel<typeof flashcardSchedule>,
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

/**
 * One question of a flashcard, as review shows it. `id` is the flashcard's, so
 * a cloze or image occlusion card can be queued once per `part`; the two
 * together tell queued cards apart (see `reviewCardKey`).
 */
export type FlashcardReviewEntity = Pick<
  FlashcardEntity,
  | "id"
  | "type"
  | "front"
  | "speakFront"
  | "back"
  | "occlusion"
  | "folderId"
  | "studyLaterAt"
> &
  FlashcardReviewScheduling & {
    part: number;
    /** See `flashcardLastPart`. */
    lastPart: number;
    folderName?: string;
    folderPath?: string;
  };

export interface FlashcardReviewSummary {
  dueCount: number;
  /** Learning/relearning cards due later in the current study day, outside learn-ahead. */
  learningLaterTodayCount?: number;
  /** Earliest `dueAt` among those returning learning cards. */
  nextLearningDueAt?: Date | null;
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
  scheduling: FlashcardReviewScheduling;
}>;
export type UndoFlashcardReviewResult = MutationResult;
