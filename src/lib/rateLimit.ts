/**
 * Shared rate limiting utility for API routes
 * Simple in-memory implementation for MVP
 */

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

export class RateLimiter {
  private attempts = new Map<string, RateLimitEntry>();
  private cleanupInterval: NodeJS.Timeout | null = null;

  constructor(private windowMs: number = 60000) {
    // Clean up old entries every minute
    if (typeof setInterval !== 'undefined') {
      this.cleanupInterval = setInterval(() => this.cleanup(), 60000);
    }
  }

  /**
   * Check if the IP is within rate limits
   * @param identifier - Usually IP address or user ID
   * @param maxRequests - Maximum requests allowed in the window
   * @returns true if request is allowed, false if rate limited
   */
  check(identifier: string, maxRequests: number): boolean {
    const now = Date.now();
    const entry = this.attempts.get(identifier);

    // Clean up expired entry
    if (entry && entry.resetAt < now) {
      this.attempts.delete(identifier);
    }

    const current = this.attempts.get(identifier);

    if (current) {
      if (current.count >= maxRequests) {
        return false; // Rate limited
      }
      current.count++;
    } else {
      this.attempts.set(identifier, {
        count: 1,
        resetAt: now + this.windowMs
      });
    }

    return true;
  }

  /**
   * Get remaining requests for an identifier
   */
  getRemaining(identifier: string, maxRequests: number): number {
    const entry = this.attempts.get(identifier);
    if (!entry) return maxRequests;

    const now = Date.now();
    if (entry.resetAt < now) {
      return maxRequests;
    }

    return Math.max(0, maxRequests - entry.count);
  }

  /**
   * Clean up expired entries
   */
  private cleanup(): void {
    const now = Date.now();
    for (const [key, entry] of this.attempts.entries()) {
      if (entry.resetAt < now) {
        this.attempts.delete(key);
      }
    }
  }

  /**
   * Destroy the rate limiter and clean up
   */
  destroy(): void {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
      this.cleanupInterval = null;
    }
    this.attempts.clear();
  }
}

// Export singleton instances for common use cases
export const apiRateLimiter = new RateLimiter(60000); // 1 minute window
export const searchRateLimiter = new RateLimiter(60000); // 1 minute window for search