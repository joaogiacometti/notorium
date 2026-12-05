"use server";

import {
  deleteFileForUser,
  renameFileForUser,
  saveFileReadingLocationForUser,
  saveFileReadingPageForUser,
} from "@/features/files/mutations";
import type {
  CreateFileResult,
  FileMutationResult,
  PrepareFileUploadResult,
} from "@/features/files/types";
import {
  createFileForUser,
  prepareFileUploadForUser,
} from "@/features/files/upload-mutations";
import {
  type CreateFileForm,
  createFileSchema,
  type DeleteFileForm,
  deleteFileSchema,
  type PrepareFileUploadForm,
  prepareFileUploadSchema,
  type RenameFileForm,
  renameFileSchema,
  type SaveFileReadingLocationForm,
  type SaveFileReadingPageForm,
  saveFileReadingLocationSchema,
  saveFileReadingPageSchema,
} from "@/features/files/validation";
import { runValidatedUserAction } from "@/lib/server/action-runner";
import { revalidateAppShell } from "@/lib/server/revalidate-views";

/**
 * Issues a client token for one direct browser-to-storage file upload. The
 * file bytes never pass through this action, so the 1 MB action body cap and
 * Vercel's function body cap do not apply.
 */
export async function prepareFileUpload(
  data: PrepareFileUploadForm,
): Promise<PrepareFileUploadResult> {
  return runValidatedUserAction(
    "files.prepareFileUpload",
    prepareFileUploadSchema,
    data,
    "files.invalidData",
    (userId, parsedData) => prepareFileUploadForUser(userId, parsedData),
  );
}

export async function createFile(
  data: CreateFileForm,
): Promise<CreateFileResult> {
  const result = await runValidatedUserAction(
    "files.createFile",
    createFileSchema,
    data,
    "files.invalidData",
    (userId, parsedData) => createFileForUser(userId, parsedData),
  );

  if (result.success) {
    revalidateAppShell();
  }

  return result;
}

export async function renameFile(
  data: RenameFileForm,
): Promise<FileMutationResult> {
  const result = await runValidatedUserAction(
    "files.renameFile",
    renameFileSchema,
    data,
    "files.invalidData",
    (userId, parsedData) => renameFileForUser(userId, parsedData),
  );

  if (result.success) {
    revalidateAppShell();
  }

  return result;
}

export async function deleteFile(
  data: DeleteFileForm,
): Promise<FileMutationResult> {
  const result = await runValidatedUserAction(
    "files.deleteFile",
    deleteFileSchema,
    data,
    "files.invalidData",
    (userId, parsedData) => deleteFileForUser(userId, parsedData),
  );

  if (result.success) {
    revalidateAppShell();
  }

  return result;
}

/** Saves the reader's page. Nothing in the app shell shows it, so no revalidation. */
export async function saveFileReadingPage(
  data: SaveFileReadingPageForm,
): Promise<FileMutationResult> {
  return runValidatedUserAction(
    "files.saveFileReadingPage",
    saveFileReadingPageSchema,
    data,
    "files.invalidData",
    (userId, parsedData) => saveFileReadingPageForUser(userId, parsedData),
  );
}

/** Saves the EPUB reader's location. Nothing in the app shell shows it. */
export async function saveFileReadingLocation(
  data: SaveFileReadingLocationForm,
): Promise<FileMutationResult> {
  return runValidatedUserAction(
    "files.saveFileReadingLocation",
    saveFileReadingLocationSchema,
    data,
    "files.invalidData",
    (userId, parsedData) => saveFileReadingLocationForUser(userId, parsedData),
  );
}
