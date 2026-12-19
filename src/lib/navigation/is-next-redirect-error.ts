/**
 * Detects the control-flow error Next.js rejects a Server Action promise with
 * when the action ends in `redirect(...)`. The App Router has already started
 * navigating to the target, so client callers should treat this as success
 * rather than an unexpected failure.
 *
 * @example
 * try {
 *   await logoutAction();
 * } catch (error) {
 *   if (isNextRedirectError(error)) return;
 *   toast.error("Request failed.");
 * }
 */
export function isNextRedirectError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "digest" in error &&
    typeof error.digest === "string" &&
    error.digest.startsWith("NEXT_REDIRECT;")
  );
}
