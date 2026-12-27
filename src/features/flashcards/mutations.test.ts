import { beforeEach, describe, expect, it, vi } from "vitest";
import { testDocument } from "@/test/document";

class FakeUniqueConstraintError extends Error {
  readonly code = "23505";
}

const insertReturningMock = vi.fn();
const insertValuesMock = vi.fn((_values: unknown) => ({
  returning: insertReturningMock,
  onConflictDoUpdate: async () => {},
}));
const insertMock = vi.fn(() => ({
  values: insertValuesMock,
}));
const updateReturningMock = vi.fn();
const updateWhereMock = vi.fn(() => ({
  returning: updateReturningMock,
}));
const updateSetMock = vi.fn(() => ({
  where: updateWhereMock,
}));
const updateMock = vi.fn(() => ({
  set: updateSetMock,
}));
const deleteWhereMock = vi.fn();
const deleteMock = vi.fn(() => ({
  where: deleteWhereMock,
}));
const andMock = vi.fn((...conditions) => conditions);
const eqMock = vi.fn((column, value) => ({ column, value }));
const isNullMock = vi.fn((column) => ({ column, value: null }));
const isNotNullMock = vi.fn((column) => ({ column, not: null }));
const inArrayMock = vi.fn((column, values) => ({ column, values }));
const notInArrayMock = vi.fn((column, not) => ({ column, not }));
const countFlashcardsByFolderForUserMock = vi.fn();
const getFolderRecordForUserMock = vi.fn();
const getFlashcardByIdForUserMock = vi.fn();
const getFlashcardRecordsForUserMock = vi.fn();
const getInitialFlashcardSchedulingStateMock = vi.fn();

const writer = {
  insert: insertMock,
  update: updateMock,
  delete: deleteMock,
};

vi.mock("@/db/index", () => ({
  getDb: () => ({
    ...writer,
    transaction: async (run: (tx: typeof writer) => unknown) => run(writer),
  }),
}));

vi.mock("drizzle-orm", () => ({
  and: andMock,
  eq: eqMock,
  inArray: inArrayMock,
  isNotNull: isNotNullMock,
  isNull: isNullMock,
  notInArray: notInArrayMock,
}));

vi.mock("@/db/schema", () => ({
  flashcard: {
    id: "flashcard_id_column",
    userId: "flashcard_user_id_column",
  },
  flashcardSchedule: {
    flashcardId: "schedule_flashcard_id_column",
    part: "schedule_part_column",
    userId: "schedule_user_id_column",
  },
}));

vi.mock("@/features/folders/queries", () => ({
  getFolderRecordForUser: getFolderRecordForUserMock,
}));

vi.mock("@/features/flashcards/fsrs", () => ({
  getInitialFlashcardSchedulingState: getInitialFlashcardSchedulingStateMock,
}));

vi.mock("@/features/flashcards/queries", () => ({
  countFlashcardsByFolderForUser: countFlashcardsByFolderForUserMock,
  getFlashcardByIdForUser: getFlashcardByIdForUserMock,
  getFlashcardRecordsForUser: getFlashcardRecordsForUserMock,
}));

describe("createFlashcardForUser", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    countFlashcardsByFolderForUserMock.mockResolvedValue(0);
    getFolderRecordForUserMock.mockResolvedValue({
      id: "deck-1",
      name: "Metabolism",
    });
    getInitialFlashcardSchedulingStateMock.mockReturnValue({
      state: "new",
      dueAt: new Date("2026-03-18T10:00:00.000Z"),
      stability: null,
      difficulty: null,
      intervalDays: 0,
      learningStep: null,
      lastReviewedAt: null,
      reviewCount: 0,
      lapseCount: 0,
    });
  });

  it("returns duplicate error when the normalized front already exists", async () => {
    insertReturningMock.mockRejectedValueOnce(new FakeUniqueConstraintError());

    const { createFlashcardForUser } = await import(
      "@/features/flashcards/mutations"
    );

    const result = await createFlashcardForUser("user-1", {
      folderId: "deck-1",
      type: "basic",
      occlusion: null,
      front: testDocument("<p>Same Front</p>"),
      back: testDocument("<p>Back</p>"),
    });

    expect(result).toEqual({
      success: false,
      errorCode: "flashcards.duplicateFront",
      errorParams: undefined,
    });
    expect(insertMock).toHaveBeenCalledOnce();
  });

  it("persists normalized front content on insert", async () => {
    insertReturningMock.mockResolvedValueOnce([
      {
        id: "flashcard-1",
        folderId: "deck-1",
        type: "basic",
        occlusion: null,
        front: testDocument("<p>Front</p>"),
        frontNormalized: "front",
        back: testDocument("<p>Back</p>"),
      },
    ]);

    const { createFlashcardForUser } = await import(
      "@/features/flashcards/mutations"
    );

    const result = await createFlashcardForUser("user-1", {
      folderId: "deck-1",
      type: "basic",
      occlusion: null,
      front: testDocument("<p>Front</p>"),
      back: testDocument("<p>Back</p>"),
    });

    expect(result).toEqual({
      success: true,
      flashcard: {
        id: "flashcard-1",
        folderId: "deck-1",
        type: "basic",
        occlusion: null,
        front: testDocument("<p>Front</p>"),
        frontNormalized: "front",
        back: testDocument("<p>Back</p>"),
      },
    });
    expect(insertValuesMock).toHaveBeenCalledWith({
      folderId: "deck-1",
      userId: "user-1",
      type: "basic",
      occlusion: null,
      front: testDocument("<p>Front</p>"),
      frontNormalized: "front",
      frontText: "Front",
      backText: "Back",
      back: testDocument("<p>Back</p>"),
    });
  });
});

