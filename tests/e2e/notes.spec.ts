import type { Locator, Page } from "@playwright/test";
import { getNoteConnectionsForUser } from "@/features/notes/queries";
import { getNoteDetailHref } from "@/lib/navigation/detail-page-back-link";
import {
  LAST_DOCUMENT_COOKIE,
  serializeLastDocument,
} from "@/lib/navigation/last-document";
import { testDocumentHtml } from "@/test/document";
import { expectNoDocumentOpen } from "./support/app-shell";
import { expect, test } from "./support/authenticated-test";
import { getPrefixedValue } from "./support/data";
import {
  clearUserFoldersByNames,
  createFolder,
  createNote,
  ensureApprovedE2EWorkerUser,
  getNoteById,
  updateNoteContent,
} from "./support/db";
import {
  clickFolderMenuItem,
  expandFolderSidebarRow,
  openFolderInSidebar,
} from "./support/folders";
import { renameOpenNote } from "./support/notes";

function escapeRegex(value: string) {
  return value.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);
}

function getUniqueFolderName(testTitle: string) {
  return getPrefixedValue("note-folder", testTitle);
}

function getUniqueNoteTitle(testTitle: string) {
  return getPrefixedValue("note", testTitle);
}

async function createNoteFromDialog(page: Page, title: string) {
  const createDialog = page.getByRole("dialog", { name: "Create note" });
  await createDialog.locator("#form-create-note-title-input").fill(title);
  await createDialog.getByRole("button", { name: "Create note" }).click();
  await expect(createDialog).toHaveCount(0);
}

async function openNoteDetailByTitle(page: Page, noteTitle: string) {
  const noteLink = page
    .getByRole("link", { name: noteTitle, exact: true })
    .first();
  await expect(noteLink).toBeVisible();
  const noteHref = await noteLink.getAttribute("href");
  expect(noteHref).toBeTruthy();

  await expect(noteLink).toHaveAttribute("href", noteHref ?? "");
  const noteUrlPattern = new RegExp(`${escapeRegex(noteHref ?? "")}$`);
  await Promise.all([page.waitForURL(noteUrlPattern), noteLink.click()]);
  await expect(page).toHaveURL(noteUrlPattern);

  await expect(
    page.getByRole("heading", { level: 1, name: noteTitle, exact: true }),
  ).toBeVisible();
}

async function openNoteActions(page: Page) {
  await page
    .getByRole("main")
    .getByRole("button", { name: "Open note actions", exact: true })
    .click();
}

async function clickFolderNewNote(page: Page, folderName: string) {
  await clickFolderMenuItem(page, folderName, "Create note");
}

async function createSidebarNote(
  page: Page,
  folderName: string,
  title: string,
) {
  // Notes are created from the left-menu folder tree.
  await clickFolderNewNote(page, folderName);
  const createDialog = page.getByRole("dialog", { name: "Create note" });
  await createDialog.locator("#form-create-note-title-input").fill(title);
  await createDialog.getByRole("button", { name: "Create note" }).click();
  await expect(createDialog).toHaveCount(0);
  await expect(
    page.getByRole("heading", { level: 1, name: title, exact: true }),
  ).toBeVisible();
}

test("can create and open a note", async ({ page, e2eUser }) => {
  const user = e2eUser;
  const folderName = getUniqueFolderName("create-open");
  const noteTitle = getUniqueNoteTitle("create-open");
  const noteContent = "Cell membranes regulate transport and communication.";

  await clearUserFoldersByNames(user.userId, [folderName]);

  try {
    await createFolder(user.userId, folderName);
    await openFolderInSidebar(page, folderName);

    await clickFolderNewNote(page, folderName);
    await createNoteFromDialog(page, noteTitle);

    await expect(page).toHaveURL(/\/folders\/.+\/documents\/notes\/.+$/);
    await expect(
      page.getByRole("heading", { level: 1, name: noteTitle, exact: true }),
    ).toBeVisible();
    await page.locator("#form-edit-note-content").click();
    await page.keyboard.type(noteContent);
    await expect(page.getByText(noteContent)).toBeVisible();
  } finally {
    await clearUserFoldersByNames(user.userId, [folderName]);
  }
});

