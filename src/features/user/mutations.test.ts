import { beforeEach, describe, expect, it, vi } from "vitest";
import { resolveActionErrorMessage } from "@/lib/server/server-action-errors";

const limitMock = vi.fn();
const selectWhereMock = vi.fn(() => ({
  limit: limitMock,
}));
const updateWhereMock = vi.fn();
const selectMock = vi.fn(() => ({
  from: () => ({
    where: selectWhereMock,
  }),
}));
const updateSetMock = vi.fn(() => ({
  where: updateWhereMock,
}));
const updateMock = vi.fn(() => ({
  set: updateSetMock,
}));
const eqMock = vi.fn((column, value) => ({ column, value }));
const deleteWhereMock = vi.fn();
const deleteMock = vi.fn(() => ({ where: deleteWhereMock }));
const db = {
  select: selectMock,
  update: updateMock,
  delete: deleteMock,
  transaction: async (run: (tx: unknown) => Promise<unknown>) => run(db),
};

vi.mock("@/db/index", () => ({ getDb: () => db }));

vi.mock("drizzle-orm", () => ({
  eq: eqMock,
}));

vi.mock("@/db/schema", () => ({
  session: { userId: "session_user_id_column" },
  user: {
    id: "user_id_column",
    preferredTheme: "user_preferred_theme_column",
    soundEffectsEnabled: "user_sound_effects_enabled_column",
    accessStatus: "user_access_status_column",
  },
}));

describe("updateUserThemeForUser", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("updates the user theme", async () => {
    updateWhereMock.mockResolvedValueOnce(undefined);

    const { updateUserThemeForUser } = await import(
      "@/features/user/mutations"
    );
    await updateUserThemeForUser("user-1", "dark");

    expect(updateMock).toHaveBeenCalled();
  });
});

describe("updateUserSoundEffectsForUser", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("updates the user's sound effects preference", async () => {
    updateWhereMock.mockResolvedValueOnce(undefined);

    const { updateUserSoundEffectsForUser } = await import(
      "@/features/user/mutations"
    );
    await updateUserSoundEffectsForUser("user-1", false);

    expect(updateSetMock).toHaveBeenCalledWith({ soundEffectsEnabled: false });
    expect(updateWhereMock).toHaveBeenCalledWith({
      column: "user_id_column",
      value: "user-1",
    });
  });
});

describe("updateUserAccessStatusForUser", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
  });

  it("tells a caller who is not an admin that they are not allowed", async () => {
    vi.doMock("@/lib/auth/access-control", () => ({
      isAdminUser: vi.fn().mockResolvedValue(false),
    }));

    const { updateUserAccessStatusForUser } = await import(
      "@/features/user/mutations"
    );
    const result = await updateUserAccessStatusForUser("user-1", {
      userId: "user-2",
      accessStatus: "approved",
    });

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(resolveActionErrorMessage(result)).toBe(
      "You are not allowed to do this.",
    );
  });

  it("returns error when target user does not exist", async () => {
    vi.doMock("@/lib/auth/access-control", () => ({
      isAdminUser: vi.fn().mockResolvedValue(true),
    }));
    limitMock.mockResolvedValueOnce([]);

    const { updateUserAccessStatusForUser } = await import(
      "@/features/user/mutations"
    );
    const result = await updateUserAccessStatusForUser("admin-1", {
      userId: "missing-user",
      accessStatus: "approved",
    });

    expect(result).toHaveProperty("success", false);
    expect(result).toHaveProperty("errorCode", "auth.userNotFound");
  });

  it("succeeds when admin updates an existing user", async () => {
    vi.doMock("@/lib/auth/access-control", () => ({
      isAdminUser: vi.fn().mockResolvedValue(true),
    }));
    limitMock.mockResolvedValueOnce([{ id: "user-2" }]);
    updateWhereMock.mockResolvedValueOnce(undefined);

    const { updateUserAccessStatusForUser } = await import(
      "@/features/user/mutations"
    );
    const result = await updateUserAccessStatusForUser("admin-1", {
      userId: "user-2",
      accessStatus: "approved",
    });

    expect(result).toHaveProperty("success", true);
  });

  it("ends the user's sessions when their access changes", async () => {
    vi.doMock("@/lib/auth/access-control", () => ({
      isAdminUser: vi.fn().mockResolvedValue(true),
    }));
    limitMock.mockResolvedValueOnce([{ id: "user-2" }]);

    const { updateUserAccessStatusForUser } = await import(
      "@/features/user/mutations"
    );
    await updateUserAccessStatusForUser("admin-1", {
      userId: "user-2",
      accessStatus: "blocked",
    });

    expect(deleteWhereMock).toHaveBeenCalledWith({
      column: "session_user_id_column",
      value: "user-2",
    });
  });
});
