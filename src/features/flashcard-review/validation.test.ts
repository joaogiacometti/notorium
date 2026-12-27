import { describe, expect, it } from "vitest";
import {
  flashcardReviewStateQuerySchema,
  reviewFlashcardSchema,
} from "@/features/flashcard-review/validation";
import { LIMITS } from "@/lib/config/limits";

describe("reviewFlashcardSchema", () => {
  it("accepts valid grades", () => {
    const grades = ["again", "hard", "good", "easy"] as const;

    for (const grade of grades) {
      const result = reviewFlashcardSchema.safeParse({
        id: "flashcard-1",
        part: 1,
        grade,
      });

      expect(result.success).toBe(true);
    }
  });

  it("rejects invalid grade", () => {
    const result = reviewFlashcardSchema.safeParse({
      id: "flashcard-1",
      part: 1,
      grade: "ok",
    });

    expect(result.success).toBe(false);
  });

  it("rejects empty id", () => {
    const result = reviewFlashcardSchema.safeParse({
      id: "",
      part: 1,
      grade: "good",
    });

    expect(result.success).toBe(false);
  });
});

describe("flashcardReviewStateQuerySchema", () => {
  it("accepts a folder scope with a batch limit", () => {
    const result = flashcardReviewStateQuerySchema.safeParse({
      folderId: "folder-1",
      limit: 50,
    });

    expect(result.success).toBe(true);
  });

  it("accepts an empty scope", () => {
    expect(flashcardReviewStateQuerySchema.safeParse({}).success).toBe(true);
  });

  it.each([0, -1, 1.5, LIMITS.reviewDueLimitMax + 1])(
    "rejects limit %s",
    (limit) => {
      const result = flashcardReviewStateQuerySchema.safeParse({ limit });

      expect(result.success).toBe(false);
    },
  );

  it("rejects an empty folder id", () => {
    const result = flashcardReviewStateQuerySchema.safeParse({
      folderId: "",
    });

    expect(result.success).toBe(false);
  });
});
