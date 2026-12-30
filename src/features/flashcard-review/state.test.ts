import { describe, expect, it } from "vitest";
import {
  isCardDueWithLearnAhead,
  LEARN_AHEAD_WINDOW_MS,
} from "@/features/flashcard-review/constants";
import {
  applyReviewedFlashcardToState,
  gradeFlashcardLocally,
  keepUnsavedFlashcards,
  mergeFlashcardReviewStates,
  removeFlashcardsFromReviewState,
  restoreFlashcardToFront,
  reviewCardKey,
  scheduleGradeAt,
  setFlashcardStudyLaterInState,
  shouldRefillFlashcardReviewState,
  undoGradeLocally,
  updateFlashcardInReviewState,
} from "@/features/flashcard-review/state";
import type { FlashcardReviewState } from "@/features/flashcard-review/types";
import { testDocument } from "@/test/document";
import { testArea, testOcclusion } from "@/test/occlusion";
import {
  makeReviewCard,
  makeReviewState,
  testReviewScheduler,
} from "@/test/review-state";

describe("applyReviewedFlashcardToState", () => {
  it("removes the reviewed card and decrements the due count when a review card is not yet due", () => {
    const now = new Date("2026-03-07T12:00:00.000Z");
    const state = makeReviewState(
      [
        makeReviewCard("card-1", new Date("2026-03-07T11:00:00.000Z")),
        makeReviewCard("card-2", new Date("2026-03-07T11:05:00.000Z")),
      ],
      2,
    );

    const nextState = applyReviewedFlashcardToState(
      state,
      makeReviewCard("card-1", new Date("2026-03-08T12:00:00.000Z"), {
        state: "review",
        learningStep: 0,
        reviewCount: 1,
      }),
      now,
    );

    expect(nextState).toEqual({
      cards: [makeReviewCard("card-2", new Date("2026-03-07T11:05:00.000Z"))],
      summary: {
        dueCount: 1,
      },
      scheduler: testReviewScheduler,
    });
  });

  // The learning card is not due yet, so it stays behind due new cards rather
  // than repeating its short step immediately.
  it("re-inserts a learning card within the 20-min learn-ahead window instead of dropping it", () => {
    const now = new Date("2026-03-07T12:00:00.000Z");
    const state = makeReviewState(
      [
        makeReviewCard("card-1", new Date("2026-03-07T11:00:00.000Z")),
        makeReviewCard("card-2", new Date("2026-03-07T11:05:00.000Z")),
      ],
      2,
    );

    const nextState = applyReviewedFlashcardToState(
      state,
      makeReviewCard("card-1", new Date("2026-03-07T12:10:00.000Z"), {
        state: "learning",
        learningStep: 0,
        reviewCount: 1,
      }),
      now,
    );

    expect(nextState.summary).toEqual(state.summary);
    expect(nextState.cards.map((card) => card.id)).toEqual([
      "card-2",
      "card-1",
    ]);
  });

  it("drops a learning card scheduled beyond the 20-min window and records it as returning later today", () => {
    const now = new Date("2026-03-07T12:00:00.000Z");
    const returningAt = new Date("2026-03-07T12:38:00.000Z");
    const state = makeReviewState(
      [makeReviewCard("card-1", new Date("2026-03-07T11:00:00.000Z"))],
      1,
    );

    const nextState = applyReviewedFlashcardToState(
      state,
      makeReviewCard("card-1", returningAt, {
        state: "learning",
        learningStep: 0,
        lastReviewedAt: now,
        reviewCount: 1,
      }),
      now,
    );

    expect(nextState.cards).toEqual([]);
    expect(nextState.summary).toEqual({
      dueCount: 0,
      learningLaterTodayCount: 1,
      nextLearningDueAt: returningAt,
    });
  });

  it("re-inserts the reviewed card when it remains due immediately", () => {
    const now = new Date("2026-03-07T12:00:00.000Z");
    const state = makeReviewState(
      [
        makeReviewCard("card-1", new Date("2026-03-07T11:00:00.000Z")),
        makeReviewCard("card-2", new Date("2026-03-07T11:05:00.000Z")),
      ],
      2,
    );

    const nextState = applyReviewedFlashcardToState(
      state,
      makeReviewCard("card-1", new Date("2026-03-07T11:02:00.000Z"), {
        state: "relearning",
        learningStep: 0,
        reviewCount: 1,
      }),
      now,
    );

    expect(nextState.summary).toEqual(state.summary);
    expect(nextState.cards.map((card) => card.id)).toEqual([
      "card-1",
      "card-2",
    ]);
  });

  it("preserves cards added by a concurrent refill when removing the reviewed card", () => {
    const now = new Date("2026-03-07T12:00:00.000Z");
    const state = makeReviewState(
      [
        makeReviewCard("card-1", new Date("2026-03-07T11:00:00.000Z")),
        makeReviewCard("card-2", new Date("2026-03-07T11:05:00.000Z")),
        makeReviewCard("card-3", new Date("2026-03-07T11:10:00.000Z")),
      ],
      3,
    );

    const nextState = applyReviewedFlashcardToState(
      state,
      makeReviewCard("card-1", new Date("2026-03-07T12:25:00.000Z"), {
        state: "review",
        learningStep: 0,
        reviewCount: 1,
      }),
      now,
    );

    expect(nextState.cards.map((card) => card.id)).toEqual([
      "card-2",
      "card-3",
    ]);
    expect(nextState.summary).toEqual({
      dueCount: 2,
    });
  });
});

