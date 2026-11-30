import type { AuthRedirectSuccessResult } from "@/features/auth/types";

export function handleAuthRedirect(result: AuthRedirectSuccessResult) {
  window.location.assign(result.data.redirectTo);
}
