/**
 * Log an unexpected server failure as structured JSON. Code in `src` logs only
 * through here (lint blocks `console` elsewhere); errors nobody catches are
 * still logged by Next.js itself. Logs only the error class and code: Drizzle
 * query errors embed the SQL params in `message`, which can carry private
 * user content.
 *
 * @example
 * logServerFailure("read_route_failed", "folders.documents", error);
 */
export function logServerFailure(
  event:
    | "server_action_failed"
    | "read_route_failed"
    | "ai_chat_failed"
    | "ai_task_failed"
    | "cron_job_failed"
    | "email_send_failed"
    | "rate_limit_store_failed"
    | "db_pool_client_failed",
  logScope: string,
  error: unknown,
): void {
  // biome-ignore lint/suspicious/noConsole: the one log sink; it never logs messages.
  console.error(
    JSON.stringify({
      event,
      scope: logScope,
      errorName: error instanceof Error ? error.name : typeof error,
      errorCode: getDriverErrorCode(error),
    }),
  );
}

function getDriverErrorCode(error: unknown): string | undefined {
  const source = error instanceof Error && error.cause ? error.cause : error;
  if (typeof source !== "object" || source === null || !("code" in source)) {
    return undefined;
  }

  return typeof source.code === "string" ? source.code : undefined;
}
