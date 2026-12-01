import { describe, expect, it, vi } from "vitest";
import type { getDb } from "@/db/index";
import {
  resolveFlashcardFolderTarget,
  writeFlashcardIntoFolder,
} from "@/features/flashcards/folder-target";

const folderPathRows = vi.fn();

vi.mock("@/features/folders/queries", () => ({
  getFolderPathRowsForUser: (...args: unknown[]) => folderPathRows(...args),
  countTotalFoldersForUser: async () => 1,
  getFolderTreeRecordForUser: async () => ({ id: "cs" }),
  getFolderDepthForUser: async () => 1,
  countChildFoldersForUser: async () => 0,
}));

class UniqueViolation extends Error {
  readonly code = "23505";
}

interface FolderRow {
  id: string;
  name: string;
  parentFolderId: string | null;
  userId: string;
}

/** In-memory folders whose transaction keeps writes only when it resolves. */
class FakeFolderDb {
  committed: FolderRow[] = [];
  private nextId = 1;

  private writer(rows: FolderRow[]) {
    return {
      insert: () => ({
        values: (value: Omit<FolderRow, "id">) => ({
          returning: async () => {
            const row = { ...value, id: `new-${this.nextId++}` };
            rows.push(row);
            return [{ id: row.id }];
          },
        }),
      }),
    };
  }

  async transaction<T>(run: (writer: unknown) => Promise<T>): Promise<T> {
    const pending: FolderRow[] = [];
    const value = await run(this.writer(pending));
    this.committed.push(...pending);
    return value;
  }

  asDb(): ReturnType<typeof getDb> {
    return this as unknown as ReturnType<typeof getDb>;
  }
}

const newPath = { parentFolderId: "cs", missingSegments: ["OOP", "Basics"] };

describe("writeFlashcardIntoFolder", () => {
  it("creates the missing path and writes the card into its leaf", async () => {
    const db = new FakeFolderDb();

    const result = await writeFlashcardIntoFolder(
      db.asDb(),
      "user-1",
      newPath,
      async (_writer, folderId) => folderId,
    );

    expect(result).toEqual({ value: "new-2" });
    expect(db.committed).toMatchObject([
      { id: "new-1", name: "OOP", parentFolderId: "cs", userId: "user-1" },
      {
        id: "new-2",
        name: "Basics",
        parentFolderId: "new-1",
        userId: "user-1",
      },
    ]);
  });

  it("leaves no folder behind when the card write fails", async () => {
    const db = new FakeFolderDb();

    const result = await writeFlashcardIntoFolder(
      db.asDb(),
      "user-1",
      newPath,
      async () => {
        throw new UniqueViolation();
      },
    );

    expect(result).toMatchObject({ errorCode: "flashcards.duplicateFront" });
    expect(db.committed).toEqual([]);
  });

  it("writes straight into an existing folder without a transaction", async () => {
    const db = new FakeFolderDb();
    const transaction = vi.spyOn(db, "transaction");

    const result = await writeFlashcardIntoFolder(
      db.asDb(),
      "user-1",
      { folderId: "math" },
      async (_writer, folderId) => folderId,
    );

    expect(result).toEqual({ value: "math" });
    expect(transaction).not.toHaveBeenCalled();
  });

  it("leaves no folder behind when the card is gone", async () => {
    const db = new FakeFolderDb();

    const result = await writeFlashcardIntoFolder(
      db.asDb(),
      "user-1",
      newPath,
      async () => undefined,
    );

    expect(result).toMatchObject({ errorCode: "flashcards.notFound" });
    expect(db.committed).toEqual([]);
  });
});

describe("resolveFlashcardFolderTarget", () => {
  it("reuses existing folders whose names differ only in case", async () => {
    folderPathRows.mockResolvedValue([
      { id: "cs", path: "CS" },
      { id: "oop", path: "CS::OOP" },
    ]);

    expect(
      await resolveFlashcardFolderTarget("user-1", {
        folderId: "",
        newFolderPath: "cs::oop",
      }),
    ).toEqual({ folderId: "oop" });
    expect(
      await resolveFlashcardFolderTarget("user-1", {
        folderId: "",
        newFolderPath: "cs::Basics",
      }),
    ).toEqual({ parentFolderId: "cs", missingSegments: ["Basics"] });
  });

  it("uses a picked folder over a pending new path", async () => {
    expect(
      await resolveFlashcardFolderTarget("user-1", {
        folderId: "math",
        newFolderPath: "CS::OOP",
      }),
    ).toEqual({ folderId: "math" });
  });
});