test("reopens the last opened note from the root route", async ({
  page,
  e2eUser,
}) => {
  const user = e2eUser;
  const folderName = getUniqueFolderName("reopen");
  const noteTitle = getUniqueNoteTitle("reopen");

  await clearUserFoldersByNames(user.userId, [folderName]);

  try {
    const createdFolder = await createFolder(user.userId, folderName);
    const note = await createNote(
      user.userId,
      createdFolder.id,
      noteTitle,
      "Reopen me",
    );

    await page.goto("/");
    await expectNoDocumentOpen(page);

    await page.goto(getNoteDetailHref(createdFolder.id, note.id));
    await expect(
      page.getByRole("heading", { level: 1, name: noteTitle, exact: true }),
    ).toBeVisible();
    // The cookie is saved by a Server Action the page doesn't wait for.
    await expect
      .poll(async () =>
        (await page.context().cookies()).some(
          ({ name, value }) =>
            name === LAST_DOCUMENT_COOKIE &&
            decodeURIComponent(value) ===
              serializeLastDocument({ kind: "note", id: note.id }),
        ),
      )
      .toBe(true);

    await page.getByRole("link", { name: "Home", exact: true }).click();
    await expect(page).toHaveURL(/\/home$/);
    await page.getByRole("link", { name: "Reopen document" }).click();
    await expect(
      page.getByRole("heading", { level: 1, name: noteTitle, exact: true }),
    ).toBeVisible();

    await page.goto("/");
    await expect(page).toHaveURL(
      new RegExp(
        `${escapeRegex(getNoteDetailHref(createdFolder.id, note.id))}$`,
      ),
    );
  } finally {
    await clearUserFoldersByNames(user.userId, [folderName]);
  }
});

test("can edit a note", async ({ page, e2eUser }) => {
  const user = e2eUser;
  const folderName = getUniqueFolderName("edit");
  const initialTitle = getUniqueNoteTitle("edit-initial");
  const updatedTitle = getUniqueNoteTitle("edit-updated");
  const updatedContent = "Updated content for note edit validation.";

  await clearUserFoldersByNames(user.userId, [folderName]);

  try {
    const createdFolder = await createFolder(user.userId, folderName);

    const createdNote = await createNote(
      user.userId,
      createdFolder.id,
      initialTitle,
      "Initial",
    );

    await openFolderInSidebar(page, folderName);
    await expandFolderSidebarRow(page, folderName);
    await openNoteDetailByTitle(page, initialTitle);

    await renameOpenNote(page, updatedTitle);
    await expect
      .poll(async () => {
        const editedNote = await getNoteById(user.userId, createdNote.id);
        return editedNote?.title;
      })
      .toBe(updatedTitle);

    await page.locator("#form-edit-note-content").click();
    await page.keyboard.press("ControlOrMeta+A");
    await page.keyboard.type(updatedContent);
    await expect
      .poll(async () => {
        const editedNote = await getNoteById(user.userId, createdNote.id);
        return editedNote?.content ? testDocumentHtml(editedNote.content) : "";
      })
      .toContain(updatedContent);

    await page.reload();
    await expect(
      page.getByRole("heading", { level: 1, name: updatedTitle, exact: true }),
    ).toBeVisible();
    await expect(page.getByText(updatedContent)).toBeVisible();
  } finally {
    await clearUserFoldersByNames(user.userId, [folderName]);
  }
});

test("can create a title-only note from detail sidebar", async ({
  page,
  e2eUser,
}) => {
  const user = e2eUser;
  const folderName = getUniqueFolderName("sidebar-create");
  const initialTitle = getUniqueNoteTitle("sidebar-create-initial");
  const newTitle = getUniqueNoteTitle("sidebar-create-new");

  await clearUserFoldersByNames(user.userId, [folderName]);

  try {
    const createdFolder = await createFolder(user.userId, folderName);

    await createNote(user.userId, createdFolder.id, initialTitle, "Initial");

    await openFolderInSidebar(page, folderName);
    await expandFolderSidebarRow(page, folderName);
    await openNoteDetailByTitle(page, initialTitle);
    await createSidebarNote(page, folderName, newTitle);

    await expect(page).toHaveURL(/\/folders\/.+\/documents\/notes\/.+$/);
    await expect(page.locator("#form-edit-note-content")).toBeVisible();
  } finally {
    await clearUserFoldersByNames(user.userId, [folderName]);
  }
});