describe("mergeFlashcardReviewStates", () => {
  it("appends unique refill cards without losing the server's total due count", () => {
    const now = new Date("2026-03-07T12:00:00.000Z");
    const current = makeReviewState(
      [
        makeReviewCard("card-1", new Date("2026-03-07T11:00:00.000Z")),
        makeReviewCard("card-2", new Date("2026-03-07T11:05:00.000Z")),
      ],
      4,
    );
    const incoming = {
      cards: [
        makeReviewCard("card-2", new Date("2026-03-07T11:05:00.000Z")),
        makeReviewCard("card-3", new Date("2026-03-07T11:10:00.000Z")),
      ],
      summary: {
        dueCount: 3,
      },
      scheduler: testReviewScheduler,
    };

    const nextState = mergeFlashcardReviewStates(current, incoming, now);

    expect(nextState.cards.map((card) => card.id)).toEqual([
      "card-1",
      "card-2",
      "card-3",
    ]);
    expect(nextState.summary.dueCount).toBe(3);
  });

  it("preserves a non-zero server due count when a page is temporarily empty", () => {
    const now = new Date("2026-03-07T12:00:00.000Z");
    const current = makeReviewState([], 0);
    const incoming = {
      cards: [],
      summary: {
        dueCount: 5,
      },
      scheduler: testReviewScheduler,
    };

    const nextState = mergeFlashcardReviewStates(current, incoming, now);

    expect(nextState.cards).toEqual([]);
    expect(nextState.summary.dueCount).toBe(5);
  });

  it("counts a learning card within the 20-min window as due when merging", () => {
    const now = new Date("2026-03-07T12:00:00.000Z");
    const current = makeReviewState([], 0);
    const incoming = {
      cards: [
        makeReviewCard("card-1", new Date("2026-03-07T12:10:00.000Z"), {
          state: "learning",
        }),
        makeReviewCard("card-2", new Date("2026-03-07T14:00:00.000Z"), {
          state: "learning",
        }),
      ],
      summary: { dueCount: 2 },
      scheduler: testReviewScheduler,
    };

    const nextState = mergeFlashcardReviewStates(current, incoming, now);

    expect(nextState.cards.map((card) => card.id)).toEqual([
      "card-1",
      "card-2",
    ]);
    expect(nextState.summary.dueCount).toBe(2);
  });

  it("correctly counts only due cards when some cards are not yet due", () => {
    const now = new Date("2026-03-07T12:00:00.000Z");
    const current = makeReviewState(
      [makeReviewCard("card-1", new Date("2026-03-07T11:00:00.000Z"))],
      3,
    );
    const incoming = {
      cards: [
        makeReviewCard("card-2", new Date("2026-03-07T11:30:00.000Z")),
        makeReviewCard("card-3", new Date("2026-03-07T13:00:00.000Z")),
      ],
      summary: {
        dueCount: 3,
      },
      scheduler: testReviewScheduler,
    };

    const nextState = mergeFlashcardReviewStates(current, incoming, now);

    expect(nextState.cards.map((card) => card.id)).toEqual([
      "card-1",
      "card-2",
      "card-3",
    ]);
    expect(nextState.summary.dueCount).toBe(3);
  });

  it("keeps hidden due cards discoverable after merging a limited refill page", () => {
    const now = new Date("2026-03-07T12:00:00.000Z");
    const current = makeReviewState(
      [makeReviewCard("card-1", new Date("2026-03-07T11:00:00.000Z"))],
      51,
    );
    const incoming = makeReviewState(
      Array.from({ length: 50 }, (_, index) =>
        makeReviewCard(
          `card-${index + 1}`,
          new Date(`2026-03-07T11:${String(index).padStart(2, "0")}:00.000Z`),
        ),
      ),
      51,
    );

    const nextState = mergeFlashcardReviewStates(current, incoming, now);

    expect(nextState.cards).toHaveLength(50);
    expect(nextState.summary.dueCount).toBe(51);
    expect(shouldRefillFlashcardReviewState(nextState, 50)).toBe(true);
  });
});

