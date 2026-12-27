import { describe, expect, it, vi } from "vitest";
import { getCreateFlashcardFormValues } from "@/components/flashcards/dialogs/use-create-flashcard-form";
import { testDocument } from "@/test/document";

vi.mock("@/app/actions/flashcards", () => ({ createFlashcard: vi.fn() }));

describe("getCreateFlashcardFormValues", () => {
  it("starts new cards empty, not read aloud, in the chosen folder", () => {
    expect(getCreateFlashcardFormValues("folder-1")).toEqual({
      folderId: "folder-1",
      type: "basic",
      occlusion: null,
      front: testDocument(""),
      back: testDocument(""),
      speakFront: false,
    });
  });

  it("starts from a drafted card's faces when one is given", () => {
    const draft = {
      front: testDocument("What does DNS do?"),
      back: testDocument("Resolves names to IP addresses."),
    };

    expect(getCreateFlashcardFormValues("folder-1", draft)).toEqual({
      folderId: "folder-1",
      type: "basic",
      occlusion: null,
      ...draft,
      speakFront: false,
    });
  });
});
