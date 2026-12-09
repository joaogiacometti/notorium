import { and, count, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db/index";
import { flashcard } from "@/db/schema";
import {
  type FlashcardFolderTarget,
  FlashcardWriteFailure,
  resolveFlashcardFolderTarget,
  writeFailureResult,
  writeFlashcardIntoFolder,
} from "@/features/flashcards/folder-target";
import { newFlashcardColumns } from "@/features/flashcards/mutations";
import type {
  CreateFlashcardsResult,
  FlashcardBatchFailure,
  FlashcardEntity,
} from "@/features/flashcards/types";
import type {
  CreateFlashcardForm,
  CreateFlashcardsForm,
} from "@/features/flashcards/validation";
import { getFolderRecordForUser } from "@/features/folders/queries";
import { LIMITS } from "@/lib/config/limits";
import {
  type ActionErrorResult,
  actionError,
} from "@/lib/server/server-action-errors";
import { uniqueItems } from "@/lib/utils";

type FlashcardTransaction = Parameters<
  Parameters<ReturnType<typeof getDb>["transaction"]>[0]
>[0];

/**
 * Run a write that spans several cards; a `FlashcardWriteFailure` thrown
 * inside rolls it all back and becomes its result.
 *
 * @example
 * return inFlashcardTransaction(async (tx) => ({ success: true, flashcards: await insertFlashcards(tx, userId, cards, targets) }));
 */
export async function inFlashcardTransaction<T>(
  run: (tx: FlashcardTransaction) => Promise<T>,
): Promise<T | FlashcardBatchFailure> {
  return getDb().transaction(run).catch(writeFailureResult);
}

/**
 * The value a step wrote, or its public error thrown to roll back.
 *
 * @example
 * const saved = written(await writeFlashcardIntoFolder(tx, userId, target, write));
 */
export function written<T>(result: { value: T } | ActionErrorResult): T {
  if ("errorCode" in result) throw new FlashcardWriteFailure(result);
  return result.value;
}

/**
 * Folders that gained cards must stay within the per-folder limit; checked
 * after the writes, so several cards into one folder all count.
 *
 * @example
 * await assertFolderRoom(tx, userId, [folderId]);
 */
export async function assertFolderRoom(
  tx: FlashcardTransaction,
  userId: string,
  folderIds: string[],
): Promise<void> {
  if (folderIds.length === 0) return;
  const totals = await tx
    .select({ total: count() })
    .from(flashcard)
    .where(
      and(eq(flashcard.userId, userId), inArray(flashcard.folderId, folderIds)),
    )
    .groupBy(flashcard.folderId);
  if (totals.some(({ total }) => total > LIMITS.maxFlashcardsPerFolder)) {
    throw new FlashcardWriteFailure(
      actionError("limits.flashcardLimit", {
        errorParams: { max: LIMITS.maxFlashcardsPerFolder },
      }),
    );
  }
}

/**
 * Where each card of a batch goes, without writing, or the first problem: a
 * picked folder must be one of the user's, and a new path is only planned.
 *
 * @example
 * const targets = await resolveFlashcardBatchTargets(userId, cards);
 */
export async function resolveFlashcardBatchTargets(
  userId: string,
  cards: CreateFlashcardForm[],
): Promise<FlashcardFolderTarget[] | ActionErrorResult> {
  // Cards in the same folder, as a proposal's are, plan it once.
  const plans = new Map<
    string,
    ReturnType<typeof resolveFlashcardFolderTarget>
  >();
  const targets: FlashcardFolderTarget[] = [];
  for (const card of cards) {
    const key = JSON.stringify([card.folderId, card.newFolderPath ?? null]);
    const plan = plans.get(key) ?? resolveFlashcardFolderTarget(userId, card);
    plans.set(key, plan);
    const target = await plan;
    if ("errorCode" in target) return target;
    targets.push(target);
  }
  const picked = uniqueItems(
    targets.flatMap((target) =>
      "folderId" in target ? [target.folderId] : [],
    ),
  );
  const folders = await Promise.all(
    picked.map((folderId) => getFolderRecordForUser(userId, folderId)),
  );
  if (folders.some((folder) => !folder)) return actionError("folders.notFound");
  return targets;
}

/**
 * Insert new cards inside a transaction, each in its own savepoint so every
 * card that cannot be saved reports why before the batch rolls back. Cards
 * that name the same new folder path share it: the first creates it.
 *
 * @example
 * const created = await insertFlashcards(tx, userId, cards, targets);
 */
export async function insertFlashcards(
  tx: FlashcardTransaction,
  userId: string,
  cards: CreateFlashcardForm[],
  targets: FlashcardFolderTarget[],
): Promise<FlashcardEntity[]> {
  const created: FlashcardEntity[] = [];
  const failedDrafts: Array<{ index: number; error: ActionErrorResult }> = [];
  const createdPaths = new Map<string, string>();
  for (const [index, card] of cards.entries()) {
    const planned = targets[index];
    const pathKey =
      "folderId" in planned
        ? undefined
        : JSON.stringify([planned.parentFolderId, planned.missingSegments]);
    const folderId = pathKey ? createdPaths.get(pathKey) : undefined;
    const target = folderId ? { folderId } : planned;
    const result = await tx
      .transaction(async (step) =>
        written(
          await writeFlashcardIntoFolder(
            step,
            userId,
            target,
            async (writer, folderId) => {
              const [inserted] = await writer
                .insert(flashcard)
                .values(newFlashcardColumns(userId, folderId, card))
                .returning();
              return inserted;
            },
          ),
        ),
      )
      .catch(writeFailureResult);
    if ("errorCode" in result) {
      failedDrafts.push({ index, error: result });
      continue;
    }
    created.push(result);
    if (pathKey) createdPaths.set(pathKey, result.folderId);
  }
  const [firstFailure] = failedDrafts;
  if (firstFailure) {
    throw new FlashcardWriteFailure({ ...firstFailure.error, failedDrafts });
  }
  await assertFolderRoom(
    tx,
    userId,
    uniqueItems(created.map((card) => card.folderId)),
  );
  return created;
}

/**
 * Create several new cards in one write, all of them or none, as the
 * assistant proposed them. If any card cannot be saved, `failedDrafts` says
 * which, by index.
 *
 * @example
 * await createFlashcardsForUser(userId, { cards: [first, second] });
 */
export async function createFlashcardsForUser(
  userId: string,
  data: CreateFlashcardsForm,
): Promise<CreateFlashcardsResult> {
  const targets = await resolveFlashcardBatchTargets(userId, data.cards);
  if ("errorCode" in targets) return targets;
  return inFlashcardTransaction(async (tx) => ({
    success: true as const,
    flashcards: await insertFlashcards(tx, userId, data.cards, targets),
  }));
}
