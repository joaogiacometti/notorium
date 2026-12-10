import { describe, expect, it } from "vitest";
import {
  parseReviewReturnHref,
  resolveReviewExitTarget,
} from "@/lib/navigation/review-return";

describe("parseReviewReturnHref", () => {
  it("accepts relative non-review paths with query strings", () => {
    expect(parseReviewReturnHref("/folders/f1/documents/notes/n1")).toBe(
      "/folders/f1/documents/notes/n1",
    );
    expect(parseReviewReturnHref("/flashcards?folderId=d1&search=cell")).toBe(
      "/flashcards?folderId=d1&search=cell",
    );
    expect(parseReviewReturnHref("/")).toBe("/");
  });

  it("rejects empty, external, protocol-relative, and review URLs", () => {
    expect(parseReviewReturnHref(null)).toBeNull();
    expect(parseReviewReturnHref(undefined)).toBeNull();
    expect(parseReviewReturnHref("")).toBeNull();
    expect(parseReviewReturnHref("https://example.com/notes")).toBeNull();
    expect(parseReviewReturnHref("//example.com/notes")).toBeNull();
    expect(parseReviewReturnHref("/\\example.com/notes")).toBeNull();
    expect(parseReviewReturnHref("/review")).toBeNull();
    expect(parseReviewReturnHref("/review?folderId=deck-1")).toBeNull();
  });
});

describe("resolveReviewExitTarget", () => {
  it("uses history back when returning to an in-app non-review page", () => {
    expect(
      resolveReviewExitTarget({
        canGoBack: true,
        returnHref: "/folders/f1/documents/notes/n1",
      }),
    ).toEqual({ kind: "back" });
  });

  it("replaces to the remembered route when history back is unavailable", () => {
    expect(
      resolveReviewExitTarget({
        canGoBack: false,
        returnHref: "/folders/f1/documents/notes/n1",
      }),
    ).toEqual({
      kind: "replace",
      href: "/folders/f1/documents/notes/n1",
    });
  });

  it("falls back to flashcards (preserving folder scope) when there is no prior route", () => {
    expect(
      resolveReviewExitTarget({
        canGoBack: false,
        returnHref: null,
      }),
    ).toEqual({ kind: "replace", href: "/flashcards" });

    expect(
      resolveReviewExitTarget({
        canGoBack: false,
        returnHref: null,
        folderId: "deck-1",
      }),
    ).toEqual({ kind: "replace", href: "/flashcards?folderId=deck-1" });
  });

  it("falls back instead of returning to a flashcard deleted during review", () => {
    expect(
      resolveReviewExitTarget({
        canGoBack: true,
        returnHref: "/flashcards/card-1?folderId=deck-1",
        folderId: "deck-1",
        deletedCardIds: new Set(["card-1"]),
      }),
    ).toEqual({ kind: "replace", href: "/flashcards?folderId=deck-1" });
  });

  it("still returns to the flashcards list when a card is deleted during review", () => {
    expect(
      resolveReviewExitTarget({
        canGoBack: true,
        returnHref: "/flashcards?folderId=deck-1",
        folderId: "deck-1",
        deletedCardIds: new Set(["card-1"]),
      }),
    ).toEqual({ kind: "back" });
  });
});
