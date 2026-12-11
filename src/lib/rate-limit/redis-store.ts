import { Redis } from "@upstash/redis";
import { createClient as createRedisClient } from "redis";
import { getServerEnv } from "@/env";
import { LIMITS } from "@/lib/config/limits";
import { logServerFailure } from "@/lib/server/log-failure";

interface RateLimitStore {
  incrWithExpireAt(key: string, expireAtUnixSeconds: number): Promise<number>;
  setIfAbsent(key: string, value: string, ttlSeconds: number): Promise<boolean>;
  del(key: string): Promise<void>;
  eval(script: string, keys: string[], args: string[]): Promise<unknown>;
}

function createUpstashStore(url: string, token: string): RateLimitStore {
  const client = new Redis({
    url,
    token,
    // A function gives each request its own signal, and an aborted request
    // rejects. A shared signal would resolve every later command with null.
    signal: () => AbortSignal.timeout(LIMITS.rateLimitStoreTimeoutMs),
  });

  return {
    async incrWithExpireAt(key, expireAtUnixSeconds) {
      const count = await client.incr(key);
      if (count === 1) {
        await client.expireat(key, expireAtUnixSeconds);
      }
      return count;
    },
    async setIfAbsent(key, value, ttlSeconds) {
      const result = await client.set(key, value, { nx: true, ex: ttlSeconds });
      return result === "OK";
    },
    async del(key) {
      await client.del(key);
    },
    eval(script, keys, args) {
      return client.eval(script, keys, args);
    },
  };
}

function createNodeRedisStore(url: string): RateLimitStore {
  const client = createRedisClient({
    url,
    // Commands that cannot be sent in time, such as while offline, fail.
    commandOptions: { timeout: LIMITS.rateLimitStoreTimeoutMs },
  });
  // node-redis rethrows "error" events nobody listens to, which exits the
  // process. With a listener it reconnects on its own.
  client.on("error", (error) => {
    logServerFailure("rate_limit_store_failed", "rateLimit.redis", error);
  });
  client.connect().catch(() => {
    // Already reported through the "error" listener.
  });

  return {
    async incrWithExpireAt(key, expireAtUnixSeconds) {
      const count = await client.incr(key);
      if (count === 1) {
        await client.expireAt(key, expireAtUnixSeconds);
      }
      return count;
    },
    async setIfAbsent(key, value, ttlSeconds) {
      const result = await client.set(key, value, { NX: true, EX: ttlSeconds });
      return result === "OK";
    },
    async del(key) {
      await client.del(key);
    },
    eval(script, keys, args) {
      return client.eval(script, { keys, arguments: args });
    },
  };
}

function createStore(): RateLimitStore {
  const appEnv = getServerEnv();
  if (appEnv.RATE_LIMIT_BACKEND === "redis" && appEnv.REDIS_URL) {
    return createNodeRedisStore(appEnv.REDIS_URL);
  }
  if (
    appEnv.RATE_LIMIT_BACKEND === "upstash" &&
    appEnv.UPSTASH_REDIS_REST_URL &&
    appEnv.UPSTASH_REDIS_REST_TOKEN
  ) {
    return createUpstashStore(
      appEnv.UPSTASH_REDIS_REST_URL,
      appEnv.UPSTASH_REDIS_REST_TOKEN,
    );
  }
  // getServerEnv() already rejects a backend without its connection settings.
  throw new Error(
    `Rate limit backend "${appEnv.RATE_LIMIT_BACKEND}" is not configured`,
  );
}

let store: RateLimitStore | null = null;

/** One store per process; getServerEnv() is cached, so the backend never changes. */
export function getRateLimitStore(): RateLimitStore {
  store ??= createStore();
  return store;
}

export function normalizeRateLimitKeyPart(value: string) {
  return value.toLowerCase().replaceAll(/[^a-z0-9:._-]/g, "");
}
