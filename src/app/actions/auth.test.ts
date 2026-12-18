import { APIError } from "better-auth/api";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { allowSessionFor } from "@/lib/auth/sign-in-access";

const { signInEmailMock, checkAuthRateLimitFake, getUserAccessStatusFake } =
  vi.hoisted(() => ({
    signInEmailMock: vi.fn(),
    checkAuthRateLimitFake: vi.fn(),
    getUserAccessStatusFake: vi.fn(),
  }));

vi.mock("@/features/auth/mutations", () => ({
  claimInitialAdminAccess: vi.fn(),
}));

vi.mock("@/lib/auth/access-control", () => ({
  getUserAccessStatus: getUserAccessStatusFake,
}));

vi.mock("@/lib/auth/auth", () => ({
  getAuth: () => ({
    api: {
      signInEmail: signInEmailMock,
    },
  }),
}));

vi.mock("@/lib/auth/rate-limit", () => ({
  checkAuthRateLimit: checkAuthRateLimitFake,
}));

describe("auth email normalization", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    checkAuthRateLimitFake.mockResolvedValue({ limited: false });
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
