import { APIError, isAPIError } from "better-auth/api";
import { getUserAccessStatus } from "@/lib/auth/access-control";

type DeniedStatus = "pending" | "blocked";

const deniedCodes: Record<DeniedStatus, string> = {
  pending: "ACCOUNT_PENDING",
  blocked: "ACCOUNT_BLOCKED",
};

/**
 * Better Auth's session-creation hook: only approved accounts get a session.
 * It runs after the password matched, so a pending or blocked status is only
 * ever told to whoever proved the account is theirs.
 *
 * @example
 * databaseHooks: { session: { create: { before: (s) => allowSessionFor(s.userId) } } }
 */
export async function allowSessionFor(userId: string): Promise<void> {
  const status = await getUserAccessStatus(userId);
  if (status === "approved") return;
  throw APIError.from("FORBIDDEN", {
    code: status ? deniedCodes[status] : "ACCOUNT_NOT_FOUND",
    message: "Account may not sign in",
  });
}

/**
 * Why sign-in refused the session, or null when it failed for any other reason.
 *
 * @example
 * deniedSignInStatus(error) === "pending"; // the password matched
 */
export function deniedSignInStatus(error: unknown): DeniedStatus | null {
  if (!isAPIError(error)) return null;
  const code = error.body?.code;
  if (code === deniedCodes.pending) return "pending";
  if (code === deniedCodes.blocked) return "blocked";
  return null;
}
