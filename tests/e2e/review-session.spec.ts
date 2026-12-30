import type { Locator, Page } from "@playwright/test";
import { getReviewSessionHref } from "@/lib/navigation/detail-page-back-link";
import { expect, test } from "./support/authenticated-test";
import { getPrefixedValue } from "./support/data";
import { clearUserFoldersByNames, createFolder } from "./support/db";
import { createFlashcardForFolder } from "./support/flashcards";

/** Opens a session on a new folder holding `fronts`, due in that order. */
async function startSession(
  page: Page,
  userId: string,
  folderName: string,
  fronts: string[],
) {
  const folder = await createFolder(userId, folderName);
  await Promise.all(
    fronts.map((front, index) =>
      createFlashcardForFolder(
        userId,
        folder.id,
        front,
        "Answer",
        new Date(Date.now() - 60_000 * (fronts.length - index)),
      ),
    ),
  );
  await page.goto(getReviewSessionHref(folder.id));
  await expect(page.getByText(fronts[0], { exact: true })).toBeVisible();
}

test("on a phone the archive toast leaves the next card's controls in reach", async ({
  page,
  e2eUser,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const folderName = getPrefixedValue("review-session", "toast");
  const fronts = ["Which gas do plants take in?", "Which gas do plants emit?"];
  try {
    await startSession(page, e2eUser.userId, folderName, fronts);
    await page.getByRole("button", { name: "Open review actions" }).click();
    await page.getByRole("menuitem", { name: "Archive" }).click();
    const toast = page.locator("[data-sonner-toast]");
    await expect(toast).toContainText("Card archived");
    const reveal = page.getByRole("button", { name: "Show answer" });
    const revealTop = (await reveal.boundingBox())?.y ?? 0;
    // The toast slides in from below, so wait for where it settles.
    await expect
      .poll(async () => {
        const box = await toast.boundingBox();
        return box ? box.y + box.height : Number.POSITIVE_INFINITY;
      })
      .toBeLessThanOrEqual(revealTop);
    await toast.getByRole("button", { name: "Undo" }).click();
    await expect(page.getByText(fronts[0], { exact: true })).toBeVisible();
  } finally {
    await clearUserFoldersByNames(e2eUser.userId, [folderName]);
  }
});

test("a returning card settles in without overflowing the card", async ({
  page,
  e2eUser,
}) => {
  const folderName = getPrefixedValue("review-session", "arrival");
  const fronts = ["Which planet is closest to the sun?", "Which has rings?"];
  try {
    await startSession(page, e2eUser.userId, folderName, fronts);
    await page.getByRole("button", { name: "Show answer" }).click();
    await page.getByRole("button", { name: "Good", exact: true }).click();
    await expect(page.getByText(fronts[1], { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Open review actions" }).click();
    // Undo brings the card back without a view transition, so its own
    // entrance plays inside the scrolling card: measure how far it reaches
    // past the scroller, frame by frame, until it has settled.
    const overflow = page.evaluate(
      (front) =>
        new Promise<number>((resolve, reject) => {
          let max = 0;
          let settledFrames = 0;
          const started = performance.now();
          const sample = () => {
            const card = document.querySelector(".review-card-arrival");
            const scroller = card?.parentElement;
            if (scroller) {
              max = Math.max(
                max,
                scroller.scrollHeight - scroller.clientHeight,
              );
            }
            const settled =
              card?.textContent?.includes(front) &&
              card.getAnimations().length === 0;
            settledFrames = settled ? settledFrames + 1 : 0;
            if (settledFrames > 5) {
              resolve(max);
            } else if (performance.now() - started > 10_000) {
              reject(new Error("The undone card never settled"));
            } else {
              requestAnimationFrame(sample);
            }
          };
          requestAnimationFrame(sample);
        }),
      fronts[0],
    );
    await page.getByRole("menuitem", { name: "Undo last review" }).click();
    expect(await overflow).toBe(0);
  } finally {
    await clearUserFoldersByNames(e2eUser.userId, [folderName]);
  }
});

test("keeps consecutive tables separated in review and inline editing", async ({
  page,
  e2eUser,
}) => {
  const folderName = getPrefixedValue("review-session", "tables");
  const front = "Compare table layouts";
  const back =
    "<table><tbody><tr><th><p>Left</p></th></tr><tr><td><p>A</p></td></tr></tbody></table>" +
    "<table><tbody><tr><th><p>Right</p></th></tr><tr><td><p>B</p></td></tr></tbody></table>" +
    "<p>After tables</p>";
  try {
    const folder = await createFolder(e2eUser.userId, folderName);
    await createFlashcardForFolder(e2eUser.userId, folder.id, front, back);
    await page.goto(getReviewSessionHref(folder.id));
    await expect(page.getByText(front, { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Show answer" }).click();

    const boxOf = async (locator: Locator) => {
      await expect(locator).toBeVisible();
      const box = await locator.boundingBox();
      if (!box) throw new Error("Missing element bounding box");
      return box;
    };

    const expectSeparatedTables = async () => {
      const tables = page.locator("table");
      await expect(tables).toHaveCount(2);
      const [first, second, after] = await Promise.all([
        boxOf(tables.nth(0)),
        boxOf(tables.nth(1)),
        boxOf(page.getByText("After tables", { exact: true })),
      ]);
      expect(second.y - (first.y + first.height)).toBeGreaterThanOrEqual(8);
      expect(after.y - (second.y + second.height)).toBeGreaterThanOrEqual(8);
      return { first, second };
    };

    await expectSeparatedTables();

    await page.getByRole("button", { name: "Open review actions" }).click();
    await page.getByRole("menuitem", { name: "Edit" }).click();
    await expect(page.getByRole("button", { name: "Save" })).toBeVisible();
    const { first, second } = await expectSeparatedTables();

    await page.mouse.click(
      first.x + first.width / 2,
      (first.y + first.height + second.y) / 2,
    );
    const gapCursor = page.locator(
      ".ProseMirror-focused .ProseMirror-gapcursor",
    );
    await expect(gapCursor).toHaveCount(1);
    const secondAfterClick = await boxOf(page.locator("table").nth(1));
    expect(secondAfterClick.y).toBeCloseTo(second.y, 1);
    const gapWidth = await gapCursor.evaluate(
      (el) => el.getBoundingClientRect().width,
    );
    expect(gapWidth).toBeCloseTo(first.width, 0);
    await page.keyboard.type("Between");
    await expect(page.getByText("Between", { exact: true })).toBeVisible();
  } finally {
    await clearUserFoldersByNames(e2eUser.userId, [folderName]);
  }
});
