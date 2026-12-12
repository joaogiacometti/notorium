import { expect, test } from "./support/authenticated-test";
import { runWithCleanup } from "./support/cleanup";
import { getPrefixedValue } from "./support/data";
import {
  clearUserFoldersByNames,
  createFolder,
  createNote,
} from "./support/db";
import { createStoredPdf } from "./support/files";
import {
  clickFolderDocumentsMenuItem,
  openFolderInSidebar,
} from "./support/folders";
import { buildTextPdf } from "./support/pdf-file";
import { QuizGenerationFixture } from "./support/quiz-generation-fixture";
import { createQuiz, listQuizzes } from "./support/quizzes";

const PDF_PAGES = [
  [
    "Photosynthesis turns light into chemical energy.",
    "It happens in chloroplasts.",
  ],
  ["Plants release oxygen (O2) as a by-product."],
];

test("generates a quiz from a note and a PDF read in the browser, then takes it", async ({
  page,
  e2eUser,
}) => {
  const folderName = getPrefixedValue("quiz-folder", "generate-take");
  const noteTitle = getPrefixedValue("quiz-note", "generate-take");
  const pdfTitle = getPrefixedValue("quiz-pdf", "generate-take");
  await runWithCleanup(async (registerCleanup) => {
    registerCleanup(() =>
      clearUserFoldersByNames(e2eUser.userId, [folderName]),
    );
    const folder = await createFolder(e2eUser.userId, folderName);
    const note = await createNote(
      e2eUser.userId,
      folder.id,
      noteTitle,
      "<p>Chlorophyll absorbs red and blue light.</p>",
    );
    const pdf = await createStoredPdf(
      e2eUser.userId,
      folder.id,
      pdfTitle,
      buildTextPdf(PDF_PAGES),
      PDF_PAGES.length,
    );
    registerCleanup(pdf.deleteBlob);
    // The model's quiz: the route is faked, so the test saves it up front.
    const saved = await createQuiz(
      e2eUser.userId,
      folder.id,
      "Photosynthesis",
      [
        {
          prompt: "Which gas do plants release during photosynthesis?",
          options: ["Oxygen", "Nitrogen", "Helium"],
          correctIndex: 0,
          explanation: "Splitting water releases oxygen.",
        },
        {
          prompt: "Where does photosynthesis happen?",
          options: ["Chloroplasts", "Mitochondria"],
          correctIndex: 0,
          explanation: "Chloroplasts hold chlorophyll.",
        },
      ],
    );
    const generation = new QuizGenerationFixture({
      quizId: saved.id,
      folderId: folder.id,
    });
    await generation.install(page);

    await openFolderInSidebar(page, folderName);
    await clickFolderDocumentsMenuItem(page, folderName, "Create quiz");
    const dialog = page.getByRole("dialog", { name: "Create quiz" });
    await expect(
      dialog.getByRole("checkbox", { name: noteTitle }),
    ).toBeChecked();
    const pdfCheckbox = dialog.getByRole("checkbox", { name: pdfTitle });
    await expect(pdfCheckbox).not.toBeChecked();
    await pdfCheckbox.click();
    await expect(pdfCheckbox).toBeChecked();
    // Generate stays disabled until the checked PDF has been read.
    await expect(dialog.getByText("Reading PDFs…")).toHaveCount(0);
    await dialog.getByRole("button", { name: "Generate quiz" }).click();
    await expect(dialog).toHaveCount(0);

    await expect.poll(() => generation.requests.length).toBe(1);
    const [request] = generation.requests;
    expect(request).toMatchObject({
      folderId: folder.id,
      noteIds: [note.id],
      length: "medium",
    });
    expect(request.pdfs).toHaveLength(1);
    expect(request.pdfs[0].id).toBe(pdf.id);
    for (const line of PDF_PAGES.flat()) {
      expect(request.pdfs[0].text).toContain(line);
    }

    await page.getByRole("button", { name: "Open", exact: true }).click();
    await expect(page).toHaveURL(
      `/folders/${folder.id}/documents/quizzes/${saved.id}`,
    );
    await expect(page.getByText("Question 1 of 2")).toBeAttached();
    await page.getByRole("button", { name: "Oxygen", exact: true }).click();
    await page.getByRole("button", { name: "Check", exact: true }).click();
    await expect(
      page.getByText("Splitting water releases oxygen."),
    ).toBeVisible();
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await expect(page.getByText("Question 2 of 2")).toBeAttached();
    await page
      .getByRole("button", { name: "Mitochondria", exact: true })
      .click();
    await page.getByRole("button", { name: "Check", exact: true }).click();
    await expect(
      page.getByText("Chloroplasts hold chlorophyll."),
    ).toBeVisible();
    await page.getByRole("button", { name: "Finish", exact: true }).click();

    await expect(
      page.getByRole("heading", { name: "1 of 2 correct" }),
    ).toBeVisible();
    const results = page
      .getByRole("listitem")
      .filter({ has: page.getByRole("article") });
    await expect(
      results.nth(0).getByRole("img", { name: "Correct" }),
    ).toBeVisible();
    await expect(
      results.nth(1).getByRole("img", { name: "Wrong" }),
    ).toBeVisible();

    // A question with a wrong answer key can be dropped from the saved quiz.
    await page.getByRole("button", { name: "Remove question 2" }).click();
    await page
      .getByRole("dialog", { name: "Remove question 2" })
      .getByRole("button", { name: "Remove" })
      .click();
    await expect(page.getByText("Question removed.")).toBeVisible();
    await expect(results).toHaveCount(1);
    await expect
      .poll(async () =>
        (await listQuizzes(e2eUser.userId))
          .find((row) => row.id === saved.id)
          ?.questions.map((question) => question.id),
      )
      .toEqual([saved.questions[0].id]);
  });
});
