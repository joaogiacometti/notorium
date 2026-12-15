import {
  type ReviewGrade,
  reviewGradeValues,
} from "@/features/flashcards/fsrs";

export interface SavedReview {
  logId: string;
  cardId: string;
  grade: ReviewGrade;
  relearning: boolean;
}

/** Count each turnaround once, even if the card came back several times. */
export function countRecoveredCards(reviews: readonly SavedReview[]) {
  const tricky = new Set<string>();
  const recovered = new Set<string>();
  for (const { cardId, grade, relearning } of reviews) {
    if (grade === "again" || grade === "hard") {
      tricky.add(cardId);
      recovered.delete(cardId);
    } else if (relearning || tricky.has(cardId)) {
      recovered.add(cardId);
    }
  }
  return recovered.size;
}

/** How many of the session's saved reviews got each grade. */
export function countGrades(reviews: readonly SavedReview[]) {
  const counts = Object.fromEntries(
    reviewGradeValues.map((grade) => [grade, 0]),
  ) as Record<ReviewGrade, number>;
  for (const { grade } of reviews) counts[grade] += 1;
  return counts;
}
