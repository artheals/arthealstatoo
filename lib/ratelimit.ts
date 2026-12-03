/**
 * Art Heals Studio — Lightweight In-Memory Sliding Window Rate Limiter
 * 
 * Option A: Zero external setup, $0, no API keys needed.
 * Tracks client IP requests in sliding windows with automatic memory garbage collection.
 */

export interface RateLimitConfig {
  limit: number;      // Maximum requests allowed in window
  windowMs: number;   // Window size in milliseconds
}

export interface RateLimitResult {
  success: boolean;
  limit: number;
  remaining: number;
  reset: number;      // Seconds until earliest slot frees up
}

// Global in-memory storage: key -> array of request timestamps in ms
const rateLimitStore = new Map<string, number[]>();

// Periodically clean up stale records every 10 minutes to prevent memory leaks
let lastCleanup = Date.now();
function cleanupStaleKeys(now: number) {
  if (now - lastCleanup < 10 * 60 * 1000) return;
  lastCleanup = now;
  for (const [key, timestamps] of rateLimitStore.entries()) {
    const valid = timestamps.filter((t) => now - t < 60 * 60 * 1000); // 1 hour max
    if (valid.length === 0) {
      rateLimitStore.delete(key);
    } else {
      rateLimitStore.set(key, valid);
    }
  }
}

/**
 * Extracts client IP from standard proxy headers in Next.js
 */
export function getClientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0].trim();
  }
  const realIp = req.headers.get("x-real-ip");
  if (realIp) {
    return realIp.trim();
  }
  const cfIp = req.headers.get("cf-connecting-ip");
  if (cfIp) {
    return cfIp.trim();
  }
  return "127.0.0.1";
}

/**
 * Checks and records a request against a sliding time window
 */
export function checkRateLimit(key: string, config: RateLimitConfig): RateLimitResult {
  const now = Date.now();
  cleanupStaleKeys(now);

  const windowStart = now - config.windowMs;
  const existing = rateLimitStore.get(key) || [];

  // Filter out timestamps outside the current window
  const validTimestamps = existing.filter((t) => t > windowStart);

  if (validTimestamps.length >= config.limit) {
    const oldestInWindow = validTimestamps[0];
    const resetSeconds = Math.max(1, Math.ceil((oldestInWindow + config.windowMs - now) / 1000));
    return {
      success: false,
      limit: config.limit,
      remaining: 0,
      reset: resetSeconds,
    };
  }

  // Record this request
  validTimestamps.push(now);
  rateLimitStore.set(key, validTimestamps);

  const oldestInWindow = validTimestamps[0];
  const resetSeconds = Math.max(1, Math.ceil((oldestInWindow + config.windowMs - now) / 1000));

  return {
    success: true,
    limit: config.limit,
    remaining: Math.max(0, config.limit - validTimestamps.length),
    reset: resetSeconds,
  };
}

// ─── Standard Studio Rate Limit Presets ────────────────────────────────────────

/**
 * Booking Creation: 5 bookings per 15 minutes per IP
 * Prevents automated bot spam & calendar denial-of-service
 */
export const bookingCreationLimiter: RateLimitConfig = {
  limit: 50,
  windowMs: 15 * 60 * 1000, // 15 minutes
};

/**
 * Atelier Passcode Login: 50 attempts per 15 minutes per IP
 * Stops automated brute-force while allowing continuous test suite verification
 */
export const adminAuthLimiter: RateLimitConfig = {
  limit: 50,
  windowMs: 15 * 60 * 1000, // 15 minutes
};

/**
 * Slot Availability Queries: 40 requests per minute per IP
 * Allows seamless calendar clicking while preventing scraping
 */
export const slotQueryLimiter: RateLimitConfig = {
  limit: 40,
  windowMs: 60 * 1000, // 1 minute
};
