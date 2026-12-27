import { describe, expect, it } from "vitest";
import {
  bulkDeleteFlashcardsSchema,
  bulkMoveFlashcardsSchema,
  bulkResetFlashcardsSchema,
  createFlashcardSchema,
  deleteFlashcardSchema,
  editFlashcardSchema,
  type FlashcardFormValues,
  flashcardsManageQuerySchema,
  resetFlashcardSchema,
} from "@/features/flashcards/validation";
import { LIMITS } from "@/lib/config/limits";
import { clozeNumbers } from "@/lib/editor/cloze";
import { documentText } from "@/lib/editor/document";
import { clozeDocument } from "@/test/cloze";
import { testDocument } from "@/test/document";
import { testArea, testOcclusion } from "@/test/occlusion";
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
          type: "basic",
          occlusion: null,
          front,
          back: richBack,
        }).success,
      ).toBe(false);
    }
  });

  it("accepts valid input", () => {
    const result = createFlashcardSchema.safeParse({
      folderId: "deck-1",
      type: "basic",
      occlusion: null,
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
      type: "basic",
      occlusion: null,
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
      type: "basic",
      occlusion: null,
      front: testDocument(front),
      back: testDocument(back),
    });

    expect(result.success).toBe(false);
  });
});

describe("what each card type needs", () => {
  /** The messages a save shows, by field. */
  function problems(card: Partial<FlashcardFormValues>) {
    const result = createFlashcardSchema.safeParse({
      folderId: "deck-1",
      type: "basic",
      front: testDocument(""),
      back: testDocument(""),
      occlusion: null,
      ...card,
    });
    return result.success
      ? {}
      : Object.fromEntries(
          result.error.issues.map(({ path, message }) => [
            path.join("."),
            message,
          ]),
        );
  }

  it("asks a basic card for both faces", () => {
    expect(problems({ type: "basic" })).toEqual({
      front: "Front is required.",
      back: "Back is required.",
    });
  });

  it("asks a cloze card for a blank, not for a back", () => {
    expect(problems({ type: "cloze" })).toEqual({
      front: "Text is required.",
    });
    expect(problems({ type: "cloze", front: clozeDocument("Paris") })).toEqual({
      front: "Put {{ }} around the words to recall.",
    });
    expect(
      problems({ type: "cloze", front: clozeDocument("{{c1::Paris}} is big") }),
    ).toEqual({});
  });

  it("rejects a blank with nothing around it to recall it from", () => {
    expect(
      problems({ type: "cloze", front: clozeDocument("{{c1::Paris}}.") }),
    ).toEqual({
      front: "Leave some words outside the blank, so it asks something.",
    });
  });

  it("limits how many blanks a cloze asks, not how high their numbers go", () => {
    const max = LIMITS.flashcardPartsMax;
    const blanks = (count: number, start: number) =>
      Array.from(
        { length: count },
        (_, index) => `{{c${start + index}::x}} and`,
      ).join(" ");

    expect(
      problems({ type: "cloze", front: clozeDocument(blanks(max, max)) }),
    ).toEqual({});
    expect(
      problems({ type: "cloze", front: clozeDocument(blanks(max + 1, 1)) }),
    ).toEqual({ front: `A cloze can have at most ${max} blanks.` });
  });

  it("asks a picture card only for a picture with a hidden area", () => {
    expect(problems({ type: "image_occlusion" })).toEqual({
      occlusion: "Add a picture.",
    });
    expect(
      problems({ type: "image_occlusion", occlusion: testOcclusion([]) }),
    ).toEqual({ occlusion: "Cover at least one part of the picture." });
    expect(
      problems({
        type: "image_occlusion",
        occlusion: testOcclusion([testArea(1)]),
      }),
    ).toEqual({});
  });

  it("saves only what the chosen type asks with", () => {
    const draft = {
      folderId: "deck-1",
      front: clozeDocument("{{c1::Paris}} is big"),
      back: testDocument("Yes"),
      occlusion: testOcclusion([testArea(1)]),
    };

    const basic = createFlashcardSchema.parse({ ...draft, type: "basic" });
    expect(clozeNumbers(basic.front)).toEqual([]);
    expect(documentText(basic.front)).toBe("Paris is big");
    expect(basic.occlusion).toBeNull();

    const cloze = createFlashcardSchema.parse({ ...draft, type: "cloze" });
    expect(clozeNumbers(cloze.front)).toEqual([1]);
    expect(documentText(cloze.back)).toBe("");
    expect(cloze.occlusion).toBeNull();

    const picture = createFlashcardSchema.parse({
      ...draft,
      type: "image_occlusion",
    });
    expect(documentText(picture.front) + documentText(picture.back)).toBe("");
    expect(picture.occlusion).toEqual(draft.occlusion);
  });

  it("rejects pictures from elsewhere, areas outside them, and shared numbers", () => {
    const rejected = [
      testOcclusion([testArea(1)], {
        image: { src: "https://example.com/a.png", width: 8, height: 6 },
      }),
      testOcclusion([
        testArea(1, { boxes: [{ x: 0.9, y: 0, width: 0.2, height: 0.1 }] }),
      ]),
      testOcclusion([testArea(1), testArea(1)]),
    ];
    for (const occlusion of rejected) {
      expect(problems({ type: "image_occlusion", occlusion })).not.toEqual({});
    }
  });
});

describe("editFlashcardSchema", () => {
  it("accepts valid input", () => {
    const result = editFlashcardSchema.safeParse({
      id: "flashcard-1",
      folderId: "deck-1",
      type: "basic",
      occlusion: null,
      front: testDocument(richFront),
      back: testDocument(richBack),
    });

    expect(result.success).toBe(true);
  });

  it("rejects missing id", () => {
    const result = editFlashcardSchema.safeParse({
      folderId: "deck-1",
      type: "basic",
      occlusion: null,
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
