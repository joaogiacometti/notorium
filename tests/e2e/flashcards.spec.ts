import type { Locator, Page } from "@playwright/test";
import { LIMITS } from "@/lib/config/limits";
import {
  getFlashcardsHref,
  getReviewSessionHref,
} from "@/lib/navigation/detail-page-back-link";
import { expect, test } from "./support/authenticated-test";
import { getPrefixedValue } from "./support/data";
import {
  clearUserFoldersByNames,
  countNewCardsStartedToday,
  createFolder,
  readNewCardsPerDay,
  setNewCardsPerDay,
} from "./support/db";
import { createFlashcardForFolder } from "./support/flashcards";
import {
  getFolderSidebarRow,
  openFolderSidebarActions,
} from "./support/folders";
import { breadcrumbCurrent } from "./support/page-chrome";

function getUniqueFolderName(testTitle: string) {
  return getPrefixedValue("flashcard-folder", testTitle);
}

function getUniqueFlashcardFront(testTitle: string) {
  return getPrefixedValue("flashcard-front", testTitle).replace(
    /[a-z0-9]{6}$/,
    (suffix) => suffix.replaceAll("x", "q"),
  );
}

function getUniqueFlashcardBack(testTitle: string) {
  return getPrefixedValue("flashcard-back", testTitle).replace(
    /[a-z0-9]{6}$/,
    (suffix) => suffix.replaceAll("x", "q"),
  );
}

function escapeRegex(value: string) {
  return value.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);
}

async function openFlashcardsPage(page: Page, folderId?: string) {
  await page.goto(getFlashcardsHref({ folderId }));
  await expect(breadcrumbCurrent(page, "Flashcards")).toBeVisible();
}

async function openReviewSession(page: Page, folderId: string) {
  await page.goto(getReviewSessionHref(folderId));
}

function getSessionFolderLabel(page: Page, folderName: string) {
  return page
    .locator("p")
    .filter({ hasText: new RegExp(`^${escapeRegex(folderName)}$`) })
    .last();
}

async function fillRichTextEditor(editor: Locator, value: string) {
  await expect(editor).toBeVisible();
  await editor.click();
  await editor.press("Control+A");
  await editor.press("Backspace");
  await editor.pressSequentially(value);
}

async function openCreateFlashcardDialog(page: Page) {
  await page
    .getByRole("button", { name: "Create flashcard", exact: true })
    .click();

  return page.getByRole("dialog", { name: "Create flashcard" });
}

async function createFlashcardFromManageDialog(
  page: Page,
  front: string,
  back: string,
) {
  const createDialog = await openCreateFlashcardDialog(page);
  await fillRichTextEditor(
    createDialog.locator("#form-create-flashcard-front"),
    front,
  );
  await fillRichTextEditor(
    createDialog.locator("#form-create-flashcard-back"),
    back,
  );
  await createDialog
    .getByRole("button", { name: "Create", exact: true })
    .click();
  // The dialog stays open for the next card and clears the front once saved;
  // the table behind it is inert until it closes.
  await expect(
    createDialog.locator("#form-create-flashcard-front"),
  ).not.toContainText(front);
  await page.keyboard.press("Escape");
  await expect(createDialog).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: front, exact: true }).first(),
  ).toBeVisible();
}

async function openFlashcardDetailFromManage(
  page: Page,
  front: string,
  folderId: string,
) {
  const frontPreview = page
    .getByRole("link", { name: front, exact: true })
    .first();
  await expect(frontPreview).toBeVisible();
  await Promise.all([
    page.waitForURL(new RegExp(`/flashcards/[^?]+\\?folderId=${folderId}$`)),
    frontPreview.click(),
  ]);
  await expect(page.locator("#form-edit-flashcard-front")).toContainText(front);
}

