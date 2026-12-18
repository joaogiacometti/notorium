import { hashPassword } from "better-auth/crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const {
  findAuthRecordFake,
  findAuthRecordsFake,
  createAuthRecordFake,
  deleteAuthRecordsFake,
  getUserAccessStatusFake,
} = vi.hoisted(() => ({
  findAuthRecordFake: vi.fn(),
  findAuthRecordsFake: vi.fn(),
  createAuthRecordFake: vi.fn(),
  deleteAuthRecordsFake: vi.fn(),
  getUserAccessStatusFake: vi.fn(),
}));

// Exercise the real auth configuration and access hooks; fake only I/O.
vi.mock("@/db/index", () => ({ getDb: () => ({}) }));
vi.mock("better-auth/adapters/drizzle", () => ({
  drizzleAdapter: () => () => {
    const adapter = {
      id: "auth-records-fake",
      findOne: findAuthRecordFake,
      findMany: findAuthRecordsFake,
      create: createAuthRecordFake,
      deleteMany: deleteAuthRecordsFake,
      transaction: async (callback: (tx: unknown) => Promise<unknown>) =>
        callback(adapter),
    };
    return adapter;
  },
}));
vi.mock("@/lib/auth/access-control", () => ({
  getUserAccessStatus: getUserAccessStatusFake,
}));

const member = {
  id: "member-1",
  email: "member@example.invalid",
  name: "Member",
  emailVerified: false,
  createdAt: new Date("2026-01-01T00:00:00Z"),
  updatedAt: new Date("2026-01-01T00:00:00Z"),
};

beforeEach(() => {
  vi.resetModules();
  vi.resetAllMocks();
  vi.stubEnv("BETTER_AUTH_URL", "http://localhost:3000");
  vi.stubEnv(
    "BETTER_AUTH_SECRET",
    "auth-access-test-secret-with-at-least-32-characters",
  );
  findAuthRecordFake.mockResolvedValue(null);
  findAuthRecordsFake.mockResolvedValue([]);
  createAuthRecordFake.mockImplementation(async ({ data }) => ({
    id: "record-1",
    ...data,
  }));
  deleteAuthRecordsFake.mockResolvedValue(0);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("sign-in access", () => {
  const password = "correct-password";

  async function signIn(withPassword: string) {
    const { getAuth } = await import("@/lib/auth/auth");
    return getAuth().api.signInEmail({
      body: { email: member.email, password: withPassword },
    });
  }

  function createdModels() {
    return createAuthRecordFake.mock.calls.map(([{ model }]) => model);
  }

  beforeEach(async () => {
    const passwordHash = await hashPassword(password);
    findAuthRecordFake.mockImplementation(async ({ model, where }) =>
      model === "user" && where[0]?.value === member.email
        ? {
            ...member,
            account: [
              {
                id: "account-1",
                providerId: "credential",
                accountId: member.id,
                userId: member.id,
                password: passwordHash,
              },
            ],
          }
        : null,
    );
  });

  it("gives an approved account a session", async () => {
    getUserAccessStatusFake.mockResolvedValue("approved");

    await expect(signIn(password)).resolves.toMatchObject({
      token: expect.any(String),
    });
    expect(createdModels()).toEqual(["session"]);
  });

  it("rejects wrong credentials with UNAUTHORIZED", async () => {
    await expect(signIn("wrong-password")).rejects.toMatchObject({
      status: "UNAUTHORIZED",
    });
    expect(createdModels()).toEqual([]);
  });

  it.each(["pending", "blocked"] as const)(
    "tells a %s account why only after its password matched",
    async (status) => {
      getUserAccessStatusFake.mockResolvedValue(status);
      const { deniedSignInStatus } = await import("@/lib/auth/sign-in-access");
      const refusal = (withPassword: string) =>
        signIn(withPassword).catch((error: unknown) => error);

      expect(deniedSignInStatus(await refusal(password))).toBe(status);
      expect(deniedSignInStatus(await refusal("wrong-password"))).toBeNull();
      expect(
        deniedSignInStatus(new Error(`ACCOUNT_${status.toUpperCase()}`)),
      ).toBeNull();
      expect(createdModels()).toEqual([]);
    },
  );

  it("answers sign-up for a taken email like a new one, with no session", async () => {
    const { getAuth } = await import("@/lib/auth/auth");
    const signUp = (email: string) =>
      getAuth().api.signUpEmail({
        body: { email, password: "new-password", name: "New member" },
      });

    const fresh = await signUp("new@example.invalid");
    const taken = await signUp(member.email);

    expect(taken.token).toBeNull();
    expect(fresh.token).toBeNull();
    expect(Object.keys(taken.user).sort()).toEqual(
      Object.keys(fresh.user).sort(),
    );
    expect(createdModels()).toEqual(["user", "account"]);
  });
});
