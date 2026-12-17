import { expect, test } from "./support/authenticated-test";
import { getPrefixedValue } from "./support/data";
import { clearUserFoldersByNames, createFolder } from "./support/db";
import { buildEpub } from "./support/epub-file";
import { createStoredFile } from "./support/files";
import { buildTextPdf } from "./support/pdf-file";

// Playwright routing disables the browser cache. Seed storage directly so
// both opens exercise the real HTTP cache and authenticated file route.
for (const type of ["pdf", "epub"] as const) {
  test(`downloads the whole ${type} and reopens it from the browser cache`, async ({
    page,
    e2eUser,
  }) => {
    const folderName = getPrefixedValue("reader-cache", type);
    const folder = await createFolder(e2eUser.userId, folderName);
    const bytes =
      type === "pdf"
        ? buildTextPdf([["Opening"], ["Closing"]], 1024 * 1024)
        : buildEpub({
            printPages: true,
            chapters: ["Opening", "Closing"].map((title) => ({
              title,
              paragraphs: [title],
            })),
          });
    const book = await createStoredFile(
      e2eUser.userId,
      folder.id,
      "Book",
      bytes,
      type,
    );
    try {
      const url = `/folders/${folder.id}/documents/files/${book.id}`;
      const download = page.waitForResponse(
        (response) =>
          new URL(response.url()).pathname === "/api/attachments/blob",
      );
      await page.goto(url);
      const response = await download;
      expect(response.status()).toBe(200);
      expect((await response.body()).equals(bytes)).toBe(true);
      const number = page.getByRole("textbox", { name: "Page number" });
      await expect(number).toHaveValue("1");

      // A fresh document rules out the reader's in-memory state.
      await page.goto("/home");
      await page.goto(url);
      await expect(number).toHaveValue("1");
      // Revalidation transfers headers only. A second full download
      // would transfer the encoded body as well.
      const timing = await page.evaluate((url) => {
        const [entry] = performance.getEntriesByName(
          url,
          "resource",
        ) as PerformanceResourceTiming[];
        return {
          transferred: entry.transferSize,
          encoded: entry.encodedBodySize,
        };
      }, response.url());
      expect(timing.transferred).toBeLessThan(timing.encoded);
      await number.fill("2");
      await number.press("Enter");
      await expect(number).toHaveValue("2");

      await page.goto("/home");
      await book.deleteBlob();
      const missing = page.waitForResponse(response.url());
      await page.goto(url);
      expect((await missing).status()).toBe(404);
    } finally {
      await book.deleteBlob();
      await clearUserFoldersByNames(e2eUser.userId, [folderName]);
    }
  });
}
