import { useState } from "react";
import {
  type ReviewGrade,
  reviewGradeValues,
} from "@/features/flashcards/fsrs";

/** A grade given this session. */
export interface SessionReview {
  id: string;
  /** The question graded, as `reviewCardKey` names it. */
  cardKey: string;
  grade: ReviewGrade;
  relearning: boolean;
}

/** Count each turnaround once, even if the card came back several times. */
export function countRecoveredCards(reviews: readonly SessionReview[]) {
  const tricky = new Set<string>();
  const recovered = new Set<string>();
  for (const { cardKey, grade, relearning } of reviews) {
    if (grade === "again" || grade === "hard") {
      tricky.add(cardKey);
      recovered.delete(cardKey);
    } else if (relearning || tricky.has(cardKey)) {
      recovered.add(cardKey);
    }
  }
  return recovered.size;
}

/** How many of the session's reviews got each grade. */
export function countGrades(reviews: readonly SessionReview[]) {
  const counts = Object.fromEntries(
    reviewGradeValues.map((grade) => [grade, 0]),
  ) as Record<ReviewGrade, number>;
  for (const { grade } of reviews) counts[grade] += 1;
  return counts;
}

/**
 * The session's reviews, kept for its summary: a grade counts when it is
 * given and drops out when its save fails or it is undone.
 *
 * @example
 * const sessionReviews = useSessionReviews();
 * sessionReviews.add({ id, cardKey, grade: "good", relearning: false });
 */
export function useSessionReviews() {
  const [reviews, setReviews] = useState<SessionReview[]>([]);
  return {
    reviews,
    add: (review: SessionReview) =>
      setReviews((current) => [...current, review]),
    remove: (id: string) =>
      setReviews((current) => current.filter((review) => review.id !== id)),
  };
}
