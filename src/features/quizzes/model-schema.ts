import { z } from "zod";
import {
  type QuizDifficulty,
  type QuizFormat,
  type QuizQuestion,
  quizQuestionsSchema,
} from "@/features/quizzes/contract";
import { LIMITS } from "@/lib/config/limits";
import { dollarMath } from "@/lib/math/dollar-math";

type QuestionTypes = [QuizQuestion["type"], ...QuizQuestion["type"][]];

export function questionTypes(format: QuizFormat): QuestionTypes {
  return format === "auto" ? ["multiple_choice", "short_answer"] : [format];
}

// Types only: content rules are checked after the call, so a rejected quiz
// goes back to the model with readable reasons instead of failing parse.
// One flat question shape: a discriminated union becomes `anyOf`, which some
// providers handle poorly in tool schemas. Fields of the other type are left
// out and checked after the call. A fixed format narrows `type` to that one
// value, so the schema itself steers the model and rejects a stray type.
const modelQuestionSchema = (types: QuestionTypes) =>
  z.object({
    concept: z.string().describe("Which of the concepts this question tests."),
    level: z
      .enum(["recall", "understand", "apply", "analyze"])
      .describe(
        "What the question asks the student to do: recall a definition or fact; understand, by explaining why or how or comparing ideas; apply a method to a new case or work out a result; or analyze, by reasoning about a situation, predicting an outcome, or finding an error.",
      ),
    source: z
      .string()
      .describe(
        "A short quote from the material, under 25 words, that the answer rests on; empty when the question uses standard knowledge the material assumes.",
      ),
    type: z
      .enum(types)
      .describe("Whether the student picks an option or writes the answer."),
    prompt: z.string().describe("The question stem."),
    options: z
      .array(
        z.object({
          text: z.string().describe("The option, without a letter prefix."),
          mistake: z
            .string()
            .optional()
            .describe(
              "Required on every wrong option (omit on the correct option): one sentence to a student who picked it, saying what reasoning leads here and why it fails.",
            ),
        }),
      )
      .optional()
      .describe(
        "multiple_choice only: two to five answer options (prefer 3 or 4 strong options). Exactly one is correct.",
      ),
    correctOption: z
      .number()
      .int()
      .optional()
      .describe(
        "multiple_choice only: zero-based index of the correct option.",
      ),
    modelAnswer: z
      .string()
      .optional()
      .describe(
        "short_answer only: a complete, concise answer, one to three sentences or a worked result.",
      ),
    keyPoints: z
      .array(z.string())
      .optional()
      .describe(
        "short_answer only: one to three distinct ideas a correct answer must state, each judged on its own.",
      ),
    explanation: z
      .string()
      .describe(
        "Why the answer is right, under about 80 words; for short_answer, add the most common mistake when it helps.",
      ),
  });

export const modelQuizSchema = (types: QuestionTypes) =>
  z.object({
    title: z
      .string()
      .describe(
        "A short title naming what the quiz covers, under 60 characters.",
      ),
    concepts: z
      .array(z.string())
      .describe(
        "Written before the questions: the ideas in the material most worth testing for an exam, most important first, a few words each.",
      ),
    questions: z.array(modelQuestionSchema(types)),
  });

export const modelRepairsSchema = (types: QuestionTypes) =>
  z.object({
    replacements: z
      .array(
        z.object({
          number: z
            .number()
            .int()
            .describe("The flagged question's 1-based number."),
          question: modelQuestionSchema(types),
        }),
      )
      .describe("One fixed or replacement question for each flagged number."),
  });

type ModelQuestion = z.infer<ReturnType<typeof modelQuestionSchema>>;
type ModelQuiz = z.infer<ReturnType<typeof modelQuizSchema>>;
type ModelRepairs = z.infer<ReturnType<typeof modelRepairsSchema>>;

export interface GeneratedQuiz {
  title: string;
  questions: QuizQuestion[];
}

// Flaws the item-writing rules forbid that code can catch: a repeated stem,
// and options that point at other options instead of answering.
const OPTION_REFERENCE =
  /\b(?:all|none|both|neither) of the (?:above|options)\b|\b(?:todas|nenhuma|ambas) (?:as|das) (?:anteriores|alternativas|acima)\b|\b(?:todas|ninguna) (?:las|de las) anteriores\b/i;

