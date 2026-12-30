import { beforeEach, describe, expect, it, vi } from "vitest";

const returningMock = vi.fn();
const whereMock = vi.fn(() => ({
  returning: returningMock,
}));
const setMock = vi.fn(() => ({
  where: whereMock,
}));
const updateMock = vi.fn(() => ({
  set: setMock,
}));
const insertValuesMock = vi.fn();
const insertMock = vi.fn(() => ({
  values: insertValuesMock,
}));
const deleteWhereMock = vi.fn();
const deleteMock = vi.fn(() => ({
  where: deleteWhereMock,
}));
const limitMock = vi.fn();
const selectOrderByMock = vi.fn(() => ({
  limit: limitMock,
}));
const selectWhereMock = vi.fn(() => ({
  limit: limitMock,
  orderBy: selectOrderByMock,
}));
const selectMock = vi.fn(() => ({
  from: () => ({
    where: selectWhereMock,
  }),
}));
const transactionMock = vi.fn();
const andMock = vi.fn((...conditions) => conditions);
const eqMock = vi.fn((column, value) => ({ column, value }));
const getReviewableFlashcardForUserMock = vi.fn();
const scheduleFlashcardReviewMock = vi.fn();
const ensureFsrsSettingsMock = vi.fn();

vi.mock("@/db/index", () => ({
  getDb: () => ({
    select: selectMock,
    transaction: transactionMock,
  }),
}));

vi.mock("drizzle-orm", () => ({
  and: andMock,
  desc: vi.fn((column) => ({ column, direction: "desc" })),
  eq: eqMock,
}));

vi.mock("@/db/schema", () => ({
  flashcardSchedule: {
    flashcardId: "schedule_flashcard_id_column",
    part: "schedule_part_column",
    userId: "schedule_user_id_column",
    lastReviewedAt: "schedule_last_reviewed_at_column",
    reviewCount: "schedule_review_count_column",
  },
  flashcardReviewLog: {
    id: "flashcard_review_log_id_column",
    flashcardId: "flashcard_review_log_flashcard_id_column",
    part: "flashcard_review_log_part_column",
    userId: "flashcard_review_log_user_id_column",
    clientReviewId: "flashcard_review_log_client_review_id_column",
    reviewedAt: "flashcard_review_log_reviewed_at_column",
    createdAt: "flashcard_review_log_created_at_column",
    reviewCountAfter: "flashcard_review_log_review_count_after_column",
    previousSchedulingState:
      "flashcard_review_log_previous_scheduling_state_column",
  },
}));

vi.mock("@/features/flashcard-review/queries", () => ({
  getReviewableFlashcardForUser: getReviewableFlashcardForUserMock,
  ownSchedule: vi.fn(),
  schedulingColumns: {},
}));

vi.mock("@/features/flashcards/fsrs", () => ({
  scheduleFlashcardReview: scheduleFlashcardReviewMock,
}));

vi.mock("@/features/flashcards/fsrs/settings-mutations", () => ({
  ensureFsrsSettings: ensureFsrsSettingsMock,
}));

