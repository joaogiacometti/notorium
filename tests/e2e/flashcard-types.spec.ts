import type { Page } from "@playwright/test";
import { and, asc, eq, isNull } from "drizzle-orm";
import sharp from "sharp";
import { getDb } from "@/db/index";
import { flashcardSchedule } from "@/db/schema";
import {
  reviewFlashcardForUser,
  undoFlashcardReviewForUser,
} from "@/features/flashcard-review/mutations";
import { getFlashcardReviewStateForUser } from "@/features/flashcard-review/queries";
import {
  createFlashcardForUser,
  editFlashcardForUser,
} from "@/features/flashcards/mutations";
import { getFlashcardDetailByIdForUser } from "@/features/flashcards/queries";
import { getReviewSessionHref } from "@/lib/navigation/detail-page-back-link";
import { clozeDocument } from "@/test/cloze";
import { testDocument } from "@/test/document";
import { testArea, testOcclusion } from "@/test/occlusion";
import { expect, test } from "./support/authenticated-test";
import { getPrefixedValue } from "./support/data";
import { clearUserFoldersByNames, createFolder } from "./support/db";

async function withFolder(
  userId: string,
  scope: string,
  run: (folder: { id: string; name: string }) => Promise<void>,
) {
  const name = getPrefixedValue("flashcard-types", scope);
  const folder = await createFolder(userId, name);
  try {
    await run({ id: folder.id, name });
  } finally {
    await clearUserFoldersByNames(userId, [name]);
  }
}

/** The questions of one card that are due, in queue order. */
async function dueParts(userId: string, folderId: string) {
  const { cards } = await getFlashcardReviewStateForUser(userId, "UTC", {
    folderId,
  });
  return cards.map(({ part }) => part);
}

/** The questions one card asks, with their progress. */
async function schedules(userId: string, flashcardId: string) {
  return getDb()
    .select({
      part: flashcardSchedule.part,
      state: flashcardSchedule.state,
      reviewCount: flashcardSchedule.reviewCount,
    })
    .from(flashcardSchedule)
    .where(
      and(
        eq(flashcardSchedule.userId, userId),
        eq(flashcardSchedule.flashcardId, flashcardId),
        isNull(flashcardSchedule.removedAt),
      ),
    )
    .orderBy(asc(flashcardSchedule.part));
}

test("blanks of one sentence come up on different days, and keep their progress through edits", async ({
  e2eUser: { userId },
}) => {
  await withFolder(userId, "cloze-schedule", async ({ id: folderId }) => {
    const content = {
      folderId,
      type: "cloze" as const,
      front: clozeDocument("{{Paris}} is in {{France}}, on the {{Seine}}"),
      back: testDocument(""),
      speakFront: false,
      occlusion: null,
    };
    const created = await createFlashcardForUser(userId, content);
    if (!created.success) throw new Error(created.errorCode);
    const { id } = created.flashcard;

    expect(await dueParts(userId, folderId)).toEqual([1]);

    const clientReviewId = crypto.randomUUID();
    const reviewed = await reviewFlashcardForUser(userId, {
      id,
      part: 1,
      grade: "easy",
      clientReviewId,
    });
    expect(reviewed.success).toBe(true);
    // The others are due too, but the sentence was just seen.
    expect(await dueParts(userId, folderId)).toEqual([]);

    const edited = await editFlashcardForUser(userId, {
      ...content,
      id,
      front: clozeDocument(
        "{{c1::Paris}} is in France, on the {{c3::Seine}}, in {{c4::Europe}}",
      ),
    });
    expect(edited.success).toBe(true);
    expect(await schedules(userId, id)).toEqual([
      { part: 1, state: "review", reviewCount: 1 },
      { part: 3, state: "new", reviewCount: 0 },
      { part: 4, state: "new", reviewCount: 0 },
    ]);

    const withoutParis = await editFlashcardForUser(userId, {
      ...content,
      id,
      front: clozeDocument("Paris is in France, on the {{c3::Seine}}"),
    });
    expect(withoutParis.success).toBe(true);
    expect(await schedules(userId, id)).toEqual([
      { part: 3, state: "new", reviewCount: 0 },
    ]);
    // Nothing the card asks was seen today any more.
    expect(await dueParts(userId, folderId)).toEqual([3]);
    // The numbers of removed blanks stay taken.
    expect((await getFlashcardDetailByIdForUser(userId, id))?.lastPart).toBe(4);

    const restored = await editFlashcardForUser(userId, {
      ...content,
      id,
      front: clozeDocument("{{c1::Paris}} is in France, on the {{c3::Seine}}"),
    });
    expect(restored.success).toBe(true);
    expect(await schedules(userId, id)).toEqual([
      { part: 1, state: "review", reviewCount: 1 },
      { part: 3, state: "new", reviewCount: 0 },
    ]);

    const undone = await undoFlashcardReviewForUser(userId, {
      id,
      part: 1,
      clientReviewId,
    });
    expect(undone.success).toBe(true);
    expect(await dueParts(userId, folderId)).toEqual([1]);
  });
});

