import { APIError } from "better-auth/api";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LIMITS } from "@/lib/config/limits";
import { FakeDailyRateLimiter } from "@/test/fake-daily-rate-limiter";

const deleteUserMock = vi.fn();
const headersMock = vi.fn();

const { purgeUserBlobsMock, dailyLimiter } = vi.hoisted(() => ({
  purgeUserBlobsMock: vi.fn(),
  dailyLimiter: { current: null as FakeDailyRateLimiter | null },
}));

vi.mock("next/headers", () => ({
  headers: headersMock,
}));

vi.mock("@/lib/auth/auth", () => ({
  getAuth: () => ({
    api: {
      deleteUser: deleteUserMock,
    },
  }),
}));

vi.mock("@/lib/rate-limit/user-rate-limit", () => ({
  consumeUserDailyRateLimit: (
    options: Parameters<FakeDailyRateLimiter["consume"]>[0],
  ) => dailyLimiter.current?.consume(options),
}));

vi.mock("@/features/attachments/blob-gc", () => ({
  purgeUserBlobs: purgeUserBlobsMock,
}));

describe("deleteAccountForUser", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    headersMock.mockResolvedValue(new Headers());
    deleteUserMock.mockResolvedValue(undefined);
    purgeUserBlobsMock.mockResolvedValue(undefined);
    dailyLimiter.current = new FakeDailyRateLimiter();
  });

  it("deletes the user with their password and purges their blobs", async () => {
    const { deleteAccountForUser } = await import(
      "@/features/account/mutations"
    );

    const result = await deleteAccountForUser("user-1", "correct-password");

    expect(result).toEqual({ success: true });
    expect(deleteUserMock).toHaveBeenCalledWith(
      expect.objectContaining({
        body: expect.objectContaining({ password: "correct-password" }),
      }),
    );
    expect(purgeUserBlobsMock).toHaveBeenCalledWith("user-1");
  });

  it("reports a wrong password and keeps the account", async () => {
    deleteUserMock.mockRejectedValueOnce(
      APIError.from("BAD_REQUEST", {
        code: "INVALID_PASSWORD",
        message: "Invalid password",
      }),
    );

    const { deleteAccountForUser } = await import(
      "@/features/account/mutations"
    );

    const result = await deleteAccountForUser("user-1", "wrong-password");

    expect(result).toMatchObject({
      success: false,
      errorCode: "account.invalidPassword",
    });
    expect(purgeUserBlobsMock).not.toHaveBeenCalled();
  });

  it("stops password attempts once the user's daily cap is used up", async () => {
    deleteUserMock.mockRejectedValue(
      APIError.from("BAD_REQUEST", {
        code: "INVALID_PASSWORD",
        message: "Invalid password",
      }),
    );

    const { deleteAccountForUser } = await import(
      "@/features/account/mutations"
    );

    for (
      let attempt = 0;
      attempt < LIMITS.deleteAccountAttemptsPerDay;
      attempt++
    ) {
      await deleteAccountForUser("user-1", `guess-${attempt}`);
    }
    deleteUserMock.mockClear();

    const result = await deleteAccountForUser("user-1", "another-guess");

    expect(result).toMatchObject({
      success: false,
      errorCode: "auth.rateLimited",
    });
    expect(deleteUserMock).not.toHaveBeenCalled();
  });

  it("returns an error and skips blob purge when auth deletion fails", async () => {
    deleteUserMock.mockRejectedValueOnce(new Error("auth failed"));

    const { deleteAccountForUser } = await import(
      "@/features/account/mutations"
    );

    const result = await deleteAccountForUser("user-1", "correct-password");

    expect(result).toEqual({
      success: false,
      errorCode: "account.deleteFailed",
      errorParams: undefined,
    });
    expect(purgeUserBlobsMock).not.toHaveBeenCalled();
  });
});
