import { vi } from "vitest";

function stubRequiredEnv() {
  vi.stubEnv(
    "DATABASE_URL",
    "postgresql://postgres:postgres@localhost:5432/notorium",
  );
  vi.stubEnv("BETTER_AUTH_SECRET", "12345678901234567890123456789012");
  vi.stubEnv("OPENROUTER_API_KEY", "openrouter-key");
  vi.stubEnv("OPENROUTER_MODEL", "openrouter/model");
  vi.stubEnv("BLOB_READ_WRITE_TOKEN", "blob-token");
  vi.stubEnv("RESEND_API_KEY", "resend-key");
  vi.stubEnv("RESEND_FROM_EMAIL", "Notorium <notifications@example.com>");
  vi.stubEnv("CRON_SECRET", "12345678901234567890123456789012");
}

/** Stubs a valid server env that selects the Upstash rate-limit backend. */
export function stubUpstashEnv() {
  vi.stubEnv("RATE_LIMIT_BACKEND", "upstash");
  vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://example.com");
  vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "token");
  stubRequiredEnv();
}

/** Stubs a valid server env that selects the node-redis rate-limit backend. */
export function stubRedisEnv() {
  vi.stubEnv("RATE_LIMIT_BACKEND", "redis");
  vi.stubEnv("REDIS_URL", "redis://localhost:6379");
  stubRequiredEnv();
}
