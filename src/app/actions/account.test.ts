import { redirect } from "next/navigation";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  deleteAccountForUserMock,
  getAuthenticatedUserIdMock,
  resetFsrsOptimizationForUserMock,
  updateUserFake,
  updateUserTimeZoneFake,
  updateNewCardsPerDayFake,
  revalidateAppShellMock,
  requestHeaders,
} = vi.hoisted(() => ({
  deleteAccountForUserMock: vi.fn(),
  getAuthenticatedUserIdMock: vi.fn(),
  resetFsrsOptimizationForUserMock: vi.fn(),
  updateUserFake: vi.fn(),
  updateUserTimeZoneFake: vi.fn(),
  updateNewCardsPerDayFake: vi.fn(),
  revalidateAppShellMock: vi.fn(),
  requestHeaders: new Headers({ cookie: "session-fixture" }),
}));

vi.mock("@/lib/server/revalidate-views", () => ({
  revalidateAppShell: revalidateAppShellMock,
}));

vi.mock("next/headers", () => ({
  headers: async () => requestHeaders,
}));

vi.mock("@/features/account/mutations", () => ({
  deleteAccountForUser: deleteAccountForUserMock,
}));

vi.mock("@/features/flashcards/fsrs/settings-mutations", () => ({
  optimizeFsrsParametersForUser: vi.fn(),
  resetFsrsOptimizationForUser: resetFsrsOptimizationForUserMock,
  updateFsrsOptimizationPreferences: vi.fn(),
  updateNewCardsPerDayForUser: updateNewCardsPerDayFake,
}));

vi.mock("@/features/user/mutations", () => ({
  updateUserAccessStatusForUser: vi.fn(),
  updateUserTimeZoneForUser: updateUserTimeZoneFake,
}));

vi.mock("@/lib/auth/access-control", () => ({
  isAdminUser: vi.fn(),
}));

vi.mock("@/lib/auth/auth", () => ({
  getAuth: () => ({ api: { updateUser: updateUserFake } }),
  getAuthenticatedUserId: getAuthenticatedUserIdMock,
}));

describe("account actions", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    getAuthenticatedUserIdMock.mockResolvedValue("user-1");
    resetFsrsOptimizationForUserMock.mockResolvedValue(undefined);
    updateUserFake.mockResolvedValue({ status: true });
  });

  it.each(["blocked", "pending", "missing", "revoked"])(
    "does not update a name when the approved-session guard rejects a %s session",
    async () => {
      getAuthenticatedUserIdMock.mockImplementationOnce(async () =>
        redirect("/login"),
      );
      const { updateAccount } = await import("@/app/actions/account");

      await expect(updateAccount({ name: "New name" })).rejects.toMatchObject({
        digest: expect.stringContaining("/login"),
      });
      expect(updateUserFake).not.toHaveBeenCalled();
    },
  );

  it("updates the approved user's name using validated input and session headers", async () => {
    const { updateAccount } = await import("@/app/actions/account");

    const result = await updateAccount({ name: "  New name  " });

    expect(result).toEqual({ success: true });
    expect(updateUserFake).toHaveBeenCalledExactlyOnceWith({
      headers: requestHeaders,
      body: { name: "New name" },
    });
  });

  it.each(["UTC", "America/Sao_Paulo", "Asia/Tokyo"])(
    "saves %s for the signed-in user",
    async (zone) => {
      const { updateTimeZone } = await import("@/app/actions/account");
      expect(await updateTimeZone(zone)).toEqual({ success: true });
      expect(updateUserTimeZoneFake).toHaveBeenCalledExactlyOnceWith(
        "user-1",
        zone,
      );
    },
  );

  it.each(["", "Mars/Olympus", "+03:00"])(
    "rejects an unsupported time zone (%s) before writing",
    async (zone) => {
      const { updateTimeZone } = await import("@/app/actions/account");
      expect(await updateTimeZone(zone)).toMatchObject({
        success: false,
        errorCode: "account.invalidData",
      });
      expect(updateUserTimeZoneFake).not.toHaveBeenCalled();
    },
  );

  it("saves new cards per day and refreshes the due counts in the app shell", async () => {
    const { updateNewCardsPerDay } = await import("@/app/actions/account");

    expect(await updateNewCardsPerDay({ newCardsPerDay: 0 })).toEqual({
      success: true,
    });
    expect(updateNewCardsPerDayFake).toHaveBeenCalledExactlyOnceWith(
      "user-1",
      0,
    );
    expect(revalidateAppShellMock).toHaveBeenCalledOnce();
  });

  it.each([-1, 2.5, 10_000, Number.NaN])(
    "rejects new cards per day of %s before writing",
    async (newCardsPerDay) => {
      const { updateNewCardsPerDay } = await import("@/app/actions/account");

      expect(await updateNewCardsPerDay({ newCardsPerDay })).toMatchObject({
        success: false,
        errorCode: "flashcards.newCardsPerDay.invalidData",
      });
      expect(updateNewCardsPerDayFake).not.toHaveBeenCalled();
    },
  );

  it("rejects invalid names without updating the user", async () => {
    const { updateAccount } = await import("@/app/actions/account");

    const result = await updateAccount({ name: " " });

    expect(result).toMatchObject({
      success: false,
      errorCode: "account.invalidData",
    });
    expect(updateUserFake).not.toHaveBeenCalled();
  });

  it("keeps provider failures out of the account update result", async () => {
    updateUserFake.mockRejectedValueOnce(new Error("private provider detail"));
    const { updateAccount } = await import("@/app/actions/account");

    const result = await updateAccount({ name: "New name" });

    expect(result).toEqual({
      success: false,
      errorCode: "account.updateFailed",
      errorParams: undefined,
    });
  });

  it("resets flashcard scheduler optimization for the authenticated user", async () => {
    const { resetFlashcardSchedulerOptimization } = await import(
      "@/app/actions/account"
    );

    const result = await resetFlashcardSchedulerOptimization();

    expect(result).toEqual({ success: true });
    expect(resetFsrsOptimizationForUserMock).toHaveBeenCalledWith("user-1");
  });

  it("returns a user-facing error when flashcard optimization reset fails", async () => {
    resetFsrsOptimizationForUserMock.mockRejectedValueOnce(new Error("failed"));
    const { resetFlashcardSchedulerOptimization } = await import(
      "@/app/actions/account"
    );

    const result = await resetFlashcardSchedulerOptimization();

    expect(result).toEqual({
      success: false,
      errorCode: "flashcards.fsrsOptimization.updateFailed",
      errorParams: undefined,
    });
  });

  it("redirects to login after deleting the account", async () => {
    deleteAccountForUserMock.mockResolvedValueOnce({ success: true });
    const { deleteAccount } = await import("@/app/actions/account");

    await expect(
      deleteAccount({ password: "correct-password" }),
    ).rejects.toMatchObject({
      digest: expect.stringContaining("NEXT_REDIRECT;replace;/login;"),
    });
    expect(deleteAccountForUserMock).toHaveBeenCalledExactlyOnceWith(
      "user-1",
      "correct-password",
    );
  });

  it("returns the deletion error without redirecting when deletion fails", async () => {
    deleteAccountForUserMock.mockResolvedValueOnce({
      success: false,
      errorCode: "account.invalidPassword",
    });
    const { deleteAccount } = await import("@/app/actions/account");

    expect(await deleteAccount({ password: "wrong-password" })).toEqual({
      success: false,
      errorCode: "account.invalidPassword",
    });
  });
});
