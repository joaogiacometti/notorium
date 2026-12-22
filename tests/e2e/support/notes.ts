import type { Page } from "@playwright/test";

/** Renames the note the page shows, through its actions menu. */
export async function renameOpenNote(page: Page, title: string) {
  await page
    .getByRole("main")
    .getByRole("button", { name: "Open note actions", exact: true })
    .click();
  await page.getByRole("menuitem", { name: "Rename" }).click();
  const dialog = page.getByRole("dialog", { name: "Rename note" });
  await dialog.getByLabel("Title").fill(title);
  await dialog.getByRole("button", { name: "Save title" }).click();
}
