import type { Page } from "@playwright/test";
import { expect, test } from "./support/authenticated-test";
import { getPrefixedValue } from "./support/data";
import { clearUserFoldersByNames, createFolder } from "./support/db";
import { buildEpub } from "./support/epub-file";
import { getFileByTitle } from "./support/files";
import { clickFolderMenuItem, openFolderInSidebar } from "./support/folders";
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
  await clickFolderMenuItem(page, folderName, "Add file");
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

// foliate-js keeps the chapter frame in a closed shadow root.
function chapterFrame(page: Page) {
  return page.frames().find((frame) => frame.url().startsWith("blob:"));
}

function headingStyle(page: Page, property: string) {
  return chapterFrame(page)?.evaluate((name) => {
    const heading = document.querySelector("h1");
    return heading && getComputedStyle(heading).getPropertyValue(name);
  }, property);
}

function elementHeight(page: Page, selector: string) {
  return chapterFrame(page)?.evaluate(
    (query) => document.querySelector(query)?.getBoundingClientRect().height,
    selector,
  );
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

test("shows an EPUB in its own styles at the chosen text size", async ({
  page,
  e2eUser,
}) => {
  const folderName = getPrefixedValue("epub-folder", "styles");
  const title = getPrefixedValue("epub", "styles");
  const image =
    '<img src="data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%2240%22 height=%2240%22/%3E"/>';
  await clearUserFoldersByNames(e2eUser.userId, [folderName]);

  try {
    await createFolder(e2eUser.userId, folderName);
    await openFolderInSidebar(page, folderName);
    await uploadEpub(
      page,
      folderName,
      title,
      buildEpub({
        title,
        chapters: [{ ...CHAPTERS[0], extraBody: image }],
        css: "h1 { letter-spacing: 7px; font-size: 20px; line-height: 20px }",
      }),
    );

    await expect.poll(() => headingStyle(page, "letter-spacing")).toBe("7px");
    await expect.poll(() => elementHeight(page, "h1")).toBeCloseTo(20);
    await page.getByRole("button", { name: "Larger text" }).click();
    await expect.poll(() => elementHeight(page, "h1")).toBeCloseTo(22);
    expect(await elementHeight(page, "img")).toBeCloseTo(40);
  } finally {
    await clearUserFoldersByNames(e2eUser.userId, [folderName]);
  }
});

test("keeps an EPUB from running scripts or loading remote files", async ({
  page,
  e2eUser,
}) => {
  const folderName = getPrefixedValue("epub-folder", "scripts");
  const title = getPrefixedValue("epub", "scripts");
  await clearUserFoldersByNames(e2eUser.userId, [folderName]);
  const attack =
    "<script>parent.document.title = 'script ran'</script>" +
    '<img src="missing.png" onerror="parent.document.title = \'handler ran\'"/>' +
    '<img src="https://remote.test/image.png"/>';
  const remoteRequests: string[] = [];
  await page.route("https://remote.test/**", (route) => {
    remoteRequests.push(route.request().url());
    return route.abort();
  });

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
        css: "h1 { letter-spacing: 7px; background: url(https://remote.test/style.png) }",
      }),
    );

    await expect.poll(() => headingStyle(page, "letter-spacing")).toBe("7px");
    // Let the frame paint, which is when its images would be requested.
    await chapterFrame(page)?.evaluate(
      () => new Promise((done) => setTimeout(done, 500)),
    );
    expect(remoteRequests).toEqual([]);
    await expect(page).not.toHaveTitle(/ran/);
  } finally {
    await clearUserFoldersByNames(e2eUser.userId, [folderName]);
  }
});
