import { z } from "zod";
import { FOLDER_PATH_MAX_CHARS, LIMITS } from "@/lib/config/limits";

export const listFoldersInputSchema = z.object({});

/** Every folder the user owns, as "::"-joined paths.
 * @example listFoldersOutputSchema.parse({ paths: ["CS", "CS::OOP"] });
 */
export const listFoldersOutputSchema = z.object({
  paths: z.array(z.string().max(FOLDER_PATH_MAX_CHARS)).max(LIMITS.maxFolders),
});
export type ListFoldersOutput = z.infer<typeof listFoldersOutputSchema>;

/**
 * One path per line, so the model copies exact paths.
 * @example formatFolderPathsForModel({ paths: ["CS"] }); // "Folders:\nCS"
 */
export function formatFolderPathsForModel(output: ListFoldersOutput): string {
  return output.paths.length
    ? `Folders:\n${output.paths.join("\n")}`
    : "The user has no folders yet.";
}
