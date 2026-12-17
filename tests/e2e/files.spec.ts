import type { Page } from "@playwright/test";
import { expectNoDocumentOpen } from "./support/app-shell";
import { expect, test } from "./support/authenticated-test";
import { getPrefixedValue } from "./support/data";
import { clearUserFoldersByNames, createFolder } from "./support/db";
import { getFileByTitle } from "./support/files";
import { clickFolderMenuItem, openFolderInSidebar } from "./support/folders";
import { MediaStorageUploadFixture } from "./support/media-storage-fixture";
import { buildBlankPdf } from "./support/pdf-file";

const PDF_DETAIL_URL = /\/folders\/.+\/documents\/files\/.+$/;
const UPLOADED_PDF = buildBlankPdf(3);

function getUniqueFolderName(testTitle: string) {
  return getPrefixedValue("pdf-folder", testTitle);
}

function getUniqueFileTitle(testTitle: string) {
  return getPrefixedValue("pdf", testTitle);
}

async function uploadFileFromSidebar(
  page: Page,
  folderName: string,
  title: string,
) {
  await clickFolderMenuItem(page, folderName, "Add file");
  const dialog = page.getByRole("dialog", { name: "Add file" });
  await dialog.locator("#form-add-file-file").setInputFiles({
    name: "book.pdf",
    mimeType: "application/pdf",
    buffer: UPLOADED_PDF,
  });
  await dialog.locator("#form-add-file-title").fill(title);
  await dialog.getByRole("button", { name: "Upload file" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page).toHaveURL(PDF_DETAIL_URL);
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
}

async function openFileActions(page: Page) {
  await page
    .getByRole("main")
    .getByRole("button", { name: "Open file actions", exact: true })
    .click();
}

test.beforeEach(async ({ page }) => {
  await new MediaStorageUploadFixture(UPLOADED_PDF).install(page);
});

test("uploads a PDF, reads it, and reopens on the last page", async ({
  page,
  e2eUser,
}) => {
  const folderName = getUniqueFolderName("upload-read");
  const pdfTitle = getUniqueFileTitle("upload-read");
  await clearUserFoldersByNames(e2eUser.userId, [folderName]);

  try {
    await createFolder(e2eUser.userId, folderName);
    await openFolderInSidebar(page, folderName);
    await uploadFileFromSidebar(page, folderName, pdfTitle);

    await expect(page.getByText("of 3", { exact: true })).toBeVisible();
    const pageNumber = page.getByRole("textbox", { name: "Page number" });
    await pageNumber.fill("3");
    await pageNumber.press("Enter");
    await expect
      .poll(
        async () => (await getFileByTitle(e2eUser.userId, pdfTitle))?.lastPage,
      )
      .toBe(3);

    await page.reload();
    await expect(pageNumber).toHaveValue("3");
  } finally {
    await clearUserFoldersByNames(e2eUser.userId, [folderName]);
  }
});

test("finds an uploaded PDF from global search", async ({ page, e2eUser }) => {
  const folderName = getUniqueFolderName("search");
  const pdfTitle = getUniqueFileTitle("search");
  await clearUserFoldersByNames(e2eUser.userId, [folderName]);

  try {
    await createFolder(e2eUser.userId, folderName);
    await openFolderInSidebar(page, folderName);
    await uploadFileFromSidebar(page, folderName, pdfTitle);
    // Not `/`: it would reopen the uploaded PDF before search runs.
    await page.goto("/flashcards");

    await page.keyboard.press("ControlOrMeta+k");
    const searchDialog = page.getByRole("dialog", {
      name: "Search and commands",
    });
    await searchDialog.getByRole("combobox").fill(pdfTitle);
    await searchDialog.getByRole("option", { name: pdfTitle }).click();

    await expect(page).toHaveURL(PDF_DETAIL_URL);
    await expect(page.getByRole("heading", { name: pdfTitle })).toBeVisible();
  } finally {
    await clearUserFoldersByNames(e2eUser.userId, [folderName]);
  }
});

test("keeps mobile reading controls on screen while only the book scrolls", async ({
  page,
  e2eUser,
}) => {
  const folderName = getUniqueFolderName("mobile-scroll");
  const pdfTitle = getUniqueFileTitle("mobile-scroll");
  await clearUserFoldersByNames(e2eUser.userId, [folderName]);
  try {
    await createFolder(e2eUser.userId, folderName);
    await openFolderInSidebar(page, folderName);
    await uploadFileFromSidebar(page, folderName, pdfTitle);
    await expect(
      page.getByRole("textbox", { name: "Page number" }),
    ).toBeVisible();
    for (const viewport of [
      { width: 390, height: 844 },
      { width: 390, height: 640 },
      { width: 320, height: 640 },
      { width: 844, height: 390 },
      { width: 1280, height: 800 },
    ]) {
      await page.setViewportSize(viewport);
      await expectReaderWithinViewport(page);
    }
    // On phones, contents open in a modal sheet over the reader.
    await page.setViewportSize({ width: 390, height: 640 });
    await page
      .getByRole("button", { name: "Table of contents", exact: true })
      .click();
    const contentsSheet = page.getByRole("dialog", { name: "Contents" });
    await expect(contentsSheet).toBeVisible();
    await expect
      .poll(() =>
        page.evaluate(
          () => document.documentElement.scrollHeight - window.innerHeight,
        ),
      )
      .toBeLessThanOrEqual(1);
    await page.keyboard.press("Escape");
    await expect(contentsSheet).toHaveCount(0);
    await expectReaderWithinViewport(page);

    // On wider screens, contents open as a side column alongside the controls.
    await page.setViewportSize({ width: 844, height: 390 });
    await page
      .getByRole("button", { name: "Table of contents", exact: true })
      .click();
    const contentsColumn = page.getByRole("complementary", {
      name: "Table of contents",
    });
    await expect(contentsColumn).toBeVisible();
    await expectReaderWithinViewport(page);
    await page
      .getByRole("button", { name: "Table of contents", exact: true })
      .click();
    await expect(contentsColumn).toHaveCount(0);

    // Zen mode is a desktop toggle: phones already read full-screen with
    // auto-hiding bars.
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.getByRole("button", { name: "Enter zen mode" }).click();
    await expectReaderWithinViewport(page);
    await page.getByRole("button", { name: "Exit zen mode" }).click();
    await expectReaderWithinViewport(page);
  } finally {
    await clearUserFoldersByNames(e2eUser.userId, [folderName]);
  }
});

async function expectReaderWithinViewport(page: Page): Promise<void> {
  const controls = page.getByRole("group", { name: "PDF reading controls" });
  await expect
    .poll(() =>
      controls.evaluate((element) => element.getBoundingClientRect().bottom),
    )
    .toBeLessThanOrEqual(page.viewportSize()?.height ?? 0);
  expect(
    await controls.evaluate(
      (element) => element.scrollWidth - element.clientWidth,
    ),
  ).toBeLessThanOrEqual(1);
  await expect
    .poll(() =>
      page.evaluate(
        () => document.documentElement.scrollHeight - window.innerHeight,
      ),
    )
    .toBeLessThanOrEqual(1);
  const book = page.locator("[data-page-number]").first().locator("../..");
  await book.evaluate((element) => {
    element.scrollTop = 120;
  });
  await expect
    .poll(() => book.evaluate((element) => element.scrollTop))
    .toBeGreaterThan(0);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
}

test("renames and deletes a PDF from its header menu", async ({
  page,
  e2eUser,
}) => {
  const folderName = getUniqueFolderName("rename-delete");
  const pdfTitle = getUniqueFileTitle("rename-delete");
  const renamedTitle = getUniqueFileTitle("rename-delete-renamed");
  await clearUserFoldersByNames(e2eUser.userId, [folderName]);

  try {
    await createFolder(e2eUser.userId, folderName);
    await openFolderInSidebar(page, folderName);
    const download = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/api/attachments/blob",
    );
    await uploadFileFromSidebar(page, folderName, pdfTitle);
    const pdf = await download;
    expect(pdf.status()).toBe(200);

    await openFileActions(page);
    await page.getByRole("menuitem", { name: "Rename", exact: true }).click();
    const renameDialog = page.getByRole("dialog", { name: "Rename file" });
    await renameDialog.getByRole("textbox").fill(renamedTitle);
    await renameDialog.getByRole("button", { name: "Save title" }).click();
    await expect(renameDialog).toHaveCount(0);
    await expect(
      page.getByRole("heading", { name: renamedTitle }),
    ).toBeVisible();

    await openFileActions(page);
    await page.getByRole("menuitem", { name: "Delete", exact: true }).click();
    const deleteDialog = page.getByRole("dialog", { name: "Delete file" });
    await deleteDialog.getByRole("button", { name: "Delete" }).click();

    await expectNoDocumentOpen(page);
    await expect
      .poll(() => getFileByTitle(e2eUser.userId, renamedTitle))
      .toBeNull();
    // The stored bytes still exist until the orphan sweep.
    const oldUrl = await page.request.get(pdf.url(), {
      headers: { "if-none-match": pdf.headers().etag },
    });
    expect(oldUrl.status()).toBe(404);
  } finally {
    await clearUserFoldersByNames(e2eUser.userId, [folderName]);
  }
});
