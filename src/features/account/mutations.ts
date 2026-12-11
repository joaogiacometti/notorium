import { APIError } from "better-auth/api";
import { headers } from "next/headers";
import { purgeUserBlobs } from "@/features/attachments/blob-gc";
import { getAuth } from "@/lib/auth/auth";
import { LIMITS } from "@/lib/config/limits";
import { consumeUserDailyRateLimit } from "@/lib/rate-limit/user-rate-limit";
import {
  actionError,
  type MutationResult,
} from "@/lib/server/server-action-errors";

/**
 * Deletes the signed-in user after re-checking their password. The password
 * makes deletion independent of session age and keeps a stolen session from
 * erasing the account; a per-user daily cap keeps it from becoming a password
 * oracle.
 */
export async function deleteAccountForUser(
  userId: string,
  password: string,
): Promise<MutationResult> {
  const rateLimit = await consumeUserDailyRateLimit({
    prefix: LIMITS.deleteAccountRateLimitPrefix,
    userId,
    limit: LIMITS.deleteAccountAttemptsPerDay,
  });
  if (rateLimit.limited) {
    return actionError("auth.rateLimited");
  }

  try {
    const requestHeaders = await headers();
    await getAuth().api.deleteUser({
      headers: requestHeaders,
      body: {
        password,
        callbackURL: "/login",
      },
    });
  } catch (error) {
    if (error instanceof APIError && error.body?.code === "INVALID_PASSWORD") {
      return actionError("account.invalidPassword");
    }
    return actionError("account.deleteFailed");
  }

  // Best-effort: blob removal must not fail account deletion. The orphan sweep
  // is the backstop for anything left behind here.
  await purgeUserBlobs(userId);

  return { success: true };
}
