import { describe, expect, it } from "vitest";
import {
  getDocumentDetailHref,
  getFlashcardDetailHref,
  getFlashcardsHref,
  getNoteDetailHref,
  getReviewSessionHref,
  isReviewSessionPath,
  readFlashcardList,
  resolveFlashcardDetailBackLink,
} from "@/lib/navigation/detail-page-back-link";
import { pageSearchParams } from "@/lib/navigation/page-params";

describe("flashcard list parameters", () => {
  it("keeps the first value for each control and drops unrelated parameters", () => {
    const context = readFlashcardList(
      pageSearchParams({
        folderId: ["f1", "f2"],
        filter: ["archived", "all"],
        search: [" A & B ", "other"],
        page: ["3", "8"],
        pageSize: ["25", "100"],
        extra: "ignored",
      }),
    );
    expect(getFlashcardsHref(context)).toBe(
      "/flashcards?folderId=f1&search=A+%26+B&filter=archived&pageSize=25&page=3",
    );
  });

  it.each(["-1", "1.5", "Infinity", "999999999999999999"])(
    "falls back to the default list for invalid page %s and unsupported filters",
    (page) => {
      const params = new URLSearchParams({
        page,
        filter: "unknown",
        pageSize: "7",
      });
      expect(getFlashcardsHref(readFlashcardList(params))).toBe("/flashcards");
    },
  );
});

describe("detail href builders", () => {
  it("builds a flashcard detail href with its list scope", () => {
    expect(getFlashcardDetailHref("flashcard-1")).toBe(
      "/flashcards/flashcard-1",
    );
    expect(getFlashcardDetailHref("flashcard-1", { folderId: "deck-1" })).toBe(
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
    expect(getFlashcardsHref({ folderId: "deck-1" })).toBe(
      "/flashcards?folderId=deck-1",
    );
  });

  it("links the review session with an optional folder scope", () => {
    expect(getReviewSessionHref()).toBe("/review");
    expect(getReviewSessionHref("deck-1")).toBe("/review?folderId=deck-1");
  });

  it("recognizes only the session route", () => {
    expect(isReviewSessionPath("/review")).toBe(true);
    expect(isReviewSessionPath("/flashcards")).toBe(false);
    expect(isReviewSessionPath("/flashcards/card-1")).toBe(false);
    expect(isReviewSessionPath(null)).toBe(false);
  });
});
