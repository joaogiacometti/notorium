import type { Page } from "@playwright/test";
import { expect, test } from "./support/authenticated-test";

for (const [command, field] of [
  ["Create note", "Title"],
  ["Create folder", "Name"],
] as const) {
  test(`Home returns focus to ${command} after Escape`, async ({ page }) => {
    await page.goto("/home");
    const opener = page
      .getByRole("main")
      .getByRole("button", { name: command });
    await opener.press("Enter");
    const dialog = page.getByRole("dialog", { name: command });
    await expect(dialog.getByRole("textbox", { name: field })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(opener).toBeFocused();
  });
}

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

test("reduced motion opens and closes search without animating the dialog or backdrop", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/home");
  const motion = await page.evaluateHandle(() => {
    const events: string[] = [];
    document.addEventListener("animationstart", (event) =>
      events.push(event.animationName),
    );
    document.addEventListener("transitionrun", (event) =>
      events.push(event.propertyName),
    );
    return events;
  });
  const dialog = await openSearchDialog(page);
  await expect(dialog.getByRole("combobox")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  expect(await motion.jsonValue()).toEqual([]);
});
