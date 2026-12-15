import { expect, type Page } from "@playwright/test";
import { breadcrumbCurrent } from "./page-chrome";

/** `/` with no document to reopen lands on the study home. */
export async function expectNoDocumentOpen(page: Page) {
  await expect(breadcrumbCurrent(page, "Home")).toBeVisible();
}
