import { getDb } from "@/db/index";
import { file } from "@/db/schema";
import { parseOwnedAttachmentPathname } from "@/features/attachments/pathname";
import { checkDocumentFolderCapacity } from "@/features/documents/move-target";
import { fileCapacityRule } from "@/features/files/capacity";
import type {
  CreateFileResult,
  FileType,
  PrepareFileUploadResult,
} from "@/features/files/types";
import {
  fileTypeFromContentType,
  SUPPORTED_FILE_CONTENT_TYPES,
} from "@/features/files/utils";
import type {
  CreateFileForm,
  PrepareFileUploadForm,
} from "@/features/files/validation";
import { LIMITS } from "@/lib/config/limits";
import {
  getMediaStorageProvider,
  type MediaStorageProvider,
} from "@/lib/media-storage/provider";
import { buildMediaStoragePathname } from "@/lib/media-storage/storage-pathname";
import { consumeUserDailyRateLimit } from "@/lib/rate-limit/user-rate-limit";
import {
  type ActionErrorResult,
  actionError,
} from "@/lib/server/server-action-errors";

function fileSizeLimitError(): ActionErrorResult {
  return actionError("limits.fileSizeLimit", {
    errorParams: { maxMb: LIMITS.fileMaxMegabytes },
  });
}

/**
 * Issues a one-file client upload token for a pathname the server chooses
 * under the user's `files` prefix. The browser then uploads straight to media
 * storage, which enforces the size and type baked into the token.
 *
 * @example
 * await prepareFileUploadForUser(userId, { folderId, fileName: "book.pdf", sizeBytes });
 */
export async function prepareFileUploadForUser(
  userId: string,
  data: PrepareFileUploadForm,
): Promise<PrepareFileUploadResult> {
  if (data.sizeBytes > LIMITS.fileMaxBytes) {
    return fileSizeLimitError();
  }

  const capacityError = await checkDocumentFolderCapacity(
    userId,
    data.folderId,
    fileCapacityRule,
  );
  if (capacityError) {
    return capacityError;
  }

  const provider = await getMediaStorageProvider();

  const quotaError = await consumeFileUploadQuota(userId);
  if (quotaError) {
    return quotaError;
  }

  return issueFileUploadToken(provider, userId, data.fileName);
}

async function consumeFileUploadQuota(
  userId: string,
): Promise<ActionErrorResult | null> {
  const quota = await consumeUserDailyRateLimit({
    prefix: LIMITS.fileUploadRateLimitPrefix,
    userId,
    limit: LIMITS.fileUploadRateLimitPerDay,
  });

  return quota.limited ? actionError("limits.fileUploadsPerDay") : null;
}

async function issueFileUploadToken(
  provider: MediaStorageProvider,
  userId: string,
  fileName: string,
): Promise<PrepareFileUploadResult> {
  const pathname = buildMediaStoragePathname({
    userId,
    context: "files",
    fileName,
    fallbackFileName: "file",
  });
  const clientToken = await provider.createClientUploadToken({
    pathname,
    maximumSizeInBytes: LIMITS.fileMaxBytes,
    allowedContentTypes: SUPPORTED_FILE_CONTENT_TYPES,
  });

  return { success: true, pathname, clientToken };
}

/**
 * Registers an uploaded file as a document after re-checking ownership of the
 * stored file, its real size and type, and the folder's file limit.
 *
 * @example
 * await createFileForUser(userId, { folderId, title, fileName, blobPathname });
 */
export async function createFileForUser(
  userId: string,
  data: CreateFileForm,
): Promise<CreateFileResult> {
  const parsedPath = parseOwnedAttachmentPathname(data.blobPathname);
  if (parsedPath?.context !== "files" || parsedPath.ownerId !== userId) {
    return actionError("files.invalidData");
  }

  const [capacityError, stored] = await Promise.all([
    checkDocumentFolderCapacity(userId, data.folderId, fileCapacityRule),
    readStoredFile(parsedPath.pathname),
  ]);
  if (capacityError) {
    return capacityError;
  }
  if ("errorCode" in stored) {
    return stored;
  }

  const fileId = crypto.randomUUID();
  await getDb().insert(file).values({
    id: fileId,
    type: stored.type,
    title: data.title,
    fileName: data.fileName,
    blobPathname: parsedPath.pathname,
    sizeBytes: stored.size,
    folderId: data.folderId,
    userId,
  });

  return { success: true, folderId: data.folderId, fileId };
}

/** The stored object's real type and size; the browser's claims are not trusted. */
async function readStoredFile(
  pathname: string,
): Promise<{ type: FileType; size: number } | ActionErrorResult> {
  const provider = await getMediaStorageProvider();

  const stored = await provider.headBlob(pathname);
  if (!stored) {
    return actionError("files.uploadMissing");
  }
  const type = fileTypeFromContentType(stored.contentType);
  if (!type) {
    return actionError("files.unsupportedType");
  }
  if (stored.size > LIMITS.fileMaxBytes) {
    return fileSizeLimitError();
  }

  return { type, size: stored.size };
}