test("can delete a note", async ({ page, e2eUser }) => {
  const user = e2eUser;
  const folderName = getUniqueFolderName("delete");
  const noteTitle = getUniqueNoteTitle("delete");

  await clearUserFoldersByNames(user.userId, [folderName]);

  try {
    const createdFolder = await createFolder(user.userId, folderName);

    await createNote(
      user.userId,
      createdFolder.id,
      noteTitle,
      "Delete from detail page",
    );

    await openFolderInSidebar(page, folderName);
    await expandFolderSidebarRow(page, folderName);
    await openNoteDetailByTitle(page, noteTitle);

    await openNoteActions(page);
    await page.getByRole("menuitem", { name: "Delete", exact: true }).click();
    const deleteDialog = page.getByRole("dialog", { name: "Delete note" });
    await deleteDialog.getByRole("button", { name: "Delete" }).click();

    await expect(deleteDialog).toHaveCount(0);
    await expectNoDocumentOpen(page);
    await expect(
      page.getByRole("link", { name: noteTitle, exact: true }),
    ).toHaveCount(0);
  } finally {
    await clearUserFoldersByNames(user.userId, [folderName]);
  }
});

test("links notes with [[, follows the link, and tracks backlinks and renames", async ({
  page,
  e2eUser,
}) => {
  const folderName = getUniqueFolderName("note-links");
  const sourceTitle = getUniqueNoteTitle("link-source");
  const targetTitle = getUniqueNoteTitle("link-target");
  const renamedTitle = getUniqueNoteTitle("link-renamed");
  const otherUser = await ensureApprovedE2EWorkerUser(900);
  const otherFolderName = getUniqueFolderName("note-links-other");

  await clearUserFoldersByNames(e2eUser.userId, [folderName]);
  await clearUserFoldersByNames(otherUser.userId, [otherFolderName]);

  try {
    const folder = await createFolder(e2eUser.userId, folderName);
    const source = await createNote(e2eUser.userId, folder.id, sourceTitle, "");
    const target = await createNote(e2eUser.userId, folder.id, targetTitle, "");

    await page.goto(getNoteDetailHref(folder.id, source.id));
    await page.locator("#form-edit-note-content").click();
    await page.keyboard.type(`[[${targetTitle}`);
    await page.getByRole("option", { name: targetTitle }).click();

    const chip = page
      .locator("#form-edit-note-content")
      .getByRole("link", { name: targetTitle });
    await expect(chip).toBeVisible();
    await expect
      .poll(async () => {
        const content = (await getNoteById(e2eUser.userId, source.id))?.content;
        return content ? testDocumentHtml(content) : "";
      })
      .toContain(`data-note-id="${target.id}"`);

    await chip.click();
    await expect(page).toHaveURL(
      new RegExp(`${escapeRegex(getNoteDetailHref(folder.id, target.id))}$`),
    );
    const linkedFrom = page.getByRole("region", { name: "Linked from" });
    await expect(
      linkedFrom.getByRole("link", { name: sourceTitle }),
    ).toBeVisible();

    await renameOpenNote(page, renamedTitle);
    await expect
      .poll(async () => (await getNoteById(e2eUser.userId, target.id))?.title)
      .toBe(renamedTitle);

    await expect
      .poll(
        async () =>
          (await getNoteConnectionsForUser(e2eUser.userId, source.id))
            ?.outgoing,
      )
      .toEqual([{ id: target.id, title: renamedTitle, folderId: folder.id }]);
    await page.goto(getNoteDetailHref(folder.id, source.id));
    await expect(
      page
        .locator("#form-edit-note-content")
        .getByRole("link", { name: renamedTitle }),
    ).toBeVisible();

    // Stored document nodes are the source: other accounts, self-links, and text that only
    // mentions the attribute must not count as backlinks.
    const linkTo = (noteId: string) =>
      `<p><a data-note-id="${noteId}" data-note-link="" href="/notes/${noteId}">x</a></p>`;
    const otherFolder = await createFolder(otherUser.userId, otherFolderName);
    const foreign = await createNote(
      otherUser.userId,
      otherFolder.id,
      "foreign",
      linkTo(target.id),
    );
    await createNote(
      e2eUser.userId,
      folder.id,
      "plain mention",
      "<p>data-note-id</p>",
    );
    await updateNoteContent(e2eUser.userId, target.id, linkTo(target.id));
    const targetView = await getNoteConnectionsForUser(
      e2eUser.userId,
      target.id,
    );
    expect(targetView?.backlinks.map((note) => note.id)).toEqual([source.id]);

    const foreignView = await getNoteConnectionsForUser(
      otherUser.userId,
      foreign.id,
    );
    expect(foreignView?.outgoing).toEqual([]);
    expect(foreignView?.missingIds).toEqual([target.id]);
    expect(
      await getNoteConnectionsForUser(otherUser.userId, target.id),
    ).toBeNull();
  } finally {
    await clearUserFoldersByNames(e2eUser.userId, [folderName]);
    await clearUserFoldersByNames(otherUser.userId, [otherFolderName]);
  }
});

