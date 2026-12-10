import { expect, type Page } from "@playwright/test";

/** `/` with no document to reopen shows the empty state. */
export async function expectNoDocumentOpen(page: Page) {
  await expect(
    page.getByRole("heading", { name: "No document open" }),
  ).toBeVisible();
}
