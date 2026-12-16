import type { Page } from "@playwright/test";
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
