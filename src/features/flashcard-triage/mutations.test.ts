import { beforeEach, describe, expect, it, vi } from "vitest";
import { mergeFlashcardsSchema } from "@/features/flashcard-triage/validation";
import type { CreateFlashcardForm } from "@/features/flashcards/validation";
import { clozeDocument } from "@/test/cloze";
import { testDocument } from "@/test/document";
import {
  FakeFlashcardTable,
  fakeReviewLogTable,
  storedCard as stored,
} from "@/test/fake-flashcard-table";

const table = new FakeFlashcardTable();

vi.mock("@/db/index", () => ({ getDb: () => table }));
vi.mock("@/db/schema", () => {
  const columns = new Proxy({}, { get: (_target, key) => String(key) });
  return {
    flashcard: columns,
    flashcardSchedule: columns,
    flashcardReviewLog: fakeReviewLogTable,
  };
});
vi.mock("@/features/flashcard-review/due-filter", () => ({
  scheduledFlashcard: () => ({}),
}));
vi.mock("@/features/flashcard-review/queries", () => ({
  schedulingColumns: {},
}));
vi.mock("@/features/flashcard-triage/queries", () => ({
  triageableFilter: () => ({ active: true }),
}));
vi.mock("@/features/flashcards/active-filter", () => ({
  activeFlashcardFilter: () => ({ active: true }),
}));
vi.mock("@/lib/config/limits", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/config/limits")>();
  return { LIMITS: { ...actual.LIMITS, maxFlashcardsPerFolder: 3 } };
});
vi.mock(
  "@/features/flashcards/folder-target",
  async () => (await import("@/test/fake-flashcard-table")).fakeFolderTarget,
);
// Folders named "theirs" belong to another user.
vi.mock(
  "@/features/folders/queries",
  async () => (await import("@/test/fake-flashcard-table")).fakeFolderQueries,
);
vi.mock(
  "@/features/flashcards/mutations",
  async () => (await import("@/test/fake-flashcard-table")).fakeFlashcardWrites,
);
vi.mock(
  "drizzle-orm",
  async () => (await import("@/test/fake-flashcard-table")).fakeDrizzle,
);

// Plain-text faces stand in for documents: the content columns are faked.
function card(front: string, folderId = "folder-1"): CreateFlashcardForm {
  return { folderId, front, back: "Back" } as unknown as CreateFlashcardForm;
}

async function mutations() {
  return import("@/features/flashcard-triage/mutations");
}

describe("mergeFlashcardsForUser", () => {
  beforeEach(() => {
    table.cards = [];
    table.reviewLogs = [];
  });

  it("gives the kept card the merged content and the group's strongest memory, and deletes the rest", async () => {
    table.cards = [
      stored({
        id: "clear",
        front: "Explain TCP.",
        stability: "2.0",
        reviewCount: 1,
        state: "review",
      }),
      stored({ id: "old", stability: "42.5", reviewCount: 9, state: "review" }),
      stored({
        id: "other-dup",
        stability: "5.0",
        reviewCount: 3,
        state: "review",
      }),
    ];
    table.reviewLogs = [
      { id: "log-clear-1", flashcardId: "clear" },
      { id: "log-old-1", flashcardId: "old" },
      { id: "log-old-2", flashcardId: "old" },
      { id: "log-other-1", flashcardId: "other-dup" },
    ];
    const { mergeFlashcardsForUser } = await mutations();

    const result = await mergeFlashcardsForUser("user-1", {
      keepId: "clear",
      duplicateIds: ["old", "other-dup"],
      card: card("What does TCP guarantee?"),
    });

    expect(result).toMatchObject({ success: true, flashcard: { id: "clear" } });
    expect(table.cards).toEqual([
      expect.objectContaining({
        id: "clear",
        front: "What does TCP guarantee?",
        stability: "42.5",
        reviewCount: 9,
        state: "review",
      }),
    ]);
    // The strongest card's history moves onto the kept card so future reviews
    // continue it, while the kept card's prior logs stay preserved separately.
    expect(table.reviewLogs).toEqual([
      { id: "log-clear-1", flashcardId: "old" },
      { id: "log-old-1", flashcardId: "clear" },
      { id: "log-old-2", flashcardId: "clear" },
      { id: "log-other-1", flashcardId: "other-dup" },
    ]);
  });

  it("leaves review logs untouched when the kept card already has the strongest memory", async () => {
    table.cards = [
      stored({
        id: "clear",
        stability: "50.0",
        reviewCount: 12,
        state: "review",
      }),
      stored({ id: "dup", stability: "3.0", reviewCount: 2, state: "review" }),
    ];
    table.reviewLogs = [
      { id: "log-clear-1", flashcardId: "clear" },
      { id: "log-dup-1", flashcardId: "dup" },
    ];
    const { mergeFlashcardsForUser } = await mutations();

    const result = await mergeFlashcardsForUser("user-1", {
      keepId: "clear",
      duplicateIds: ["dup"],
      card: card("What does TCP guarantee?"),
    });

    expect(result.success).toBe(true);
    expect(table.reviewLogs).toEqual([
      { id: "log-clear-1", flashcardId: "clear" },
      { id: "log-dup-1", flashcardId: "dup" },
    ]);
  });

  it("keeps the kept card's schedule and logs on a tie even if a duplicate comes first", async () => {
    table.cards = [
      stored({
        id: "dup",
        stability: "10.0",
        reviewCount: 4,
        state: "review",
      }),
      stored({
        id: "clear",
        stability: "10.0",
        reviewCount: 4,
        state: "review",
      }),
    ];
    table.reviewLogs = [
      { id: "log-dup-1", flashcardId: "dup" },
      { id: "log-clear-1", flashcardId: "clear" },
    ];
    const { mergeFlashcardsForUser } = await mutations();

    const result = await mergeFlashcardsForUser("user-1", {
      keepId: "clear",
      duplicateIds: ["dup"],
      card: card("What does TCP guarantee?"),
    });

    expect(result.success).toBe(true);
    expect(table.reviewLogs).toEqual([
      { id: "log-dup-1", flashcardId: "dup" },
      { id: "log-clear-1", flashcardId: "clear" },
    ]);
  });

  it("lets the merged card take a duplicate's front", async () => {
    table.cards = [stored({ id: "clear" }), stored({ id: "dup" })];
    const { mergeFlashcardsForUser } = await mutations();

    const result = await mergeFlashcardsForUser("user-1", {
      keepId: "clear",
      duplicateIds: ["dup"],
      card: card("Front dup"),
    });

    expect(result.success).toBe(true);
    expect(table.cards.map((c) => c.front)).toEqual(["Front dup"]);
  });

  it("changes nothing when a card was deleted, archived, or is not the user's", async () => {
    table.cards = [
      stored({ id: "clear" }),
      stored({ id: "dup", archived: true }),
    ];
    const { mergeFlashcardsForUser } = await mutations();

    const result = await mergeFlashcardsForUser("user-1", {
      keepId: "clear",
      duplicateIds: ["dup"],
      card: card("Merged"),
    });

    expect(result).toMatchObject({
      errorCode: "flashcards.triage.cardsChanged",
    });
    expect(table.cards.map((c) => c.id)).toEqual(["clear", "dup"]);
  });

  it("keeps the duplicates when the merged content cannot be saved", async () => {
    table.cards = [
      stored({ id: "clear" }),
      stored({ id: "dup" }),
      stored({ id: "other", front: "Taken" }),
    ];
    const { mergeFlashcardsForUser } = await mutations();

    const result = await mergeFlashcardsForUser("user-1", {
      keepId: "clear",
      duplicateIds: ["dup"],
      card: card("Taken"),
    });

    expect(result).toMatchObject({ errorCode: "flashcards.duplicateFront" });
    expect(table.cards.map((c) => c.id)).toEqual(["clear", "dup", "other"]);
  });

  it("rejects non-basic cards in mergeFlashcardsSchema", () => {
    const parsed = mergeFlashcardsSchema.safeParse({
      keepId: "clear",
      duplicateIds: ["dup"],
      card: {
        folderId: "folder-1",
        type: "cloze",
        front: clozeDocument("The capital of France is {{Paris}}."),
        back: testDocument(""),
        occlusion: null,
      },
    });

    expect(parsed.success).toBe(false);
  });
});