describe("updateFlashcardInReviewState", () => {
  it("replaces the matching card without changing queue order", () => {
    const state = makeReviewState(
      [
        makeReviewCard("card-1", new Date("2026-03-07T11:00:00.000Z")),
        makeReviewCard("card-2", new Date("2026-03-07T11:05:00.000Z")),
      ],
      2,
    );

    const nextState = updateFlashcardInReviewState(
      state,
      makeReviewCard("card-1", new Date("2026-03-07T11:00:00.000Z"), {
        front: testDocument("<p>updated front</p>"),
        back: testDocument("<p>updated back</p>"),
      }),
    );

    expect(nextState.cards.map((card) => card.id)).toEqual([
      "card-1",
      "card-2",
    ]);
    expect(nextState.cards[0]?.front).toEqual(
      testDocument("<p>updated front</p>"),
    );
    expect(nextState.cards[0]?.back).toEqual(
      testDocument("<p>updated back</p>"),
    );
    expect(nextState.summary).toEqual(state.summary);
  });

  it("leaves the queue as it is when the flashcard is not in it", () => {
    const state = makeReviewState(
      [makeReviewCard("card-1", new Date("2026-03-07T11:00:00.000Z"))],
      1,
    );

    const nextState = updateFlashcardInReviewState(
      state,
      makeReviewCard("card-2", new Date("2026-03-07T11:05:00.000Z")),
    );

    expect(nextState).toEqual(state);
  });
});

describe("questions of the same flashcard", () => {
  const now = new Date("2026-03-07T12:00:00.000Z");
  const keys = (state: FlashcardReviewState) => state.cards.map(reviewCardKey);
  const areas = [1, 2, 3].map((part) => testArea(part));
  const question = (part: number) =>
    makeReviewCard("cell", now, {
      type: "image_occlusion",
      part,
      occlusion: testOcclusion(areas),
    });

  it("grades one and leaves the others in the queue", () => {
    const state = makeReviewState([question(1), question(2)], 2);
    const graded = gradeFlashcardLocally(
      question(1),
      "easy",
      testReviewScheduler,
      now,
    );

    const next = applyReviewedFlashcardToState(state, graded, now);

    expect(keys(next)).toEqual(["cell:2"]);
    expect(next.summary.dueCount).toBe(1);
    expect(keys(undoGradeLocally(next, question(1)))).toEqual([
      "cell:1",
      "cell:2",
    ]);
  });

  it("keeps each of them when a refill repeats only one", () => {
    const merged = mergeFlashcardReviewStates(
      makeReviewState([question(1)], 2),
      makeReviewState([question(1), question(2)], 2),
      now,
    );

    expect(keys(merged)).toEqual(["cell:1", "cell:2"]);
  });

  it("removes and marks them together", () => {
    const state = makeReviewState(
      [question(1), makeReviewCard("other", now), question(2)],
      3,
    );

    expect(
      keys(removeFlashcardsFromReviewState(state, [{ id: "cell" }])),
    ).toEqual(["other:1"]);
    expect(keys(setFlashcardStudyLaterInState(state, "cell", now))).toEqual([
      "other:1",
      "cell:1",
      "cell:2",
    ]);
  });

  it("drops a question whose hidden area an edit removed, keeping the rest", () => {
    const progress = { ...question(3), reviewCount: 4 };
    const moved = { part: 3, boxes: [{ x: 0, y: 0, width: 0.5, height: 0.5 }] };
    const state = makeReviewState([question(1), question(2), progress], 3);

    const next = updateFlashcardInReviewState(state, {
      ...question(1),
      occlusion: testOcclusion([areas[0], moved]),
    });

    expect(keys(next)).toEqual(["cell:1", "cell:3"]);
    expect(next.summary.dueCount).toBe(2);
    expect(next.cards[1]).toMatchObject({
      reviewCount: 4,
      occlusion: { areas: [{ part: 1 }, moved] },
    });
  });

  it("drops queued non-learning siblings when an edit switches a picture to show the others", () => {
    const learning = { ...question(3), state: "learning" as const };
    const state = makeReviewState([question(1), question(2), learning], 3);

    const next = updateFlashcardInReviewState(state, {
      ...question(1),
      occlusion: testOcclusion(areas, { hideAll: false }),
    });

    expect(keys(next)).toEqual(["cell:1", "cell:3"]);
    expect(next.summary.dueCount).toBe(2);
  });
});

