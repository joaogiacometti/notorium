"use client";

import type { UploadAttachmentImageResult } from "@/features/attachments/types";
import type { UploadImageContext } from "@/features/attachments/validation";
import {
  actionError,
  toActionErrorResult,
} from "@/lib/server/server-action-errors";

/**
 * Uploads one image to the attachment store through the POST
 * /api/attachments/image route handler using multipart FormData, returning the
 * stored read URL and blob pathname. Used instead of a Server Action because
 * Server Actions cap request bodies at 1 MB, which even a single phone photo
 * exceeds once transferred; FormData also carries raw binary with no base64
 * inflation. Never throws — network and parse failures resolve to an error
 * result the caller surfaces with `t(result.errorCode, result.errorParams)`.
 *
 * @example
 * const result = await uploadAttachmentImage(file, "flashcards");
 * if (result.success) insertImage(result.url);
 */
export async function uploadAttachmentImage(
  file: File,
  context: UploadImageContext,
): Promise<UploadAttachmentImageResult> {
  const body = new FormData();
  body.append("file", file);
  body.append("context", context);

  try {
    const response = await fetch("/api/attachments/image", {
      method: "POST",
      body,
    });
    const result: unknown = await response.json();
    // A 2xx body is the route's contract, as with read routes; anything else
    // may come from a proxy, so its error code is checked.
    return response.ok
      ? (result as UploadAttachmentImageResult)
      : toActionErrorResult(result);
  } catch {
    return actionError("attachments.uploadFailed");
  }
}
