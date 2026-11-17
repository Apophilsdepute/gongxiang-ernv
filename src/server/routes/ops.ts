// Demo-operator routes (D00/OPS). Only mounted when DEMO_MODE=1.
import { Hono } from 'hono';
import { LoginLimiter, MIN_PASSCODE_LENGTH, passcodeMatches } from '../guards.ts';
import type { AppEnv, AppServices } from '../app.ts';

export function opsRoutes({ config, sessions, setSessionCookie, now }: AppServices) {
  const ops = new Hono<AppEnv>();
  const limiter = new LoginLimiter(now);

  ops.post('/login', async (c) => {
    if (config.operatorPasscode.length < MIN_PASSCODE_LENGTH) {
      return c.json({ error: 'operator_login_disabled' }, 503);
    }
    if (limiter.isLocked()) return c.json({ error: 'locked' }, 429);

    const body = (await c.req.json().catch(() => null)) as { passcode?: unknown } | null;
    if (typeof body?.passcode !== 'string') return c.json({ error: 'bad_request' }, 400);

    if (!passcodeMatches(body.passcode, config.operatorPasscode)) {
      limiter.recordFailure();
      return c.json({ error: 'wrong_passcode' }, 401);
    }
    limiter.recordSuccess();
    // New session ID on privilege change (prevents session fixation).
    sessions.delete(c.get('sid'));
    setSessionCookie(c, sessions.create({ operator: true }));
    return c.json({ ok: true });
  });

  ops.post('/logout', (c) => {
    sessions.delete(c.get('sid'));
    setSessionCookie(c, sessions.create());
    return c.json({ ok: true });
  });

  return ops;
}
