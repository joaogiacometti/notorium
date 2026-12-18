import { APIError } from "better-auth/api";
import { beforeEach, describe, expect, it, vi } from "vitest";

const deleteUserMock = vi.fn();
const headersMock = vi.fn();

const { purgeUserBlobsMock } = vi.hoisted(() => ({
  purgeUserBlobsMock: vi.fn(),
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

vi.mock("@/features/attachments/blob-gc", () => ({
  purgeUserBlobs: purgeUserBlobsMock,
}));

describe("deleteAccountForUser", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    headersMock.mockResolvedValue(new Headers());
    deleteUserMock.mockResolvedValue(undefined);
    purgeUserBlobsMock.mockResolvedValue(undefined);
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
