import { unstable_rethrow } from "next/navigation";
import { logServerFailure } from "@/lib/server/log-failure";
import {
  type ActionErrorResult,
  actionError,
} from "@/lib/server/server-action-errors";

/**
 * Run a Server Action body and convert unexpected throws (DB, provider, or
 * runtime errors) into a generic action error so nothing internal crosses the
 * client boundary. Next.js control flow (redirect, notFound) is rethrown.
 *
 * @example
 * return runCatchingActionFailure("notes.editNote", () =>
 *   editNoteForUser(userId, data),
 * );
 */
export async function runCatchingActionFailure<TResult>(
  logScope: string,
  run: () => Promise<TResult> | TResult,
): Promise<TResult | ActionErrorResult> {
  try {
    return await run();
  } catch (error) {
    unstable_rethrow(error);
    logServerFailure("server_action_failed", logScope, error);
    return actionError("common.generic");
  }
}
