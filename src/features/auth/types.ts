import type { ActionResult } from "@/lib/server/server-action-errors";

export type AuthRedirectResult = ActionResult<{
  data: {
    redirectTo: string;
  };
}>;
export type AuthRedirectSuccessResult = Extract<
  AuthRedirectResult,
  { success: true }
>;
