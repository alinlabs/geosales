export interface RateLimitDecision {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export class SlidingWindowRateLimiter {
  private readonly hits = new Map<string, number[]>();
  private readonly maxRequests: number;
  private readonly windowMs: number;

  constructor(maxRequests = 5, windowMs = 10 * 60 * 1000) {
    this.maxRequests = maxRequests;
    this.windowMs = windowMs;
  }

  consume(key: string, now = Date.now()): RateLimitDecision {
    const cleanKey = key.trim() || 'unknown';
    const cutoff = now - this.windowMs;
    const recent = (this.hits.get(cleanKey) ?? []).filter((ts) => ts > cutoff);

    if (recent.length >= this.maxRequests) {
      const oldest = recent[0] ?? now;
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((oldest + this.windowMs - now) / 1000),
      );
      this.hits.set(cleanKey, recent);
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds,
      };
    }

    recent.push(now);
    this.hits.set(cleanKey, recent);
    return {
      allowed: true,
      remaining: Math.max(0, this.maxRequests - recent.length),
      retryAfterSeconds: 0,
    };
  }

  reset(key?: string): void {
    if (key) {
      this.hits.delete(key);
    } else {
      this.hits.clear();
    }
  }
}

export class DuplicateSubmissionGuard {
  private readonly fingerprints = new Map<string, number>();
  private readonly windowMs: number;

  constructor(windowMs = 5 * 60 * 1000) {
    this.windowMs = windowMs;
  }

  checkAndMark(signature: string, now = Date.now()): boolean {
    for (const [k, ts] of this.fingerprints.entries()) {
      if (ts + this.windowMs <= now) {
        this.fingerprints.delete(k);
      }
    }

    const existing = this.fingerprints.get(signature);
    if (existing !== undefined && existing + this.windowMs > now) {
      return true;
    }

    this.fingerprints.set(signature, now);
    return false;
  }

  reset(): void {
    this.fingerprints.clear();
  }
}
