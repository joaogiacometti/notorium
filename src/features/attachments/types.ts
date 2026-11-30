import type { ActionResult } from "@/lib/server/server-action-errors";

/** What the image upload route answers: the stored read URL and pathname. */
export type UploadAttachmentImageResult = ActionResult<{
  url: string;
  pathname: string;
}>;