describe("editFlashcardForUser", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getFolderRecordForUserMock.mockResolvedValue({
      id: "deck-2",
      name: "Revised Deck",
    });
  });

  it("returns a duplicate error when the database rejects an updated front", async () => {
    getFlashcardByIdForUserMock.mockResolvedValueOnce({
      id: "flashcard-1",
      folderId: "deck-2",
      type: "basic",
      occlusion: null,
      front: testDocument("<p>Original front</p>"),
      back: testDocument("<p>Original back</p>"),
    });
    updateReturningMock.mockRejectedValueOnce(new FakeUniqueConstraintError());
    const { editFlashcardForUser } = await import(
      "@/features/flashcards/mutations"
    );
    expect(
      await editFlashcardForUser("user-1", {
        id: "flashcard-1",
        folderId: "deck-2",
        type: "basic",
        occlusion: null,
        front: testDocument("<p>Same Front</p>"),
        back: testDocument("<p>Back</p>"),
      }),
    ).toMatchObject({ success: false, errorCode: "flashcards.duplicateFront" });
  });

  it("updates front, back, and deck", async () => {
    getFlashcardByIdForUserMock.mockResolvedValueOnce({
      id: "flashcard-1",
      folderId: "deck-1",
      type: "basic",
      occlusion: null,
      front: testDocument("<p>Original front</p>"),
      back: testDocument("<p>Original back</p>"),
    });
    countFlashcardsByFolderForUserMock.mockResolvedValueOnce(1);
    updateReturningMock.mockResolvedValueOnce([
      {
        id: "flashcard-1",
        folderId: "deck-2",
        type: "basic",
        occlusion: null,
        front: testDocument("<p>Updated front</p>"),
        back: testDocument("<p>Updated back</p>"),
      },
    ]);

    const { editFlashcardForUser } = await import(
      "@/features/flashcards/mutations"
    );

    const result = await editFlashcardForUser("user-1", {
      id: "flashcard-1",
      folderId: "deck-2",
      type: "basic",
      occlusion: null,
      front: testDocument("<p>Updated front</p>"),
      back: testDocument("<p>Updated back</p>"),
    });

    expect(result).toEqual({
      success: true,
      flashcard: {
        id: "flashcard-1",
        folderId: "deck-2",
        type: "basic",
        occlusion: null,
        front: testDocument("<p>Updated front</p>"),
        back: testDocument("<p>Updated back</p>"),
      },
      previousFolderId: "deck-1",
    });
    expect(updateSetMock).toHaveBeenCalledWith({
      folderId: "deck-2",
      type: "basic",
      occlusion: null,
      front: testDocument("<p>Updated front</p>"),
      frontNormalized: "updated front",
      frontText: "Updated front",
      backText: "Updated back",
      back: testDocument("<p>Updated back</p>"),
    });
  });

  it("saves whether the card reads its front aloud, and keeps it when omitted", async () => {
    const { editFlashcardForUser } = await import(
      "@/features/flashcards/mutations"
    );
    const edit = {
      id: "flashcard-1",
      folderId: "deck-2",
      type: "basic" as const,
      occlusion: null,
      front: testDocument("<p>Front</p>"),
      back: testDocument("<p>Back</p>"),
    };
    for (const speakFront of [true, undefined]) {
      getFlashcardByIdForUserMock.mockResolvedValueOnce({
        id: "flashcard-1",
        folderId: "deck-2",
        type: "basic",
      });
      updateReturningMock.mockResolvedValueOnce([
        { id: "flashcard-1", type: "basic" },
      ]);
      await editFlashcardForUser("user-1", { ...edit, speakFront });
    }

    expect(updateSetMock).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ speakFront: true }),
    );
    // Drizzle leaves undefined columns out of the UPDATE, so a save without
    // the field keeps the stored value.
    expect(updateSetMock).toHaveBeenLastCalledWith(
      expect.not.objectContaining({ speakFront: expect.anything() }),
    );
  });

  it("refuses to change a flashcard's type on edit", async () => {
    getFlashcardByIdForUserMock.mockResolvedValueOnce({
      id: "flashcard-1",
      folderId: "deck-2",
      type: "basic",
      occlusion: null,
      front: testDocument("<p>Front</p>"),
      back: testDocument("<p>Back</p>"),
    });
    const { editFlashcardForUser } = await import(
      "@/features/flashcards/mutations"
    );

    const result = await editFlashcardForUser("user-1", {
      id: "flashcard-1",
      folderId: "deck-2",
      type: "cloze",
      occlusion: null,
      front: testDocument("<p>Front</p>"),
      back: testDocument(""),
    });

    expect(result).toMatchObject({
      success: false,
      errorCode: "flashcards.invalidData",
    });
    expect(updateMock).not.toHaveBeenCalled();
  });
});

