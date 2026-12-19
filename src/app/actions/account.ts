"use server";

import { APIError } from "better-auth/api";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { deleteAccountForUser } from "@/features/account/mutations";
import { timeZoneSchema } from "@/features/account/time-zones";
import {
  type DeleteAccountForm,
  deleteAccountSchema,
  type UpdateAccountForm,
  updateAccountSchema,
} from "@/features/account/validation";
import {
  optimizeFsrsParametersForUser,
  resetFsrsOptimizationForUser,
  updateFsrsOptimizationPreferences as updateFsrsOptimizationPreferencesForUser,
  updateNewCardsPerDayForUser,
} from "@/features/flashcards/fsrs/settings-mutations";
import type { FlashcardOptimizationResult } from "@/features/flashcards/fsrs/types";
import {
  type UpdateFsrsOptimizationPreferencesForm,
  type UpdateNewCardsPerDayForm,
  updateFsrsOptimizationPreferencesSchema,
  updateNewCardsPerDaySchema,
} from "@/features/flashcards/fsrs/validation";
import {
  updateUserAccessStatusForUser,
  updateUserTimeZoneForUser,
} from "@/features/user/mutations";
import { isAdminUser } from "@/lib/auth/access-control";
import { getAuth, getAuthenticatedUserId } from "@/lib/auth/auth";
import {
  runValidatedAction,
  runValidatedUserAction,
} from "@/lib/server/action-runner";
import { revalidateAppShell } from "@/lib/server/revalidate-views";
import {
  type ActionErrorResult,
  actionError,
  type MutationResult,
} from "@/lib/server/server-action-errors";
import {
  type UpdateUserAccessInput,
  updateUserAccessSchema,
} from "@/lib/validations/access-control";

export async function updateAccount(
  data: UpdateAccountForm,
): Promise<MutationResult> {
  return runValidatedUserAction(
    "account.updateAccount",
    updateAccountSchema,
    data,
    "account.invalidData",
    async (_userId, parsedData) => {
      try {
        await getAuth().api.updateUser({
          headers: await headers(),
          body: {
            name: parsedData.name,
          },
        });
      } catch (error) {
        if (error instanceof APIError) {
          return actionError("account.updateFailed");
        }
        return actionError("account.updateFailed");
      }

      return { success: true };
    },
  );
}

export async function updateTimeZone(
  timeZone: string,
): Promise<MutationResult> {
  return runValidatedUserAction(
    "account.updateTimeZone",
    timeZoneSchema,
    timeZone,
    "account.invalidData",
    async (userId, zone) => {
      await updateUserTimeZoneForUser(userId, zone);
      revalidateAppShell();
      return { success: true };
    },
  );
}

export async function optimizeFlashcardScheduler(): Promise<FlashcardOptimizationResult> {
  const userId = await getAuthenticatedUserId();

  try {
    return await optimizeFsrsParametersForUser(userId);
  } catch {
    return actionError("flashcards.fsrsOptimization.unavailable");
  }
}

export async function updateFsrsOptimizationPreferences(
  data: UpdateFsrsOptimizationPreferencesForm,
): Promise<MutationResult> {
  return runValidatedUserAction(
    "account.updateFsrsOptimizationPreferences",
    updateFsrsOptimizationPreferencesSchema,
    data,
    "flashcards.fsrsOptimization.invalidData",
    async (userId, parsedData) => {
      try {
        await updateFsrsOptimizationPreferencesForUser(
          userId,
          parsedData.automaticOptimizationEnabled,
        );
        return { success: true };
      } catch {
        return actionError("flashcards.fsrsOptimization.updateFailed");
      }
    },
  );
}

export async function updateNewCardsPerDay(
  data: UpdateNewCardsPerDayForm,
): Promise<MutationResult> {
  return runValidatedUserAction(
    "account.updateNewCardsPerDay",
    updateNewCardsPerDaySchema,
    data,
    "flashcards.newCardsPerDay.invalidData",
    async (userId, parsedData) => {
      try {
        await updateNewCardsPerDayForUser(userId, parsedData.newCardsPerDay);
      } catch {
        return actionError("flashcards.newCardsPerDay.updateFailed");
      }
      // Due counts in the sidebar badges depend on the limit.
      revalidateAppShell();
      return { success: true };
    },
  );
}

export async function resetFlashcardSchedulerOptimization(): Promise<MutationResult> {
  const userId = await getAuthenticatedUserId();

  try {
    await resetFsrsOptimizationForUser(userId);
    return { success: true };
  } catch {
    return actionError("flashcards.fsrsOptimization.updateFailed");
  }
}

export async function deleteAccount(
  data: DeleteAccountForm,
): Promise<ActionErrorResult> {
  return runValidatedUserAction(
    "account.deleteAccount",
    deleteAccountSchema,
    data,
    "account.invalidData",
    async (userId, parsedData) => {
      const result = await deleteAccountForUser(userId, parsedData.password);
      if (result.success) {
        redirect("/login");
      }
      return result;
    },
  );
}

async function getAdminUserId() {
  const userId = await getAuthenticatedUserId();
  const isAdmin = await isAdminUser(userId);
  if (!isAdmin) {
    return null;
  }

  return userId;
}

export async function updateUserAccessStatus(
  data: UpdateUserAccessInput,
): Promise<MutationResult> {
  const adminUserId = await getAdminUserId();
  if (!adminUserId) {
    return actionError("auth.forbidden");
  }

  return runValidatedAction(
    "account.updateUserAccessStatus",
    updateUserAccessSchema,
    data,
    "common.invalidRequest",
    async (parsedData) => {
      if (parsedData.userId === adminUserId) {
        return actionError("auth.forbidden");
      }

      return updateUserAccessStatusForUser(adminUserId, parsedData);
    },
  );
}
