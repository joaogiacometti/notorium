import { APIError } from "better-auth/api";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { allowSessionFor } from "@/lib/auth/sign-in-access";
import { LIMITS } from "@/lib/config/limits";

const {
  getApprovedUserByEmailMock,
  consumeUserDailyRateLimitMock,
  requestPasswordResetMock,
  resetPasswordMock,
  signInEmailMock,
  signUpEmailMock,
  signOutMock,
  getServerEnvMock,
  checkAuthRateLimitFake,
  getUserAccessStatusFake,
} = vi.hoisted(() => ({
  getApprovedUserByEmailMock: vi.fn(),
  consumeUserDailyRateLimitMock: vi.fn(),
  requestPasswordResetMock: vi.fn(),
  resetPasswordMock: vi.fn(),
  signInEmailMock: vi.fn(),
  signUpEmailMock: vi.fn(),
  signOutMock: vi.fn(),
  getServerEnvMock: vi.fn(),
  checkAuthRateLimitFake: vi.fn(),
  getUserAccessStatusFake: vi.fn(),
}));

vi.mock("@/env", () => ({
  getServerEnv: getServerEnvMock,
}));

vi.mock("@/features/auth/mutations", () => ({
  claimInitialAdminAccess: vi.fn(),
}));

vi.mock("@/features/auth/queries", () => ({
  getApprovedUserByEmail: getApprovedUserByEmailMock,
}));

vi.mock("@/lib/auth/access-control", () => ({
  getUserAccessStatus: getUserAccessStatusFake,
}));

vi.mock("@/lib/auth/auth", () => ({
  getAuth: () => ({
    api: {
      requestPasswordReset: requestPasswordResetMock,
      resetPassword: resetPasswordMock,
      signInEmail: signInEmailMock,
      signUpEmail: signUpEmailMock,
      signOut: signOutMock,
    },
  }),
}));

vi.mock("@/lib/auth/rate-limit", () => ({
  checkAuthRateLimit: checkAuthRateLimitFake,
}));

vi.mock("@/lib/rate-limit/user-rate-limit", () => ({
  consumeUserDailyRateLimit: consumeUserDailyRateLimitMock,
}));

describe("password reset actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getServerEnvMock.mockReturnValue({
      BETTER_AUTH_URL: "https://notorium.example.com",
    });
    getApprovedUserByEmailMock.mockResolvedValue({
      id: "user-1",
      email: "active@example.com",
    });
    consumeUserDailyRateLimitMock.mockResolvedValue({
      limited: false,
      remaining: 2,
      resetAt: "2026-04-30T00:00:00.000Z",
    });
    requestPasswordResetMock.mockResolvedValue({});
    resetPasswordMock.mockResolvedValue({});
  });

  describe("requestPasswordResetAction", () => {
    it("rejects invalid input", async () => {
      const { requestPasswordResetAction } = await import("@/app/actions/auth");

      const result = await requestPasswordResetAction({
        email: "not-valid",
      });

      expect(result).toMatchObject({
        success: false,
        errorCode: "auth.invalidInput",
      });
      expect(requestPasswordResetMock).not.toHaveBeenCalled();
    });

    it("returns generic success for missing, pending, or blocked users", async () => {
      getApprovedUserByEmailMock.mockResolvedValue(null);
      const { requestPasswordResetAction } = await import("@/app/actions/auth");

      const result = await requestPasswordResetAction({
        email: "unknown@example.com",
      });

      expect(result).toEqual({ success: true });
      expect(consumeUserDailyRateLimitMock).not.toHaveBeenCalled();
      expect(requestPasswordResetMock).not.toHaveBeenCalled();
    });

    it("sends reset email for approved users", async () => {
      const { requestPasswordResetAction } = await import("@/app/actions/auth");

      const result = await requestPasswordResetAction({
        email: "active@example.com",
      });

      expect(result).toEqual({ success: true });
      expect(consumeUserDailyRateLimitMock).toHaveBeenCalledWith({
        prefix: LIMITS.passwordResetRateLimitPrefix,
        userId: "user-1",
        limit: LIMITS.passwordResetRateLimitPerDay,
      });
      expect(requestPasswordResetMock).toHaveBeenCalledWith({
        body: {
          email: "active@example.com",
          redirectTo: "https://notorium.example.com/reset-password",
        },
      });
    });

    it.each(["active@example.com", "  Active@Example.COM  "])(
      "blocks reset for %s after the daily email limit",
      async (email) => {
        consumeUserDailyRateLimitMock.mockResolvedValueOnce({
          limited: true,
          remaining: 0,
          resetAt: "2026-04-30T00:00:00.000Z",
        });
        const { requestPasswordResetAction } = await import(
          "@/app/actions/auth"
        );

        const result = await requestPasswordResetAction({
          email,
        });

        expect(result).toMatchObject({
          success: false,
          errorCode: "auth.rateLimited",
        });
        expect(requestPasswordResetMock).not.toHaveBeenCalled();
      },
    );
  });

  describe("resetPasswordAction", () => {
    it("rejects invalid input", async () => {
      const { resetPasswordAction } = await import("@/app/actions/auth");

      const result = await resetPasswordAction({
        token: "",
        password: "short",
        confirmPassword: "short",
      });

      expect(result).toMatchObject({
        success: false,
        errorCode: "auth.invalidInput",
      });
      expect(resetPasswordMock).not.toHaveBeenCalled();
    });

    it("maps Better Auth failures to generic client-safe errors", async () => {
      resetPasswordMock.mockRejectedValueOnce(new Error("invalid token"));
      const { resetPasswordAction } = await import("@/app/actions/auth");

      const result = await resetPasswordAction({
        token: "token-1",
        password: "securepass",
        confirmPassword: "securepass",
      });

      expect(result).toMatchObject({
        success: false,
        errorCode: "auth.passwordResetFailed",
      });
    });

    it("resets password with token and new password", async () => {
      const { resetPasswordAction } = await import("@/app/actions/auth");

      const result = await resetPasswordAction({
        token: "token-1",
        password: "securepass",
        confirmPassword: "securepass",
      });

      expect(result).toEqual({ success: true });
      expect(resetPasswordMock).toHaveBeenCalledWith({
        body: {
          token: "token-1",
          newPassword: "securepass",
        },
      });
    });
  });
});

