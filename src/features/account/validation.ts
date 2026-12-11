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

export const deleteAccountSchema = z.object({
  password: z.string().min(1).max(LIMITS.authPasswordMax),
});

export type DeleteAccountForm = z.infer<typeof deleteAccountSchema>;
