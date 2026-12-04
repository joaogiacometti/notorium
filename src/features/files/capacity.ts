import type { DocumentCapacityRule } from "@/features/documents/move-target";
import { countFilesByFolderForUser } from "@/features/files/queries";
import { LIMITS } from "@/lib/config/limits";

export const fileCapacityRule: DocumentCapacityRule = {
  countInFolder: countFilesByFolderForUser,
  max: LIMITS.maxFilesPerFolder,
  limitErrorCode: "limits.fileLimit",
};
