// Demo-operator routes (D00/OPS). Only mounted when DEMO_MODE=1.
import { randomBytes } from 'node:crypto';
import { Hono } from 'hono';
import { canOperate, canSwitchTo, isResetConfirmWord } from '../../domain/access.ts';
import { PERSONAS } from '../../domain/personas.ts';
import { resetToFixture } from '../../store/reset.ts';
import { reconcileAll } from '../../store/rewards.ts';
import { operatorGeneration } from '../operator-generation.ts';
import type { AppEnv, AppServices } from '../app.ts';
import { LoginLimiter, MIN_PASSCODE_LENGTH, passcodeMatches } from '../guards.ts';
import { opsM02Routes } from './ops-m02.ts';
import { opsVisitRoutes } from './ops-visits.ts';

const RESET_TOKEN_TTL_MS = 60_000;

export function opsRoutes(services: AppServices) {
  // Security timers stay on the REAL clock (M07 OD-M7-22): the demo clock never unlocks a lockout
  // or extends a reset token.
  const { config, store, sessions, setSessionCookie, realNow: now } = services;
  const ops = new Hono<AppEnv>();
  const limiter = new LoginLimiter(now);
  /** Pending single-use reset tokens, each bound to the operator session that requested it. */
  const resetTokens = new Map<string, { sid: string; expiresAt: number }>();
  const usedTokens = new Set<string>();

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

  // Everything below requires a server-side operator session.
  ops.use('*', async (c, next) => {
    if (!canOperate(c.get('session'), config)) return c.json({ error: 'forbidden' }, 403);
    await next();
  });

  ops.get('/state', (c) =>
    c.json({
      fixtureVersion: store.meta('fixture_version'),
      resetEpoch: Number(store.meta('reset_epoch')),
      actingPersonaId: c.get('session').actingPersonaId,
      // Fixture order (D00 wireframe), not database order.
      personas: PERSONAS.map((f) => store.getPersona(f.id)!).map((p) => ({
        id: p.id,
        display_name: p.display_name,
        role_label: p.role_label,
        switchable: p.switchable,
      })),
    }),
  );

  ops.post('/switch', async (c) => {
    const body = (await c.req.json().catch(() => null)) as { personaId?: unknown } | null;
    const personaId = body?.personaId;
    if (typeof personaId !== 'string' || !canSwitchTo(personaId)) {
      return c.json({ error: 'invalid_persona' }, 400);
    }
    c.get('session').actingPersonaId = personaId;
    return c.json({ ok: true, actingPersonaId: personaId });
  });

  ops.post('/reset-intent', (c) => {
    const token = randomBytes(32).toString('base64url');
    resetTokens.set(token, { sid: c.get('sid'), expiresAt: now() + RESET_TOKEN_TTL_MS });
    return c.json({
      token,
      expiresInSeconds: RESET_TOKEN_TTL_MS / 1000,
      fixtureVersion: store.meta('fixture_version'),
    });
  });

  ops.post('/reset', async (c) => {
    const body = (await c.req.json().catch(() => null)) as
      | { token?: unknown; confirmText?: unknown }
      | null;
    const token = body?.token;
    if (typeof token !== 'string') return c.json({ error: 'invalid_token' }, 400);
    if (!isResetConfirmWord(body?.confirmText)) return c.json({ error: 'confirmation_required' }, 400);

    // Check and consume synchronously: a parallel duplicate sees the token as used.
    if (usedTokens.has(token)) return c.json({ error: 'already_used' }, 409);
    const pending = resetTokens.get(token);
    if (!pending || pending.sid !== c.get('sid') || now() > pending.expiresAt) {
      return c.json({ error: 'invalid_token' }, 400);
    }
    resetTokens.delete(token);
    usedTokens.add(token);

    let result;
    try {
      result = resetToFixture(store, { actor: 'operator' });
    } catch {
      return c.json({ error: 'reset_failed' }, 500);
    }
    // Complete reset: no stale acting persona, no pending tokens anywhere.
    sessions.clearActingPersonas();
    resetTokens.clear();
    return c.json({ ...result, start: 'ops' });
  });

  // RW-B1 (§4.3, §6): reconcile-all behind the accepted operator-generation guard (an operator session with no
  // acting persona; X-Expected-Generation and expected_context). One BEGIN IMMEDIATE transaction that revalidates
  // the session, reset epoch and generation first. The C5 exclusion summary is returned, never stored.
  const opsGen = operatorGeneration(services);
  ops.post('/rewards/reconcile', async (c) => {
    const s = opsGen.start(c);
    if ('ok' in s) return s.res;
    const r = await opsGen.opsWriteBody(c, s);
    if (!r.ok) return r.res;
    if (Object.keys(r.body).some((k) => k !== 'expected_context')) return c.json({ error: 'invalid_body', field: 'body' }, 400);
    const session = c.get('session');
    const res = reconcileAll(store, {
      now: new Date(services.now()),
      revalidate: () =>
        sessions.get(c.get('sid')) === session && (store.meta('reset_epoch') ?? '0') === s.epoch && sessions.generationToken(session) === s.generation && session.actingPersonaId == null,
    });
    if (!res.ok) return c.json({ error: res.error }, 409);
    return c.json({ accounts: res.accounts, granted: res.granted, excluded: res.excluded });
  });

  // M02: simulated verification, restriction, manager requests and recipient confirmation.
  // Registered after the operator check above, so it applies to all of them.
  ops.route('/', opsM02Routes(services));
  // M07 Batch 2: OPS recipient-channel visit actions, the demo clock, the sweep and the desk actions.
  ops.route('/', opsVisitRoutes(services));

  return ops;
}