test("covered areas may share a day, and take turns when they show each other", async ({
  e2eUser: { userId },
}) => {
  await withFolder(userId, "picture-schedule", async ({ id: folderId }) => {
    const occlusion = testOcclusion([testArea(1), testArea(2)]);
    const content = {
      folderId,
      type: "image_occlusion" as const,
      front: testDocument(""),
      back: testDocument(""),
      speakFront: false,
    };
    const created = await createFlashcardForUser(userId, {
      ...content,
      occlusion,
    });
    if (!created.success) throw new Error(created.errorCode);

    expect(await dueParts(userId, folderId)).toEqual([1, 2]);

    await editFlashcardForUser(userId, {
      ...content,
      id: created.flashcard.id,
      occlusion: { ...occlusion, hideAll: false },
    });
    expect(await dueParts(userId, folderId)).toEqual([1]);
  });
});

async function startCard(page: Page, folder: string, type: string) {
  await page.goto("/flashcards");
  await page.getByRole("button", { name: "Create flashcard" }).first().click();
  const dialog = page.getByRole("dialog", { name: "Create flashcard" });
  await dialog.getByRole("button", { name: "Folder" }).click();
  await page.getByRole("option", { name: folder }).click();
  await dialog.getByRole("combobox", { name: "Type" }).click();
  await page.getByRole("option", { name: type, exact: true }).click();
  return dialog;
}

test("a sentence typed with braces is asked with a blank", async ({
  page,
  e2eUser: { userId },
}) => {
  await withFolder(userId, "cloze-review", async ({ id, name }) => {
    const dialog = await startCard(page, name, "Cloze");
    const text = dialog.locator("#form-create-flashcard-front");
    await text.click();
    await page.keyboard.type("The capital of France is {{Paris}}.");
    await dialog.getByRole("button", { name: "Create", exact: true }).click();
    // The dialog empties for the next card once this one is saved.
    await expect(text.locator("[data-cloze]")).toHaveCount(0);

    await page.goto(getReviewSessionHref(id));
    await expect(page.getByText("The capital of France is ?.")).toBeVisible();
    await expect(page.getByText("Paris")).toHaveCount(0);
    await page.getByRole("button", { name: "Show answer" }).click();
    await expect(
      page.getByText("The capital of France is Paris."),
    ).toBeVisible();
  });
});

test("labels covered on a picture are asked one at a time", async ({
  page,
  e2eUser: { userId },
}) => {
  const picture = await sharp({
    create: { width: 600, height: 400, channels: 3, background: "#f4d35e" },
  })
    .png()
    .toBuffer();

  await withFolder(userId, "picture-review", async ({ id, name }) => {
    const dialog = await startCard(page, name, "Image occlusion");
    await dialog.getByLabel("Choose picture").setInputFiles({
      name: "cell.png",
      mimeType: "image/png",
      buffer: picture,
    });
    const canvas = dialog.getByRole("group", {
      name: "Hidden areas on the picture",
    });
    await expect(canvas).toBeVisible();

    const dragBy = async (from: [number, number], to: [number, number]) => {
      const box = await canvas.boundingBox();
      if (!box) throw new Error("The picture has no size");
      const at = ([x, y]: [number, number]) =>
        [box.x + x * box.width, box.y + y * box.height] as const;
      await page.mouse.move(...at(from));
      await page.mouse.down();
      await page.mouse.move(...at(to), { steps: 4 });
      await page.mouse.up();
    };
    await dragBy([0.1, 0.2], [0.3, 0.3]);
    await dragBy([0.6, 0.6], [0.7, 0.7]);
    const second = dialog.getByRole("button", { name: "Hidden area 2" });
    const before = await second.boundingBox();
    // The corner grip lies just outside the box.
    await dragBy([0.705, 0.708], [0.85, 0.8]);
    const after = await second.boundingBox();
    expect(after?.width).toBeGreaterThan((before?.width ?? 0) * 1.5);
    await dialog.getByRole("button", { name: "Create", exact: true }).click();
    await expect(canvas).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(
      page.getByRole("link", { name: "Picture with 2 hidden areas" }),
    ).toBeVisible();

    await page.goto(getReviewSessionHref(id));
    await expect(
      page.getByRole("img", { name: "Picture with a hidden area" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Show answer" }).click();
    await expect(
      page.getByRole("img", { name: "Picture with the asked area shown" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Show the other areas" }).click();
    await page.getByRole("button", { name: "Good", exact: true }).click();

    await expect(
      page.getByRole("img", { name: "Picture with a hidden area" }),
    ).toBeVisible();
  });
});
