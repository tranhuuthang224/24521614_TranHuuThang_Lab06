import type { RequestHandler } from 'express';

/**
 * Redis-compatible atomic sliding-window counter interface (INCR + EXPIRE semantics — Slide 37).
 */
export interface SlidingWindowStore {
  incrAndExpire: (key: string, windowSeconds: number) => Promise<{ count: number; ttlSeconds: number }>;
  reset?: () => void;
}

class MemorySlidingWindowStore implements SlidingWindowStore {
  private buckets = new Map<string, { count: number; expiresAtMs: number }>();

  public async incrAndExpire(
    key: string,
    windowSeconds: number,
  ): Promise<{ count: number; ttlSeconds: number }> {
    const now = Date.now();
    const existing = this.buckets.get(key);

    if (!existing || existing.expiresAtMs <= now) {
      const expiresAtMs = now + windowSeconds * 1000;
      this.buckets.set(key, { count: 1, expiresAtMs });
      return { count: 1, ttlSeconds: windowSeconds };
    }

    existing.count += 1;
    const ttlSeconds = Math.max(1, Math.ceil((existing.expiresAtMs - now) / 1000));
    return { count: existing.count, ttlSeconds };
  }

  public reset(): void {
    this.buckets.clear();
  }
}

export const defaultMediaRateLimitStore = new MemorySlidingWindowStore();

export interface RateLimitOptions {
  maxRequests?: number;
  windowSeconds?: number;
  store?: SlidingWindowStore;
}

/**
 * Bonus Homework 2 (Advanced A2 — Slide 37):
 * Atomic sliding-window `INCR` + `EXPIRE` rate limiter securing `/api/v2/media/sign`
 * and `/api/v2/media/sign-cloudinary` against signed-URL quota abuse.
 */
export function createMediaSigningRateLimiter(
  options: RateLimitOptions = {},
): RequestHandler {
  const maxRequests =
    options.maxRequests ?? Number(process.env.MEDIA_SIGN_RATE_LIMIT_MAX ?? 60);
  const windowSeconds =
    options.windowSeconds ?? Number(process.env.MEDIA_SIGN_RATE_LIMIT_WINDOW_SEC ?? 60);
  const store = options.store ?? defaultMediaRateLimitStore;

  return async (req, res, next) => {
    const subject = req.user?.uid ?? req.ip ?? 'anonymous';
    const key = `ratelimit:media-sign:${subject}`;
    const { count, ttlSeconds } = await store.incrAndExpire(key, windowSeconds);

    res.setHeader('X-RateLimit-Limit', String(maxRequests));
    res.setHeader('X-RateLimit-Remaining', String(Math.max(0, maxRequests - count)));

    if (count > maxRequests) {
      res.setHeader('Retry-After', String(ttlSeconds));
      res.status(429).json({
        error: 'Too Many Requests: Media signing rate limit exceeded. Please retry shortly.',
        retryAfterSeconds: ttlSeconds,
      });
      return;
    }

    next();
  };
}
