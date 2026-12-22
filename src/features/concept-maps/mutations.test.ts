import { beforeEach, describe, expect, it, vi } from "vitest";

interface StoredMap {
  id: string;
  userId: string;
  folderId: string;
  title: string;
  content: unknown;
  contentText: string;
}

type Condition = Array<{ column: keyof StoredMap; value: string }>;

/** An in-memory table behind the query-builder calls the mutations make. */
class FakeConceptMapTable {
  rows: StoredMap[] = [];

  private matching(condition: Condition) {
    return this.rows.filter((row) =>
      condition.every(({ column, value }) => row[column] === value),
    );
  }

  insert() {
    return {
      values: async (row: Omit<StoredMap, "contentText">) => {
        this.rows.push({ contentText: "", ...row });
      },
    };
  }

  update() {
    return {
      set: (values: Partial<StoredMap>) => ({
        where: (condition: Condition) => ({
          returning: async () =>
            this.matching(condition).map((row) => Object.assign(row, values)),
        }),
      }),
    };
  }

  delete() {
    return {
      where: (condition: Condition) => ({
        returning: async () => {
          const removed = this.matching(condition);
          this.rows = this.rows.filter((row) => !removed.includes(row));
          return removed;
        },
      }),
    };
  }
}

const db = vi.hoisted(() => ({
  table: null as FakeConceptMapTable | null,
  ownedFolder: { userId: "user-1", folderId: "folder-1" },
}));

vi.mock("@/db/index", () => ({ getDb: () => db.table }));
vi.mock("drizzle-orm", () => ({
  and: (...conditions: unknown[]) => conditions,
  eq: (column: string, value: string) => ({ column, value }),
}));
vi.mock("@/db/schema", () => ({
  conceptMap: { id: "id", userId: "userId", folderId: "folderId" },
}));
vi.mock("@/features/documents/queries", () => ({}));
vi.mock("@/features/documents/move-target", () => ({
  checkDocumentFolderCapacity: async (userId: string, folderId: string) =>
    userId === db.ownedFolder.userId && folderId === db.ownedFolder.folderId
      ? null
      : { success: false, errorCode: "folders.notFound" },
}));

import {
  createConceptMapForUser,
  deleteConceptMapForUser,
  renameConceptMapForUser,
  saveConceptMapForUser,
} from "@/features/concept-maps/mutations";

const content = {
  concepts: [
    { id: "a", text: "Rain", x: 0, y: 0 },
    { id: "b", text: "Floods", x: 0, y: 130 },
  ],
  links: [{ id: "1", from: "a", to: "b", label: "causes" }],
};

describe("concept map mutations", () => {
  let table: FakeConceptMapTable;

  beforeEach(() => {
    table = new FakeConceptMapTable();
    db.table = table;
  });

  async function createMap() {
    const result = await createConceptMapForUser("user-1", {
      folderId: "folder-1",
      title: "Weather",
    });
    if (!result.success) throw new Error("Expected the map to be created");
    return result.conceptMapId;
  }

  it("creates an empty map only in the user's own folder", async () => {
    const id = await createMap();
    expect(table.rows).toMatchObject([
      { id, title: "Weather", content: { concepts: [], links: [] } },
    ]);

    await expect(
      createConceptMapForUser("user-2", { folderId: "folder-1", title: "X" }),
    ).resolves.toMatchObject({ errorCode: "folders.notFound" });
    expect(table.rows).toHaveLength(1);
  });

  it("saves the drawing together with the text search reads", async () => {
    const id = await createMap();
    await expect(
      saveConceptMapForUser("user-1", { id, content }),
    ).resolves.toEqual({ success: true, folderId: "folder-1" });
    expect(table.rows[0]).toMatchObject({
      content,
      contentText: "Rain — causes → Floods",
    });
  });

  it("refuses to change another user's map", async () => {
    const id = await createMap();
    const before = structuredClone(table.rows);
    for (const attempt of [
      saveConceptMapForUser("user-2", { id, content }),
      renameConceptMapForUser("user-2", { id, title: "Mine" }),
      deleteConceptMapForUser("user-2", { id }),
    ]) {
      await expect(attempt).resolves.toMatchObject({
        errorCode: "conceptMaps.notFound",
      });
    }
    expect(table.rows).toEqual(before);
  });

  it("renames and deletes the user's map", async () => {
    const id = await createMap();
    await renameConceptMapForUser("user-1", { id, title: "Climate" });
    // A drawing saved after a rename must not bring the old title back.
    await saveConceptMapForUser("user-1", {
      id,
      content: { concepts: [], links: [] },
    });
    expect(table.rows[0].title).toBe("Climate");
    await deleteConceptMapForUser("user-1", { id });
    expect(table.rows).toEqual([]);
  });
});
