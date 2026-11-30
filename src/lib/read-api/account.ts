import type { AccountSettings } from "@/features/account/types";
import { fetchReadApi } from "@/lib/read-api/read-api-client";

/**
 * Load the account settings dialog data.
 *
 * @example
 * const settings = await fetchAccountSettings();
 */
export function fetchAccountSettings(): Promise<AccountSettings> {
  return fetchReadApi<AccountSettings>("/api/account/settings");
}
