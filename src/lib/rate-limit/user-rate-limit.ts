import {
  getRateLimitStore,
  normalizeRateLimitKeyPart,
} from "@/lib/rate-limit/redis-store";

export function getUtcDayKey(now: Date) {
  return now.toISOString().slice(0, 10);
}

export function getUtcDayResetAt(now: Date) {
  return new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate() + 1,
      0,
      0,
      0,
      0,
    ),
  );
}

interface ConsumeUserDailyRateLimitOptions {
  prefix: string;
  userId: string;
  limit: number;
  now?: Date;
}

export async function consumeUserDailyRateLimit({
  prefix,
  userId,
  limit,
  now = new Date(),
}: ConsumeUserDailyRateLimitOptions): Promise<
  | { limited: false; remaining: number; resetAt: string }
  | { limited: true; remaining: 0; resetAt: string }
> {
  const normalizedUserId = normalizeRateLimitKeyPart(userId);
  const dayKey = getUtcDayKey(now);
  const resetAt = getUtcDayResetAt(now);
  const key = `${prefix}:${dayKey}:${normalizedUserId}`;
  const count = await getRateLimitStore().incrWithExpireAt(
    key,
    Math.floor(resetAt.getTime() / 1000),
  );

  if (count > limit) {
    return {
      limited: true,
      remaining: 0,
      resetAt: resetAt.toISOString(),
    };
  }

  return {
    limited: false,
    remaining: Math.max(0, limit - count),
    resetAt: resetAt.toISOString(),
  };
}

interface TryAcquireUserExpiringLockOptions {
  prefix: string;
  userId: string;
  ttlSeconds: number;
}

export async function tryAcquireUserExpiringLock({
  prefix,
  userId,
  ttlSeconds,
}: TryAcquireUserExpiringLockOptions): Promise<boolean> {
  const normalizedUserId = normalizeRateLimitKeyPart(userId);
  const key = `${prefix}:${normalizedUserId}`;
  return getRateLimitStore().setIfAbsent(key, "1", ttlSeconds);
}

interface ReleaseUserExpiringLockOptions {
  prefix: string;
  userId: string;
}

export async function releaseUserExpiringLock({
  prefix,
  userId,
}: ReleaseUserExpiringLockOptions): Promise<void> {
  const normalizedUserId = normalizeRateLimitKeyPart(userId);
  const key = `${prefix}:${normalizedUserId}`;
  await getRateLimitStore().del(key);
}
