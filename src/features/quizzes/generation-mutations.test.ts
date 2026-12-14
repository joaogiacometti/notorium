import { beforeEach, describe, expect, it, vi } from "vitest";
import type { QuizFormat, QuizQuestion } from "@/features/quizzes/contract";
import { LIMITS } from "@/lib/config/limits";
import { FakeDailyRateLimiter } from "@/test/fake-daily-rate-limiter";
import { createFakeGeneratedToolCallsModel } from "@/test/fake-streaming-model";

const getAiModelMock = vi.fn();
const limiter = vi.hoisted(() => ({
  current: null as FakeDailyRateLimiter | null,
}));
const material = vi.hoisted(() => ({
  notes: [] as Array<{
    id: string;
    title: string;
    content: { type: "doc"; content: unknown[] };
    chars: number;
    blank: boolean;
  }>,
  pdfs: [] as Array<{ id: string; title: string }>,
  calls: [] as Array<{
    userId: string;
    folderId: string;
    noteIds: string[];
    pdfIds: string[];
  }>,
}));
const saved = vi.hoisted(() => ({
  quizzes: [] as Array<{
    userId: string;
    folderId: string;
    title: string;
    questions: QuizQuestion[];
  }>,
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/ai/provider", () => ({ getAiModel: getAiModelMock }));
vi.mock("@/lib/ai/config", () => ({
  resolveAiSettings: () => ({
    model: "test/model",
    apiKey: "test-key",
    reasoningEffort: "none",
  }),
}));
vi.mock("@/lib/rate-limit/user-rate-limit", () => ({
  consumeUserDailyRateLimit: (
    options: Parameters<FakeDailyRateLimiter["consume"]>[0],
  ) => limiter.current?.consume(options),
}));
vi.mock("@/features/quizzes/queries", () => ({
  getQuizMaterialForUser: async (
    userId: string,
    folderId: string,
    ids: { noteIds: string[]; pdfIds: string[] },
  ) => {
    material.calls.push({ userId, folderId, ...ids });
    return {
      notes: material.notes.filter((note) => ids.noteIds.includes(note.id)),
      pdfs: material.pdfs.filter((pdf) => ids.pdfIds.includes(pdf.id)),
    };
  },
}));
vi.mock("@/features/quizzes/mutations", () => ({
  createQuizForUser: async (
    userId: string,
    data: { folderId: string; title: string; questions: QuizQuestion[] },
  ) => {
    saved.quizzes.push({ userId, ...data });
    return { success: true, quizId: "quiz-1", folderId: data.folderId };
  },
}));

function paragraphNote(id: string, title: string, text: string) {
  return {
    id,
    title,
    content: {
      type: "doc" as const,
      content: [{ type: "paragraph", content: [{ type: "text", text }] }],
    },
    chars: [...text].length,
    blank: text.trim() === "",
  };
}

function modelQuestion(index: number) {
  return {
    concept: "Power rule",
    level: "apply",
    source: "d/dx x^n = n x^(n-1)",
    type: "multiple_choice",
    prompt: `What is the derivative of $x^${index + 2}$?`,
    options: [
      { text: `$${index + 2}x^${index + 1}$` },
      {
        text: `$x^${index + 1}$`,
        mistake: "Lowering the exponent without multiplying by it.",
      },
      { text: "$0$", mistake: "Treating the power as a constant." },
      { text: "$1$", mistake: "Differentiating as if it were $x$." },
    ],
    correctOption: 0,
    explanation: "Apply the power rule.",
  };
}

function modelQuiz(count: number) {
  return {
    title: "Derivatives",
    concepts: ["Power rule"],
    questions: Array.from({ length: count }, (_, index) =>
      modelQuestion(index),
    ),
  };
}

function review(
  reviews: Array<{
    question: number;
    chosenOption?: number;
    problems?: string[];
  }> = [],
) {
  return createFakeGeneratedToolCallsModel("submitReview", [
    {
      reviews: reviews.map((entry) => ({
        answer: "Worked out on its own.",
        problems: [],
        ...entry,
      })),
    },
  ]);
}

// The quiz call gets the generator; the review call after it, the reviewer.
function useModels(
  generator: ReturnType<typeof createFakeGeneratedToolCallsModel>,
  reviewer = review(),
) {
  getAiModelMock.mockReturnValueOnce(generator).mockReturnValue(reviewer);
}

async function generate(
  noteIds = ["note-1"],
  pdfs: Array<{ id: string; text: string }> = [],
  format: QuizFormat = "auto",
) {
  const { generateQuizForUser } = await import(
    "@/features/quizzes/generation-mutations"
  );
  return generateQuizForUser("user-1", {
    folderId: "folder-1",
    noteIds,
    pdfs,
    length: "short",
    format,
  });
}

describe("generateQuizForUser", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    limiter.current = new FakeDailyRateLimiter();
    material.notes = [
      paragraphNote("note-1", "Power rule", "d/dx x^n = n x^(n-1)"),
    ];
    material.pdfs = [{ id: "pdf-1", title: "Lecture 3" }];
    material.calls = [];
    saved.quizzes = [];
  });

  it("saves the model's quiz in the folder with the user's own notes as material", async () => {
    const model = createFakeGeneratedToolCallsModel("submitQuiz", [
      modelQuiz(5),
    ]);
    useModels(model);

    const result = await generate();

    expect(result).toEqual({
      success: true,
      quizId: "quiz-1",
      folderId: "folder-1",
    });
    expect(material.calls).toEqual([
      {
        userId: "user-1",
        folderId: "folder-1",
        noteIds: ["note-1"],
        pdfIds: [],
      },
    ]);
    expect(saved.quizzes).toHaveLength(1);
    expect(saved.quizzes[0]).toMatchObject({
      userId: "user-1",
      folderId: "folder-1",
      title: "Derivatives",
    });
    expect(saved.quizzes[0]?.questions).toHaveLength(5);
    expect(saved.quizzes[0]?.questions[0]).toMatchObject({
      type: "multiple_choice",
      correctIndex: 0,
      optionFeedback: [
        "",
        "Lowering the exponent without multiplying by it.",
        "Treating the power as a constant.",
        "Differentiating as if it were $x$.",
      ],
    });
    expect(JSON.stringify(model.doGenerateCalls[0]?.prompt)).toContain(
      "d/dx x^n",
    );
  });

  it("reads the PDF text the browser sends alongside notes", async () => {
    const model = createFakeGeneratedToolCallsModel("submitQuiz", [
      modelQuiz(5),
    ]);
    useModels(model);

    const result = await generate(
      ["note-1"],
      [{ id: "pdf-1", text: "The chain rule composes derivatives." }],
    );

    expect(result).toMatchObject({ success: true });
    const prompt = JSON.stringify(model.doGenerateCalls[0]?.prompt);
    expect(prompt).toContain("d/dx x^n");
    expect(prompt).toContain("The chain rule composes derivatives.");
    expect(prompt).toContain("Lecture 3");
  });

  it("generates from PDFs alone", async () => {
    useModels(createFakeGeneratedToolCallsModel("submitQuiz", [modelQuiz(5)]));

    const result = await generate([], [{ id: "pdf-1", text: "Some text." }]);

    expect(result).toMatchObject({ success: true });
  });

  it("refuses a PDF outside the folder's subtree or someone else's", async () => {
    const result = await generate(
      ["note-1"],
      [{ id: "pdf-elsewhere", text: "Some text." }],
    );

    expect(result).toMatchObject({ errorCode: "quizzes.materialChanged" });
    expect(getAiModelMock).not.toHaveBeenCalled();
    expect(limiter.current?.calls).toEqual([]);
  });

  it("refuses material with no text in its notes or PDFs", async () => {
    const result = await generate([], [{ id: "pdf-1", text: " \n " }]);

    expect(result).toMatchObject({ errorCode: "quizzes.materialEmpty" });
    expect(getAiModelMock).not.toHaveBeenCalled();
  });

  it("counts PDF text toward the material limit", async () => {
    const result = await generate(
      ["note-1"],
      [{ id: "pdf-1", text: "x".repeat(LIMITS.quizMaterialMaxChars) }],
    );

    expect(result).toMatchObject({ errorCode: "quizzes.materialTooLarge" });
    expect(limiter.current?.calls).toEqual([]);
  });

  it("refuses notes outside the folder's subtree or someone else's without calling the model", async () => {
    const result = await generate(["note-1", "note-elsewhere"]);

    expect(result).toMatchObject({ errorCode: "quizzes.materialChanged" });
    expect(getAiModelMock).not.toHaveBeenCalled();
    expect(limiter.current?.calls).toEqual([]);
    expect(saved.quizzes).toEqual([]);
  });

  it("refuses material over the limit before spending any allowance", async () => {
    material.notes = [
      paragraphNote(
        "note-1",
        "Long",
        "x".repeat(LIMITS.quizMaterialMaxChars + 1),
      ),
    ];

    const result = await generate();

    expect(result).toMatchObject({ errorCode: "quizzes.materialTooLarge" });
    expect(getAiModelMock).not.toHaveBeenCalled();
    expect(limiter.current?.calls).toEqual([]);
  });

  it("refuses a prompt that grows past its cap from markup the count misses", async () => {
    const note = paragraphNote("note-1", "Links", "short");
    note.content.content = [
      {
        type: "paragraph",
        content: [
          { type: "text", text: "x".repeat(LIMITS.quizPromptMaxChars) },
        ],
      },
    ];
    material.notes = [note];

    const result = await generate();

    expect(result).toMatchObject({ errorCode: "quizzes.materialTooLarge" });
    expect(getAiModelMock).not.toHaveBeenCalled();
    expect(limiter.current?.calls).toEqual([]);
  });

  it("sends the rejection reasons back once and saves the corrected quiz", async () => {
    const tooShort = modelQuiz(2);
    const model = createFakeGeneratedToolCallsModel("submitQuiz", [
      tooShort,
      modelQuiz(6),
    ]);
    useModels(model);

    const result = await generate();

    expect(result).toMatchObject({ success: true });
    expect(model.doGenerateCalls).toHaveLength(2);
    expect(JSON.stringify(model.doGenerateCalls[1]?.prompt)).toContain(
      "Write 5 to 8 questions; this quiz has 2.",
    );
    expect(saved.quizzes[0]?.questions).toHaveLength(6);
  });

  it("saves written questions with their model answer and key points, rejecting one without key points", async () => {
    const written = {
      concept: "Power rule",
      level: "understand",
      source: "",
      type: "short_answer",
      prompt: "Why does the power rule lower the exponent by one?",
      modelAnswer:
        "Differentiating $x^n$ multiplies by $n$ and leaves $x^{n-1}$.",
      keyPoints: ["The exponent becomes a factor", "The new exponent is $n-1$"],
      explanation: "It follows from the limit definition.",
    };
    const missingKeyPoints = modelQuiz(5);
    missingKeyPoints.questions[0] = { ...written, keyPoints: [] } as never;
    const corrected = modelQuiz(5);
    corrected.questions[0] = written as never;
    const model = createFakeGeneratedToolCallsModel("submitQuiz", [
      missingKeyPoints,
      corrected,
    ]);
    useModels(model);

    const result = await generate();

    expect(result).toMatchObject({ success: true });
    expect(JSON.stringify(model.doGenerateCalls[1]?.prompt)).toContain(
      "keyPoints",
    );
    expect(saved.quizzes[0]?.questions[0]).toMatchObject({
      type: "short_answer",
      modelAnswer: written.modelAnswer,
      keyPoints: written.keyPoints,
    });
    expect(saved.quizzes[0]?.questions[1]).toMatchObject({
      type: "multiple_choice",
    });
  });

  it("holds a fixed format: a question of the other type goes back to the model", async () => {
    const written = {
      ...modelQuestion(0),
      type: "short_answer",
      options: undefined,
      correctOption: undefined,
      modelAnswer: "$2x$",
      keyPoints: ["The derivative is $2x$"],
    };
    const mixed = modelQuiz(5);
    mixed.questions[2] = written as never;
    const model = createFakeGeneratedToolCallsModel("submitQuiz", [
      mixed,
      modelQuiz(5),
    ]);
    useModels(model);

    const result = await generate(["note-1"], [], "multiple_choice");

    expect(result).toMatchObject({ success: true });
    expect(model.doGenerateCalls).toHaveLength(2);
    expect(
      saved.quizzes[0]?.questions.every(
        (question) => question.type === "multiple_choice",
      ),
    ).toBe(true);
  });

  it("saves nothing when the retry is still invalid", async () => {
    const wrongKey = modelQuiz(5);
    wrongKey.questions[0] = { ...modelQuestion(0), correctOption: 7 };
    const model = createFakeGeneratedToolCallsModel("submitQuiz", [wrongKey]);
    useModels(model);
    vi.spyOn(console, "error").mockImplementation(() => {});

    const result = await generate();

    expect(result).toMatchObject({ errorCode: "quizzes.generationFailed" });
    expect(model.doGenerateCalls).toHaveLength(2);
    expect(saved.quizzes).toEqual([]);
  });

  it("rewrites backslash math delimiters as dollars", async () => {
    const quiz = modelQuiz(5);
    quiz.questions[0] = {
      ...modelQuestion(0),
      prompt: "What is \\(\\frac{d}{dx} x^2\\)?",
      explanation: "By the power rule: \\[2x\\]",
    };
    useModels(createFakeGeneratedToolCallsModel("submitQuiz", [quiz]));

    await generate();

    expect(saved.quizzes[0]?.questions[0]).toMatchObject({
      prompt: "What is $\\frac{d}{dx} x^2$?",
      explanation: "By the power rule: $$2x$$",
    });
  });

  it("rejects repeated stems and options that point at other options", async () => {
    const flawed = modelQuiz(5);
    flawed.questions[1] = { ...modelQuestion(0) };
    flawed.questions[2] = {
      ...modelQuestion(2),
      options: [{ text: "$4x^3$" }, { text: "None of the above" }],
    };
    const model = createFakeGeneratedToolCallsModel("submitQuiz", [
      flawed,
      modelQuiz(5),
    ]);
    useModels(model);

    const result = await generate();

    expect(result).toMatchObject({ success: true });
    const retry = JSON.stringify(model.doGenerateCalls[1]?.prompt);
    expect(retry).toContain("Question 2 repeats an earlier question.");
    expect(retry).toContain("Question 3");
    expect(retry).toContain("all/none of the above");
  });

  it("sends questions an independent review flags back once, answering blind, and saves the fix", async () => {
    const generator = createFakeGeneratedToolCallsModel("submitQuiz", [
      modelQuiz(5),
      modelQuiz(6),
    ]);
    const reviewer = review([
      { question: 2, chosenOption: 2 },
      { question: 4, problems: ["The stem gives the answer away."] },
    ]);
    useModels(generator, reviewer);

    const result = await generate();

    expect(result).toMatchObject({ success: true });
    const reviewPrompt = JSON.stringify(reviewer.doGenerateCalls[0]?.prompt);
    expect(reviewPrompt).toContain("What is the derivative of $x^3$?");
    expect(reviewPrompt).not.toMatch(/correctOption|correctIndex/);
    const retry = JSON.stringify(generator.doGenerateCalls[1]?.prompt);
    expect(retry).toContain("Question 2:");
    expect(retry).toContain("$0$");
    expect(retry).toContain("Question 4: The stem gives the answer away.");
    expect(reviewer.doGenerateCalls).toHaveLength(1);
    expect(saved.quizzes[0]?.questions).toHaveLength(6);
  });

  it("keeps the reviewed quiz without its flagged questions when the rewrite fails", async () => {
    const invalid = modelQuiz(5);
    invalid.questions[0] = { ...modelQuestion(0), correctOption: 7 };
    useModels(
      createFakeGeneratedToolCallsModel("submitQuiz", [modelQuiz(6), invalid]),
      review([{ question: 1, chosenOption: 3 }]),
    );

    const result = await generate();

    expect(result).toMatchObject({ success: true });
    expect(saved.quizzes[0]?.questions).toHaveLength(5);
    expect(saved.quizzes[0]?.questions[0]?.prompt).toBe(
      "What is the derivative of $x^3$?",
    );
  });

  it("saves the quiz when the review itself fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    useModels(
      createFakeGeneratedToolCallsModel("submitQuiz", [modelQuiz(5)]),
      createFakeGeneratedToolCallsModel("notTheReviewTool", [{}]),
    );

    const result = await generate();

    expect(result).toMatchObject({ success: true });
    expect(saved.quizzes[0]?.questions).toHaveLength(5);
  });

  it("stops at the daily safety limit", async () => {
    for (let call = 0; call < LIMITS.quizGenerationsPerDay; call++) {
      await limiter.current?.consume({
        prefix: LIMITS.quizGenerationRateLimitPrefix,
        userId: "user-1",
        limit: LIMITS.quizGenerationsPerDay,
      });
    }

    const result = await generate();

    expect(result).toMatchObject({ errorCode: "limits.quizGenerationsPerDay" });
    expect(getAiModelMock).not.toHaveBeenCalled();
  });
});
