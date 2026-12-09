import { describe, expect, it } from "vitest";
import {
  getDocumentDetailHref,
  getFlashcardDetailHref,
  getFlashcardReviewSessionHref,
  getFlashcardsHref,
  getNoteDetailHref,
  isFlashcardSessionPath,
  resolveFlashcardDetailBackLink,
} from "@/lib/navigation/detail-page-back-link";

describe("detail href builders", () => {
  it("builds a flashcard detail href with its list scope", () => {
    expect(getFlashcardDetailHref("flashcard-1")).toBe(
      "/flashcards/flashcard-1",
    );
    expect(getFlashcardDetailHref("flashcard-1", "deck-1")).toBe(
      "/flashcards/flashcard-1?folderId=deck-1",
    );
  });

  it("builds a note detail href with folder context", () => {
    expect(getNoteDetailHref("folder-1", "note-1")).toBe(
      "/folders/folder-1/documents/notes/note-1",
    );
  });

  it("routes each document kind to its detail page", () => {
    expect(
      getDocumentDetailHref({ kind: "note", folderId: "s1", id: "n1" }),
    ).toBe("/folders/s1/documents/notes/n1");
    expect(
      getDocumentDetailHref({ kind: "file", folderId: "s1", id: "p1" }),
    ).toBe("/folders/s1/documents/files/p1");
  });
});

describe("resolveFlashcardDetailBackLink", () => {
  it("returns to the flashcards list in the card's folder scope", () => {
    expect(resolveFlashcardDetailBackLink({ folderId: "deck-1" })).toEqual({
      href: "/flashcards?folderId=deck-1",
      label: "flashcards",
    });
  });

  it("falls back to /flashcards when context is missing", () => {
    expect(resolveFlashcardDetailBackLink({})).toEqual({
      href: "/flashcards",
      label: "flashcards",
    });
  });
});

describe("flashcard session hrefs", () => {
  it("links the flashcards list with an optional folder scope", () => {
    expect(getFlashcardsHref()).toBe("/flashcards");
    expect(getFlashcardsHref("deck-1")).toBe("/flashcards?folderId=deck-1");
  });

  it("links the review session with an optional folder scope", () => {
    expect(getFlashcardReviewSessionHref()).toBe("/flashcards/review");
    expect(getFlashcardReviewSessionHref("deck-1")).toBe(
      "/flashcards/review?folderId=deck-1",
    );
  });

  it("recognizes only the session route", () => {
    expect(isFlashcardSessionPath("/flashcards/review")).toBe(true);
    expect(isFlashcardSessionPath("/flashcards")).toBe(false);
    expect(isFlashcardSessionPath("/flashcards/card-1")).toBe(false);
    expect(isFlashcardSessionPath(null)).toBe(false);
  });
});
