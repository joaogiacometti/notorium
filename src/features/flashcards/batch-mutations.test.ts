import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CreateFlashcardForm } from "@/features/flashcards/validation";
import {
  createdFolderPaths as createdFolders,
  FakeFlashcardTable,
  storedCard,
} from "@/test/fake-flashcard-table";

const table = new FakeFlashcardTable();

vi.mock("@/db/index", () => ({ getDb: () => table }));
vi.mock("@/db/schema", () => ({
  flashcard: new Proxy({}, { get: (_target, key) => String(key) }),
}));
vi.mock("@/lib/config/limits", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/config/limits")>();
  return { LIMITS: { ...actual.LIMITS, maxFlashcardsPerFolder: 3 } };
});
// Folders named "theirs" belong to another user.
vi.mock(
  "@/features/folders/queries",
  async () => (await import("@/test/fake-flashcard-table")).fakeFolderQueries,
);
// A picked folder is used as is; a new path is created by the write naming it.
vi.mock(
  "@/features/flashcards/folder-target",
  async () => (await import("@/test/fake-flashcard-table")).fakeFolderTarget,
);
vi.mock("@/features/flashcards/mutations", () => ({
  newFlashcardColumns: (
    _userId: string,
    folderId: string,
    card: { front: string },
  ) => ({ folderId, front: card.front, stability: null, reviewCount: 0 }),
}));
vi.mock(
  "drizzle-orm",
  async () => (await import("@/test/fake-flashcard-table")).fakeDrizzle,
);

// Plain-text faces stand in for documents: the content columns are faked.
function card(
  front: string,
  folder: { folderId?: string; newFolderPath?: string } = {
    folderId: "folder-1",
  },
): CreateFlashcardForm {
  return {
    folderId: folder.folderId ?? "",
    newFolderPath: folder.newFolderPath,
    front,
    back: "Back",
  } as unknown as CreateFlashcardForm;
}

describe("createFlashcardsForUser", () => {
  beforeEach(() => {
    table.cards = [];
    createdFolders.length = 0;
  });

  async function create(cards: CreateFlashcardForm[]) {
    const { createFlashcardsForUser } = await import(
      "@/features/flashcards/batch-mutations"
    );
    return createFlashcardsForUser("user-1", { cards });
  }

  it("creates every card in one write", async () => {
    const result = await create([card("What is ATP?"), card("Why ATP?")]);

    expect(result).toMatchObject({
      success: true,
      flashcards: [{ front: "What is ATP?" }, { front: "Why ATP?" }],
    });
    expect(table.cards.map((c) => c.front)).toEqual([
      "What is ATP?",
      "Why ATP?",
    ]);
  });

  it("creates a new folder path once for every card that names it", async () => {
    const path = { newFolderPath: "Biology::Cells" };

    const result = await create([
      card("What is ATP?", path),
      card("Why ATP?", path),
    ]);

    expect(result).toMatchObject({ success: true });
    expect(createdFolders).toEqual(["Biology::Cells"]);
    expect(table.cards.map((c) => c.folderId)).toEqual([
      "Biology::Cells",
      "Biology::Cells",
    ]);
  });

  it("saves nothing and names every card that cannot be created", async () => {
    table.cards = [storedCard({ id: "taken", front: "Taken" })];

    const result = await create([card("New"), card("Taken")]);

    expect(result).toMatchObject({
      errorCode: "flashcards.duplicateFront",
      failedDrafts: [
        { index: 1, error: { errorCode: "flashcards.duplicateFront" } },
      ],
    });
    expect(table.cards.map((c) => c.id)).toEqual(["taken"]);
  });

  it("saves nothing when the cards would overfill a folder", async () => {
    table.cards = [storedCard({ id: "a" }), storedCard({ id: "b" })];

    const result = await create([card("One"), card("Two")]);

    expect(result).toMatchObject({ errorCode: "limits.flashcardLimit" });
    expect(table.cards.map((c) => c.id)).toEqual(["a", "b"]);
  });

  it("saves nothing into another user's folder", async () => {
    const result = await create([
      card("One"),
      card("Two", { folderId: "theirs-1" }),
    ]);

    expect(result).toMatchObject({ errorCode: "folders.notFound" });
    expect(table.cards).toEqual([]);
  });
});
