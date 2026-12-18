import { toast } from "sonner";
import type { AuthRedirectResult } from "@/features/auth/types";
import { resolveActionErrorMessage } from "@/lib/server/server-action-errors";

export async function handleAuthRedirect(request: Promise<AuthRedirectResult>) {
  // A firewall refusal or network failure can reject before the action runs.
  const result = await request.catch(() => null);
  if (!result) {
    toast.error("Request failed. Wait a minute and try again.");
  } else if (!result.success) {
    toast.error(resolveActionErrorMessage(result));
  } else {
    window.location.assign(result.data.redirectTo);
  }
}
