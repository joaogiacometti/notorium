import { expect, test } from "./support/authenticated-test";
import { runWithCleanup } from "./support/cleanup";
import { listConceptMaps } from "./support/concept-maps";
import { getPrefixedValue } from "./support/data";
import { clearUserFoldersByNames, createFolder } from "./support/db";
import { clickFolderMenuItem, openFolderInSidebar } from "./support/folders";

test("draws a map with mouse and keyboard, keeps it after a reload, and finds it by its words", async ({
  page,
  e2eUser,
}) => {
  const folderName = getPrefixedValue("map-folder", "draw");
  const title = getPrefixedValue("map", "draw");
  await runWithCleanup(async (registerCleanup) => {
    registerCleanup(() =>
      clearUserFoldersByNames(e2eUser.userId, [folderName]),
    );
    await createFolder(e2eUser.userId, folderName);
    await openFolderInSidebar(page, folderName);
    await clickFolderMenuItem(page, folderName, "Create concept map");
    const dialog = page.getByRole("dialog", { name: "Create concept map" });
    await dialog.getByLabel("Title").fill(title);
    await dialog.getByRole("button", { name: "Create concept map" }).click();
    await expect(page).toHaveURL(/\/documents\/maps\//);

    const name = page.getByRole("textbox", { name: "Concept", exact: true });
    const words = page.getByRole("textbox", { name: "Words on the link" });
    const concept = (text: string) =>
      page.locator(".react-flow__node", { hasText: text });

    await page
      .getByRole("toolbar", { name: "Map" })
      .getByRole("button", { name: "Add concept" })
      .click();
    await expect(name).toBeFocused();
    await name.pressSequentially("Rainfall");
    await name.press("Enter");

    // Growing from a concept names it, then asks for the link's words.
    await concept("Rainfall").locator(".react-flow__handle-bottom").click();
    await expect(name).toBeFocused();
    await name.pressSequentially("Flooding");
    await name.press("Enter");
    await expect(words).toBeFocused();
    await words.pressSequentially("causes");
    await words.press("Enter");
    await expect(
      page.getByRole("button", { name: "Link: Rainfall — causes → Flooding" }),
    ).toBeFocused();

    // Dragging a side's plus onto the empty canvas brings a new concept along.
    await concept("Rainfall").hover();
    const dot = concept("Rainfall").locator(".react-flow__handle-right");
    const start = await dot.boundingBox();
    if (!start) throw new Error("The concept has no plus to drag");
    const x = start.x + start.width / 2;
    const y = start.y + start.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 90, y - 20, { steps: 4 });
    await page.mouse.move(x + 180, y - 40, { steps: 4 });
    await page.mouse.up();
    await expect(name).toBeFocused();
    await name.pressSequentially("Rivers");
    await name.press("Enter");
    await words.pressSequentially("feeds");
    await words.press("Enter");

    await expect
      .poll(async () => (await listConceptMaps(e2eUser.userId))[0]?.contentText)
      .toBe("Rainfall — causes → Flooding\nRainfall — feeds → Rivers");

    await concept("Flooding").click();
    await page.keyboard.press("Delete");
    await expect(concept("Flooding")).toHaveCount(0);
    await page.keyboard.press("ControlOrMeta+z");
    await expect(concept("Flooding")).toBeVisible();

    await page.reload();
    await expect(
      page.getByRole("button", { name: "Link: Rainfall — causes → Flooding" }),
    ).toBeVisible();

    await page.keyboard.press("ControlOrMeta+k");
    await page.getByRole("combobox").fill("flooding");
    await expect(page.getByRole("option", { name: title })).toBeVisible();
  });
});
