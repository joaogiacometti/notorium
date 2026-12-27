import { beforeEach, describe, expect, it, vi } from "vitest";
import type { FlashcardReviewLogEntity } from "@/features/flashcard-review/types";
import { optimizeFsrsParameters } from "@/features/flashcards/fsrs/optimizer";

// Mock the WASM binding so tests verify data-preparation logic, not the
// optimizer algorithm. The real WASM is tested via the API route integration.
const computeParametersMock = vi.fn();

class MockFSRSBindingReview {
  constructor(
    public readonly rating: number,
    public readonly deltaT: number,
  ) {}
}

class MockFSRSBindingItem {
  constructor(public readonly reviews: MockFSRSBindingReview[]) {}
}

vi.mock("@open-spaced-repetition/binding", () => ({
  computeParameters: computeParametersMock,
  FSRSBindingReview: MockFSRSBindingReview,
  FSRSBindingItem: MockFSRSBindingItem,
}));

function makeLog(
  id: string,
  flashcardId: string,
  rating: FlashcardReviewLogEntity["rating"],
  reviewedAt: Date,
  overrides: Partial<FlashcardReviewLogEntity> = {},
): FlashcardReviewLogEntity {
  return {
    id,
    flashcardId,
    part: 1,
    folderId: "folder-1",
    userId: "user-1",
    clientReviewId: null,
    reviewCountAfter: null,
    previousSchedulingState: null,
    rating,
    reviewedAt,
    createdAt: reviewedAt,
    updatedAt: reviewedAt,
    ...overrides,
  };
}

function snapshot(
  state: "new" | "learning" | "review" | "relearning",
): NonNullable<FlashcardReviewLogEntity["previousSchedulingState"]> {
  return {
    state,
    dueAt: new Date(baseTime).toISOString(),
    stability: state === "new" ? "0.0000" : "2.0000",
    stabilityFast: state === "new" ? "0.0000" : "2.0000",
    difficulty: state === "new" ? "0.0000" : "5.0000",
    intervalDays: 0,
    learningStep: 0,
    lastReviewedAt: null,
    reviewCount: state === "new" ? 0 : 1,
    lapseCount: 0,
  };
}

const baseTime = new Date("2026-01-01T00:00:00.000Z").getTime();
const minuteMs = 60 * 1000;
const dayMs = 24 * 60 * minuteMs;

// 16 cards x 4 reviews: first review, a 10-minute step, then 3 and 8 days.
function makeSpacedHistories(): FlashcardReviewLogEntity[] {
  const offsets = [0, 10 * minuteMs, 3 * dayMs, 8 * dayMs];
  const ratings: FlashcardReviewLogEntity["rating"][] = [
    "again",
    "good",
    "good",
    "easy",
  ];
  return Array.from({ length: 16 }, (_, cardIndex) =>
    offsets.map((offset, reviewIndex) =>
      makeLog(
        `card-${cardIndex}-${reviewIndex}`,
        `card-${cardIndex}`,
        ratings[reviewIndex] ?? "good",
        new Date(baseTime + cardIndex * 10 * dayMs + offset),
      ),
    ),
  ).flat();
}

function getTrainingSet() {
  const [trainingSet] = computeParametersMock.mock.calls[0] as [
    MockFSRSBindingItem[],
  ];
  return trainingSet;
}