describe("bulkDeleteFlashcardsForUser", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("deletes owned flashcards and returns their ids and deck ids", async () => {
    getFlashcardRecordsForUserMock.mockResolvedValueOnce([
      { id: "flashcard-1", folderId: "deck-1" },
      { id: "flashcard-2", folderId: "deck-2" },
    ]);

    const { bulkDeleteFlashcardsForUser } = await import(
      "@/features/flashcards/mutations"
    );

    const result = await bulkDeleteFlashcardsForUser("user-1", {
      ids: ["flashcard-1", "flashcard-2"],
    });

    expect(result).toEqual({
      success: true,
      ids: ["flashcard-1", "flashcard-2"],
      folderIds: ["deck-1", "deck-2"],
    });
    expect(deleteMock).toHaveBeenCalledTimes(1);
  });

  it("loads a large deletion batch with one ownership read", async () => {
    const ids = Array.from({ length: 1000 }, (_, index) => `card-${index}`);
    const records = ids.map((id) => ({ id, folderId: "deck-1" }));
    getFlashcardRecordsForUserMock.mockResolvedValueOnce(records);
    const { bulkDeleteFlashcardsForUser } = await import(
      "@/features/flashcards/bulk-mutations"
    );

    const result = await bulkDeleteFlashcardsForUser("user-1", { ids });

    expect(result).toEqual({ success: true, ids, folderIds: ["deck-1"] });
    const ownershipReadCount =
      getFlashcardByIdForUserMock.mock.calls.length +
      getFlashcardRecordsForUserMock.mock.calls.length;
    expect(ownershipReadCount).toBe(1);
    expect(getFlashcardRecordsForUserMock).toHaveBeenCalledWith("user-1", ids);
    expect(deleteWhereMock).toHaveBeenCalledWith([
      { column: "flashcard_id_column", values: ids },
      { column: "flashcard_user_id_column", value: "user-1" },
    ]);
  });

  it("does not delete any cards when a requested card is missing or unowned", async () => {
    getFlashcardRecordsForUserMock.mockResolvedValueOnce([
      { id: "owned", folderId: "deck-1" },
    ]);
    const { bulkDeleteFlashcardsForUser } = await import(
      "@/features/flashcards/bulk-mutations"
    );

    const result = await bulkDeleteFlashcardsForUser("user-1", {
      ids: ["owned", "missing"],
    });

    expect(result).toEqual(
      expect.objectContaining({ errorCode: "flashcards.notFound" }),
    );
    expect(deleteMock).not.toHaveBeenCalled();
  });
});

describe("bulkMoveFlashcardsForUser", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getFolderRecordForUserMock.mockResolvedValue({
      id: "deck-3",
      name: "Destination Deck",
    });
  });

  it("moves flashcards to another folder", async () => {
    getFlashcardRecordsForUserMock.mockResolvedValueOnce([
      { id: "flashcard-1", folderId: "deck-1" },
      { id: "flashcard-2", folderId: "deck-2" },
    ]);
    countFlashcardsByFolderForUserMock.mockResolvedValueOnce(10);

    const { bulkMoveFlashcardsForUser } = await import(
      "@/features/flashcards/mutations"
    );

    const result = await bulkMoveFlashcardsForUser("user-1", {
      ids: ["flashcard-1", "flashcard-2"],
      folderId: "deck-3",
    });

    expect(result).toEqual({
      success: true,
      ids: ["flashcard-1", "flashcard-2"],
      folderId: "deck-3",
      previousFolderIds: ["deck-1", "deck-2"],
    });
  });
});
