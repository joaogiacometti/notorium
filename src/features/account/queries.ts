import { timeZoneOptions } from "@/features/account/time-zones";
import type { AccountSettings } from "@/features/account/types";
import {
  getFlashcardReviewLogCount,
  readFsrsSettings,
} from "@/features/flashcards/fsrs/settings-queries";
import { formatDateLong } from "@/lib/dates/format";

interface AccountSettingsUser {
  id: string;
  name: string;
  email: string;
  createdAt: Date;
  timeZone: string;
}

/**
 * Read every field the account settings dialog renders. Called lazily when the
 * dialog opens so app pages never pay for these queries on each navigation.
 *
 * @example
 * const settings = await getAccountSettingsForUser(session.user);
 */
export async function getAccountSettingsForUser(
  user: AccountSettingsUser,
): Promise<AccountSettings> {
  const [fsrsSettings, reviewCount] = await Promise.all([
    readFsrsSettings(user.id),
    getFlashcardReviewLogCount(user.id),
  ]);

  return {
    name: user.name,
    email: user.email,
    createdAt: new Date(user.createdAt).toISOString(),
    timeZone: user.timeZone,
    timeZoneOptions,
    memberSince: formatDateLong(user.createdAt, user.timeZone),
    newCardsPerDay: fsrsSettings.newCardsPerDay,
    fsrsOptimization: {
      automaticOptimizationEnabled: fsrsSettings.automaticOptimizationEnabled,
      lastOptimizedAt: fsrsSettings.lastOptimizedAt?.toISOString() ?? null,
      lastOptimizedOn: fsrsSettings.lastOptimizedAt
        ? formatDateLong(fsrsSettings.lastOptimizedAt, user.timeZone)
        : null,
      optimizedReviewCount: fsrsSettings.optimizedReviewCount,
      reviewCount,
    },
  };
}
