import { z } from "zod";
import { LIMITS } from "@/lib/config/limits";

export const searchQuerySchema = z
  .string()
  .trim()
  .max(
    LIMITS.searchQueryMax,
    `Search query must be at most ${LIMITS.searchQueryMax} characters.`,
  )
  .optional()
  .transform((value) => value ?? "");
