import sharp from "sharp";
import {
  getFlashcardDetailHref,
  getReviewSessionHref,
} from "@/lib/navigation/detail-page-back-link";
import { themeStorageKey } from "@/lib/theme";
import { expect, test } from "./support/authenticated-test";
import { getPrefixedValue } from "./support/data";
import { clearUserFoldersByNames, createFolder } from "./support/db";
import { createFlashcardForFolder } from "./support/flashcards";

for (const theme of ["dark", "halloween"]) {
  test(`transparent diagrams stay readable in the editor and review (${theme})`, async ({
    page,
    e2eUser: { userId },
  }) => {
    await page.addInitScript(
      ({ key, theme }) => localStorage.setItem(key, theme),
      { key: themeStorageKey, theme },
    );
    // Black ink on the left, transparent on the right.
    const png = await sharp({
      create: { width: 80, height: 80, channels: 4, background: "black" },
    })
      .extend({ right: 80, background: "transparent" })
      .png()
      .toBuffer();
    await page.route("**/diagram.png", (route) =>
      route.fulfill({ contentType: "image/png", body: png }),
    );

    const name = getPrefixedValue("flashcards", "diagram");
    const folder = await createFolder(userId, name);
    try {
      const card = await createFlashcardForFolder(
        userId,
        folder.id,
        `<p>${name}</p><img src="/diagram.png" alt="Diagram">`,
        "Answer",
      );
      for (const url of [
        getFlashcardDetailHref(card.id),
        getReviewSessionHref(folder.id),
      ]) {
        await page.goto(url);
        const diagram = page.getByRole("img", { name: "Diagram" });
        const { data, info } = await sharp(
          await diagram.screenshot({ animations: "disabled" }),
        )
          .greyscale()
          .raw()
          .toBuffer({ resolveWithObject: true });
        const row = Math.floor(info.height / 2) * info.width;
        expect(data[row + Math.floor(info.width / 4)]).toBe(0);
        expect(data[row + Math.floor((3 * info.width) / 4)]).toBe(255);
      }
    } finally {
      await clearUserFoldersByNames(userId, [name]);
    }
  });
}
