import { Ratelimit } from "@upstash/ratelimit";
import { redis } from "./redis";
import { logger } from "./logger";
import { ANONYMOUS_CLIENT, UNVERIFIED_CLIENT } from "./request-identity";

export type RateLimitResult = {
  success: boolean;
  remaining: number;
  limit: number;
  reset: number;
  unavailable?: boolean;
};

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

// [requests, window], counted separately for every visitor or account.
const policies = {
  reviews: [10, HOUR],
  forgotPassword: [3, HOUR],
  resetPassword: [10, HOUR],
  contact: [5, HOUR],
  coupons: [15, HOUR],
  wishlist: [100, HOUR],
  admin: [100, MINUTE],
  orders: [50, MINUTE],
  // On top of `orders`, so one address cannot hoard stock with many guest emails.
  ordersIp: [20, 10 * MINUTE],
  // Registration and sign-in
  auth: [5, MINUTE],
} as const;
export type RateLimitType = keyof typeof policies;

// Visitors whose IP address is unknown or uncertain are counted together. With
// the normal limits a few of them would lock everybody else out, so the shared
// allowance is larger: it only stops floods.
const SHARED_ALLOWANCE = 20;

const MAX_LOCAL_COUNTERS = 10_000;
type LocalCounter = { count: number; reset: number };
const localCounters = new Map<RateLimitType, Map<string, LocalCounter>>();
const upstashLimiters = new Map<string, Ratelimit>();

function unavailable(type: RateLimitType, reason: string, code?: string): RateLimitResult {
  // Local development stays usable; deployed stores refuse the request, so an
  // outage cannot switch the protection off.
  if (process.env.NODE_ENV === "development") {
    logger.warn(`${reason}; allowing the request in development`, { type, code });
    return { success: true, remaining: 999, limit: 999, reset: 0, unavailable: true };
  }
  logger.error(reason, { type, code });
  return { success: false, remaining: 0, limit: 0, reset: Date.now() + MINUTE, unavailable: true };
}

/**
 * Used without Upstash. The counters live in the memory of one server process:
 * exact on a single server, only approximate on serverless hosting.
 */
function countLocally(key: string, type: RateLimitType, limit: number, duration: number): RateLimitResult {
  const now = Date.now();
  const counters = localCounters.get(type) ?? new Map<string, LocalCounter>();
  localCounters.set(type, counters);

  let counter = counters.get(key);
  if (!counter || counter.reset <= now) {
    counters.delete(key);
    // All windows of one policy are equally long, so the oldest entry expires
    // first. When the map is full a new visitor replaces the oldest one.
    for (const [oldest, { reset }] of counters) {
      if (reset > now && counters.size < MAX_LOCAL_COUNTERS) break;
      counters.delete(oldest);
    }
    counter = { count: 0, reset: now + duration };
    counters.set(key, counter);
  }

  const success = counter.count < limit;
  if (success) counter.count++;
  return { success, remaining: limit - counter.count, limit, reset: counter.reset };
}

async function count(identifier: string, type: RateLimitType): Promise<RateLimitResult> {
  const policy = policies[type];
  if (!policy) return unavailable(type, "Unknown rate limit");
  const [perVisitor, duration] = policy;
  const limit = identifier === ANONYMOUS_CLIENT ? perVisitor * SHARED_ALLOWANCE : perVisitor;

  const hasUrl = Boolean(process.env.UPSTASH_REDIS_REST_URL?.trim());
  const hasToken = Boolean(process.env.UPSTASH_REDIS_REST_TOKEN?.trim());
  if (!hasUrl && !hasToken) return countLocally(identifier.slice(0, 256), type, limit, duration);

  if (!hasUrl || !hasToken || !redis) return unavailable(type, "Rate limiter configuration is incomplete");

  try {
    const name = `${type}:${limit}`;
    let limiter = upstashLimiters.get(name);
    if (!limiter) {
      limiter = new Ratelimit({
        redis,
        limiter: Ratelimit.slidingWindow(limit, `${duration} ms`),
        analytics: true,
        prefix: `e-commerce:@upstash/ratelimit/${type}`,
      });
      upstashLimiters.set(name, limiter);
    }
    return await limiter.limit(identifier);
  } catch (error: any) {
    return unavailable(type, "Rate limiter unavailable", error?.code);
  }
}

export async function checkRateLimit(identifier: string, type: RateLimitType): Promise<RateLimitResult> {
  const own = await count(identifier, type);
  // Whoever makes up a new address for every request still stays within the
  // allowance that visitors without a known address share.
  return own.success && identifier.startsWith(UNVERIFIED_CLIENT) ? count(ANONYMOUS_CLIENT, type) : own;
}
