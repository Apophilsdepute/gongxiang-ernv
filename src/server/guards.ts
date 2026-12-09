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

/**
 * AUTH-AUDIENCE-MVP: the same check for the audience instance behind its HTTPS reverse proxy, where the browser's
 * Origin is the configured public origin (the request URL the app sees is the loopback one). Exact match only.
 */
export function sameOriginJsonFixed(expectedOrigin: string): MiddlewareHandler {
  return async (c, next) => {
    if (c.req.method === 'GET' || c.req.method === 'HEAD') return next();
    if (c.req.header('origin') !== expectedOrigin) return c.json({ error: 'cross_origin_rejected' }, 403);
    if (!(c.req.header('content-type') ?? '').startsWith('application/json')) return c.json({ error: 'json_required' }, 415);
    return next();
  };
}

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

/** Port of the Vite dev server, whose proxy forwards the browser's Host unchanged. */
export const DEV_PROXY_PORT = 5173;
const LOCAL_HOSTNAMES = new Set(['127.0.0.1', 'localhost']);

/** True only for "127.0.0.1:<port>" or "localhost:<port>" with an allowed port. */
export function isAllowedHost(host: string | undefined, ports: readonly number[]): boolean {
  const m = host ? /^([a-z0-9.]+):(\d{1,5})$/i.exec(host) : null;
  return m !== null && LOCAL_HOSTNAMES.has(m[1]!.toLowerCase()) && ports.includes(Number(m[2]));
}

/**
 * DNS-rebinding protection: a page on another domain that resolves to 127.0.0.1
 * still sends its own name in Host. Every request (API and static files) must be
 * addressed to this machine by name, on the server's own port or the dev proxy port.
 */
export function allowedHostsOnly(configPort: number, publicHost?: string): MiddlewareHandler {
  return async (c, next) => {
    const host = c.req.header('host') ?? new URL(c.req.url).host;
    // AUTH-AUDIENCE-MVP: the audience instance also answers exactly its public host (via its loopback-only proxy).
    if (publicHost !== undefined && host.toLowerCase() === publicHost.toLowerCase()) return next();
    const env = c.env as { incoming?: { socket?: { localPort?: number } } } | undefined;
    const actualPort = env?.incoming?.socket?.localPort;
    const ports = actualPort ? [configPort, DEV_PROXY_PORT, actualPort] : [configPort, DEV_PROXY_PORT];
    if (!isAllowedHost(host, ports)) return c.json({ error: 'host_not_allowed' }, 421);
    return next();
  };
}
