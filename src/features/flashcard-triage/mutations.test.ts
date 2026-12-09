import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CreateFlashcardForm } from "@/features/flashcards/validation";

interface StoredCard {
  id: string;
  folderId: string;
  front: string;
  archived: boolean;
  stability: string | null;
  reviewCount: number;
  state: string;
}

/** Which rows a query names: the conditions the mutations combine. */
interface Condition {
  id?: string[];
  folderId?: string[];
  active?: boolean;
}

class UniqueViolation extends Error {}

/**
 * A tiny in-memory flashcard table behind the query-builder calls these
 * mutations make. Transactions roll back on a throw, as Postgres does, and
 * fronts are unique per user, as the real constraint makes them.
 */
class FakeFlashcardTable {
  cards: StoredCard[] = [];
  private nextId = 1;

  async transaction<T>(run: (tx: this) => Promise<T>): Promise<T> {
    const snapshot = structuredClone(this.cards);
    try {
      return await run(this);
    } catch (error) {
      this.cards = snapshot;
      throw error;
    }
  }

  private matching(condition: Condition) {
    return this.cards.filter(
      (card) =>
        (!condition.id || condition.id.includes(card.id)) &&
        (!condition.folderId || condition.folderId.includes(card.folderId)) &&
        (!condition.active || !card.archived),
    );
  }

  private assertUniqueFront(front: string | undefined, id?: string) {
    if (front && this.cards.some((c) => c.front === front && c.id !== id)) {
      throw new UniqueViolation();
    }
  }

  select() {
    return {
      from: () => ({
        where: (condition: Condition) => ({
          for: async () => this.matching(condition),
          groupBy: async () => {
            const totals = new Map<string, number>();
            for (const card of this.matching(condition)) {
              totals.set(card.folderId, (totals.get(card.folderId) ?? 0) + 1);
            }
            return [...totals.values()].map((total) => ({ total }));
          },
        }),
      }),
    };
  }

  update() {
    return {
      set: (values: Partial<StoredCard> & { archivedAt?: Date }) => ({
        where: (condition: Condition) => {
          const rows = this.matching(condition);
          for (const row of rows) this.assertUniqueFront(values.front, row.id);
          for (const row of rows) {
            const { archivedAt, ...rest } = values;
            Object.assign(row, rest);
            if (archivedAt) row.archived = true;
          }
          return Object.assign(Promise.resolve(), {
            returning: async () => rows,
          });
        },
      }),
    };
  }

  insert() {
    return {
      values: (values: Partial<StoredCard>) => ({
        returning: async () => {
          this.assertUniqueFront(values.front);
          const card = stored({ id: `new-${this.nextId++}`, ...values });
          this.cards.push(card);
          return [card];
        },
      }),
    };
  }

  delete() {
    return {
      where: async (condition: Condition) => {
        const gone = new Set(this.matching(condition).map((card) => card.id));
        this.cards = this.cards.filter((card) => !gone.has(card.id));
      },
    };
  }
}

const table = new FakeFlashcardTable();

vi.mock("@/db/index", () => ({ getDb: () => table }));
vi.mock("@/db/schema", () => ({
  flashcard: new Proxy({}, { get: (_target, key) => String(key) }),
}));
vi.mock("@/features/flashcards/active-filter", () => ({
  activeFlashcardFilter: () => ({ active: true }),
}));
vi.mock("@/lib/config/limits", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/config/limits")>();
  return { LIMITS: { ...actual.LIMITS, maxFlashcardsPerFolder: 3 } };
});
// Cards go into the folder they name; a unique violation is a duplicate front.
vi.mock("@/features/flashcards/folder-target", () => ({
  resolveFlashcardFolderTarget: async (
    _userId: string,
    card: CreateFlashcardForm,
  ) => ({
    folderId: card.folderId,
  }),
  writeFlashcardIntoFolder: async (
    db: FakeFlashcardTable,
    _userId: string,
    target: { folderId: string },
    write: (db: FakeFlashcardTable, folderId: string) => Promise<unknown>,
  ) => {
    try {
      return { value: await write(db, target.folderId) };
    } catch (error) {
      if (error instanceof UniqueViolation) {
        return { success: false, errorCode: "flashcards.duplicateFront" };
      }
      throw error;
    }
  },
}));
vi.mock("@/features/flashcards/mutations", () => ({
  flashcardContentColumns: (card: { front: string }) => ({ front: card.front }),
  newFlashcardColumns: (
    _userId: string,
    folderId: string,
    card: { front: string },
  ) => ({ folderId, front: card.front, stability: null, reviewCount: 0 }),
}));
vi.mock("drizzle-orm", () => ({
  and: (...conditions: Array<Condition | undefined>) =>
    Object.assign({}, ...conditions),
  eq: (column: string, value: string) =>
    column === "userId" ? {} : { [column]: [value] },
  inArray: (column: string, values: string[]) => ({ [column]: values }),
  count: () => "count",
  sql: () => "unchanged",
}));

function stored(overrides: Partial<StoredCard> & { id: string }): StoredCard {
  return {
    folderId: "folder-1",
    front: `Front ${overrides.id}`,
    archived: false,
    stability: null,
    reviewCount: 0,
    state: "new",
    ...overrides,
  };
}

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
  });

  it("gives the kept card the merged content and the group's strongest memory, and deletes the rest", async () => {
    table.cards = [
      stored({ id: "clear", front: "Explain TCP." }),
      stored({ id: "old", stability: "42.5", reviewCount: 9, state: "review" }),
    ];
    const { mergeFlashcardsForUser } = await mutations();

    const result = await mergeFlashcardsForUser("user-1", {
      keepId: "clear",
      duplicateIds: ["old"],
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