describe("optimizeFsrsParameters", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    computeParametersMock.mockResolvedValue([1.2, 3.4, 5.6]);
  });

  it("returns null when fewer than 64 logs are provided", async () => {
    await expect(optimizeFsrsParameters([])).resolves.toBeNull();
    expect(computeParametersMock).not.toHaveBeenCalled();
  });

  it("returns null when every history was recorded at a single instant", async () => {
    const logs = Array.from({ length: 64 }, (_, index) =>
      makeLog(
        `log-${index}`,
        `card-${Math.floor(index / 4)}`,
        "good",
        new Date(baseTime + Math.floor(index / 4) * dayMs),
      ),
    );

    await expect(optimizeFsrsParameters(logs)).resolves.toBeNull();
    expect(computeParametersMock).not.toHaveBeenCalled();
  });

  it("trains FSRS-7 on fractional days between actual review times", async () => {
    const result = await optimizeFsrsParameters(makeSpacedHistories());

    expect(result).toEqual({
      weights: [1.2, 3.4, 5.6],
      reviewCount: 64,
    });
    expect(computeParametersMock).toHaveBeenCalledWith(
      expect.any(Array),
      expect.objectContaining({ modelVersion: "FSRS-7" }),
    );
    const fullHistory = getTrainingSet().find(
      (item) => item.reviews.length === 4,
    );
    expect(fullHistory?.reviews.map((review) => review.deltaT)).toEqual([
      0,
      10 / (24 * 60),
      3 - 10 / (24 * 60),
      5,
    ]);
  });

  it("trains each question of a card on its own history", async () => {
    // The same reviews, now of sixteen questions on one picture.
    const logs = makeSpacedHistories().map((log) => ({
      ...log,
      flashcardId: "picture",
      part: Number(log.flashcardId.replace("card-", "")) + 1,
    }));

    await optimizeFsrsParameters(logs);

    const lengths = getTrainingSet().map((item) => item.reviews.length);
    expect(Math.max(...lengths)).toBe(4);
  });

  it("leaves out slices without elapsed time, keeping the rest of the card", async () => {
    const logs = makeSpacedHistories().map((log) =>
      // Second review recorded at the same instant as the first.
      log.id.endsWith("-1")
        ? {
            ...log,
            reviewedAt: new Date(log.reviewedAt.getTime() - 10 * minuteMs),
          }
        : log,
    );

    await optimizeFsrsParameters(logs);

    const trainingSet = getTrainingSet();
    expect(trainingSet.length).toBeGreaterThan(0);
    for (const item of trainingSet) {
      expect(item.reviews.some((review) => review.deltaT > 0)).toBe(true);
    }
  });

  it("ignores pre-reset logs when a card was reset and reviewed again", async () => {
    const baseline = makeSpacedHistories();
    const resetLogs = [
      // Pre-reset lifecycle: should be dropped once the card restarts as new.
      makeLog("old-0", "reset-card", "again", new Date(baseTime), {
        reviewCountAfter: 1,
        previousSchedulingState: snapshot("new"),
      }),
      makeLog("old-1", "reset-card", "good", new Date(baseTime + 2 * dayMs), {
        reviewCountAfter: 2,
        previousSchedulingState: snapshot("learning"),
      }),
      makeLog("old-2", "reset-card", "easy", new Date(baseTime + 8 * dayMs), {
        reviewCountAfter: 3,
        previousSchedulingState: snapshot("review"),
      }),
      // Post-reset lifecycle: starts fresh with deltaT = 0 on day 40.
      makeLog("new-0", "reset-card", "hard", new Date(baseTime + 40 * dayMs), {
        reviewCountAfter: 1,
        previousSchedulingState: snapshot("new"),
      }),
      makeLog("new-1", "reset-card", "good", new Date(baseTime + 43 * dayMs), {
        reviewCountAfter: 2,
        previousSchedulingState: snapshot("learning"),
      }),
      makeLog("new-2", "reset-card", "good", new Date(baseTime + 50 * dayMs), {
        reviewCountAfter: 3,
        previousSchedulingState: snapshot("review"),
      }),
    ];

    const result = await optimizeFsrsParameters([...baseline, ...resetLogs]);

    expect(result).toEqual({
      weights: [1.2, 3.4, 5.6],
      // 64 baseline + 3 post-reset reviews; the 3 pre-reset logs are excluded.
      reviewCount: 67,
    });

    // Baseline produces 16 * 3 = 48 items; reset-card should contribute only
    // its 2 post-reset prefixes (not 5 stitched across the 32-day reset gap).
    const trainingSet = getTrainingSet();
    expect(trainingSet).toHaveLength(50);
    const resetItems = trainingSet.slice(48);
    expect(resetItems.map((item) => item.reviews)).toEqual([
      [
        { rating: 2, deltaT: 0 },
        { rating: 3, deltaT: 3 },
      ],
      [
        { rating: 2, deltaT: 0 },
        { rating: 3, deltaT: 3 },
        { rating: 3, deltaT: 7 },
      ],
    ]);
  });

  it("returns null when dropping pre-reset logs leaves fewer than 64 active reviews", async () => {
    const logs = makeSpacedHistories().map((log) =>
      // Mark the last review of each card as a post-reset fresh start.
      log.id.endsWith("-3")
        ? {
            ...log,
            reviewCountAfter: 1,
            previousSchedulingState: snapshot("new"),
          }
        : log,
    );

    await expect(optimizeFsrsParameters(logs)).resolves.toBeNull();
    expect(computeParametersMock).not.toHaveBeenCalled();
  });

  it("does not treat a normal lapse or relearning step as a reset", async () => {
    const baseline = makeSpacedHistories();
    const lapsedLogs = [
      makeLog("l-0", "lapsed", "good", new Date(baseTime), {
        reviewCountAfter: 1,
        previousSchedulingState: snapshot("new"),
      }),
      makeLog("l-1", "lapsed", "again", new Date(baseTime + 3 * dayMs), {
        reviewCountAfter: 2,
        previousSchedulingState: snapshot("review"),
      }),
      makeLog(
        "l-2",
        "lapsed",
        "good",
        new Date(baseTime + 3 * dayMs + 10 * minuteMs),
        {
          reviewCountAfter: 3,
          previousSchedulingState: snapshot("relearning"),
        },
      ),
      makeLog("l-3", "lapsed", "good", new Date(baseTime + 5 * dayMs), {
        reviewCountAfter: 4,
        previousSchedulingState: snapshot("review"),
      }),
    ];

    await optimizeFsrsParameters([...baseline, ...lapsedLogs]);

    const trainingSet = getTrainingSet();
    expect(trainingSet).toHaveLength(51);
    expect(trainingSet.at(-1)?.reviews).toHaveLength(4);
  });
});