describe("isCardDueWithLearnAhead", () => {
  const now = new Date("2026-03-07T12:00:00.000Z");

  it("returns true when dueAt is in the past", () => {
    const card = makeReviewCard("c", new Date("2026-03-07T11:00:00.000Z"), {
      state: "new",
    });
    expect(isCardDueWithLearnAhead(card, now)).toBe(true);
  });

  it("returns true when dueAt equals now", () => {
    const card = makeReviewCard("c", now, { state: "review" });
    expect(isCardDueWithLearnAhead(card, now)).toBe(true);
  });

  it("returns false for a new card with dueAt in the future beyond now", () => {
    const card = makeReviewCard("c", new Date(now.getTime() + 1), {
      state: "new",
    });
    expect(isCardDueWithLearnAhead(card, now)).toBe(false);
  });

  it("returns true for an interday review card reviewed yesterday whose dueAt is later today", () => {
    const card = makeReviewCard("c", new Date("2026-03-07T18:30:00.000Z"), {
      state: "review",
      lastReviewedAt: new Date("2026-03-06T18:30:00.000Z"),
    });
    expect(isCardDueWithLearnAhead(card, now)).toBe(true);
  });

  it("returns false for an interday review card due on the next study day", () => {
    const card = makeReviewCard("c", new Date("2026-03-08T04:00:00.000Z"), {
      state: "review",
      lastReviewedAt: new Date("2026-03-06T12:00:00.000Z"),
    });
    expect(isCardDueWithLearnAhead(card, now)).toBe(false);
  });

  it("returns false for a review card just graded today even on a 25-hour DST fall-back day", () => {
    // Oct 31 04:30 EDT (+24h = Nov 1 03:30 EST, still before Nov 1 04:00 EST).
    const reviewedAt = new Date("2026-10-31T08:30:00.000Z");
    const card = makeReviewCard("c", new Date("2026-11-01T08:30:00.000Z"), {
      state: "review",
      lastReviewedAt: reviewedAt,
    });
    expect(isCardDueWithLearnAhead(card, reviewedAt, "America/New_York")).toBe(
      false,
    );
  });

  it("returns false for a review card with dueAt in the future when reviewed today", () => {
    const card = makeReviewCard("c", new Date(now.getTime() + 10 * 60 * 1000), {
      state: "review",
      lastReviewedAt: now,
    });
    expect(isCardDueWithLearnAhead(card, now)).toBe(false);
  });

  it("returns true for a learning card with dueAt within the 20-min window", () => {
    const card = makeReviewCard("c", new Date(now.getTime() + 10 * 60 * 1000), {
      state: "learning",
    });
    expect(isCardDueWithLearnAhead(card, now)).toBe(true);
  });

  it("returns true for a relearning card with dueAt at the exact 20-min boundary", () => {
    const card = makeReviewCard(
      "c",
      new Date(now.getTime() + LEARN_AHEAD_WINDOW_MS),
      { state: "relearning" },
    );
    expect(isCardDueWithLearnAhead(card, now)).toBe(true);
  });

  it("returns false for a learning card with dueAt 1ms past the 20-min boundary", () => {
    const card = makeReviewCard(
      "c",
      new Date(now.getTime() + LEARN_AHEAD_WINDOW_MS + 1),
      { state: "learning" },
    );
    expect(isCardDueWithLearnAhead(card, now)).toBe(false);
  });
});

