import { randomUUID } from "node:crypto";
import { asc, eq } from "drizzle-orm";
import { getDb } from "@/db/index";
import { quiz } from "@/db/schema";
import {
  type QuizQuestion,
  quizQuestionsSchema,
} from "@/features/quizzes/contract";

interface SeedQuestion {
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

/**
 * Saves a quiz as a finished generation would, with the questions in order.
 *
 * @example const saved = await createQuiz(userId, folderId, "Cells", [{ prompt, options, correctIndex: 0, explanation }]);
 */
export async function createQuiz(
  userId: string,
  folderId: string,
  title: string,
  questions: readonly SeedQuestion[],
) {
  const stored: QuizQuestion[] = quizQuestionsSchema.parse(
    questions.map((question) => ({
      id: randomUUID(),
      type: "multiple_choice",
      ...question,
    })),
  );
  const [created] = await getDb()
    .insert(quiz)
    .values({ userId, folderId, title, questions: stored })
    .returning({ id: quiz.id });
  return { id: created.id, questions: stored };
}

/** A user's stored quizzes, read directly rather than through the code under test. */
export async function listQuizzes(userId: string) {
  return getDb()
    .select()
    .from(quiz)
    .where(eq(quiz.userId, userId))
    .orderBy(asc(quiz.id));
}
