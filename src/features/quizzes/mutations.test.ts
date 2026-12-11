import { beforeEach, describe, expect, it, vi } from "vitest";
import type { QuizQuestion } from "@/features/quizzes/contract";

interface StoredQuiz {
  id: string;
  userId: string;
  folderId: string;
  title: string;
  questions: QuizQuestion[];
}

type Condition = Array<{ column: keyof StoredQuiz; value: string }>;

/**
 * An in-memory quiz table behind the query-builder calls the quiz mutations
 * make. `and(eq(...), eq(...))` is mocked into the list of column matches it
 * reads; transactions roll back on a throw, as Postgres does.
 */
class FakeQuizTable {
  rows: StoredQuiz[] = [];

  async transaction<T>(run: (tx: this) => Promise<T>): Promise<T> {
    const snapshot = structuredClone(this.rows);
    try {
      return await run(this);
    } catch (error) {
      this.rows = snapshot;
      throw error;
    }
  }

  private matching(condition: Condition) {
    return this.rows.filter((row) =>
      condition.every(({ column, value }) => row[column] === value),
    );
  }

  select() {
    return {
      from: () => ({
        where: (condition: Condition) => ({
          for: async () =>
            this.matching(condition).map((row) => ({
              questions: structuredClone(row.questions),
              folderId: row.folderId,
            })),
        }),
      }),
    };
  }

  update() {
    return {
      set: (values: Partial<StoredQuiz>) => ({
        where: (condition: Condition) => {
          const rows = this.matching(condition);
          for (const row of rows) Object.assign(row, values);
          const folders = rows.map((row) => ({ folderId: row.folderId }));
          return Object.assign(Promise.resolve(), {
            returning: async () => folders,
          });
        },
      }),
    };
  }

  delete() {
    return {
      where: (condition: Condition) => {
        const rows = this.matching(condition);
        this.rows = this.rows.filter((row) => !rows.includes(row));
        return {
          returning: async () =>
            rows.map((row) => ({ folderId: row.folderId })),
        };
      },
    };
  }
}

const db = vi.hoisted(() => ({ table: null as FakeQuizTable | null }));

vi.mock("@/db/index", () => ({ getDb: () => db.table }));

vi.mock("drizzle-orm", () => ({
  and: (...conditions: unknown[]) => conditions,
  eq: (column: string, value: string) => ({ column, value }),
}));

// Folder capacity and moves are covered by the shared document helpers' tests.
vi.mock("@/features/documents/move-target", () => ({}));
vi.mock("@/features/documents/queries", () => ({}));

vi.mock("@/db/schema", () => ({
  quiz: {
    id: "id",
    userId: "userId",
    folderId: "folderId",
    title: "title",
    questions: "questions",
  },
}));

function question(id: string): QuizQuestion {
  return {
    id,
    type: "multiple_choice",
    prompt: `Question ${id}`,
    options: ["Right", "Wrong"],
    correctIndex: 0,
    explanation: "Because.",
  };
}

function storedQuiz(overrides: Partial<StoredQuiz> = {}): StoredQuiz {
  return {
    id: "quiz-1",
    userId: "user-1",
    folderId: "folder-1",
    title: "Cell biology",
    questions: [question("q1"), question("q2")],
    ...overrides,
  };
}

function questionIds(quizId = "quiz-1") {
  return db.table?.rows
    .find((row) => row.id === quizId)
    ?.questions.map((item) => item.id);
}

describe("quiz mutations", () => {
  beforeEach(() => {
    db.table = new FakeQuizTable();
    db.table.rows = [
      storedQuiz(),
      storedQuiz({ id: "quiz-other", userId: "user-2", folderId: "folder-2" }),
    ];
  });

  describe("removeQuizQuestionForUser", () => {
    it("removes only the named question", async () => {
      const { removeQuizQuestionForUser } = await import(
        "@/features/quizzes/mutations"
      );

      const result = await removeQuizQuestionForUser("user-1", {
        id: "quiz-1",
        questionId: "q1",
      });

      expect(result).toEqual({ success: true, folderId: "folder-1" });
      expect(questionIds()).toEqual(["q2"]);
    });

    it("reports a quiz the user does not own as not found", async () => {
      const { removeQuizQuestionForUser } = await import(
        "@/features/quizzes/mutations"
      );

      const result = await removeQuizQuestionForUser("user-1", {
        id: "quiz-other",
        questionId: "q1",
      });

      expect(result).toMatchObject({
        success: false,
        errorCode: "quizzes.notFound",
      });
      expect(questionIds("quiz-other")).toEqual(["q1", "q2"]);
    });

    it("reports a question that is already gone", async () => {
      const { removeQuizQuestionForUser } = await import(
        "@/features/quizzes/mutations"
      );

      const result = await removeQuizQuestionForUser("user-1", {
        id: "quiz-1",
        questionId: "q-missing",
      });

      expect(result).toMatchObject({
        success: false,
        errorCode: "quizzes.questionNotFound",
      });
      expect(questionIds()).toEqual(["q1", "q2"]);
    });

    it("keeps the last question", async () => {
      db.table?.rows.splice(0, 1, storedQuiz({ questions: [question("q1")] }));
      const { removeQuizQuestionForUser } = await import(
        "@/features/quizzes/mutations"
      );

      const result = await removeQuizQuestionForUser("user-1", {
        id: "quiz-1",
        questionId: "q1",
      });

      expect(result).toMatchObject({
        success: false,
        errorCode: "quizzes.lastQuestion",
      });
      expect(questionIds()).toEqual(["q1"]);
    });
  });

  describe("renameQuizForUser", () => {
    it("renames an owned quiz", async () => {
      const { renameQuizForUser } = await import(
        "@/features/quizzes/mutations"
      );

      const result = await renameQuizForUser("user-1", {
        id: "quiz-1",
        title: "Organelles",
      });

      expect(result).toEqual({ success: true, folderId: "folder-1" });
      expect(db.table?.rows[0]?.title).toBe("Organelles");
    });

    it("reports a quiz the user does not own as not found", async () => {
      const { renameQuizForUser } = await import(
        "@/features/quizzes/mutations"
      );

      const result = await renameQuizForUser("user-1", {
        id: "quiz-other",
        title: "Organelles",
      });

      expect(result).toMatchObject({
        success: false,
        errorCode: "quizzes.notFound",
      });
      expect(db.table?.rows[1]?.title).toBe("Cell biology");
    });
  });

  describe("deleteQuizForUser", () => {
    it("deletes an owned quiz", async () => {
      const { deleteQuizForUser } = await import(
        "@/features/quizzes/mutations"
      );

      const result = await deleteQuizForUser("user-1", { id: "quiz-1" });

      expect(result).toEqual({ success: true, folderId: "folder-1" });
      expect(db.table?.rows.map((row) => row.id)).toEqual(["quiz-other"]);
    });

    it("reports a quiz the user does not own as not found", async () => {
      const { deleteQuizForUser } = await import(
        "@/features/quizzes/mutations"
      );

      const result = await deleteQuizForUser("user-1", { id: "quiz-other" });

      expect(result).toMatchObject({
        success: false,
        errorCode: "quizzes.notFound",
      });
      expect(db.table?.rows.map((row) => row.id)).toEqual([
        "quiz-1",
        "quiz-other",
      ]);
    });
  });
});
