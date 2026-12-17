"use server";

import { updateUserSoundEffectsForUser } from "@/features/user/mutations";
import {
  type UpdateUserSoundEffectsForm,
  updateUserSoundEffectsSchema,
} from "@/features/user/validation";
import { runValidatedUserAction } from "@/lib/server/action-runner";
import type { MutationResult } from "@/lib/server/server-action-errors";

export async function updateUserSoundEffects(
  data: UpdateUserSoundEffectsForm,
): Promise<MutationResult> {
  return runValidatedUserAction(
    "soundEffects.updateUserSoundEffects",
    updateUserSoundEffectsSchema,
    data,
    "soundEffects.invalidData",
    async (userId, parsedData) => {
      await updateUserSoundEffectsForUser(userId, parsedData.enabled);
      return { success: true };
    },
  );
}
