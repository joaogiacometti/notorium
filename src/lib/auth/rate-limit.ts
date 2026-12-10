import { headers } from "next/headers";
import { LIMITS } from "@/lib/config/limits";
import {
  getRateLimitStore,
  normalizeRateLimitKeyPart,
} from "@/lib/rate-limit/redis-store";

const SLIDING_WINDOW_SCRIPT = `
local key = KEYS[1]
local windowStart = tonumber(ARGV[1])
local now = tonumber(ARGV[2])
local limit = tonumber(ARGV[3])
local windowMs = tonumber(ARGV[4])
local member = ARGV[5]

redis.call("ZREMRANGEBYSCORE", key, "-inf", windowStart)
local count = redis.call("ZCARD", key)

if count >= limit then
  redis.call("PEXPIRE", key, windowMs)
  return 0
end

redis.call("ZADD", key, now, member)
redis.call("PEXPIRE", key, windowMs)
return 1
`;

function extractCandidateIp(headersList: Headers) {
  const forwardedForChain = headersList
    .get("x-forwarded-for")
    ?.split(",")
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
  const trustedProxyCount = LIMITS.trustedProxyCount;
  const forwardedForIndex = Math.max(
    0,
    (forwardedForChain?.length ?? 1) - trustedProxyCount - 1,
  );
  const forwardedFor = forwardedForChain?.[forwardedForIndex];

  const candidates = [
    forwardedFor,
    headersList.get("x-real-ip")?.trim(),
    headersList.get("cf-connecting-ip")?.trim(),
    headersList.get("x-vercel-forwarded-for")?.trim(),
  ];

  const trustedIp = candidates.find(
    (value) =>
      typeof value === "string" &&
      value.length > 0 &&
      value.length <= LIMITS.ipAddressMaxLength &&
      /^[a-z0-9:._-]+$/i.test(value),
  );

  return trustedIp ?? "no-ip";
}

async function getAuthRateLimitKey(identifier?: string) {
  const headersList = await headers();
  const ip = extractCandidateIp(headersList);
  const normalizedIp = normalizeRateLimitKeyPart(ip);
  const normalizedIdentifier = normalizeRateLimitKeyPart(
    identifier?.trim() ?? "anonymous",
  );
  return `${normalizedIp}:${normalizedIdentifier || "anonymous"}`;
}

/** Whether this attempt goes past the auth attempt window's limit. */
interface AuthRateLimitResult {
  limited: boolean;
}

export async function checkAuthRateLimit(
  identifier?: string,
): Promise<AuthRateLimitResult> {
  const key = `${LIMITS.authRateLimitPrefix}:${await getAuthRateLimitKey(identifier)}`;
  const now = Date.now();
  const windowMs = LIMITS.authRateLimitWindowSeconds * 1000;
  const windowStart = now - windowMs;
  const member = `${now}-${crypto.randomUUID()}`;

  const allowed = await getRateLimitStore().eval(
    SLIDING_WINDOW_SCRIPT,
    [key],
    [
      String(windowStart),
      String(now),
      String(LIMITS.authRateLimitMaxAttempts),
      String(windowMs),
      member,
    ],
  );

  return { limited: Number(allowed) === 0 };
}
