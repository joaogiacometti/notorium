import { beforeEach, describe, expect, it, vi } from "vitest";
import { getFlashcardReviewStateForUser } from "@/features/flashcard-review/queries";

interface ReviewRows {
  cards: Array<{ id: string; part: number; folderId: string }>;
  counts: {
    dueStarted: number;
    dueNew: number;
    learningLaterTodayCount?: number;
    nextLearningDueAt?: Date | null;
  };
}

const rows = vi.hoisted(() => ({ current: undefined as unknown }));

/** Answers the session's two reads: the due cards, and how many there are. */
class FakeReviewDb {
  constructor(private readonly rows: ReviewRows) {}

  select(selection: object) {
    const { cards, counts } = this.rows;
    const page = { orderBy: () => ({ limit: async () => cards }) };
    const filtered =
      "dueStarted" in selection ? Promise.resolve([counts]) : page;
    const joined = { innerJoin: () => joined, where: () => filtered };
    return { from: () => joined };
  }
}

vi.mock("@/db/index", () => ({
  getDb: () => new FakeReviewDb(rows.current as ReviewRows),
}));
vi.mock("@/features/folders/queries", () => ({
  getDescendantFolderIds: async () => ["deck-1", "deck-1-child"],
  getFolderPathMapForUser: async () =>
    new Map([["deck-1-child", "Deck 1::Child"]]),
}));
vi.mock("@/features/flashcards/fsrs/settings-queries", () => ({
  readFsrsSettings: async () => ({
    desiredRetention: "0.9",
    weights: [["w", 1]],
    newCardsPerDay: 20,
  }),
}));
// No new cards left today, so the due new cards don't count.
vi.mock("@/features/flashcard-review/new-card-limit", () => ({
  getRemainingNewCardsForToday: async () => 0,
}));

describe("getFlashcardReviewStateForUser", () => {
  beforeEach(() => {
    rows.current = {
      cards: [{ id: "flashcard-1", part: 2, folderId: "deck-1-child" }],
      counts: { dueStarted: 1, dueNew: 30 },
    } satisfies ReviewRows;
  });

  it("returns a folder's due questions with their path, count, and scheduler", async () => {
    const state = await getFlashcardReviewStateForUser("user-1", "UTC", {
      folderId: "deck-1",
      limit: 50,
    });

    expect(state).toEqual({
      cards: [
        {
          id: "flashcard-1",
          part: 2,
          folderId: "deck-1-child",
          folderPath: "Deck 1::Child",
        },
      ],
      summary: { dueCount: 1 },
      scheduler: { desiredRetention: "0.9", weights: [["w", 1]] },
    });
  });

  it("includes learning cards returning later in the same study day in the summary", async () => {
    const nextLearningDueAt = new Date("2026-04-12T15:38:00.000Z");
    rows.current = {
      cards: [],
      counts: {
        dueStarted: 0,
        dueNew: 0,
        learningLaterTodayCount: 2,
        nextLearningDueAt,
      },
    } satisfies ReviewRows;

    const state = await getFlashcardReviewStateForUser("user-1", "UTC", {
      folderId: "deck-1",
    });

    expect(state.summary).toEqual({
      dueCount: 0,
      learningLaterTodayCount: 2,
      nextLearningDueAt,
    });
  });
});
