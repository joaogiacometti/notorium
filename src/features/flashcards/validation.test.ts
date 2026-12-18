import { describe, expect, it } from "vitest";
import {
  bulkDeleteFlashcardsSchema,
  bulkMoveFlashcardsSchema,
  bulkResetFlashcardsSchema,
  createFlashcardSchema,
  deleteFlashcardSchema,
  editFlashcardSchema,
  flashcardsManageQuerySchema,
  resetFlashcardSchema,
} from "@/features/flashcards/validation";
import { LIMITS } from "@/lib/config/limits";
import { testDocument } from "@/test/document";
import { resolveFlashcardManageFilter } from "./manage-filter";

const richFront = "<p>What is 2 + 2?</p>";
const richBack = "<p>4</p>";

describe("createFlashcardSchema", () => {
  it("rejects malformed faces as validation failures", () => {
    for (const front of [
      undefined,
      null,
      "<p>HTML</p>",
      { version: 1, type: "doc", content: "bad" },
    ]) {
      expect(
        createFlashcardSchema.safeParse({
          folderId: "s1",
          front,
          back: richBack,
        }).success,
      ).toBe(false);
    }
  });

  it("accepts valid input", () => {
    const result = createFlashcardSchema.safeParse({
      folderId: "deck-1",
      front: testDocument(richFront),
      back: testDocument(richBack),
    });

    expect(result.success).toBe(true);
  });

  it("rejects missing folderId", () => {
    const result = createFlashcardSchema.safeParse({
      front: testDocument(richFront),
      back: testDocument(richBack),
    });

    expect(result.success).toBe(false);
  });

  it("rejects empty rich text front", () => {
    const result = createFlashcardSchema.safeParse({
      folderId: "deck-1",
      front: testDocument("<p> </p>"),
      back: testDocument(richBack),
    });

    expect(result.success).toBe(false);
  });

  it("rejects too many internal attachments across front and back", () => {
    const front = Array.from(
      { length: LIMITS.maxAttachmentsPerFlashcard },
      (_, index) =>
        `<img src="/api/attachments/blob?pathname=notorium%2Fflashcards%2Fuser-1%2Ffront-${index}.png">`,
    ).join("");
    const back =
      '<img src="/api/attachments/blob?pathname=notorium%2Fflashcards%2Fuser-1%2Foverflow.png">';

    const result = createFlashcardSchema.safeParse({
      folderId: "deck-1",
      front: testDocument(front),
      back: testDocument(back),
    });

    expect(result.success).toBe(false);
  });
});

describe("editFlashcardSchema", () => {
  it("accepts valid input", () => {
    const result = editFlashcardSchema.safeParse({
      id: "flashcard-1",
      folderId: "deck-1",
      front: testDocument(richFront),
      back: testDocument(richBack),
    });

    expect(result.success).toBe(true);
  });

  it("rejects missing id", () => {
    const result = editFlashcardSchema.safeParse({
      folderId: "deck-1",
      front: testDocument(richFront),
      back: testDocument(richBack),
    });

    expect(result.success).toBe(false);
  });
});

describe("delete and bulk schemas", () => {
  it("accepts valid delete id", () => {
    expect(deleteFlashcardSchema.safeParse({ id: "flashcard-1" }).success).toBe(
      true,
    );
  });

  it("accepts valid bulk move input", () => {
    expect(
      bulkMoveFlashcardsSchema.safeParse({
        ids: ["flashcard-1", "flashcard-2"],
        folderId: "deck-2",
      }).success,
    ).toBe(true);
  });

  it("rejects duplicate ids in bulk reset", () => {
    expect(
      bulkResetFlashcardsSchema.safeParse({
        ids: ["flashcard-1", "flashcard-1"],
      }).success,
    ).toBe(false);
  });

  it("accepts valid bulk delete ids", () => {
    expect(
      bulkDeleteFlashcardsSchema.safeParse({
        ids: ["flashcard-1", "flashcard-2"],
      }).success,
    ).toBe(true);
  });

  it("accepts valid reset id", () => {
    expect(resetFlashcardSchema.safeParse({ id: "flashcard-1" }).success).toBe(
      true,
    );
  });
});

describe("flashcardsManageQuerySchema", () => {
  it("defaults pageSize to 50 and accepts the largest selectable page size", () => {
    const defaults = flashcardsManageQuerySchema.parse({});
    expect(defaults.pageSize).toBe(50);

    const result = flashcardsManageQuerySchema.safeParse({
      pageIndex: 0,
      pageSize: 500,
    });

    expect(result.success).toBe(true);
  });
});

describe("resolveFlashcardManageFilter", () => {
  it("keeps the study later and struggling filters", () => {
    expect(resolveFlashcardManageFilter("studyLater")).toBe("studyLater");
    expect(resolveFlashcardManageFilter("struggling")).toBe("struggling");
  });

  it("drops missing or unknown filters", () => {
    expect(resolveFlashcardManageFilter(undefined)).toBeUndefined();
    expect(resolveFlashcardManageFilter("unknown")).toBeUndefined();
  });
});
