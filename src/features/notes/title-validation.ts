import { z } from "zod";
import { LIMITS } from "@/lib/config/limits";

// Apart from the content rules in validation.ts, which load the editor schema:
// the always-loaded rename dialog only checks titles.

export const noteTitleSchema = z
  .string()
  .min(1, "Title is required.")
  .max(
    LIMITS.noteTitleMax,
    `Title must be at most ${LIMITS.noteTitleMax} characters.`,
  );

/** Client form for renaming a note. */
export const noteTitleFormSchema = z.object({ title: noteTitleSchema });
