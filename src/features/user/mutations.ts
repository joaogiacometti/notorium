import { eq } from "drizzle-orm";
import { getDb } from "@/db/index";
import { session, user } from "@/db/schema";
import { isAdminUser } from "@/lib/auth/access-control";
import {
  actionError,
  type MutationResult,
} from "@/lib/server/server-action-errors";
import type { AppTheme } from "@/lib/theme";
import type { UpdateUserAccessInput } from "@/lib/validations/access-control";

export async function updateUserTimeZoneForUser(
  userId: string,
  timeZone: string,
): Promise<void> {
  await getDb().update(user).set({ timeZone }).where(eq(user.id, userId));
}

export async function updateUserThemeForUser(
  userId: string,
  theme: AppTheme,
): Promise<void> {
  await getDb()
    .update(user)
    .set({ preferredTheme: theme })
    .where(eq(user.id, userId));
}

export async function updateUserSoundEffectsForUser(
  userId: string,
  enabled: boolean,
): Promise<void> {
  await getDb()
    .update(user)
    .set({ soundEffectsEnabled: enabled })
    .where(eq(user.id, userId));
}

export async function updateUserAccessStatusForUser(
  adminUserId: string,
  data: UpdateUserAccessInput,
): Promise<MutationResult> {
  const isAdmin = await isAdminUser(adminUserId);
  if (!isAdmin) {
    return actionError("auth.forbidden");
  }

  const [targetUser] = await getDb()
    .select({
      id: user.id,
    })
    .from(user)
    .where(eq(user.id, data.userId))
    .limit(1);

  if (!targetUser) {
    return actionError("auth.userNotFound");
  }

  // Access is checked when a session is created, so a change ends the
  // user's sessions; with the new status they must sign in again.
  await getDb().transaction(async (tx) => {
    await tx
      .update(user)
      .set({ accessStatus: data.accessStatus })
      .where(eq(user.id, data.userId));
    await tx.delete(session).where(eq(session.userId, data.userId));
  });

  return { success: true };
}
