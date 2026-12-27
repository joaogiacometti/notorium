import { describe, expect, it } from "vitest";
import { flashcardParts, flashcardTitle } from "@/features/flashcards/parts";
import { documentText } from "@/lib/editor/document";
import { clozeDocument } from "@/test/cloze";
import { testDocument } from "@/test/document";
import { testArea, testOcclusion } from "@/test/occlusion";

describe("flashcardParts", () => {
  it("asks a basic card once", () => {
    expect(
      flashcardParts({
        type: "basic",
        front: testDocument("Capital of France?"),
        occlusion: null,
      }),
    ).toEqual([1]);
  });

  it("asks a cloze card once per blank number", () => {
    expect(
      flashcardParts({
        type: "cloze",
        front: clozeDocument("{{c3::a}} {{c1::b}} {{c3::c}}"),
        occlusion: null,
      }),
    ).toEqual([1, 3]);
  });

  it("asks a picture once per hidden area", () => {
    expect(
      flashcardParts({
        type: "image_occlusion",
        front: testDocument(""),
        occlusion: testOcclusion([testArea(4), testArea(2)]),
      }),
    ).toEqual([2, 4]);
  });
});

describe("flashcardTitle", () => {
  const titleOf = (areas: number) =>
    documentText(
      flashcardTitle({
        front: testDocument(""),
        occlusion: testOcclusion(
          Array.from({ length: areas }, (_, index) => testArea(index + 1)),
        ),
      }),
    );

  it("names a picture, which has no words, by what it hides", () => {
    expect(titleOf(1)).toBe("Picture with 1 hidden area");
    expect(titleOf(2)).toBe("Picture with 2 hidden areas");
  });
});