test("keeps the [[ note link menu inside the window, scrollable, attached on scroll, and wired for ARIA", async ({
  page,
  e2eUser,
}) => {
  const folderName = getUniqueFolderName("note-link-picker-placement");
  const prefix = getUniqueNoteTitle("picker-target");
  const sourceTitle = getUniqueNoteTitle("picker-source");
  const longTargetTitle = `${prefix}-long-${"supercalifragilisticexpialidocious".repeat(3)}`;

  await clearUserFoldersByNames(e2eUser.userId, [folderName]);

  async function readBox(locator: Locator) {
    await expect(locator).toBeVisible();
    const box = await locator.boundingBox();
    expect(box).not.toBeNull();
    if (!box) throw new Error("Missing element bounding box");
    return box;
  }

  async function expectMenuInsideViewport() {
    const viewport = page.viewportSize();
    expect(viewport).not.toBeNull();
    if (!viewport) throw new Error("Missing viewport size");
    const menu = page.getByRole("listbox", { name: "Link to note" });
    await expect
      .poll(async () => {
        const box = await menu.boundingBox();
        return (
          box !== null &&
          box.x >= 0 &&
          box.y >= 0 &&
          box.x + box.width <= viewport.width + 1 &&
          box.y + box.height <= viewport.height + 1
        );
      })
      .toBe(true);
    return readBox(menu);
  }

  const anchorBox = () =>
    readBox(page.locator("#form-edit-note-content .suggestion"));

  try {
    const folder = await createFolder(e2eUser.userId, folderName);
    const longBody = Array.from(
      { length: 45 },
      (_, index) => `<p>Paragraph line ${index + 1} for scroll coverage.</p>`,
    ).join("");
    const source = await createNote(
      e2eUser.userId,
      folder.id,
      sourceTitle,
      longBody,
    );
    await Promise.all([
      createNote(e2eUser.userId, folder.id, longTargetTitle, ""),
      ...Array.from({ length: 14 }, (_, index) =>
        createNote(
          e2eUser.userId,
          folder.id,
          `${prefix}-${String(index + 1).padStart(2, "0")}`,
          "",
        ),
      ),
    ]);

    await page.goto(getNoteDetailHref(folder.id, source.id));
    const editor = page.locator("#form-edit-note-content");
    const menu = page.getByRole("listbox", { name: "Link to note" });
    const options = menu.getByRole("option");

    // 1. Near the top: opens below the cursor, bounds height/width, scrolls active option, and follows editor scroll.
    await editor.locator("p").nth(3).click();
    await page.keyboard.press("End");
    await page.keyboard.type(` [[${prefix}`);
    await expect(options).toHaveCount(15);

    const topMenuBox = await expectMenuInsideViewport();
    const topAnchorBox = await anchorBox();
    expect(topMenuBox.y).toBeGreaterThanOrEqual(
      topAnchorBox.y + topAnchorBox.height - 1,
    );
    expect(topMenuBox.width).toBeLessThanOrEqual(290);

    const metrics = await menu.evaluate((element) => ({
      scrollHeight: element.scrollHeight,
      clientHeight: element.clientHeight,
      scrollWidth: element.scrollWidth,
      clientWidth: element.clientWidth,
    }));
    expect(metrics.scrollHeight).toBeGreaterThan(metrics.clientHeight);
    expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1);

    await expect(editor).toBeFocused();
    const menuId = await menu.getAttribute("id");
    expect(menuId).toBeTruthy();
    await expect(editor).toHaveAttribute("aria-controls", menuId ?? "");
    const firstOptionId = await options.first().getAttribute("id");
    await expect(editor).toHaveAttribute(
      "aria-activedescendant",
      firstOptionId ?? "",
    );

    // Wrapping to the last option scrolls it into view inside the menu.
    await page.keyboard.press("ArrowUp");
    const lastOption = options.last();
    const lastOptionId = await lastOption.getAttribute("id");
    await expect(editor).toHaveAttribute(
      "aria-activedescendant",
      lastOptionId ?? "",
    );
    await expect
      .poll(async () => menu.evaluate((element) => element.scrollTop))
      .toBeGreaterThan(0);
    const activeBox = await readBox(lastOption);
    expect(activeBox.y).toBeGreaterThanOrEqual(topMenuBox.y - 1);
    expect(activeBox.y + activeBox.height).toBeLessThanOrEqual(
      topMenuBox.y + topMenuBox.height + 1,
    );

    // Scrolling the editor keeps the menu attached to the typed text.
    const wrapper = page.locator(".tiptap-wrapper");
    await wrapper.evaluate((element) => {
      element.scrollTop += 48;
    });
    await expect
      .poll(async () => {
        const nextAnchor = await anchorBox();
        const nextMenu = await expectMenuInsideViewport();
        return (
          nextMenu.y < topMenuBox.y - 30 &&
          Math.abs(nextMenu.y - (nextAnchor.y + nextAnchor.height + 4)) < 8
        );
      })
      .toBe(true);

    // Escape closes the menu, clears ARIA, and keeps focus in the editor.
    await page.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);
    await expect(editor).toBeFocused();
    await expect(editor).not.toHaveAttribute("aria-controls");
    await expect(editor).not.toHaveAttribute("aria-activedescendant");

    // 2. Near the bottom of a long note: flips above the cursor across results, no-matches, searching, and error states.
    await wrapper.evaluate((element) => {
      element.scrollTop = element.scrollHeight;
    });
    await editor.locator("p").last().click();
    await page.keyboard.press("End");
    await page.keyboard.type(` [[${prefix}`);
    await expect(options).toHaveCount(15);

    async function expectMenuAboveAnchor() {
      await expect
        .poll(async () => {
          const box = await expectMenuInsideViewport();
          const anchor = await anchorBox();
          return box.y + box.height <= anchor.y + 1;
        })
        .toBe(true);
    }

    await expectMenuAboveAnchor();

    // No matches keeps the same above-cursor placement.
    await page.keyboard.type("-nomatch");
    await expect(menu.getByText("No matching notes")).toBeVisible();
    await expectMenuAboveAnchor();

    // Searching and error states also stay above the cursor and inside the viewport.
    let releaseSearch!: () => void;
    const searchGate = new Promise<void>((resolve) => {
      releaseSearch = resolve;
    });
    await page.route("**/api/search*", async (route) => {
      await searchGate;
      await route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({ error: "Search unavailable" }),
      });
    });

    await page.keyboard.type("x");
    await expect(menu.getByRole("status")).toBeVisible();
    await expectMenuAboveAnchor();

    releaseSearch();
    await expect(menu.getByText(/Couldn't search notes/)).toBeVisible();
    await expectMenuAboveAnchor();

    await page.unroute("**/api/search*");
    await page.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);

    // 3. Narrow phone viewport: stays inside the window on every side even near the right edge, and chooses with Tab.
    await page.setViewportSize({ width: 375, height: 667 });
    await page.keyboard.press("Enter");
    await page.keyboard.type(`Near the right edge of a line [[${prefix}`);
    await expect(options).toHaveCount(15);

    const phoneMenuBox = await expectMenuInsideViewport();
    expect(phoneMenuBox.width).toBeLessThanOrEqual(375 - 16);

    // Page scroll keeps the menu attached on mobile.
    const canScrollWindow = await page.evaluate(
      () =>
        document.documentElement.scrollHeight >
        document.documentElement.clientHeight,
    );
    if (canScrollWindow) {
      await page.evaluate(() =>
        window.scrollBy(0, window.scrollY > 0 ? -40 : 40),
      );
      await expect
        .poll(async () => {
          const box = await expectMenuInsideViewport();
          const anchor = await anchorBox();
          const below = Math.abs(box.y - (anchor.y + anchor.height + 4));
          const above = Math.abs(anchor.y - (box.y + box.height + 4));
          return Math.min(below, above);
        })
        .toBeLessThan(8);
    }

    // Tab picks the highlighted note and keeps focus in the editor.
    await page.keyboard.press("Tab");
    await expect(menu).toHaveCount(0);
    await expect(editor).toBeFocused();
    await expect(editor.getByRole("link")).toHaveCount(1);
  } finally {
    await clearUserFoldersByNames(e2eUser.userId, [folderName]);
  }
});