function normalizeStem(prompt: string): string {
  return prompt
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function itemFlaws(
  questions: readonly ModelQuestion[],
  existingStems: ReadonlySet<string> = new Set(),
  numbers?: readonly number[],
): string[] {
  const issues: string[] = [];
  const stems = new Set(existingStems);
  questions.forEach((question, index) => {
    const label = `Question ${numbers?.[index] ?? index + 1}`;
    const stem = normalizeStem(question.prompt);
    if (stems.has(stem)) {
      issues.push(`${label} repeats an earlier question.`);
    }
    stems.add(stem);
    if (
      question.options?.some((option) => OPTION_REFERENCE.test(option.text))
    ) {
      issues.push(
        `${label}: replace "all/none of the above" style options with real answers.`,
      );
    }
  });
  return issues;
}

function cognitiveDiversityIssues(
  questions: readonly ModelQuestion[],
  difficulty: QuizDifficulty,
): string[] {
  const count = questions.length;
  if (count < 5) return [];
  const recallCount = questions.filter(
    (question) => question.level === "recall",
  ).length;
  if (recallCount === count) {
    return [
      "Every question is tagged `recall`. Rewrite most questions to test understanding, application to a new case, or analysis.",
    ];
  }
  if (difficulty === "challenging") {
    const higherOrder = questions.filter(
      (question) => question.level === "apply" || question.level === "analyze",
    ).length;
    const needed = Math.ceil(count / 2);
    if (higherOrder < needed) {
      return [
        `Challenging difficulty needs at least ${needed} of ${count} questions at \`apply\` or \`analyze\` level with novel scenarios or problems; this quiz has ${higherOrder}.`,
      ];
    }
  }
  return [];
}

function toStoredQuestionInput(question: ModelQuestion) {
  return {
    id: crypto.randomUUID(),
    type: question.type,
    prompt: dollarMath(question.prompt),
    explanation: dollarMath(question.explanation),
    ...(question.type === "short_answer"
      ? {
          modelAnswer: question.modelAnswer && dollarMath(question.modelAnswer),
          keyPoints: question.keyPoints?.map(dollarMath),
        }
      : {
          options: question.options?.map((option) => dollarMath(option.text)),
          correctIndex: question.correctOption,
          // The key needs none; a missing mistake falls back to the explanation.
          optionFeedback: question.options?.map((option, index) =>
            index === question.correctOption
              ? ""
              : dollarMath(option.mistake ?? ""),
          ),
        }),
  };
}

/**
 * The model's quiz as stored questions, or every reason it cannot be stored.
 *
 * @example parseModelQuiz(input, { min: 10, max: 15, difficulty: "balanced" });
 */
export function parseModelQuiz(
  input: ModelQuiz,
  shape: { min: number; max: number; difficulty?: QuizDifficulty },
):
  | { success: true; quiz: GeneratedQuiz }
  | { success: false; issues: string[] } {
  const issues: string[] = [];
  const count = input.questions.length;
  if (count < shape.min || count > shape.max) {
    issues.push(
      `Write ${shape.min} to ${shape.max} questions; this quiz has ${count}.`,
    );
  }

  issues.push(...itemFlaws(input.questions));
  issues.push(
    ...cognitiveDiversityIssues(
      input.questions,
      shape.difficulty ?? "balanced",
    ),
  );

  const parsed = quizQuestionsSchema.safeParse(
    input.questions.map(toStoredQuestionInput),
  );
  if (!parsed.success) {
    issues.push(z.prettifyError(parsed.error));
  }
  if (!parsed.success || issues.length > 0) {
    return { success: false, issues };
  }

  const title = input.title.trim().slice(0, LIMITS.quizTitleMax) || "Quiz";
  return { success: true, quiz: { title, questions: parsed.data } };
}

/**
 * Validates targeted repair replacements against both the question schema and
 * kept stems so repaired items never duplicate sound questions.
 *
 * @example parseModelRepairs(input, expectedNumbers, keptStems);
 */
export function parseModelRepairs(
  input: ModelRepairs,
  expectedNumbers: ReadonlySet<number>,
  keptStems: readonly string[],
):
  | { success: true; replacements: Map<number, QuizQuestion> }
  | { success: false; issues: string[] } {
  const issues: string[] = [];
  const seen = new Set<number>();
  const validEntries: Array<{ number: number; question: ModelQuestion }> = [];

  for (const entry of input.replacements) {
    if (!expectedNumbers.has(entry.number)) {
      issues.push(
        `Question ${entry.number} was not flagged; return only flagged numbers.`,
      );
      continue;
    }
    if (seen.has(entry.number)) {
      issues.push(`Question ${entry.number} appears more than once.`);
      continue;
    }
    seen.add(entry.number);
    validEntries.push(entry);
  }

  for (const number of expectedNumbers) {
    if (!seen.has(number)) {
      issues.push(`Missing replacement for flagged Question ${number}.`);
    }
  }

  const existing = new Set(keptStems.map(normalizeStem));
  issues.push(
    ...itemFlaws(
      validEntries.map((entry) => entry.question),
      existing,
      validEntries.map((entry) => entry.number),
    ),
  );

  const parsed = quizQuestionsSchema.safeParse(
    validEntries.map((entry) => toStoredQuestionInput(entry.question)),
  );
  if (!parsed.success) {
    issues.push(z.prettifyError(parsed.error));
  }
  if (!parsed.success || issues.length > 0) {
    return { success: false, issues };
  }

  const replacements = new Map<number, QuizQuestion>();
  validEntries.forEach((entry, index) => {
    const question = parsed.data[index];
    if (question) replacements.set(entry.number - 1, question);
  });
  return { success: true, replacements };
}
