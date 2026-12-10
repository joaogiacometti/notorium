import type { Locator, Page } from "@playwright/test";
import { AssistantChatFixture } from "./support/assistant-chat-fixture";
import { expect, test } from "./support/authenticated-test";
import { getPrefixedValue } from "./support/data";
import { clearUserFoldersByNames, createFolder } from "./support/db";
import { createFlashcardForFolder } from "./support/flashcards";
import { getFolderSidebarRow } from "./support/folders";

async function askAssistant(page: Page, text: string): Promise<void> {
  const message = page.getByRole("textbox", {
    name: "Message the assistant",
  });
  await message.fill(text);
  await message.press("Enter");
}

async function replaceEditor(editor: Locator, text: string): Promise<void> {
  await editor.fill(text);
}

test("improves an unsaved card and keeps one conversation across review and editing", async ({
  page,
  e2eUser,
}) => {
  const folderName = getPrefixedValue("assistant-edit", "draft");
  const front = getPrefixedValue("assistant-card", "draft");
  const folder = await createFolder(e2eUser.userId, folderName);
  const assistant = new AssistantChatFixture();
  await assistant.install(page);
  try {
    await page.goto(`/flashcards?folderId=${folder.id}`);
    await page.getByRole("button", { name: "Open assistant" }).click();
    await askAssistant(page, "Explain retrieval practice");
    await expect(
      page.getByText("I can help you study.", { exact: true }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Create flashcard", exact: true })
      .click();
    const dialog = page.getByRole("dialog", { name: "Create flashcard" });
    await replaceEditor(dialog.locator("#form-create-flashcard-front"), front);
    await replaceEditor(
      dialog.locator("#form-create-flashcard-back"),
      "A long original answer.",
    );
    await expect(
      page.getByText("I can help you study.", { exact: true }),
    ).toBeVisible();
    await askAssistant(page, "Improve this flashcard");
    await expect(
      dialog.getByRole("button", { name: "Accept back" }),
    ).toBeVisible();
    await expect(
      dialog.getByRole("button", { name: "Create", exact: true }),
    ).toBeDisabled();
    await dialog.getByRole("button", { name: "Accept back" }).click();
    await expect(dialog.locator("#form-create-flashcard-back")).toContainText(
      "A concise improved answer.",
    );
    await dialog.getByRole("button", { name: "Create", exact: true }).click();
    await expect(
      dialog.locator("#form-create-flashcard-front"),
    ).not.toContainText(front);
    await page.getByRole("button", { name: "Close flashcard editor" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(
      page.getByRole("link", { name: front, exact: true }).first(),
    ).toBeVisible();
    // Navigate via the sidebar link so the client shell stays mounted and keeps
    // the in-memory assistant conversation across routes.
    await getFolderSidebarRow(page, folderName)
      .getByRole("link", { name: "Review 1 due card in this folder" })
      .click();
    await expect(page).toHaveURL(
      new RegExp(`/flashcards/review\\?folderId=${folder.id}$`),
    );
    await expect(
      page.getByText("I can help you study.", { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText("Using current review card · answer hidden", {
        exact: true,
      }),
    ).toBeVisible();
    await askAssistant(page, "Give me a hint");
    await expect
      .poll(() => assistant.requests.at(-1)?.context)
      .toMatchObject({ kind: "review", front });
    expect(assistant.requests.at(-1)?.context).not.toHaveProperty("back");
    await expect(page.getByRole("button", { name: "Stop answer" })).toHaveCount(
      0,
    );
    await page.getByRole("button", { name: "Open review actions" }).click();
    await page.getByRole("menuitem", { name: "Edit", exact: true }).click();
    await expect(
      page.getByText("Using current flashcard draft", { exact: true }),
    ).toBeVisible();
    await askAssistant(page, "Improve this flashcard");
    // Review edits the card in place; Cancel in the session footer leaves it.
    const discardBack = page.getByRole("button", { name: "Discard back" });
    await expect(discardBack).toBeVisible();
    await discardBack.click();
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(
      page.getByText("Using current review card · answer hidden", {
        exact: true,
      }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Show answer", exact: true })
      .click();
    await askAssistant(page, "Explain the answer");
    await expect
      .poll(() => assistant.requests.at(-1)?.context)
      .toMatchObject({ kind: "review", back: "A concise improved answer." });
    await page
      .getByRole("textbox", { name: "Message the assistant" })
      .fill("e 1");
    await expect(
      page.getByRole("progressbar", { name: "Review progress" }),
    ).toBeVisible();
  } finally {
    await clearUserFoldersByNames(e2eUser.userId, [folderName]);
  }
});

test("reviews mobile suggestions in the inputs and auto-saves accepted detail edits", async ({
  page,
  e2eUser,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const folderName = getPrefixedValue("assistant-edit", "mobile");
  const folder = await createFolder(e2eUser.userId, folderName);
  const card = await createFlashcardForFolder(
    e2eUser.userId,
    folder.id,
    "<p>What is recall?</p>",
    "<p>A long original answer.</p>",
  );
  await new AssistantChatFixture().install(page);
  try {
    await page.goto(`/flashcards/${card.id}`);
    await page.getByRole("button", { name: "Open assistant" }).click();
    await askAssistant(page, "Improve this answer");
    await expect(
      page.getByText("Review suggested changes in the editor."),
    ).toBeVisible();
    await page.getByRole("button", { name: "Minimize assistant" }).click();
    await page.getByRole("button", { name: "Discard back" }).click();
    await expect(page.locator("#form-edit-flashcard-back")).toContainText(
      "A long original answer.",
    );
    await page.getByRole("button", { name: "Open assistant" }).click();
    await askAssistant(page, "Try a shorter answer");
    await expect(
      page.getByText("Review suggested changes in the editor."),
    ).toBeVisible();
    await page.getByRole("button", { name: "Minimize assistant" }).click();
    const save = page.waitForResponse(
      (response) =>
        response.request().method() === "POST" &&
        response.url().includes(`/flashcards/${card.id}`),
    );
    await page.getByRole("button", { name: "Accept back" }).click();
    await expect(page.locator("#form-edit-flashcard-back")).toContainText(
      "A concise improved answer.",
    );
    await save;
    await page.reload();
    await expect(page.locator("#form-edit-flashcard-back")).toContainText(
      "A concise improved answer.",
    );
  } finally {
    await clearUserFoldersByNames(e2eUser.userId, [folderName]);
  }
});
