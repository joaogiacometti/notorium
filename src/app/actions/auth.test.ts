import { APIError } from "better-auth/api";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { allowSessionFor } from "@/lib/auth/sign-in-access";

const {
  claimInitialAdminAccessMock,
  getResumeHrefForUserMock,
  getUserAccessStatusFake,
  requestHeaders,
  signInEmailMock,
  signOutMock,
  signUpEmailMock,
} = vi.hoisted(() => ({
  claimInitialAdminAccessMock: vi.fn(),
  getResumeHrefForUserMock: vi.fn(),
  getUserAccessStatusFake: vi.fn(),
  requestHeaders: new Headers({ cookie: "session-fixture" }),
  signInEmailMock: vi.fn(),
  signOutMock: vi.fn(),
  signUpEmailMock: vi.fn(),
}));

vi.mock("next/headers", () => ({
  headers: async () => requestHeaders,
}));

vi.mock("@/app/(app)/resume-href", () => ({
  getResumeHrefForUser: getResumeHrefForUserMock,
}));

vi.mock("@/features/auth/mutations", () => ({
  claimInitialAdminAccess: claimInitialAdminAccessMock,
}));

vi.mock("@/lib/auth/access-control", () => ({
  getUserAccessStatus: getUserAccessStatusFake,
}));

vi.mock("@/lib/auth/auth", () => ({
  getAuth: () => ({
    api: {
      signInEmail: signInEmailMock,
      signOut: signOutMock,
      signUpEmail: signUpEmailMock,
    },
  }),
}));

describe("auth email normalization", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    getResumeHrefForUserMock.mockResolvedValue(undefined);
  });

  it("signs in an approved account with the normalized email and redirects to home", async () => {
    signInEmailMock.mockResolvedValue({ user: { id: "user-1" } });
    const { loginAction } = await import("@/app/actions/auth");

    await expect(
      loginAction({
        email: "  User@Example.COM  ",
        password: "securepass",
      }),
    ).rejects.toMatchObject({
      digest: expect.stringContaining("NEXT_REDIRECT;replace;/home;"),
    });
    expect(signInEmailMock).toHaveBeenCalledWith({
      body: { email: "user@example.com", password: "securepass" },
    });
  });

  it("resumes the last opened document after signing in", async () => {
    signInEmailMock.mockResolvedValue({ user: { id: "user-1" } });
    getResumeHrefForUserMock.mockResolvedValue(
      "/folders/f1/documents/notes/n1",
    );
    const { loginAction } = await import("@/app/actions/auth");

    await expect(
      loginAction({
        email: "user@example.com",
        password: "securepass",
      }),
    ).rejects.toMatchObject({
      digest: expect.stringContaining(
        "NEXT_REDIRECT;replace;/folders/f1/documents/notes/n1;",
      ),
    });
  });

  it("falls back to home if resolving the last opened document fails", async () => {
    signInEmailMock.mockResolvedValue({ user: { id: "user-1" } });
    getResumeHrefForUserMock.mockRejectedValueOnce(new Error("read failed"));
    const { loginAction } = await import("@/app/actions/auth");

    await expect(
      loginAction({
        email: "user@example.com",
        password: "securepass",
      }),
    ).rejects.toMatchObject({
      digest: expect.stringContaining("NEXT_REDIRECT;replace;/home;"),
    });
  });
});

describe("login access", () => {
  beforeEach(() => {
    vi.resetAllMocks();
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

describe("signUpAction", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("signs in the initial admin and redirects to home", async () => {
    signUpEmailMock.mockResolvedValue({ user: { id: "admin-1" } });
    claimInitialAdminAccessMock.mockResolvedValue(true);
    signInEmailMock.mockResolvedValue({ user: { id: "admin-1" } });
    const { signUpAction } = await import("@/app/actions/auth");

    await expect(
      signUpAction({
        name: "Admin User",
        email: "admin@example.com",
        password: "securepass",
        confirmPassword: "securepass",
      }),
    ).rejects.toMatchObject({
      digest: expect.stringContaining("NEXT_REDIRECT;replace;/home;"),
    });
  });

  it("redirects later signups to the pending approval notice", async () => {
    signUpEmailMock.mockResolvedValue({ user: { id: "user-2" } });
    claimInitialAdminAccessMock.mockResolvedValue(false);
    const { signUpAction } = await import("@/app/actions/auth");

    await expect(
      signUpAction({
        name: "New User",
        email: "new@example.com",
        password: "securepass",
        confirmPassword: "securepass",
      }),
    ).rejects.toMatchObject({
      digest: expect.stringContaining(
        "NEXT_REDIRECT;replace;/login?pendingApproval=1;",
      ),
    });
    expect(signInEmailMock).not.toHaveBeenCalled();
  });
});

describe("logoutAction", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("signs out with the request headers and redirects to login", async () => {
    signOutMock.mockResolvedValue({ success: true });
    const { logoutAction } = await import("@/app/actions/auth");

    await expect(logoutAction()).rejects.toMatchObject({
      digest: expect.stringContaining("NEXT_REDIRECT;replace;/login;"),
    });
    expect(signOutMock).toHaveBeenCalledExactlyOnceWith({
      headers: requestHeaders,
    });
  });

  it("returns a generic action error when sign-out throws", async () => {
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    signOutMock.mockRejectedValueOnce(new Error("database unavailable"));
    const { logoutAction } = await import("@/app/actions/auth");

    expect(await logoutAction()).toEqual({
      success: false,
      errorCode: "common.generic",
      errorParams: undefined,
    });
    consoleErrorSpy.mockRestore();
  });
});