test("a slow save cannot discard further typing in the card editor", async ({
  page,
  e2eUser,
}) => {
  const name = getUniqueFolderName("slow-create");
  const folder = await createFolder(e2eUser.userId, name);
  const release = Promise.withResolvers<void>();
  try {
    await openFlashcardsPage(page, folder.id);
    const dialog = await openCreateFlashcardDialog(page);
    const front = dialog.locator("#form-create-flashcard-front");
    await fillRichTextEditor(front, "Planet");
    await fillRichTextEditor(
      dialog.locator("#form-create-flashcard-back"),
      "Earth",
    );
    await page.route("**/flashcards?*", async (route) => {
      if (route.request().method() === "POST") await release.promise;
      await route.continue();
    });
    const create = dialog.getByRole("button", { name: "Create", exact: true });
    await create.click();
    await expect(create).toBeDisabled();
    await front.focus();
    await page.keyboard.type("Extra");
    await expect(front).toHaveText("Planet");
    release.resolve();
    await expect(front).toHaveText("");
    await front.focus();
    await page.keyboard.type("Next");
    await expect(front).toHaveText("Next");
  } finally {
    release.resolve();
    await page.unrouteAll({ behavior: "wait" });
    await clearUserFoldersByNames(e2eUser.userId, [name]);
  }
});

test("can create and open a flashcard", async ({ page, e2eUser }) => {
  const folderName = getUniqueFolderName("create-open");
  const flashcardFront = getUniqueFlashcardFront("create-open");
  const flashcardBack = getUniqueFlashcardBack("create-open");

  await clearUserFoldersByNames(e2eUser.userId, [folderName]);

  try {
    const folder = await createFolder(e2eUser.userId, folderName);

    await openFlashcardsPage(page, folder.id);
    await createFlashcardFromManageDialog(page, flashcardFront, flashcardBack);

    await openFlashcardDetailFromManage(page, flashcardFront, folder.id);
    await expect(page.getByText("Front", { exact: true })).toBeVisible();
    await expect(page.getByText("Back", { exact: true })).toBeVisible();
    await expect(breadcrumbCurrent(page, folderName)).toBeVisible();
    await expect(page.getByText(flashcardBack).first()).toBeVisible();
  } finally {
    await clearUserFoldersByNames(e2eUser.userId, [folderName]);
  }
});

test("can edit a flashcard", async ({ page, e2eUser }) => {
  const folderName = getUniqueFolderName("edit");
  const initialFront = getUniqueFlashcardFront("edit-initial");
  const initialBack = getUniqueFlashcardBack("edit-initial");
  const updatedFront = getUniqueFlashcardFront("edit-updated");
  const updatedBack = getUniqueFlashcardBack("edit-updated");

  await clearUserFoldersByNames(e2eUser.userId, [folderName]);

  try {
    const folder = await createFolder(e2eUser.userId, folderName);
    const flashcard = await createFlashcardForFolder(
      e2eUser.userId,
      folder.id,
      initialFront,
      initialBack,
    );

    await page.goto(`/flashcards/${flashcard.id}`);
    await expect(page.locator("#form-edit-flashcard-front")).toContainText(
      initialFront,
    );

    const savePromise = page.waitForResponse(
      (response) =>
        response.request().method() === "POST" &&
        /\/flashcards\/.+/.test(response.url()) &&
        response.status() === 200,
    );

    await fillRichTextEditor(
      page.locator("#form-edit-flashcard-front"),
      updatedFront,
    );
    await fillRichTextEditor(
      page.locator("#form-edit-flashcard-back"),
      updatedBack,
    );
    await savePromise;

    await page.reload();
    await expect(page.locator("#form-edit-flashcard-front")).toContainText(
      updatedFront,
    );
    await expect(page.locator("#form-edit-flashcard-back")).toContainText(
      updatedBack,
    );
  } finally {
    await clearUserFoldersByNames(e2eUser.userId, [folderName]);
  }
});

