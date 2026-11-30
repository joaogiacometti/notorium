import type { InferSelectModel } from "drizzle-orm";
import type { flashcardSchedulerSettings } from "@/db/schema";
import type { FlashcardEntity } from "@/features/flashcards/types";
import type { ActionResult } from "@/lib/server/server-action-errors";

export const reviewGradeValues = ["again", "hard", "good", "easy"] as const;
export type ReviewGrade = (typeof reviewGradeValues)[number];

export const gradeLabels: Record<ReviewGrade, string> = {
  again: "Again",
  hard: "Hard",
  good: "Good",
  easy: "Easy",
};

export interface ScheduleFlashcardReviewInput {
  card: Pick<
    FlashcardEntity,
    | "id"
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
  grade: ReviewGrade;
  now?: Date;
  desiredRetention?: number;
  weights?: readonly number[];
  enableFuzz?: boolean;
}

export interface SchedulerOutput {
  state: FlashcardEntity["state"];
  dueAt: Date;
  stability: string;
  stabilityFast: string;
  difficulty: string;
  intervalDays: number;
  learningStep: number;
  lastReviewedAt: Date | null;
  reviewCount: number;
  lapseCount: number;
  updatedAt: Date;
}

export interface ParsedFsrsWeightsResult {
  weights: number[];
  isValid: boolean;
}

export interface FsrsSchedulerValidationInput {
  desiredRetention: number;
  weights: readonly number[];
  maxNewCardEasyIntervalDays?: number;
}

export type FlashcardSchedulerSettingsEntity = InferSelectModel<
  typeof flashcardSchedulerSettings
>;

export interface FlashcardOptimizationSettings {
  automaticOptimizationEnabled: boolean;
  lastOptimizedAt: string | null;
  optimizedReviewCount: number;
  reviewCount: number;
}

export type FlashcardOptimizationResult = ActionResult<{
  optimizedReviewCount: number;
  lastOptimizedAt: Date;
}>;
