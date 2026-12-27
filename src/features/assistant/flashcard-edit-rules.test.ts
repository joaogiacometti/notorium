import { describe, expect, it } from "vitest";
import type { FlashcardDraft } from "@/features/assistant/edit-contract";
import { findFlashcardEditProblems } from "@/features/assistant/flashcard-edit-rules";

const draft: FlashcardDraft = {
  sessionId: "d",
  revision: 3,
  type: "basic",
  front: "What is ATP?",
  back: "Energy carrier.\n\n{{IMAGE_0}}",
};

describe("flashcard edit rules", () => {
  it("rejects text for a side the card's type does not have", () => {
    const edit = { sessionId: "d", revision: 3 };
    const cloze = { ...draft, type: "cloze", back: "" } as const;
    expect(
      findFlashcardEditProblems({ ...edit, front: "{{c1::ATP}} is…" }, cloze),
    ).toEqual([]);
    expect(
      findFlashcardEditProblems({ ...edit, back: "Extra" }, cloze),
    ).toHaveLength(1);
    expect(
      findFlashcardEditProblems(
        { ...edit, front: "Cell", folder: "Biology" },
        { ...draft, type: "image_occlusion", front: "", back: "" },
      ),
    ).toHaveLength(1);
  });

  it("takes a blank in capitals for a blank, not for an image", () => {
    const cloze = {
      ...draft,
      type: "cloze",
      front: "{{c1::ATP}} is made in mitochondria",
      back: "",
    } as const;

    expect(
      findFlashcardEditProblems(
        {
          sessionId: "d",
          revision: 3,
          front: "{{ATP}} is made in {{Mitochondria}}",
        },
        cloze,
      ),
    ).toEqual([]);
  });

  it("accepts a changed field that keeps its own images", () => {
    expect(
      findFlashcardEditProblems(
        { sessionId: "d", revision: 3, back: "Energy.\n\n{{IMAGE_0}}" },
        draft,
      ),
    ).toEqual([]);
  });

  it("rejects unchanged fields, stale identity, and invented images", () => {
    expect(
      findFlashcardEditProblems(
        {
          sessionId: "d",
          revision: 2,
          front: "What is ATP?\n",
          back: "Energy.\n\n{{IMAGE_1}}",
        },
        draft,
      ),
    ).toEqual([
      "revision 2 is not the current draft; expected 3",
      "front keeps the current content; expected changed Markdown, or omit front",
      "back: Unknown image placeholder {{IMAGE_1}}; expected one of {{IMAGE_0}}",
    ]);
  });
});