describe("reviewFlashcardForUser", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    ensureFsrsSettingsMock.mockResolvedValue({
      desiredRetention: 0.9,
      weights: [1, 2, 3],
    });
    limitMock.mockResolvedValue([]);
  });

  it("does not apply a review whose clientReviewId was already logged", async () => {
    limitMock.mockResolvedValueOnce([{ id: "review-log-1" }]);
    getReviewableFlashcardForUserMock.mockResolvedValueOnce({
      id: "flashcard-1",
      part: 1,
      state: "review",
      dueAt: new Date(Date.now() - 60_000),
    });

    const { reviewFlashcardForUser } = await import(
      "@/features/flashcard-review/mutations"
    );
    const result = await reviewFlashcardForUser("user-1", {
      id: "flashcard-1",
      part: 1,
      grade: "good",
      clientReviewId: "11111111-1111-4111-8111-111111111111",
    });

    expect(result).toEqual(
      expect.objectContaining({
        success: false,
        errorCode: "flashcards.review.notFound",
      }),
    );
    expect(transactionMock).not.toHaveBeenCalled();
  });

  it("rejects reviews for archived cards still shown in an open session", async () => {
    getReviewableFlashcardForUserMock.mockResolvedValueOnce({
      id: "flashcard-1",
      part: 1,
      state: "review",
      dueAt: new Date(Date.now() - 60_000),
      archivedAt: new Date(),
    });

    const { reviewFlashcardForUser } = await import(
      "@/features/flashcard-review/mutations"
    );
    const result = await reviewFlashcardForUser("user-1", {
      id: "flashcard-1",
      part: 1,
      grade: "good",
    });

    expect(result).toEqual(
      expect.objectContaining({
        success: false,
        errorCode: "flashcards.review.archived",
      }),
    );
    expect(transactionMock).not.toHaveBeenCalled();
  });

  it("rejects reviews for cards that are not due yet", async () => {
    getReviewableFlashcardForUserMock.mockResolvedValueOnce({
      id: "flashcard-1",
      part: 1,
      dueAt: new Date(Date.now() + 60_000),
    });

    const { reviewFlashcardForUser } = await import(
      "@/features/flashcard-review/mutations"
    );

    const result = await reviewFlashcardForUser("user-1", {
      id: "flashcard-1",
      part: 1,
      grade: "good",
    });

    expect(result).toEqual({
      success: false,
      errorCode: "flashcards.review.notDue",
      errorParams: undefined,
    });
    expect(transactionMock).not.toHaveBeenCalled();
  });

  it("accepts an earlier-day review card whose dueAt falls later in the same study day", async () => {
    const now = new Date("2026-03-13T10:00:00.000Z");
    vi.useFakeTimers();
    vi.setSystemTime(now);
    getReviewableFlashcardForUserMock.mockResolvedValueOnce({
      id: "flashcard-1",
      part: 1,
      folderId: "folder-1",
      state: "review",
      dueAt: new Date("2026-03-13T10:20:00.000Z"),
      lastReviewedAt: new Date("2026-03-12T10:20:00.000Z"),
      stability: "1.0000",
      stabilityFast: "1.0000",
      difficulty: "5.0000",
      intervalDays: 1,
      learningStep: 0,
      reviewCount: 1,
      lapseCount: 0,
    });
    scheduleFlashcardReviewMock.mockReturnValueOnce({
      state: "review",
      dueAt: new Date("2026-03-16T10:00:00.000Z"),
      stability: "3.0000",
      stabilityFast: "2.5000",
      difficulty: "5.0000",
      intervalDays: 3,
      learningStep: 0,
      lastReviewedAt: now,
      reviewCount: 2,
      lapseCount: 0,
      updatedAt: now,
    });
    transactionMock.mockImplementationOnce(async (callback) =>
      callback({ update: updateMock, insert: insertMock }),
    );
    returningMock.mockResolvedValueOnce([
      { id: "flashcard-1", folderId: "folder-1", reviewCount: 2 },
    ]);

    const { reviewFlashcardForUser } = await import(
      "@/features/flashcard-review/mutations"
    );
    const result = await reviewFlashcardForUser(
      "user-1",
      { id: "flashcard-1", part: 1, grade: "good" },
      "UTC",
    );

    expect(result.success).toBe(true);
    vi.useRealTimers();
  });

  it("persists the updated schedule and review log together", async () => {
    const now = new Date("2026-03-13T12:00:00.000Z");
    vi.useFakeTimers();
    vi.setSystemTime(now);

    getReviewableFlashcardForUserMock.mockResolvedValueOnce({
      id: "flashcard-1",
      part: 1,
      folderId: "folder-1",
      front: "<p>Front</p>",
      back: "<p>Back</p>",
      state: "review",
      dueAt: new Date("2026-03-13T11:00:00.000Z"),
      stability: "10.0000",
      stabilityFast: "8.0000",
      difficulty: "5.0000",
      intervalDays: 10,
      learningStep: 0,
      lastReviewedAt: new Date("2026-03-03T12:00:00.000Z"),
      reviewCount: 10,
      lapseCount: 0,
      folderName: "Biology",
      folderPath: "Biology::Cells",
    });
    scheduleFlashcardReviewMock.mockReturnValueOnce({
      state: "review",
      dueAt: new Date("2026-03-20T12:00:00.000Z"),
      stability: "12.0000",
      stabilityFast: "9.0000",
      difficulty: "5.5000",
      intervalDays: 7,
      learningStep: 0,
      lastReviewedAt: now,
      reviewCount: 11,
      lapseCount: 0,
      updatedAt: now,
    });
    transactionMock.mockImplementationOnce(async (callback) =>
      callback({
        update: updateMock,
        insert: insertMock,
      }),
    );
    returningMock.mockResolvedValueOnce([
      {
        id: "flashcard-1",
        front: "<p>Front</p>",
        back: "<p>Back</p>",
        folderId: "folder-1",
        state: "review",
        dueAt: new Date("2026-03-20T12:00:00.000Z"),
        stability: "12.0000",
        difficulty: "5.5000",
        intervalDays: 7,
        learningStep: 0,
        lastReviewedAt: now,
        reviewCount: 11,
        lapseCount: 0,
      },
    ]);

    const { reviewFlashcardForUser } = await import(
      "@/features/flashcard-review/mutations"
    );

    const result = await reviewFlashcardForUser("user-1", {
      id: "flashcard-1",
      part: 1,
      grade: "good",
    });

    expect(result).toEqual({
      success: true,
      scheduling: expect.objectContaining({
        reviewCount: 11,
        intervalDays: 7,
      }),
    });
    expect(setMock).toHaveBeenCalledWith(
      expect.objectContaining({
        dueAt: new Date("2026-03-20T12:00:00.000Z"),
        stabilityFast: "9.0000",
        reviewCount: 11,
        updatedAt: now,
      }),
    );
    expect(insertValuesMock).toHaveBeenCalledWith(
      expect.objectContaining({
        flashcardId: "flashcard-1",
        part: 1,
        userId: "user-1",
        rating: "good",
        reviewedAt: now,
        previousSchedulingState: expect.objectContaining({
          stabilityFast: "8.0000",
        }),
      }),
    );
    vi.useRealTimers();
  });

  it("returns unavailable when the transaction fails", async () => {
    getReviewableFlashcardForUserMock.mockResolvedValueOnce({
      id: "flashcard-1",
      part: 1,
      folderId: "folder-1",
      state: "new",
      dueAt: new Date("2026-03-13T11:00:00.000Z"),
      stability: null,
      difficulty: null,
      intervalDays: 0,
      learningStep: 0,
      lastReviewedAt: null,
      reviewCount: 0,
      lapseCount: 0,
    });
    scheduleFlashcardReviewMock.mockReturnValueOnce({
      state: "learning",
      dueAt: new Date("2026-03-13T12:01:00.000Z"),
      stability: "0.2120",
      difficulty: "6.4133",
      intervalDays: 0,
      learningStep: 0,
      lastReviewedAt: new Date("2026-03-13T12:00:00.000Z"),
      reviewCount: 1,
      lapseCount: 0,
      updatedAt: new Date("2026-03-13T12:00:00.000Z"),
    });
    transactionMock.mockRejectedValueOnce(new Error("db down"));

    const { reviewFlashcardForUser } = await import(
      "@/features/flashcard-review/mutations"
    );

    const result = await reviewFlashcardForUser("user-1", {
      id: "flashcard-1",
      part: 1,
      grade: "again",
    });

    expect(result).toEqual({
      success: false,
      errorCode: "flashcards.review.unavailable",
      errorParams: undefined,
    });
  });

  it("schedules and logs the actual time when reviewing a learning card ahead of schedule", async () => {
    const now = new Date("2026-03-13T23:55:00.000Z");
    const dueAt = new Date("2026-03-14T00:05:00.000Z");
    vi.useFakeTimers();
    vi.setSystemTime(now);
    getReviewableFlashcardForUserMock.mockResolvedValueOnce({
      id: "flashcard-1",
      part: 1,
      folderId: "folder-1",
      folderName: "Biology",
      state: "learning",
      dueAt,
      reviewCount: 1,
    });
    scheduleFlashcardReviewMock.mockReturnValueOnce({
      state: "review",
      dueAt: new Date("2026-03-15T00:05:00.000Z"),
      reviewCount: 2,
      updatedAt: dueAt,
    });
    transactionMock.mockImplementationOnce(async (callback) =>
      callback({ update: updateMock, insert: insertMock }),
    );
    returningMock.mockResolvedValueOnce([
      { id: "flashcard-1", folderId: "folder-1", reviewCount: 2 },
    ]);

    const { reviewFlashcardForUser } = await import(
      "@/features/flashcard-review/mutations"
    );
    const result = await reviewFlashcardForUser("user-1", {
      id: "flashcard-1",
      part: 1,
      grade: "good",
    });

    expect(result.success).toBe(true);
    expect(scheduleFlashcardReviewMock).toHaveBeenCalledWith(
      expect.objectContaining({ now }),
    );
    expect(setMock).toHaveBeenCalledWith(
      expect.objectContaining({
        lastReviewedAt: now,
        updatedAt: now,
      }),
    );
    expect(insertValuesMock).toHaveBeenCalledWith(
      expect.objectContaining({
        reviewedAt: now,
        folderId: "folder-1",
      }),
    );
    vi.useRealTimers();
  });

  it("does not log a review when another request already advanced the card", async () => {
    const now = new Date("2026-03-13T12:00:00.000Z");
    vi.useFakeTimers();
    vi.setSystemTime(now);
    getReviewableFlashcardForUserMock.mockResolvedValueOnce({
      id: "flashcard-1",
      part: 1,
      folderId: "folder-1",
      state: "new",
      dueAt: new Date("2026-03-13T11:00:00.000Z"),
      reviewCount: 0,
    });
    scheduleFlashcardReviewMock.mockReturnValueOnce({
      state: "learning",
      dueAt: new Date("2026-03-13T12:01:00.000Z"),
      reviewCount: 1,
      updatedAt: now,
    });
    transactionMock.mockImplementationOnce(async (callback) =>
      callback({ update: updateMock, insert: insertMock }),
    );
    returningMock.mockResolvedValueOnce([]);

    const { reviewFlashcardForUser } = await import(
      "@/features/flashcard-review/mutations"
    );
    const result = await reviewFlashcardForUser("user-1", {
      id: "flashcard-1",
      part: 1,
      grade: "good",
    });

    expect(result).toEqual(
      expect.objectContaining({
        success: false,
        errorCode: "flashcards.review.unavailable",
      }),
    );
    expect(insertMock).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  it("restores the previous scheduling state and removes the latest review log", async () => {
    const reviewedAt = new Date("2026-03-13T12:00:00.000Z");
    limitMock.mockResolvedValueOnce([
      {
        id: "review-log-1",
        clientReviewId: "client-review-1",
        reviewedAt,
        reviewCountAfter: 11,
        previousSchedulingState: {
          state: "review",
          dueAt: "2026-03-13T11:00:00.000Z",
          stability: "10.0000",
          stabilityFast: "8.0000",
          difficulty: "5.0000",
          intervalDays: 10,
          learningStep: 0,
          lastReviewedAt: "2026-03-03T12:00:00.000Z",
          reviewCount: 10,
          lapseCount: 0,
        },
      },
    ]);
    returningMock.mockResolvedValueOnce([
      {
        id: "flashcard-1",
        folderId: "folder-1",
        state: "review",
        dueAt: new Date("2026-03-13T11:00:00.000Z"),
        reviewCount: 10,
        lastReviewedAt: new Date("2026-03-03T12:00:00.000Z"),
      },
    ]);
    transactionMock.mockImplementationOnce(async (callback) =>
      callback({
        select: selectMock,
        update: updateMock,
        delete: deleteMock,
      }),
    );

    const { undoFlashcardReviewForUser } = await import(
      "@/features/flashcard-review/mutations"
    );
    const result = await undoFlashcardReviewForUser("user-1", {
      id: "flashcard-1",
      part: 1,
      clientReviewId: "client-review-1",
    });

    expect(result).toEqual({ success: true });
    expect(setMock).toHaveBeenCalledWith(
      expect.objectContaining({
        dueAt: new Date("2026-03-13T11:00:00.000Z"),
        stabilityFast: "8.0000",
        reviewCount: 10,
      }),
    );
    expect(deleteMock).toHaveBeenCalledTimes(1);
  });

  it("refuses to undo a review graded before FSRS-7 memory existed", async () => {
    limitMock.mockResolvedValueOnce([
      {
        id: "review-log-1",
        clientReviewId: "client-review-1",
        reviewedAt: new Date("2026-03-13T12:00:00.000Z"),
        reviewCountAfter: 11,
        previousSchedulingState: {
          state: "review",
          dueAt: "2026-03-13T11:00:00.000Z",
          stability: "10.0000",
          difficulty: "5.0000",
          intervalDays: 10,
          learningStep: 0,
          lastReviewedAt: "2026-03-03T12:00:00.000Z",
          reviewCount: 10,
          lapseCount: 0,
        },
      },
    ]);
    transactionMock.mockImplementationOnce(async (callback) =>
      callback({
        select: selectMock,
        update: updateMock,
        delete: deleteMock,
      }),
    );

    const { undoFlashcardReviewForUser } = await import(
      "@/features/flashcard-review/mutations"
    );
    const result = await undoFlashcardReviewForUser("user-1", {
      id: "flashcard-1",
      part: 1,
      clientReviewId: "client-review-1",
    });

    expect(result).toMatchObject({
      success: false,
      errorCode: "flashcards.review.undoUnavailable",
    });
    expect(updateMock).not.toHaveBeenCalled();
    expect(deleteMock).not.toHaveBeenCalled();
  });
});
