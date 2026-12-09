import type { getDb } from "@/db/index";
import type { FlashcardBatchFailure } from "@/features/flashcards/types";
import { pendingNewFolderPath } from "@/features/flashcards/validation";
import { resolveFolderUniqueError } from "@/features/folders/folder-write";
import {
  insertFolderPathSegments,
  planFolderPathForUser,
} from "@/features/folders/path-mutations";
import { isUniqueViolationError } from "@/lib/db/errors";
import {
  type ActionErrorResult,
  actionError,
} from "@/lib/server/server-action-errors";

type CardWriter = Pick<ReturnType<typeof getDb>, "insert" | "update">;

/** Where a saved card goes: an existing folder, or a path created with it. */
export type FlashcardFolderTarget =
  | { folderId: string }
  | { parentFolderId: string | undefined; missingSegments: string[] };

/**
 * Resolve the folder a card save targets without writing. A `newFolderPath`
 * that already exists (created since the suggestion) resolves to that folder.
 *
 * @example await resolveFlashcardFolderTarget(userId, { folderId: "", newFolderPath: "CS::OOP" });
 */
export async function resolveFlashcardFolderTarget(
  userId: string,
  data: { folderId: string; newFolderPath?: string },
): Promise<FlashcardFolderTarget | ActionErrorResult> {
  const newFolderPath = pendingNewFolderPath(data);
  if (!newFolderPath) return { folderId: data.folderId };
  const plan = await planFolderPathForUser(userId, newFolderPath);
  if ("errorCode" in plan) return plan;
  if ("existingFolderId" in plan) return { folderId: plan.existingFolderId };
  return plan;
}

/** Carries a step's public error out of a transaction, rolling it back. */
export class FlashcardWriteFailure extends Error {
  constructor(readonly result: FlashcardBatchFailure) {
    super(result.errorCode);
  }
}

/**
 * The public error a rolled-back write carried; anything else is rethrown.
 *
 * @example
 * await getDb().transaction(run).catch(writeFailureResult);
 */
export function writeFailureResult(error: unknown): FlashcardBatchFailure {
  if (error instanceof FlashcardWriteFailure) return error.result;
  throw error;
}

async function insertTargetPath(
  writer: Parameters<typeof insertFolderPathSegments>[0],
  userId: string,
  target: Extract<FlashcardFolderTarget, { missingSegments: string[] }>,
): Promise<string> {
  try {
    return await insertFolderPathSegments(
      writer,
      userId,
      target.parentFolderId,
      target.missingSegments,
    );
  } catch (error) {
    const folderError = resolveFolderUniqueError(error);
    throw folderError ? new FlashcardWriteFailure(folderError) : error;
  }
}

/**
 * Run a card write; when the target path is new, create it in the same
 * transaction, so a failed or missing card write leaves no new folder. A
 * write that returns no row maps to `flashcards.notFound`, and a unique
 * violation to the duplicate-folder or duplicate-front error of its step.
 *
 * @example await writeFlashcardIntoFolder(getDb(), userId, target, (db, folderId) => update(db, folderId));
 */
export async function writeFlashcardIntoFolder<T>(
  // The database, or a transaction the write joins.
  db: CardWriter & Pick<ReturnType<typeof getDb>, "transaction">,
  userId: string,
  target: FlashcardFolderTarget,
  write: (writer: CardWriter, folderId: string) => Promise<T | undefined>,
): Promise<{ value: T } | ActionErrorResult> {
  try {
    if ("folderId" in target) {
      const value = await write(db, target.folderId);
      return value ? { value } : actionError("flashcards.notFound");
    }
    const value = await db.transaction(async (transaction) => {
      const folderId = await insertTargetPath(transaction, userId, target);
      const written = await write(transaction, folderId);
      if (!written)
        throw new FlashcardWriteFailure(actionError("flashcards.notFound"));
      return written;
    });
    return { value };
  } catch (error) {
    if (error instanceof FlashcardWriteFailure) return error.result;
    if (isUniqueViolationError(error))
      return actionError("flashcards.duplicateFront");
    throw error;
  }
}
