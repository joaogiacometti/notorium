import type { Page } from "@playwright/test";
import { expect, test } from "./support/authenticated-test";

async function openSearchDialog(page: Page) {
  await page.keyboard.press("ControlOrMeta+k");
  const dialog = page.getByRole("dialog", { name: "Search and commands" });
  await expect(dialog).toBeVisible();
  return dialog;
}

test("opens with Ctrl/Cmd+K and navigates to a section", async ({ page }) => {
  await page.goto("/");

  const dialog = await openSearchDialog(page);
  await dialog.getByRole("combobox").fill("flashcards");
  await dialog.getByRole("option", { name: "Go to Flashcards" }).click();

  await page.waitForURL("**/flashcards");
});

test("runs the create folder command from the dialog", async ({ page }) => {
  await page.goto("/");

  const dialog = await openSearchDialog(page);
  await dialog.getByRole("combobox").fill("folder");
  await dialog.getByRole("option", { name: "Create folder" }).click();

  await expect(
    page.getByRole("dialog", { name: "Create folder" }),
  ).toBeVisible();
});
