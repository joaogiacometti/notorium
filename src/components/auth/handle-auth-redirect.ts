import { toast } from "sonner";
import { isNextRedirectError } from "@/lib/navigation/is-next-redirect-error";
import {
  type ActionErrorResult,
  resolveActionErrorMessage,
} from "@/lib/server/server-action-errors";

export async function handleAuthRedirect(request: Promise<ActionErrorResult>) {
  try {
    const result = await request;
    toast.error(resolveActionErrorMessage(result));
  } catch (error) {
    if (isNextRedirectError(error)) {
      return;
    }
    // A firewall refusal or network failure can reject before the action runs.
    toast.error("Request failed. Wait a minute and try again.");
  }
}
