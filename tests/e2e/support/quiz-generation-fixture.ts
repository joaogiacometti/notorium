import type { Page, Route } from "@playwright/test";
import {
  type GenerateQuizRequest,
  generateQuizRequestSchema,
} from "@/features/quizzes/validation";

/**
 * Model-free quiz generation: records each browser request to
 * `/api/quizzes/generate` and answers that it saved `quiz`, a quiz the test
 * seeded, without reaching the server.
 *
 * @example const generation = new QuizGenerationFixture({ quizId, folderId }); await generation.install(page);
 */
export class QuizGenerationFixture {
  readonly requests: GenerateQuizRequest[] = [];

  constructor(private readonly quiz: { quizId: string; folderId: string }) {}

  async install(page: Page): Promise<void> {
    await page.route("**/api/quizzes/generate", (route) => this.respond(route));
  }

  private async respond(route: Route): Promise<void> {
    this.requests.push(
      generateQuizRequestSchema.parse(route.request().postDataJSON()),
    );
    await route.fulfill({ json: { success: true, ...this.quiz } });
  }
}
