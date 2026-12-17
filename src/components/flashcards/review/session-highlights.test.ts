import { expect, it } from "vitest";
import {
  countGrades,
  countRecoveredCards,
  type SessionReview,
} from "./session-highlights";

it("recognizes a tricky card once after recall and respects a later miss or undo", () => {
  const reviews: SessionReview[] = [
    { id: "1", cardId: "A", grade: "again", relearning: false },
    { id: "2", cardId: "B", grade: "good", relearning: true },
    { id: "3", cardId: "C", grade: "easy", relearning: false },
    { id: "4", cardId: "A", grade: "good", relearning: false },
    { id: "5", cardId: "A", grade: "easy", relearning: false },
    { id: "6", cardId: "A", grade: "again", relearning: false },
  ];
  expect(countRecoveredCards(reviews)).toBe(1);
  expect(countRecoveredCards(reviews.slice(0, -1))).toBe(2);
  expect(countRecoveredCards(reviews.slice(0, 3))).toBe(1);
});

it("tallies every review under its grade", () => {
  expect(
    countGrades([
      { id: "1", cardId: "A", grade: "again", relearning: false },
      { id: "2", cardId: "A", grade: "good", relearning: true },
      { id: "3", cardId: "B", grade: "good", relearning: false },
    ]),
  ).toEqual({ again: 1, hard: 0, good: 2, easy: 0 });
});
