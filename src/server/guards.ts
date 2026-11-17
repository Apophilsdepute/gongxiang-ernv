import { createHash, timingSafeEqual } from 'node:crypto';
import type { MiddlewareHandler } from 'hono';

/**
 * Cross-site protection for state-changing API calls: require JSON and an Origin
 * equal to this server's own origin. Browsers always send Origin on fetch POST/PATCH.
 */
export const sameOriginJson: MiddlewareHandler = async (c, next) => {
  if (c.req.method === 'GET' || c.req.method === 'HEAD') return next();
  const origin = c.req.header('origin');
  if (!origin || origin !== new URL(c.req.url).origin) {
    return c.json({ error: 'cross_origin_rejected' }, 403);
  }
  if (!(c.req.header('content-type') ?? '').startsWith('application/json')) {
    return c.json({ error: 'json_required' }, 415);
  }
  return next();
};

export const MIN_PASSCODE_LENGTH = 12;

/** Constant-time comparison of a submitted passcode with the configured one. */
export function passcodeMatches(submitted: string, configured: string): boolean {
  const a = createHash('sha256').update(submitted).digest();
  const b = createHash('sha256').update(configured).digest();
  return timingSafeEqual(a, b);
}

/** Global (not per-session) login lock: 5 failures → 15 minutes. */
export class LoginLimiter {
  static readonly MAX_FAILURES = 5;
  static readonly LOCK_MS = 15 * 60 * 1000;
  #failures = 0;
  #lockedUntil = 0;
  readonly now: () => number;
  constructor(now: () => number) {
    this.now = now;
  }

  isLocked(): boolean {
    return this.now() < this.#lockedUntil;
  }

  recordFailure(): void {
    this.#failures += 1;
    if (this.#failures >= LoginLimiter.MAX_FAILURES) {
      this.#lockedUntil = this.now() + LoginLimiter.LOCK_MS;
      this.#failures = 0;
    }
  }

  recordSuccess(): void {
    this.#failures = 0;
  }
}
