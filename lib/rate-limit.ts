import { NextRequest } from "next/server";
import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

const MAX_MEMORY_BUCKETS = 5000;
const memoryBuckets = new Map<string, number[]>();

let cachedRedis: Redis | null | undefined;
const ratelimiters = new Map<string, Ratelimit>();

function getRedisClient(): Redis | null {
  if (cachedRedis !== undefined) return cachedRedis;
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) {
    cachedRedis = null;
    return null;
  }
  cachedRedis = new Redis({ url, token });
  return cachedRedis;
}

function getRatelimiter(redis: Redis, limit: number, windowMs: number) {
  const windowSeconds = Math.max(1, Math.floor(windowMs / 1000));
  const key = `${limit}_${windowSeconds}`;

  if (!ratelimiters.has(key)) {
    ratelimiters.set(
      key,
      new Ratelimit({
        redis,
        limiter: Ratelimit.slidingWindow(limit, `${windowSeconds} s`),
        analytics: true,
        prefix: `@upstash/ratelimit/${key}`,
      })
    );
  }
  return ratelimiters.get(key)!;
}

function getClientKey(request: NextRequest | Request) {
  const headers = request.headers;
  const forwardedFor = headers.get("x-forwarded-for");
  if (forwardedFor) {
    const first = forwardedFor.split(",")[0]?.trim();
    if (first) return first;
  }
  return headers.get("x-real-ip") || "anonymous";
}

function inMemorySlidingWindow(key: string, limit: number, windowMs: number) {
  const now = Date.now();
  const windowStart = now - windowMs;

  if (memoryBuckets.size > MAX_MEMORY_BUCKETS) {
    for (const [k, stamps] of memoryBuckets.entries()) {
      const fresh = stamps.filter((t) => t > windowStart);
      if (fresh.length === 0) memoryBuckets.delete(k);
      else memoryBuckets.set(k, fresh);
    }
    if (memoryBuckets.size > MAX_MEMORY_BUCKETS) {
      memoryBuckets.clear();
    }
  }

  const timestamps = (memoryBuckets.get(key) || []).filter((t) => t > windowStart);
  if (timestamps.length >= limit) {
    const oldest = timestamps[0] || now;
    return { success: false, remaining: 0, reset: oldest + windowMs };
  }

  timestamps.push(now);
  memoryBuckets.set(key, timestamps);
  return { success: true, remaining: Math.max(0, limit - timestamps.length), reset: now + windowMs };
}

/**
 * Distributed Rate Limiting using Upstash Redis, with bounded in-memory sliding-window
 * fallback when Upstash env vars are not yet configured or Redis is momentarily unavailable.
 */
export async function rateLimit(request: NextRequest | Request, limit: number = 5, windowMs: number = 60000) {
  const ip = getClientKey(request);
  const identifier = `ratelimit_${ip}`;
  const redis = getRedisClient();

  if (!redis) {
    return inMemorySlidingWindow(`${identifier}_${limit}_${windowMs}`, limit, windowMs);
  }

  try {
    const ratelimiter = getRatelimiter(redis, limit, windowMs);
    const { success, remaining, reset } = await ratelimiter.limit(identifier);
    return { success, remaining, reset };
  } catch (error) {
    console.error("❌ Rate limit error (falling back to in-memory limiter):", error);
    return inMemorySlidingWindow(`${identifier}_${limit}_${windowMs}`, limit, windowMs);
  }
}
