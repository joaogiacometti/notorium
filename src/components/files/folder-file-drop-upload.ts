"use client";

import type { QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { markFolderBusy } from "@/components/folders/tree/folder-busy-store";
import type { CreateFileResult } from "@/features/files/types";
import {
  detectFileFormat,
  fileTitleFromFileName,
  getFileProblem,
} from "@/features/files/utils";
import {
  type UploadFileDocumentInput,
  uploadFileDocument,
} from "@/lib/attachments/upload-file-document";
import { invalidateDocumentViews } from "@/lib/client-cache/invalidation";
import { LIMITS } from "@/lib/config/limits";
import { getDocumentDetailHref } from "@/lib/navigation/detail-page-back-link";
import { resolveActionErrorMessage } from "@/lib/server/server-action-errors";

interface FolderFileDropEnv {
  queryClient: QueryClient;
  /** Refreshes server-rendered views, like the tree's document counts. */
  refresh: () => void;
  /** Opens an uploaded file; pass a guarded push so it asks before leaving work. */
  open: (href: string) => void;
  /** Called once at least one file has been added so the tree can reveal it. */
  onUploaded?: (folderId: string) => void;
}

interface FolderFileDropSteps {
  uploadFile: (input: UploadFileDocumentInput) => Promise<CreateFileResult>;
  resolveTitle: (file: File) => Promise<string>;
}

/**
 * Derives a document title for a dropped file, preferring embedded book
 * metadata for EPUBs and falling back to the cleaned file name.
 */
export async function resolveDroppedFileTitle(file: File): Promise<string> {
  const fromName = fileTitleFromFileName(file.name);
  const fallback =
    fromName ||
    file.name.trim().slice(0, LIMITS.fileTitleMax) ||
    "Untitled file";

  if (detectFileFormat(file)?.type !== "epub") {
    return fallback;
  }

  try {
    const { readEpubTitle } = await import("@/components/epubs/epub-archive");
    const bookTitle = (await readEpubTitle(file))
      ?.trim()
      .slice(0, LIMITS.fileTitleMax);
    return bookTitle || fallback;
  } catch {
    return fallback;
  }
}

const defaultSteps: FolderFileDropSteps = {
  uploadFile: uploadFileDocument,
  resolveTitle: resolveDroppedFileTitle,
};

interface FileFailure {
  fileName: string;
  reason: string;
}

function formatFileFailures(
  failures: readonly FileFailure[],
  options: {
    includeFileNameOnSingle: boolean;
    multiplePrefix: (count: number) => string;
  },
): string {
  if (failures.length === 1) {
    const first = failures[0];
    return options.includeFileNameOnSingle
      ? `${first.fileName}: ${first.reason}`
      : first.reason;
  }
  return `${options.multiplePrefix(failures.length)}: ${failures[0].reason}`;
}

/**
 * Uploads one or more dropped files into a folder in the background: validates
 * locally, shows a folder spinner until done, refreshes the tree, and toasts
 * the outcome.
 *
 * @example
 * void uploadDroppedFilesToFolder(folderId, files, { queryClient, refresh, open });
 */
export async function uploadDroppedFilesToFolder(
  folderId: string,
  files: readonly File[],
  env: FolderFileDropEnv,
  steps: FolderFileDropSteps = defaultSteps,
): Promise<void> {
  if (files.length === 0) {
    return;
  }

  const validFiles: File[] = [];
  const rejected: FileFailure[] = [];

  for (const file of files) {
    const problem = getFileProblem(file);
    if (problem) {
      rejected.push({ fileName: file.name, reason: problem });
    } else {
      validFiles.push(file);
    }
  }

  if (rejected.length > 0) {
    toast.error(
      formatFileFailures(rejected, {
        includeFileNameOnSingle: validFiles.length > 0,
        multiplePrefix: (count) => `${count} files skipped`,
      }),
    );
  }

  if (validFiles.length === 0) {
    return;
  }

  const release = markFolderBusy(
    folderId,
    validFiles.length === 1 ? "Uploading file" : "Uploading files",
  );

  const uploaded: Array<{ fileId: string; title: string }> = [];
  const failures: FileFailure[] = [];

  try {
    for (let index = 0; index < validFiles.length; index += 1) {
      const file = validFiles[index];
      const title = await steps.resolveTitle(file);
      const result = await steps.uploadFile({
        folderId,
        title,
        file,
        onProgress: () => {},
      });

      if (!result.success) {
        const reason = resolveActionErrorMessage(result);
        failures.push({ fileName: file.name, reason });
        if (result.errorCode === "limits.fileLimit") {
          for (const remaining of validFiles.slice(index + 1)) {
            failures.push({ fileName: remaining.name, reason });
          }
          break;
        }
        continue;
      }

      uploaded.push({ fileId: result.fileId, title });
    }

    if (uploaded.length > 0) {
      await invalidateDocumentViews(env.queryClient, [folderId]);
      env.onUploaded?.(folderId);
      env.refresh();

      if (uploaded.length === 1) {
        const href = getDocumentDetailHref({
          kind: "file",
          folderId,
          id: uploaded[0].fileId,
        });
        toast.success(`Added "${uploaded[0].title}"`, {
          action: {
            label: "Open",
            onClick: () => env.open(href),
          },
        });
      } else {
        toast.success(`Added ${uploaded.length} files`);
      }
    }

    if (failures.length > 0) {
      toast.error(
        formatFileFailures(failures, {
          includeFileNameOnSingle: uploaded.length > 0,
          multiplePrefix: (count) => `Couldn't upload ${count} files`,
        }),
      );
    }
  } finally {
    release();
  }
}
