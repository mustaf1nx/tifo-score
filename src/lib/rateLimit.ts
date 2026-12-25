/**
 * Simple in-memory fixed-window rate limiter (single Railway replica).
 */
interface Bucket {
  count: number;
  resetAt: number;
}

const globalForRl = globalThis as unknown as { __tifoRl?: Map<string, Bucket> };
const buckets: Map<string, Bucket> = globalForRl.__tifoRl ?? new Map();
globalForRl.__tifoRl = buckets;

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSec: number;
}

/** Checks the bucket without incrementing it. */
export function peekLimit(key: string, max: number): RateLimitResult {
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || b.resetAt <= now) {
    return { allowed: true, remaining: max, retryAfterSec: 0 };
  }
  return {
    allowed: b.count < max,
    remaining: Math.max(0, max - b.count),
    retryAfterSec: Math.ceil((b.resetAt - now) / 1000),
  };
}

/** Increments the bucket and returns whether the action is still allowed. */
export function hitLimit(key: string, max: number, windowMs: number): RateLimitResult {
  const now = Date.now();
  let b = buckets.get(key);
  if (!b || b.resetAt <= now) {
    b = { count: 0, resetAt: now + windowMs };
    buckets.set(key, b);
  }
  b.count++;
  if (buckets.size > 5000) {
    for (const [k, v] of buckets) if (v.resetAt <= now) buckets.delete(k);
  }
  return {
    allowed: b.count <= max,
    remaining: Math.max(0, max - b.count),
    retryAfterSec: Math.ceil((b.resetAt - now) / 1000),
  };
}

export function resetLimit(key: string): void {
  buckets.delete(key);
}

export function getClientIp(request: Request): string {
  const fwd = request.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return request.headers.get("x-real-ip") || "unknown";
}
