import { expect, it } from "vitest";
import {
  countGrades,
  countRecoveredCards,
  type SavedReview,
} from "./session-highlights";

it("recognizes a tricky card once after recall and respects a later miss or undo", () => {
  const saved: SavedReview[] = [
    { logId: "1", cardId: "A", grade: "again", relearning: false },
    { logId: "2", cardId: "B", grade: "good", relearning: true },
    { logId: "3", cardId: "C", grade: "easy", relearning: false },
    { logId: "4", cardId: "A", grade: "good", relearning: false },
    { logId: "5", cardId: "A", grade: "easy", relearning: false },
    { logId: "6", cardId: "A", grade: "again", relearning: false },
  ];
  expect(countRecoveredCards(saved)).toBe(1);
  expect(countRecoveredCards(saved.slice(0, -1))).toBe(2);
  expect(countRecoveredCards(saved.slice(0, 3))).toBe(1);
});

it("tallies every saved review under its grade", () => {
  expect(
    countGrades([
      { logId: "1", cardId: "A", grade: "again", relearning: false },
      { logId: "2", cardId: "A", grade: "good", relearning: true },
      { logId: "3", cardId: "B", grade: "good", relearning: false },
    ]),
  ).toEqual({ again: 1, hard: 0, good: 2, easy: 0 });
});
