import { describe, expect, it } from "vitest";
import {
  getLibraryHitHref,
  isAssistantReplyInFlight,
  readLibrarySearchParts,
} from "@/features/assistant/utils";

describe("isAssistantReplyInFlight", () => {
  it("is true only while a reply is requested or streaming", () => {
    expect(isAssistantReplyInFlight("submitted")).toBe(true);
    expect(isAssistantReplyInFlight("streaming")).toBe(true);
    expect(isAssistantReplyInFlight("ready")).toBe(false);
    expect(isAssistantReplyInFlight("error")).toBe(false);
  });
});

describe("readLibrarySearchParts", () => {
  it("keeps only library search calls", () => {
    const search = {
      type: "tool-searchLibrary" as const,
      toolCallId: "call-1",
      state: "input-available" as const,
      input: { terms: ["mitosis"] },
    };

    expect(
      readLibrarySearchParts({
        id: "m1",
        role: "assistant",
        parts: [{ type: "text", text: "Checking." }, search],
      }),
    ).toEqual([search]);
  });
});

describe("getLibraryHitHref", () => {
  const hit = {
    id: "item-1",
    folderId: "folder-1",
    title: "Mitosis",
    folderPath: "Biology",
    snippet: "",
  };

  it("links each kind to its detail page", () => {
    expect(getLibraryHitHref({ ...hit, kind: "note" })).toBe(
      "/folders/folder-1/documents/notes/item-1",
    );
    expect(getLibraryHitHref({ ...hit, kind: "flashcard" })).toBe(
      "/flashcards/item-1",
    );
  });
});
