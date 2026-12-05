import type { Page } from "@playwright/test";
import { expect, test } from "./support/authenticated-test";
import { getPrefixedValue } from "./support/data";
import { clearUserFoldersByNames, createFolder } from "./support/db";
import { buildEpub } from "./support/epub-file";
import { getFileByTitle } from "./support/files";
import {
  clickFolderDocumentsMenuItem,
  openFolderInSidebar,
} from "./support/folders";
import { MediaStorageUploadFixture } from "./support/media-storage-fixture";

const PARAGRAPH =
  "Species vary, the variations are inherited, and more are born than can survive. ";
const CHAPTERS = ["Variation", "Struggle", "Selection"].map((title) => ({
  title,
  paragraphs: Array.from({ length: 8 }, () => PARAGRAPH.repeat(4)),
}));

async function uploadEpub(
  page: Page,
  folderName: string,
  title: string,
  buffer: Buffer,
) {
  await new MediaStorageUploadFixture(buffer).install(page);
  await clickFolderDocumentsMenuItem(page, folderName, "Add file");
  const dialog = page.getByRole("dialog", { name: "Add file" });
  // Most systems have no registered type for e-books.
  await dialog
    .locator("#form-add-file-file")
    .setInputFiles({ name: "book.epub", mimeType: "", buffer });
  await expect(dialog.locator("#form-add-file-title")).toHaveValue(title);
  await dialog.getByRole("button", { name: "Upload file" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
}

test("reads an EPUB and reopens where reading stopped", async ({
  page,
  e2eUser,
}) => {
  const folderName = getPrefixedValue("epub-folder", "resume");
  const title = getPrefixedValue("epub", "resume");
  await clearUserFoldersByNames(e2eUser.userId, [folderName]);

  try {
    await createFolder(e2eUser.userId, folderName);
    await openFolderInSidebar(page, folderName);
    await uploadEpub(
      page,
      folderName,
      title,
      buildEpub({ title, chapters: CHAPTERS, printPages: true }),
    );

    const pageNumber = page.getByRole("textbox", { name: "Page number" });
    await expect(pageNumber).toHaveValue("1");
    await page.getByRole("button", { name: "Next chapter" }).click();
    await expect(pageNumber).toHaveValue("2");
    await expect
      .poll(
        async () =>
          (await getFileByTitle(e2eUser.userId, title))?.lastLocation ?? "",
      )
      // The second spine item: chapter two.
      .toMatch(/^epubcfi\(\/6\/4!/);

    await page.reload();
    await expect(pageNumber).toHaveValue("2");
  } finally {
    await clearUserFoldersByNames(e2eUser.userId, [folderName]);
  }
});

test("keeps an EPUB's scripts from running", async ({ page, e2eUser }) => {
  const folderName = getPrefixedValue("epub-folder", "scripts");
  const title = getPrefixedValue("epub", "scripts");
  await clearUserFoldersByNames(e2eUser.userId, [folderName]);
  const attack =
    "<script>parent.document.title = 'script ran'</script>" +
    '<img src="missing.png" onerror="parent.document.title = \'handler ran\'"/>';

  try {
    await createFolder(e2eUser.userId, folderName);
    const response = await page.goto("/");
    expect(response?.headers()["content-security-policy"]).toMatch(
      /script-src 'self' 'nonce-[^']+' 'strict-dynamic'/,
    );
    await openFolderInSidebar(page, folderName);
    await uploadEpub(
      page,
      folderName,
      title,
      buildEpub({
        title,
        chapters: [{ ...CHAPTERS[0], extraBody: attack }],
      }),
    );

    // foliate-js keeps the chapter frame in a closed shadow root.
    await expect
      .poll(async () => {
        const chapter = page
          .frames()
          .find((frame) => frame.url().startsWith("blob:"));
        return chapter?.getByText("Variation", { exact: true }).count() ?? 0;
      })
      .toBe(1);
    await expect(page).not.toHaveTitle(/ran/);
  } finally {
    await clearUserFoldersByNames(e2eUser.userId, [folderName]);
  }
});
