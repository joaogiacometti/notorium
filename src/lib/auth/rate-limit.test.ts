import { beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { LIMITS } from "@/lib/config/limits";
import { fakeNodeRedisClient } from "@/test/fake-node-redis-client";
import { stubRedisEnv, stubUpstashEnv } from "@/test/rate-limit-env";

function mockHeaders(values: Record<string, string>) {
  vi.doMock("next/headers", () => ({
    headers: async () => new Headers(values),
  }));
}

describe("checkAuthRateLimit", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.unstubAllEnvs();
  });

  it("keys attempts by ip and identifier and reports when Upstash rejects one", async () => {
    stubUpstashEnv();
    mockHeaders({ "x-forwarded-for": "203.0.113.10" });

    const upstashEvalFake = vi
      .fn()
      .mockResolvedValueOnce(1)
      .mockResolvedValueOnce(0);
    class FakeUpstashRedis {
      eval = upstashEvalFake;
    }

    vi.doMock("@upstash/redis", () => ({ Redis: FakeUpstashRedis }));

    const { checkAuthRateLimit } = await import("@/lib/auth/rate-limit");

    await expect(checkAuthRateLimit("User@Example.com")).resolves.toEqual({
      limited: false,
    });
    await expect(checkAuthRateLimit("User@Example.com")).resolves.toEqual({
      limited: true,
    });

    expect(upstashEvalFake).toHaveBeenCalledWith(
      expect.any(String),
      [`${LIMITS.authRateLimitPrefix}:203.0.113.10:userexample.com`],
      expect.any(Array),
    );
  });

  it("shares the single node-redis connection with user rate limits", async () => {
    stubRedisEnv();
    mockHeaders({ "x-real-ip": "198.51.100.4" });

    const redisEvalFake = vi.fn().mockResolvedValue(1);
    const redisDelFake = vi.fn().mockResolvedValue(1);
    const redisConnectFake = vi.fn().mockResolvedValue({});
    const createClientFake = vi.fn(() =>
      fakeNodeRedisClient({
        connect: redisConnectFake,
        eval: redisEvalFake,
        del: redisDelFake,
      }),
    );

    vi.doMock("redis", () => ({ createClient: createClientFake }));

    const { checkAuthRateLimit } = await import("@/lib/auth/rate-limit");
    const { releaseUserExpiringLock } = await import(
      "@/lib/rate-limit/user-rate-limit"
    );

    await expect(checkAuthRateLimit("ada@example.com")).resolves.toEqual({
      limited: false,
    });
    await releaseUserExpiringLock({ prefix: "fsrs", userId: "user-1" });

    expect(createClientFake).toHaveBeenCalledTimes(1);
    expect(redisConnectFake).toHaveBeenCalledTimes(1);
    expect(redisEvalFake).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        keys: [`${LIMITS.authRateLimitPrefix}:198.51.100.4:adaexample.com`],
      }),
    );
  });

  it("falls back to no-ip and anonymous when headers and identifier are unusable", async () => {
    stubUpstashEnv();
    mockHeaders({
      "x-forwarded-for": "x".repeat(LIMITS.ipAddressMaxLength + 1),
    });

    const upstashEvalFake = vi.fn().mockResolvedValue(1);
    class FakeUpstashRedis {
      eval = upstashEvalFake;
    }

    vi.doMock("@upstash/redis", () => ({ Redis: FakeUpstashRedis }));

    const { checkAuthRateLimit } = await import("@/lib/auth/rate-limit");

    await checkAuthRateLimit("!!!");

    expect(upstashEvalFake).toHaveBeenCalledWith(
      expect.any(String),
      [`${LIMITS.authRateLimitPrefix}:no-ip:anonymous`],
      expect.any(Array),
    );
  });

  it("keeps running and logs when the node-redis connection reports an error", async () => {
    stubRedisEnv();
    mockHeaders({ "x-real-ip": "198.51.100.4" });
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    onTestFinished(() => consoleErrorSpy.mockRestore());

    const client = fakeNodeRedisClient({ eval: vi.fn().mockResolvedValue(1) });
    vi.doMock("redis", () => ({ createClient: () => client }));

    const { checkAuthRateLimit } = await import("@/lib/auth/rate-limit");
    await checkAuthRateLimit("ada@example.com");

    const connectionError = Object.assign(new Error("connect ECONNRESET"), {
      code: "ECONNRESET",
    });
    expect(() => client.emit("error", connectionError)).not.toThrow();
    expect(JSON.parse(String(consoleErrorSpy.mock.calls[0]?.[0]))).toEqual({
      event: "rate_limit_store_failed",
      scope: "rateLimit.redis",
      errorName: "Error",
      errorCode: "ECONNRESET",
    });
  });

  it("fails instead of waiting when Upstash does not answer", async () => {
    stubUpstashEnv();
    mockHeaders({ "x-real-ip": "198.51.100.4" });
    vi.doUnmock("@upstash/redis");
    vi.doMock("@/lib/config/limits", async (importOriginal) => {
      const { LIMITS: actual } =
        await importOriginal<typeof import("@/lib/config/limits")>();
      return { LIMITS: { ...actual, rateLimitStoreTimeoutMs: 20 } };
    });
    onTestFinished(() => {
      vi.doUnmock("@/lib/config/limits");
      vi.unstubAllGlobals();
    });
    vi.stubGlobal(
      "fetch",
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener("abort", () =>
            reject(init.signal?.reason),
          );
        }),
    );

    const { checkAuthRateLimit } = await import("@/lib/auth/rate-limit");

    await expect(checkAuthRateLimit("ada@example.com")).rejects.toThrow(
      "timeout",
    );
  });
});