describe("shouldRefillFlashcardReviewState", () => {
  it("requests a refill only when the queue is low and more due cards exist on the server", () => {
    expect(
      shouldRefillFlashcardReviewState(
        makeReviewState(
          [makeReviewCard("card-1", new Date("2026-03-07T11:00:00.000Z"))],
          3,
        ),
      ),
    ).toBe(true);

    expect(
      shouldRefillFlashcardReviewState(
        makeReviewState(
          [makeReviewCard("card-1", new Date("2026-03-07T11:00:00.000Z"))],
          1,
        ),
      ),
    ).toBe(false);
  });
});

describe("removeFlashcardsFromReviewState", () => {
  it("drops the cards and lowers the due count without going negative", () => {
    const now = new Date("2026-03-07T12:00:00.000Z");
    const state: FlashcardReviewState = {
      cards: [
        makeReviewCard("a", now),
        makeReviewCard("b", now),
        makeReviewCard("c", now),
      ],
      summary: { dueCount: 1 },
      scheduler: testReviewScheduler,
    };

    const next = removeFlashcardsFromReviewState(state, [
      { id: "a" },
      { id: "c" },
    ]);

    expect(next.cards.map((card) => card.id)).toEqual(["b"]);
    expect(next.summary).toEqual({ dueCount: 0 });
    expect(next.scheduler).toBe(testReviewScheduler);
  });
});

describe("scheduleGradeAt", () => {
  it("schedules a learn-ahead review from the actual review time", () => {
    const dueAt = new Date("2026-03-07T12:10:00.000Z");
    const card = makeReviewCard("a", dueAt, {
      state: "learning",
      stability: "0.1104",
      stabilityFast: "0.0883",
      difficulty: "6.1686",
      learningStep: 1,
      lastReviewedAt: new Date("2026-03-07T12:00:00.000Z"),
      reviewCount: 1,
    });

    const early = scheduleGradeAt({
      card,
      grade: "good",
      scheduler: testReviewScheduler,
      reviewedAt: new Date("2026-03-07T12:02:00.000Z"),
    });
    const onTime = scheduleGradeAt({
      card,
      grade: "good",
      scheduler: testReviewScheduler,
      reviewedAt: dueAt,
    });

    // Recalling after 2 minutes is weaker evidence than after the planned 10.
    expect(early.lastReviewedAt).toEqual(new Date("2026-03-07T12:02:00.000Z"));
    expect(Number(early.stability)).toBeLessThan(Number(onTime.stability));
    expect(early.dueAt.getTime()).toBeLessThan(onTime.dueAt.getTime());
  });
});

describe("gradeFlashcardLocally", () => {
  it("returns the card with its next schedule and the actual review time", () => {
    const reviewedAt = new Date("2026-03-07T12:00:00.000Z");
    const card = makeReviewCard("a", new Date("2026-03-07T11:00:00.000Z"), {
      folderName: "Biology",
      folderPath: "Science::Biology",
    });

    const graded = gradeFlashcardLocally(
      card,
      "good",
      testReviewScheduler,
      reviewedAt,
    );
    const expected = scheduleGradeAt({
      card,
      grade: "good",
      scheduler: testReviewScheduler,
      reviewedAt,
    });

    expect(graded).toMatchObject({
      id: "a",
      front: testDocument(card.front),
      folderPath: "Science::Biology",
      state: expected.state,
      dueAt: expected.dueAt,
      reviewCount: 1,
      lastReviewedAt: reviewedAt,
    });
  });
});

describe("restoreFlashcardToFront", () => {
  const now = new Date("2026-03-07T12:00:00.000Z");

  it("puts a removed card back first and restores the due count", () => {
    const original = makeReviewCard("a", now);
    const state = makeReviewState([makeReviewCard("b", now)], 1);

    const next = restoreFlashcardToFront(state, original);

    expect(next.cards.map((card) => card.id)).toEqual(["a", "b"]);
    expect(next.cards[0]).toBe(original);
    expect(next.summary.dueCount).toBe(2);
  });

  it("replaces a requeued copy without counting it twice", () => {
    const original = makeReviewCard("a", now);
    const requeued = makeReviewCard("a", new Date("2026-03-07T12:10:00.000Z"), {
      state: "learning",
    });
    const state = makeReviewState([makeReviewCard("b", now), requeued], 2);

    const next = restoreFlashcardToFront(state, original);

    expect(next.cards).toEqual([original, makeReviewCard("b", now)]);
    expect(next.summary.dueCount).toBe(2);
  });
});