describe("replaceFlashcardForUser", () => {
  beforeEach(() => {
    table.cards = [];
  });

  it("creates the new cards and archives the one they replace", async () => {
    table.cards = [stored({ id: "osi" })];
    const { replaceFlashcardForUser } = await mutations();

    const result = await replaceFlashcardForUser("user-1", {
      cardId: "osi",
      cards: [card("Physical?"), card("Data link?")],
    });

    expect(result).toMatchObject({
      success: true,
      flashcards: [{ front: "Physical?" }, { front: "Data link?" }],
    });
    expect(table.cards.map((c) => [c.front, c.archived])).toEqual([
      ["Front osi", true],
      ["Physical?", false],
      ["Data link?", false],
    ]);
  });

  it("saves nothing and names every card that cannot be created", async () => {
    table.cards = [
      stored({ id: "osi" }),
      stored({ id: "net", front: "Taken" }),
    ];
    const { replaceFlashcardForUser } = await mutations();

    const result = await replaceFlashcardForUser("user-1", {
      cardId: "osi",
      cards: [card("Physical?"), card("Taken"), card("Taken")],
    });

    expect(result).toMatchObject({
      errorCode: "flashcards.duplicateFront",
      failedDrafts: [
        { index: 1, error: { errorCode: "flashcards.duplicateFront" } },
        { index: 2, error: { errorCode: "flashcards.duplicateFront" } },
      ],
    });
    expect(table.cards.map((c) => [c.id, c.archived])).toEqual([
      ["osi", false],
      ["net", false],
    ]);
  });

  it("saves nothing when the new cards would overfill a folder", async () => {
    table.cards = [stored({ id: "osi" }), stored({ id: "net" })];
    const { replaceFlashcardForUser } = await mutations();

    const result = await replaceFlashcardForUser("user-1", {
      cardId: "osi",
      cards: [card("Physical?"), card("Data link?")],
    });

    expect(result).toMatchObject({ errorCode: "limits.flashcardLimit" });
    expect(table.cards.map((c) => c.id)).toEqual(["osi", "net"]);
  });

  it("saves nothing into another user's folder", async () => {
    table.cards = [stored({ id: "osi" })];
    const { replaceFlashcardForUser } = await mutations();

    const result = await replaceFlashcardForUser("user-1", {
      cardId: "osi",
      cards: [card("Physical?"), card("Data link?", "theirs-1")],
    });

    expect(result).toMatchObject({ errorCode: "folders.notFound" });
    expect(table.cards.map((c) => [c.id, c.archived])).toEqual([
      ["osi", false],
    ]);
  });

  it("changes nothing when the card is gone or already archived", async () => {
    table.cards = [stored({ id: "osi", archived: true })];
    const { replaceFlashcardForUser } = await mutations();

    const result = await replaceFlashcardForUser("user-1", {
      cardId: "osi",
      cards: [card("Physical?")],
    });

    expect(result).toMatchObject({ errorCode: "flashcards.notFound" });
    expect(table.cards).toHaveLength(1);
  });
});
