"use client";

import { put } from "@vercel/blob/client";
import { createFile, prepareFileUpload } from "@/app/actions/files";
import type { CreateFileResult } from "@/features/files/types";
import { detectFileFormat } from "@/features/files/utils";
import { actionError } from "@/lib/server/server-action-errors";

// Above this size the file is sent in parallel, retried parts.
const MULTIPART_THRESHOLD_BYTES = 8 * 1024 * 1024;

export interface FileStorageUpload {
  pathname: string;
  clientToken: string;
  file: File;
  contentType: string;
  onProgress: (percentage: number) => void;
}

export interface FileUploadSteps {
  prepare: typeof prepareFileUpload;
  uploadFile: (upload: FileStorageUpload) => Promise<void>;
  create: typeof createFile;
}

export interface UploadFileDocumentInput {
  folderId: string;
  title: string;
  file: File;
  onProgress: (percentage: number) => void;
}

async function uploadFileToStorage(upload: FileStorageUpload): Promise<void> {
  await put(upload.pathname, upload.file, {
    access: "private",
    token: upload.clientToken,
    contentType: upload.contentType,
    multipart: upload.file.size > MULTIPART_THRESHOLD_BYTES,
    onUploadProgress: (event) => upload.onProgress(event.percentage),
  });
}

const defaultSteps: FileUploadSteps = {
  prepare: prepareFileUpload,
  uploadFile: uploadFileToStorage,
  create: createFile,
};

/**
 * Uploads a file straight from the browser to media storage, then registers it
 * as a document. Never throws: failures resolve to an error result the caller
 * shows with `t(result.errorCode, result.errorParams)`.
 *
 * @example
 * const result = await uploadFileDocument({ folderId, title, file, onProgress });
 */
export async function uploadFileDocument(
  input: UploadFileDocumentInput,
  steps: FileUploadSteps = defaultSteps,
): Promise<CreateFileResult> {
  const format = detectFileFormat(input.file);
  if (!format) {
    return actionError("files.unsupportedType");
  }

  const prepared = await steps.prepare({
    folderId: input.folderId,
    fileName: input.file.name,
    sizeBytes: input.file.size,
  });
  if (!prepared.success) {
    return prepared;
  }

  try {
    await steps.uploadFile({
      pathname: prepared.pathname,
      clientToken: prepared.clientToken,
      file: input.file,
      contentType: format.contentType,
      onProgress: input.onProgress,
    });
  } catch {
    return actionError("attachments.uploadFailed");
  }

  return steps.create({
    folderId: input.folderId,
    title: input.title,
    fileName: input.file.name,
    blobPathname: prepared.pathname,
  });
}