describe("undoGradeLocally", () => {
  it("restores the schedule of a card still queued and keeps what changed since", () => {
    const now = new Date("2026-03-07T12:00:00.000Z");
    const before = {
      ...makeReviewCard("a", now, { folderId: "folder-1" }),
      folderPath: "Old",
    };
    const queued = {
      ...gradeFlashcardLocally(before, "again", testReviewScheduler, now),
      folderId: "folder-2",
      folderPath: undefined,
      studyLaterAt: now,
    };
    const state: FlashcardReviewState = {
      cards: [makeReviewCard("b", now), queued],
      summary: { dueCount: 2 },
      scheduler: testReviewScheduler,
    };

    const next = undoGradeLocally(state, before);

    expect(next.cards.map((card) => card.id)).toEqual(["a", "b"]);
    expect(next.cards[0]).toEqual({
      ...before,
      folderId: "folder-2",
      folderPath: undefined,
      studyLaterAt: now,
    });
    expect(next.summary).toEqual({ dueCount: 2 });
  });
});

describe("keepUnsavedFlashcards", () => {
  it("keeps unsaved cards as the local queue has them", () => {
    const now = new Date("2026-03-07T12:00:00.000Z");
    const fetched: FlashcardReviewState = {
      cards: [makeReviewCard("graded", now), makeReviewCard("b", now)],
      summary: { dueCount: 2 },
      scheduler: testReviewScheduler,
    };
    const queue = [makeReviewCard("unarchived", now), makeReviewCard("b", now)];

    const next = keepUnsavedFlashcards(
      fetched,
      queue,
      [{ id: "graded" }, { id: "unarchived" }],
      now,
    );

    expect(next.cards.map((card) => card.id)).toEqual(["unarchived", "b"]);
    expect(next.summary).toEqual({ dueCount: 2 });
  });

  it("leaves an unsaved learning card behind the cards due now", () => {
    const now = new Date("2026-03-07T12:00:00.000Z");
    const again = makeReviewCard(
      "again",
      new Date("2026-03-07T12:10:00.000Z"),
      {
        state: "learning",
      },
    );
    const fetched: FlashcardReviewState = {
      cards: [makeReviewCard("b", now)],
      summary: { dueCount: 1 },
      scheduler: testReviewScheduler,
    };

    const next = keepUnsavedFlashcards(
      fetched,
      [again],
      [{ id: "again" }],
      now,
    );

    expect(next.cards.map((card) => card.id)).toEqual(["b", "again"]);
  });

  it("merges unsaved returning learning cards into the fetched summary without double-counting", () => {
    const now = new Date("2026-03-07T12:00:00.000Z");
    const returningAt = new Date("2026-03-07T12:38:00.000Z");
    const unsaved = [{ card: { id: "graded", part: 1 }, dueAt: returningAt }];

    // Save had not committed when the server was read: card is still in `cards`.
    const beforeSave = keepUnsavedFlashcards(
      {
        cards: [makeReviewCard("graded", now)],
        summary: { dueCount: 1 },
        scheduler: testReviewScheduler,
      },
      [],
      [{ id: "graded", part: 1 }],
      now,
      "UTC",
      unsaved,
    );
    expect(beforeSave.summary).toEqual({
      dueCount: 0,
      learningLaterTodayCount: 1,
      nextLearningDueAt: returningAt,
    });

    // Save already committed before the server was read: card left `cards` and
    // is already counted in `fetched.summary`.
    const afterSave = keepUnsavedFlashcards(
      {
        cards: [],
        summary: {
          dueCount: 0,
          learningLaterTodayCount: 1,
          nextLearningDueAt: returningAt,
        },
        scheduler: testReviewScheduler,
      },
      [],
      [{ id: "graded", part: 1 }],
      now,
      "UTC",
      unsaved,
    );
    expect(afterSave.summary).toEqual({
      dueCount: 0,
      learningLaterTodayCount: 1,
      nextLearningDueAt: returningAt,
    });
  });
});
