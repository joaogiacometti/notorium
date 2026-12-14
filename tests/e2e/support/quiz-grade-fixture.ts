import type { Page, Route } from "@playwright/test";
import type { UIMessageChunk } from "ai";
import {
  QUIZ_GRADE_TOOL_NAME,
  type QuizGrade,
  type QuizGradeRequest,
  quizGradeRequestSchema,
} from "@/features/quizzes/grading-contract";
import { fulfillUIMessageStream } from "./ui-message-stream";

/**
 * Model-free grading of written quiz answers: records each grading request
 * to `/api/assistant/chat` and answers it with the next queued grade, as the
 * grading tool's output. Other assistant requests pass through.
 *
 * @example const grader = new QuizGradeFixture([{ verdict: "partial", feedback: "Almost." }]); await grader.install(page);
 */
export class QuizGradeFixture {
  readonly requests: QuizGradeRequest[] = [];

  constructor(private readonly grades: QuizGrade[]) {}

  async install(page: Page): Promise<void> {
    await page.route("**/api/assistant/chat", (route) => this.respond(route));
  }

  private async respond(route: Route): Promise<void> {
    const body = route.request().postDataJSON();
    if (body?.intent !== "grade-quiz-answer") {
      await route.fallback();
      return;
    }
    this.requests.push(quizGradeRequestSchema.parse(body));
    const grade = this.grades.shift();
    if (!grade) throw new Error("No grade queued for this request");
    const toolCallId = `grade-${this.requests.length}`;
    const chunks: UIMessageChunk[] = [
      { type: "start" },
      {
        type: "tool-input-available",
        toolName: QUIZ_GRADE_TOOL_NAME,
        toolCallId,
        input: {},
      },
      { type: "tool-output-available", toolCallId, output: grade },
      { type: "finish" },
    ];
    await fulfillUIMessageStream(route, chunks);
  }
}
