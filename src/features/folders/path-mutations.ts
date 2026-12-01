import { getDb } from "@/db/index";
import {
  insertFolderRow,
  resolveFolderUniqueError,
} from "@/features/folders/folder-write";
import type { FolderMutationResult } from "@/features/folders/mutations";
import { findFolderByPath, folderPathSegments } from "@/features/folders/paths";
import {
  countChildFoldersForUser,
  countTotalFoldersForUser,
  getAllFoldersWithPathsForUser,
  getFolderDepthForUser,
  getFolderPathRowsForUser,
  getFolderTreeRecordForUser,
} from "@/features/folders/queries";
import type { CreateFolderForm } from "@/features/folders/validation";
import { LIMITS } from "@/lib/config/limits";
import {
  type ActionErrorResult,
  actionError,
} from "@/lib/server/server-action-errors";

type FolderOptions = Awaited<ReturnType<typeof getAllFoldersWithPathsForUser>>;

interface ExistingPathPrefix {
  id: string;
  segmentCount: number;
}

function findLongestExistingPathPrefix(
  pathSegments: string[],
  folders: Array<{ id: string; path: string }>,
  basePath?: string,
  ignoreCase = false,
): ExistingPathPrefix | null {
  for (let index = pathSegments.length; index > 0; index -= 1) {
    const relativePath = pathSegments.slice(0, index).join("::");
    const path = basePath ? `${basePath}::${relativePath}` : relativePath;
    const match = ignoreCase
      ? findFolderByPath(folders, path)
      : folders.find((folderOption) => folderOption.path === path);
    if (match) return { id: match.id, segmentCount: index };
  }

  return null;
}

async function validatePathParent(
  userId: string,
  parentFolderId: string,
  missingFolderCount: number,
): Promise<ActionErrorResult | null> {
  const [parent, parentDepth, childCount] = await Promise.all([
    getFolderTreeRecordForUser(userId, parentFolderId),
    getFolderDepthForUser(userId, parentFolderId),
    countChildFoldersForUser(userId, parentFolderId),
  ]);

  if (!parent) return actionError("folders.notFound");
  if (childCount >= LIMITS.maxChildFoldersPerFolder) {
    return actionError("limits.childFolderLimit", {
      errorParams: { max: LIMITS.maxChildFoldersPerFolder },
    });
  }
  if (
    parentDepth !== null &&
    parentDepth + missingFolderCount > LIMITS.maxFolderNestingDepth
  ) {
    return actionError("limits.folderNestingDepthLimit", {
      errorParams: { max: LIMITS.maxFolderNestingDepth },
    });
  }

  return null;
}

async function validatePathCreate(
  userId: string,
  parentFolderId: string | undefined,
  missingFolderCount: number,
): Promise<ActionErrorResult | null> {
  const totalCount = await countTotalFoldersForUser(userId);
  if (totalCount + missingFolderCount > LIMITS.maxFolders) {
    return actionError("limits.folderLimit", {
      errorParams: { max: LIMITS.maxFolders },
    });
  }
  if (parentFolderId) {
    return validatePathParent(userId, parentFolderId, missingFolderCount);
  }
  return missingFolderCount > LIMITS.maxFolderNestingDepth
    ? actionError("limits.folderNestingDepthLimit", {
        errorParams: { max: LIMITS.maxFolderNestingDepth },
      })
    : null;
}

type FolderPathExecutor = Parameters<typeof insertFolderRow>[0];

/**
 * Inserts each missing segment under the previous one and returns the leaf id.
 * Pass a transaction so a later failure in the same write removes the path.
 *
 * @example await insertFolderPathSegments(tx, userId, parentId, ["OOP"]);
 */
export async function insertFolderPathSegments(
  executor: FolderPathExecutor,
  userId: string,
  parentFolderId: string | undefined,
  pathSegments: string[],
): Promise<string> {
  let nextParentFolderId = parentFolderId;
  for (const segment of pathSegments) {
    nextParentFolderId = await insertFolderRow(executor, userId, {
      name: segment,
      parentFolderId: nextParentFolderId,
    });
  }
  if (!nextParentFolderId) {
    throw new Error(
      `Folder path for user ${userId} produced no leaf id; expected at least one path segment.`,
    );
  }
  return nextParentFolderId;
}

type FolderPathPlan =
  | { existingFolderId: string }
  | { parentFolderId: string | undefined; missingSegments: string[] };

/**
 * Resolve a top-level "::"-joined path against the user's folders, ignoring
 * case as folder pickers do: the existing leaf, or the deepest existing
 * ancestor and the segments to create under it after folder limits are
 * checked. Writes nothing.
 *
 * @example await planFolderPathForUser(userId, "CS::OOP");
 */
export async function planFolderPathForUser(
  userId: string,
  path: string,
): Promise<FolderPathPlan | ActionErrorResult> {
  const pathSegments = folderPathSegments(path);
  const folders = await getFolderPathRowsForUser(userId);
  const existingPrefix = findLongestExistingPathPrefix(
    pathSegments,
    folders,
    undefined,
    true,
  );
  if (existingPrefix?.segmentCount === pathSegments.length) {
    return { existingFolderId: existingPrefix.id };
  }
  const missingSegments = pathSegments.slice(existingPrefix?.segmentCount ?? 0);
  const validationError = await validatePathCreate(
    userId,
    existingPrefix?.id,
    missingSegments.length,
  );
  return (
    validationError ?? { parentFolderId: existingPrefix?.id, missingSegments }
  );
}

function getSelectedParent(data: CreateFolderForm, folders: FolderOptions) {
  if (!data.parentFolderId) return undefined;
  return folders.find(
    (folderOption) => folderOption.id === data.parentFolderId,
  );
}

/**
 * Creates a multi-segment folder path atomically, relative to an optional
 * selected parent.
 *
 * @example await createFolderPathForUser(userId, data, ["Math", "Calculus"]);
 */
export async function createFolderPathForUser(
  userId: string,
  data: CreateFolderForm,
  pathSegments: string[],
): Promise<FolderMutationResult> {
  const folders = await getAllFoldersWithPathsForUser(userId);
  const selectedParent = getSelectedParent(data, folders);
  if (data.parentFolderId && !selectedParent) {
    return actionError("folders.notFound");
  }

  const existingPrefix = findLongestExistingPathPrefix(
    pathSegments,
    folders,
    selectedParent?.path,
  );
  if (existingPrefix?.segmentCount === pathSegments.length) {
    return actionError("folders.duplicateName");
  }

  const missingSegments = pathSegments.slice(existingPrefix?.segmentCount ?? 0);
  const parentFolderId = existingPrefix?.id ?? selectedParent?.id;
  const validationError = await validatePathCreate(
    userId,
    parentFolderId,
    missingSegments.length,
  );
  if (validationError) return validationError;

  try {
    const folderId = await getDb().transaction((transaction) =>
      insertFolderPathSegments(
        transaction,
        userId,
        parentFolderId,
        missingSegments,
      ),
    );
    return { success: true, folderId };
  } catch (error) {
    const insertError = resolveFolderUniqueError(error);
    if (insertError) return insertError;
    throw error;
  }
}