test("can delete a flashcard", async ({ page, e2eUser }) => {
  const folderName = getUniqueFolderName("delete");
  const flashcardFront = getUniqueFlashcardFront("delete");
  const flashcardBack = getUniqueFlashcardBack("delete");

  await clearUserFoldersByNames(e2eUser.userId, [folderName]);

  try {
    const folder = await createFolder(e2eUser.userId, folderName);
    const flashcard = await createFlashcardForFolder(
      e2eUser.userId,
      folder.id,
      flashcardFront,
      flashcardBack,
    );

    await page.goto(`/flashcards/${flashcard.id}`);
    await expect(page.locator("#form-edit-flashcard-front")).toContainText(
      flashcardFront,
    );

    await page
      .getByRole("button", { name: "Open flashcard actions", exact: true })
      .click();
    await page.getByRole("menuitem", { name: "Delete", exact: true }).click();
    const deleteDialog = page.getByRole("dialog", { name: "Delete flashcard" });
    await deleteDialog
      .getByRole("button", { name: "Delete", exact: true })
      .click();

    await expect(deleteDialog).toHaveCount(0);
    await expect(page).toHaveURL(/\/flashcards$/);
    await openFlashcardsPage(page, folder.id);
    await expect(page.getByText(flashcardFront, { exact: true })).toHaveCount(
      0,
    );
  } finally {
    await clearUserFoldersByNames(e2eUser.userId, [folderName]);
  }
});

