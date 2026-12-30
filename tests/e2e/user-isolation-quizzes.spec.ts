import {
  deleteQuizForUser,
  moveQuizForUser,
  removeQuizQuestionForUser,
  renameQuizForUser,
} from "@/features/quizzes/mutations";
import { snapshotIsolationData } from "./support/isolation-data";
import { expect, test } from "./support/isolation-test";
import { createQuiz, listQuizzes } from "./support/quizzes";

type Isolation = Parameters<Parameters<typeof test>[2]>[0]["isolation"];

// Seeded here, not in the shared isolation data, so other isolation specs keep
// their exact document lists.
async function seedQuizzes(isolation: Isolation) {
  return Promise.all(
    isolation.accounts.map(async (account, index) => {
      const name = `${isolation.term}-${index}`;
      return createQuiz(
        account.user.userId,
        account.data.folderId,
        `${name} quiz`,
        [
          {
            prompt: `${name} private question`,
            options: [`${name} right`, `${name} wrong`],
            correctIndex: 0,
            explanation: `${name} private explanation`,
          },
          {
            prompt: `${name} second question`,
            options: ["Yes", "No"],
            correctIndex: 1,
            explanation: `${name} second explanation`,
          },
        ],
      );
    }),
  );
}

function snapshotBothUsers(isolation: Isolation) {
  return Promise.all(
    isolation.accounts.map(async (account) => ({
      ...(await snapshotIsolationData(account.user.userId)),
      quizzes: await listQuizzes(account.user.userId),
    })),
  );
}

test("quiz sources, generation and quiz pages refuse another user's folder, notes, PDFs and quizzes", async ({
  isolation,
}) => {
  const quizzes = await seedQuizzes(isolation);
  for (const [index, current] of isolation.accounts.entries()) {
    const foreign = isolation.accounts[1 - index].data;
    const foreignQuiz = quizzes[1 - index];
    const own = current.data;
    const request = current.page.request;
    const foreignTerm = `${isolation.term}-${1 - index}`;

    const ownSources = await request.get(
      `/api/folders/${own.folderId}/quiz-sources`,
    );
    expect(ownSources.status()).toBe(200);
    expect(await ownSources.json()).toMatchObject({
      notes: [{ id: own.noteId }],
      pdfs: [{ id: own.fileId }],
    });
    const foreignSources = await request.get(
      `/api/folders/${foreign.folderId}/quiz-sources`,
    );
    expect(foreignSources.status()).toBe(200);
    expect(await foreignSources.json()).toEqual({
      notes: [],
      pdfs: [],
      epubs: [],
    });

    const before = await snapshotBothUsers(isolation);
    const pdfText = "Text the browser read from the PDF.";
    for (const material of [
      { folderId: foreign.folderId, noteIds: [foreign.noteId], pdfs: [] },
      {
        folderId: foreign.folderId,
        noteIds: [],
        pdfs: [{ id: foreign.fileId, text: pdfText }],
      },
      { folderId: foreign.folderId, noteIds: [own.noteId], pdfs: [] },
      { folderId: own.folderId, noteIds: [foreign.noteId], pdfs: [] },
      {
        folderId: own.folderId,
        noteIds: [own.noteId],
        pdfs: [{ id: foreign.fileId, text: pdfText }],
      },
    ]) {
      const response = await request.post("/api/quizzes/generate", {
        data: { ...material, length: "short" },
      });
      // Refused while checking material, before calling the model.
      expect(response.status()).toBe(422);
      expect(await response.json()).toMatchObject({
        success: false,
        errorCode: "quizzes.materialChanged",
      });
    }
    // Grading reads the question from the user's own quiz, before the model.
    const grade = await request.post("/api/assistant/chat", {
      data: {
        intent: "grade-quiz-answer",
        quizId: foreignQuiz.id,
        questionId: foreignQuiz.questions[0].id,
        answer: "A guess.",
        attempt: 1,
      },
    });
    expect(grade.status()).toBe(409);
    expect(await grade.json()).toMatchObject({
      success: false,
      errorCode: "quizzes.notFound",
    });
    expect(await snapshotBothUsers(isolation)).toEqual(before);

    // Check foreign redirects before opening the own quiz, which records a
    // last-document cookie that `/` would reopen after the redirect.
    for (const folderId of [foreign.folderId, own.folderId]) {
      const url = `/folders/${folderId}/documents/quizzes/${foreignQuiz.id}`;
      const response = await request.get(url, { maxRedirects: 0 });
      expect(await response.text()).not.toContain(foreignTerm);
      await current.page.goto(url);
      await expect(current.page).toHaveURL(
        (location) => location.pathname === "/home",
      );
    }
    await current.page.goto(
      `/folders/${own.folderId}/documents/quizzes/${quizzes[index].id}`,
    );
    await expect(
      current.page.getByText(`${isolation.term}-${index} private question`),
    ).toBeVisible();
  }
});

test("quiz mutations reject another user's quizzes and folders without changing either user's rows", async ({
  isolation,
}) => {
  const quizzes = await seedQuizzes(isolation);
  for (const [index, current] of isolation.accounts.entries()) {
    const foreign = isolation.accounts[1 - index].data;
    const foreignQuiz = quizzes[1 - index];
    const userId = current.user.userId;
    const before = await snapshotBothUsers(isolation);
    for (const result of [
      await renameQuizForUser(userId, { id: foreignQuiz.id, title: "stolen" }),
      await removeQuizQuestionForUser(userId, {
        id: foreignQuiz.id,
        questionId: foreignQuiz.questions[0].id,
      }),
      await moveQuizForUser(userId, {
        id: foreignQuiz.id,
        folderId: current.data.folderId,
      }),
      await deleteQuizForUser(userId, { id: foreignQuiz.id }),
    ])
      expect(result).toMatchObject({
        success: false,
        errorCode: "quizzes.notFound",
      });
    expect(
      await moveQuizForUser(userId, {
        id: quizzes[index].id,
        folderId: foreign.folderId,
      }),
    ).toMatchObject({ success: false, errorCode: "folders.notFound" });
    expect(await snapshotBothUsers(isolation)).toEqual(before);
  }
  const owner = isolation.accounts[0];
  const ownQuiz = quizzes[0];
  expect(
    await renameQuizForUser(owner.user.userId, {
      id: ownQuiz.id,
      title: "Owner renamed",
    }),
  ).toMatchObject({ success: true });
  expect(
    await removeQuizQuestionForUser(owner.user.userId, {
      id: ownQuiz.id,
      questionId: ownQuiz.questions[1].id,
    }),
  ).toMatchObject({ success: true });
  expect(
    await moveQuizForUser(owner.user.userId, {
      id: ownQuiz.id,
      folderId: owner.data.destinationId,
    }),
  ).toMatchObject({ success: true });
  expect(
    (await listQuizzes(owner.user.userId)).find((row) => row.id === ownQuiz.id),
  ).toMatchObject({
    title: "Owner renamed",
    folderId: owner.data.destinationId,
    questions: [ownQuiz.questions[0]],
  });
  expect(
    await deleteQuizForUser(owner.user.userId, { id: ownQuiz.id }),
  ).toMatchObject({ success: true });
  expect(
    (await listQuizzes(owner.user.userId)).some((row) => row.id === ownQuiz.id),
  ).toBe(false);
});