describe("auth email normalization", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    checkAuthRateLimitFake.mockResolvedValue({ limited: false });
    consumeUserDailyRateLimitMock.mockResolvedValue({ limited: false });
    getServerEnvMock.mockReturnValue({
      BETTER_AUTH_URL: "https://notorium.example.com",
    });
  });

  it("signs in an approved account with the normalized email", async () => {
    const { loginAction } = await import("@/app/actions/auth");

    const result = await loginAction({
      email: "  User@Example.COM  ",
      password: "securepass",
    });

    expect(result).toEqual({ success: true, data: { redirectTo: "/" } });
    expect(signInEmailMock).toHaveBeenCalledWith({
      body: { email: "user@example.com", password: "securepass" },
    });
  });

  it("sends an approved reset for mixed-case email and consumes quota once", async () => {
    getApprovedUserByEmailMock.mockImplementation(async (email) =>
      email === "user@example.com"
        ? { id: "user-1", email: "user@example.com" }
        : null,
    );
    const { requestPasswordResetAction } = await import("@/app/actions/auth");

    const result = await requestPasswordResetAction({
      email: "  User@Example.COM  ",
    });

    expect(result).toEqual({ success: true });
    expect(consumeUserDailyRateLimitMock).toHaveBeenCalledTimes(1);
    expect(requestPasswordResetMock).toHaveBeenCalledExactlyOnceWith({
      body: {
        email: "user@example.com",
        redirectTo: "https://notorium.example.com/reset-password",
      },
    });
  });
});

describe("login access", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    checkAuthRateLimitFake.mockResolvedValue({ limited: false });
  });

  async function login(password: string) {
    const { loginAction } = await import("@/app/actions/auth");
    return loginAction({ email: "user@example.com", password });
  }

  it.each([
    ["pending", "auth.accessPending"],
    ["blocked", "auth.accessBlocked"],
  ] as const)(
    "tells a %s account its status when sign-in refuses the session",
    async (status, errorCode) => {
      getUserAccessStatusFake.mockResolvedValue(status);
      // better-auth reaches the session gate only after the password matched.
      signInEmailMock.mockImplementation(() => allowSessionFor("user-1"));

      expect(await login("securepass")).toMatchObject({
        success: false,
        errorCode,
      });
    },
  );

  it("gives a wrong password the generic failure", async () => {
    signInEmailMock.mockRejectedValue(
      APIError.from("UNAUTHORIZED", {
        code: "INVALID_EMAIL_OR_PASSWORD",
        message: "Invalid email or password",
      }),
    );

    expect(await login("wrongpass")).toMatchObject({
      success: false,
      errorCode: "auth.loginFailed",
    });
  });
});