test("review with nothing due opens on the caught-up state", async ({
  page,
  e2eUser,
}) => {
  const folderName = getUniqueFolderName("empty-scope");

  await clearUserFoldersByNames(e2eUser.userId, [folderName]);

  try {
    const folder = await createFolder(e2eUser.userId, folderName);

    // Open review first: with no earlier page, exit lands on the scoped list.
    await openReviewSession(page, folder.id);
    await expect(
      page.getByRole("heading", { name: "All caught up" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Exit review" }).click();
    await expect(page).toHaveURL(
      new RegExp(`/flashcards\\?folderId=${folder.id}$`),
    );
    await expect(
      page
        .getByRole("navigation", { name: "Sections" })
        .getByRole("link", { name: /^Review/ }),
    ).toHaveAttribute("href", "/review");
  } finally {
    await clearUserFoldersByNames(e2eUser.userId, [folderName]);
  }
});

test("can search folder-scoped manage flashcards without hanging", async ({
  page,
  e2eUser,
}) => {
  const folderName = getUniqueFolderName("manage-search");
  const matchingFront = getUniqueFlashcardFront("manage-search-match");
  const matchingBack = getUniqueFlashcardBack("manage-search-match");
  const otherFront = getUniqueFlashcardFront("manage-search-other");
  const otherBack = getUniqueFlashcardBack("manage-search-other");
  const searchTerm = "manage-search-match";

  await clearUserFoldersByNames(e2eUser.userId, [folderName]);

  try {
    const folder = await createFolder(e2eUser.userId, folderName);
    await createFlashcardForFolder(
      e2eUser.userId,
      folder.id,
      matchingFront,
      matchingBack,
    );
    await createFlashcardForFolder(
      e2eUser.userId,
      folder.id,
      otherFront,
      otherBack,
    );

    await openFlashcardsPage(page, folder.id);
    await page
      .getByRole("textbox", { name: "Search flashcards" })
      .fill(searchTerm);

    await expect(page).toHaveURL(
      new RegExp(`search=${escapeRegex(searchTerm)}`),
    );
    await expect(
      page.getByTestId("flashcards-manage-table-loading"),
    ).toHaveCount(0);
    await expect(
      page.getByRole("link", { name: matchingFront, exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: otherFront, exact: true }),
    ).toHaveCount(0);
  } finally {
    await clearUserFoldersByNames(e2eUser.userId, [folderName]);
  }
});

test("can enter, reload, and exit a review session", async ({
  page,
  e2eUser,
}) => {
  const folderName = getUniqueFolderName("review-session");
  const flashcardFront = getUniqueFlashcardFront("review-session");
  const flashcardBack = getUniqueFlashcardBack("review-session");

  await clearUserFoldersByNames(e2eUser.userId, [folderName]);

  try {
    const folder = await createFolder(e2eUser.userId, folderName);
    await createFlashcardForFolder(
      e2eUser.userId,
      folder.id,
      flashcardFront,
      flashcardBack,
    );

    await openReviewSession(page, folder.id);

    await expect(page.getByText(/^\d+ left$/).first()).toBeVisible();
    await expect(getSessionFolderLabel(page, folderName)).toBeVisible();
    await expect(page.getByText(flashcardFront)).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`/review\\?folderId=${folder.id}`));

    await page.reload();
    await expect(page.getByText(flashcardFront)).toBeVisible();

    await page.getByRole("button", { name: "Exit review" }).click();
    await expect(breadcrumbCurrent(page, "Flashcards")).toBeVisible();
  } finally {
    await clearUserFoldersByNames(e2eUser.userId, [folderName]);
  }
});

function rectOf(locator: Locator) {
  return locator.evaluate((el) => {
    const { top, bottom } = el.getBoundingClientRect();
    return { top, bottom };
  });
}

test("a phone keeps a short answer close to its question", async ({
  page,
  e2eUser,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const folderName = getUniqueFolderName("short-review");
  const folder = await createFolder(e2eUser.userId, folderName);
  try {
    const front = "Which planet has the shortest year?";
    await createFlashcardForFolder(e2eUser.userId, folder.id, front, "Mercury");
    await openReviewSession(page, folder.id);
    const reveal = page.getByRole("button", { name: "Show answer" });
    const revealBottom = (await rectOf(reveal)).bottom;
    await reveal.click();
    const question = page.getByText(front, { exact: true });
    const answer = page.getByText("Mercury", { exact: true });
    await expect(answer).toBeInViewport({ ratio: 1 });
    await expect(question).toBeInViewport({ ratio: 1 });
    const gap = (await rectOf(answer)).top - (await rectOf(question)).bottom;
    expect(gap).toBeGreaterThan(0);
    expect(gap).toBeLessThan(100);
    const good = page.getByRole("button", { name: "Good", exact: true });
    const gradeBottom = (await rectOf(good)).bottom;
    expect(gradeBottom).toBeCloseTo(revealBottom, 0);
    expect(gradeBottom).toBeGreaterThan(800);
  } finally {
    await clearUserFoldersByNames(e2eUser.userId, [folderName]);
  }
});

test("a long list scrolls with the card and keeps the grades in reach", async ({
  page,
  e2eUser,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const folderName = getUniqueFolderName("phone-review");
  const folder = await createFolder(e2eUser.userId, folderName);
  try {
    await createFlashcardForFolder(
      e2eUser.userId,
      folder.id,
      getUniqueFlashcardFront("phone-review"),
      `<ul>${"<li>One observation per line</li>".repeat(35)}<li>Final observation</li></ul>`,
    );
    await openReviewSession(page, folder.id);
    const reveal = page.getByRole("button", { name: "Show answer" });
    await expect(reveal).toBeInViewport({ ratio: 1 });
    await reveal.click();
    await expect(
      page.getByRole("heading", { name: "Back", exact: true }),
    ).toBeInViewport({ ratio: 1 });
    const end = page.getByText("Final observation");
    await expect(end).not.toBeInViewport();
    const first = page.getByRole("listitem").first();
    await first.hover();
    await page.mouse.wheel(0, 3000);
    await expect(end).toBeInViewport({ ratio: 1 });
    await expect(
      page.getByRole("heading", { name: "Back", exact: true }),
    ).not.toBeInViewport();
    for (const name of ["Again", "Hard", "Good", "Easy"]) {
      await expect(
        page.getByRole("button", { name, exact: true }),
      ).toBeInViewport({ ratio: 1 });
    }
  } finally {
    await clearUserFoldersByNames(e2eUser.userId, [folderName]);
  }
});

test("can complete a review session", async ({ page, e2eUser }) => {
  const folderName = getUniqueFolderName("focus-review");
  const flashcardFront = getUniqueFlashcardFront("focus-review");
  const flashcardBack = getUniqueFlashcardBack("focus-review");

  await clearUserFoldersByNames(e2eUser.userId, [folderName]);

  try {
    const folder = await createFolder(e2eUser.userId, folderName);
    await createFlashcardForFolder(
      e2eUser.userId,
      folder.id,
      flashcardFront,
      flashcardBack,
    );

    await page.goto("/home");
    await openFolderSidebarActions(page, folderName);
    await expect(
      page.getByRole("menuitem", { name: "Manage flashcards" }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await getFolderSidebarRow(page, folderName)
      .getByRole("link", { name: "Review 1 due card in this folder" })
      .click();
    await expect(page).toHaveURL(
      new RegExp(`${escapeRegex(getReviewSessionHref(folder.id))}$`),
    );

    await expect(page.getByText(flashcardFront)).toBeVisible();
    await page.getByRole("button", { name: "Show answer" }).click();
    await expect(page.getByText(flashcardBack)).toBeVisible();
    await page.getByRole("button", { name: /Easy/i }).click();

    await expect(page.getByText("All caught up")).toBeVisible();
    await expect(page.getByText(/1 review done/)).toBeVisible();
    await page.getByRole("button", { name: "Exit review" }).click();
    const activity = page.getByRole("region", { name: "Flashcard activity" });
    const days = activity
      .getByRole("list", { name: "Reviews by day" })
      .getByRole("button");
    const tooltip = page.getByRole("tooltip");
    await days.last().focus();
    await expect(tooltip).toHaveText(/, [1-9]\d* reviews?$/);
    await page.keyboard.press("Escape");
    await expect(tooltip).toBeHidden();

    // Moving straight to the next bar must replace the previous date. The
    // old tooltip may still be fading out, so look for the new one by name.
    for (const day of [days.first(), days.nth(1)]) {
      const date = (await day.getAttribute("aria-label")) ?? "";
      await day.hover();
      await expect(page.getByRole("tooltip", { name: date })).toBeVisible();
    }
    await expect(tooltip).toHaveCount(1);
  } finally {
    await clearUserFoldersByNames(e2eUser.userId, [folderName]);
  }
});

test("new cards per day caps the new cards a review session starts", async ({
  page,
  e2eUser,
}) => {
  const folderName = getUniqueFolderName("new-card-limit");
  const firstFront = getUniqueFlashcardFront("new-card-limit-first");
  const secondFront = getUniqueFlashcardFront("new-card-limit-second");

  await clearUserFoldersByNames(e2eUser.userId, [folderName]);

  try {
    const folder = await createFolder(e2eUser.userId, folderName);
    await createFlashcardForFolder(
      e2eUser.userId,
      folder.id,
      firstFront,
      getUniqueFlashcardBack("new-card-limit-first"),
    );
    await createFlashcardForFolder(
      e2eUser.userId,
      folder.id,
      secondFront,
      getUniqueFlashcardBack("new-card-limit-second"),
    );

    // Other tests start new cards for this user too; allow exactly one more.
    const allowOneMore = (await countNewCardsStartedToday(e2eUser.userId)) + 1;
    await page.goto("/flashcards?settings=flashcards");
    const dialog = page.getByRole("dialog");
    const limit = dialog.getByLabel("New cards per day");
    await limit.fill(String(allowOneMore));
    await limit.press("Enter");
    await expect
      .poll(() => readNewCardsPerDay(e2eUser.userId))
      .toBe(allowOneMore);
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);

    await openReviewSession(page, folder.id);
    await expect(page.getByText("1 left", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Show answer" }).click();
    await page.getByRole("button", { name: /Easy/i }).click();

    await expect(page.getByText("All caught up")).toBeVisible();
  } finally {
    await setNewCardsPerDay(e2eUser.userId, LIMITS.newCardsPerDayMax);
    await clearUserFoldersByNames(e2eUser.userId, [folderName]);
  }
});

test("review respects folder scope", async ({ page, e2eUser }) => {
  const dueFolderName = getUniqueFolderName("scope-actions-due");
  const otherFolderName = getUniqueFolderName("scope-actions-other");
  const dueFront = getUniqueFlashcardFront("scope-actions-due");
  const dueBack = getUniqueFlashcardBack("scope-actions-due");
  const otherFront = getUniqueFlashcardFront("scope-actions-other");
  const otherBack = getUniqueFlashcardBack("scope-actions-other");

  await clearUserFoldersByNames(e2eUser.userId, [
    dueFolderName,
    otherFolderName,
  ]);

  try {
    const dueFolder = await createFolder(e2eUser.userId, dueFolderName);
    const otherFolder = await createFolder(e2eUser.userId, otherFolderName);
    await createFlashcardForFolder(
      e2eUser.userId,
      dueFolder.id,
      dueFront,
      dueBack,
    );
    await createFlashcardForFolder(
      e2eUser.userId,
      otherFolder.id,
      otherFront,
      otherBack,
    );

    await openReviewSession(page, dueFolder.id);
    await expect(page.getByText(dueFront, { exact: true })).toBeVisible();
    await expect(page.getByText(otherFront, { exact: true })).toHaveCount(0);
  } finally {
    await clearUserFoldersByNames(e2eUser.userId, [
      dueFolderName,
      otherFolderName,
    ]);
  }
});

test("study later defers a card in review and lists it in manage", async ({
  page,
  e2eUser,
}) => {
  const folderName = getUniqueFolderName("study-later");
  const deferredFront = getUniqueFlashcardFront("study-later-deferred");
  const otherFront = getUniqueFlashcardFront("study-later-other");

  await clearUserFoldersByNames(e2eUser.userId, [folderName]);

  try {
    const folder = await createFolder(e2eUser.userId, folderName);
    await createFlashcardForFolder(
      e2eUser.userId,
      folder.id,
      deferredFront,
      getUniqueFlashcardBack("study-later-deferred"),
      new Date(Date.now() - 2 * 60 * 1000),
    );
    await createFlashcardForFolder(
      e2eUser.userId,
      folder.id,
      otherFront,
      getUniqueFlashcardBack("study-later-other"),
      new Date(Date.now() - 60 * 1000),
    );

    await openReviewSession(page, folder.id);
    await expect(page.getByText(deferredFront)).toBeVisible();

    // The mark saves in the background; reload only once it has landed.
    const markSaved = page.waitForResponse(
      (response) =>
        response.request().method() === "POST" &&
        new URL(response.url()).pathname === "/review" &&
        response.status() === 200,
    );
    await page.getByRole("button", { name: "Open review actions" }).click();
    await page.getByRole("menuitemcheckbox", { name: "Study later" }).click();
    await expect(page.getByText(otherFront)).toBeVisible();
    await markSaved;

    await page.reload();
    await expect(page.getByText(otherFront)).toBeVisible();
    await page.getByRole("button", { name: "Show answer" }).click();
    await page.getByRole("button", { name: /Easy/i }).click();
    await expect(page.getByText(deferredFront)).toBeVisible();
    await page.getByRole("button", { name: "Exit review" }).click();
    await expect(breadcrumbCurrent(page, "Flashcards")).toBeVisible();

    await openFlashcardsPage(page, folder.id);
    await page.getByRole("combobox", { name: "Show cards" }).click();
    await page.getByRole("option", { name: "Study later" }).click();
    await expect(page).toHaveURL(/filter=studyLater/);
    const deferredRow = page.getByRole("row").filter({
      has: page.getByRole("link", { name: deferredFront, exact: true }),
    });
    await expect(deferredRow).toBeVisible();
    await expect(
      page.getByRole("link", { name: otherFront, exact: true }),
    ).toHaveCount(0);

    await deferredRow
      .getByRole("link", { name: deferredFront, exact: true })
      .click();
    await expect(page.locator("#form-edit-flashcard-front")).toContainText(
      deferredFront,
    );
    await page.getByRole("button", { name: "Open flashcard actions" }).click();
    await expect(
      page.getByRole("menuitemcheckbox", { name: "Study later" }),
    ).toBeChecked();
    await page.keyboard.press("Escape");
    await page.goBack();
    await expect(deferredRow).toBeVisible();

    // Row actions only take pointer events while the row is hovered.
    await deferredRow.hover();
    await deferredRow
      .getByRole("button", { name: "Open flashcard actions" })
      .click();
    await page
      .getByRole("menuitemcheckbox", { name: "Study later", checked: true })
      .click();
    await expect(
      page.getByRole("link", { name: deferredFront, exact: true }),
    ).toHaveCount(0);
  } finally {
    await clearUserFoldersByNames(e2eUser.userId, [folderName]);
  }
});

test("returns to the same flashcard results from a card or browser history", async ({
  page,
  e2eUser,
}) => {
  const name = getUniqueFolderName("results");
  const folder = await createFolder(e2eUser.userId, name);
  try {
    for (let n = 0; n < 20; n++) {
      await createFlashcardForFolder(
        e2eUser.userId,
        folder.id,
        `Atlas ${n} ${name}`,
        "Map",
      );
    }
    await page.setViewportSize({ width: 1000, height: 430 });
    const next = page.getByRole("button", { name: "Next", exact: true });
    const scripts = Promise.withResolvers<void>();
    await page.route("**/_next/static/**/*.js*", async (route) => {
      await scripts.promise;
      await route.continue();
    });
    try {
      await page.goto(
        `/flashcards?folderId=${folder.id}&search=Atlas&search=ignored&filter=all&pageSize=10`,
        { waitUntil: "commit" },
      );
      await expect(next).toBeVisible();
      await expect(next).toBeDisabled();
    } finally {
      scripts.resolve();
    }
    await page.unrouteAll({ behavior: "wait" });
    const search = page.getByRole("textbox", { name: "Search flashcards" });
    await expect(search).toHaveValue("Atlas");
    await next.click();
    await expect(page).toHaveURL(/page=2/);
    const results = page.url();
    await page.reload();
    await expect(
      page.getByRole("status").filter({ hasText: "Page 2 of 2" }),
    ).toBeVisible();
    const card = page.getByRole("link", { name: /^Atlas / }).last();
    await card.scrollIntoViewIfNeeded();
    const title = await card.textContent();
    if (!title) throw new Error("Missing flashcard title");
    for (const viaBreadcrumb of [true, false]) {
      await card.click();
      const back = page
        .getByRole("navigation", { name: "Breadcrumb" })
        .getByRole("link", { name: "Flashcards" });
      await expect(back).toBeVisible();
      if (viaBreadcrumb) await back.click();
      else await page.goBack();
      await expect(page).toHaveURL(results);
      await expect(search).toHaveValue("Atlas");
      await expect(card).toHaveText(title);
      await expect(card).toBeInViewport();
    }
    await search.fill("Map");
    await expect(page).toHaveURL(
      `/flashcards?folderId=${folder.id}&search=Map&filter=all&pageSize=10`,
    );
    await page.getByRole("button", { name: "Show all folders" }).click();
    await expect(page).toHaveURL(
      "/flashcards?search=Map&filter=all&pageSize=10",
    );
  } finally {
    await clearUserFoldersByNames(e2eUser.userId, [name]);
  }
});

test("the Flashcards sidebar link opens the default list even from a filtered list", async ({
  page,
}) => {
  await page.goto("/flashcards?search=Atlas&filter=all");
  const search = page.getByRole("textbox", { name: "Search flashcards" });
  await expect(search).toHaveValue("Atlas");
  await page
    .getByRole("navigation", { name: "Sections" })
    .getByRole("link", { name: "Flashcards" })
    .click();
  await expect(page).toHaveURL(/\/flashcards$/);
  await expect(search).toHaveValue("");
  await expect(page.getByRole("combobox", { name: "Show cards" })).toHaveText(
    "Active",
  );
});
