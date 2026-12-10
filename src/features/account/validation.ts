import { z } from "zod";
import { LIMITS } from "@/lib/config/limits";

export const updateAccountSchema = z.object({
  name: z
    .string()
    .trim()
    .min(
      LIMITS.authNameMin,
      `Name must be at least ${LIMITS.authNameMin} characters.`,
    )
    .max(
      LIMITS.accountNameMax,
      `Name must be at most ${LIMITS.accountNameMax} characters.`,
    ),
});

export type UpdateAccountForm = z.infer<typeof updateAccountSchema>;
