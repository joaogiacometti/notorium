// An in-memory stand-in for the flashcard table, for mutation tests that mock
// "@/db/index" and the drizzle-orm helpers into the conditions it reads. Its
// cards ask one question each, so a row also holds that question's schedule.

export interface StoredCard {
  id: string;
  folderId: string;
  front: string;
  archived: boolean;
  stability: string | null;
  reviewCount: number;
  state: string;
}

export interface StoredReviewLog {
  id: string;
  flashcardId: string;
}

/** Which rows a query names: the conditions the mutations combine. */
export interface Condition {
  id?: string[];
  flashcardId?: string[];
  folderId?: string[];
  active?: boolean;
}

export class UniqueViolation extends Error {}

/** Stands in for the review log's schema, telling its updates from the cards'. */
export const fakeReviewLogTable = {
  flashcardId: "flashcardId",
  userId: "userId",
  updatedAt: "updatedAt",
};

/**
 * A tiny in-memory flashcard table behind the query-builder calls these
 * mutations make. Transactions roll back on a throw, as Postgres does, and
 * fronts are unique per user, as the real constraint makes them.
 */
export class FakeFlashcardTable {
  cards: StoredCard[] = [];
  reviewLogs: StoredReviewLog[] = [];
  private nextId = 1;

  async transaction<T>(run: (tx: this) => Promise<T>): Promise<T> {
    const cardsSnapshot = structuredClone(this.cards);
    const logsSnapshot = structuredClone(this.reviewLogs);
    try {
      return await run(this);
    } catch (error) {
      this.cards = cardsSnapshot;
      this.reviewLogs = logsSnapshot;
      throw error;
    }
  }

  private matching(condition: Condition) {
    return this.cards.filter(
      (card) =>
        (!condition.id || condition.id.includes(card.id)) &&
        (!condition.flashcardId || condition.flashcardId.includes(card.id)) &&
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
    const where = (condition: Condition) => ({
      for: async () => this.matching(condition),
      groupBy: async () => {
        const totals = new Map<string, number>();
        for (const card of this.matching(condition)) {
          totals.set(card.folderId, (totals.get(card.folderId) ?? 0) + 1);
        }
        return [...totals.values()].map((total) => ({ total }));
      },
    });
    return { from: () => ({ where, innerJoin: () => ({ where }) }) };
  }

  update(table?: unknown) {
    return table === fakeReviewLogTable
      ? this.updateReviewLogs()
      : this.updateCards();
  }

  // Runs `case when flashcard_id = a then b else c end`.
  private updateReviewLogs() {
    return {
      set: (values: { flashcardId: { values: string[] } }) => ({
        where: async (condition: Condition) => {
          const [, from, to, otherwise] = values.flashcardId.values;
          for (const log of this.reviewLogs) {
            if (!condition.flashcardId?.includes(log.flashcardId)) continue;
            log.flashcardId = log.flashcardId === from ? to : otherwise;
          }
        },
      }),
    };
  }

  updateCards() {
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
          const card = storedCard({ id: `new-${this.nextId++}`, ...values });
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

/** A stored card with defaults for the columns a test does not name. */
export function storedCard(
  overrides: Partial<StoredCard> & { id: string },
): StoredCard {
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

/** Folder paths the fake folder-target module created, oldest first. */
export const createdFolderPaths: string[] = [];

class FakeWriteFailure extends Error {
  constructor(readonly result: { success: false; errorCode: string }) {
    super(result.errorCode);
  }
}

type FakeTarget = { folderId: string } | { missingSegments: string[] };

/**
 * Stands in for "@/features/flashcards/folder-target": a picked folder is used
 * as is; a new path is planned, then created by the write that names it; a
 * unique violation is a duplicate front.
 *
 * @example
 * vi.mock("@/features/flashcards/folder-target", async () => (await import("@/test/fake-flashcard-table")).fakeFolderTarget);
 */
export const fakeFolderTarget = {
  FlashcardWriteFailure: FakeWriteFailure,
  writeFailureResult: (error: unknown) => {
    if (error instanceof FakeWriteFailure) return error.result;
    throw error;
  },
  resolveFlashcardFolderTarget: async (
    _userId: string,
    card: { folderId: string; newFolderPath?: string },
  ): Promise<FakeTarget> =>
    card.folderId
      ? { folderId: card.folderId }
      : { missingSegments: card.newFolderPath?.split("::") ?? [] },
  writeFlashcardIntoFolder: async (
    db: FakeFlashcardTable,
    _userId: string,
    target: FakeTarget,
    write: (db: FakeFlashcardTable, folderId: string) => Promise<unknown>,
  ) => {
    let folderId: string;
    if ("folderId" in target) folderId = target.folderId;
    else {
      folderId = target.missingSegments.join("::");
      createdFolderPaths.push(folderId);
    }
    try {
      return { value: await write(db, folderId) };
    } catch (error) {
      if (error instanceof UniqueViolation) {
        return { success: false, errorCode: "flashcards.duplicateFront" };
      }
      throw error;
    }
  },
};

/**
 * Stands in for "@/features/flashcards/mutations": the writes a batch makes,
 * storing plain-text faces.
 *
 * @example
 * vi.mock("@/features/flashcards/mutations", async () => (await import("@/test/fake-flashcard-table")).fakeFlashcardWrites);
 */
export const fakeFlashcardWrites = {
  insertFlashcard: async (
    writer: FakeFlashcardTable,
    _userId: string,
    folderId: string,
    { front }: Pick<StoredCard, "front">,
  ) => {
    const [card] = await writer
      .insert()
      .values({ folderId, front })
      .returning();
    return card;
  },
  updateFlashcardContent: async (
    writer: FakeFlashcardTable,
    _userId: string,
    id: string,
    folderId: string,
    { front }: Pick<StoredCard, "front">,
  ) => {
    const [card] = await writer
      .updateCards()
      .set({ folderId, front })
      .where({ id: [id] })
      .returning();
    return card;
  },
};

/**
 * Stands in for "drizzle-orm": conditions become the plain objects
 * {@link FakeFlashcardTable} filters by, ignoring the user scope.
 *
 * @example
 * vi.mock("drizzle-orm", async () => (await import("@/test/fake-flashcard-table")).fakeDrizzle);
 */
export const fakeDrizzle = {
  and: (...conditions: Array<Condition | undefined>) =>
    Object.assign({}, ...conditions),
  eq: (column: string, value: string) =>
    column === "userId" ? {} : { [column]: [value] },
  inArray: (column: string, values: string[]) => ({ [column]: values }),
  count: () => "count",
  sql: (_strings: TemplateStringsArray, ...values: unknown[]) => ({ values }),
};

/**
 * Stands in for "@/features/folders/queries": folders whose id starts with
 * "theirs" belong to another user.
 *
 * @example
 * vi.mock("@/features/folders/queries", async () => (await import("@/test/fake-flashcard-table")).fakeFolderQueries);
 */
export const fakeFolderQueries = {
  getFolderRecordForUser: async (_userId: string, folderId: string) =>
    folderId.startsWith("theirs") ? null : { id: folderId, name: folderId },
};
