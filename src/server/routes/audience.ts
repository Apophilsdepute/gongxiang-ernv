// AUTH-AUDIENCE-MVP: the audience join flow and its access gate (mounted only on the audience instance).
//
//   GET  /api/audience/status                 admission state for the welcome screen (no data)
//   GET  /api/audience/candidate?role=…       a server-generated fictional identity + single-use token; writes nothing
//   POST /api/audience/join {candidate, eventCode}
//
// The client never sends an id or a name: only the token of a candidate this same session received. Joining binds
// this (non-operator) session to the new account. A repeated join with the same token returns the same account; any
// other second join is refused (one account per session). The cap is checked again inside the creating transaction.
// No per-IP limit (a whole class may share one campus address); forwarded headers are never read.
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { type Context, Hono, type MiddlewareHandler } from 'hono';
import { type AudienceRole, type Candidate, isAudienceRole, proposeCandidate, AREA_LABELS } from '../../domain/audience-names.ts';
import { admissionOpen, countVisitors, isPlainVisitor, namesInUse, provisionVisitor } from '../../store/audience.ts';
import type { AppEnv, AppServices } from '../app.ts';
import type { Session } from '../session.ts';

/** Paths a session may use before joining (everything else needs its own visitor account). */
const OPEN_PATHS = new Set(['/api/health', '/api/demo-info', '/api/session']);

export function audienceGate({ store }: AppServices): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const path = c.req.path;
    if (OPEN_PATHS.has(path) || path === '/api/audience' || path.startsWith('/api/audience/')) return next();
    const s = c.get('session');
    // Server-enforced: only this session's own, plain visitor account (never a seeded NPC, never a privileged one).
    if (s.operator || !isPlainVisitor(store, s.actingPersonaId)) return c.json({ error: 'audience_join_required' }, 401);
    return next();
  };
}

/** A simple token bucket (global, in memory). */
export class Bucket {
  #tokens: number;
  #at: number;
  readonly capacity: number;
  readonly perSecond: number;
  readonly now: () => number;
  constructor(capacity: number, perSecond: number, now: () => number) {
    this.capacity = capacity;
    this.perSecond = perSecond;
    this.now = now;
    this.#tokens = capacity;
    this.#at = now();
  }
  take(): boolean {
    const t = this.now();
    this.#tokens = Math.min(this.capacity, this.#tokens + ((t - this.#at) / 1000) * this.perSecond);
    this.#at = t;
    if (this.#tokens < 1) return false;
    this.#tokens -= 1;
    return true;
  }
}

type Pending = { token: string; candidate: Candidate };
const CANDIDATE_TOKEN_RE = /^[A-Za-z0-9_-]{32}$/;

const codeMatches = (submitted: string, configured: string) =>
  timingSafeEqual(createHash('sha256').update(submitted).digest(), createHash('sha256').update(configured).digest());

const randInt = (n: number) => randomBytes(4).readUInt32BE(0) % n;

export function audienceRoutes(services: AppServices) {
  const { store, config, sessions, now, realNow } = services;
  const settings = config.audience!;
  const routes = new Hono<AppEnv>();
  const pending = new WeakMap<Session, Pending>();
  const joined = new WeakMap<Session, { token: string; personaId: string }>();
  // Global buckets only: generous enough for a whole lecture hall scanning the QR code at once.
  const joinBucket = new Bucket(150, 3, realNow);
  const candidateBucket = new Bucket(600, 20, realNow);

  const view = (p: Pending) => ({
    candidate: p.token,
    role: p.candidate.role,
    displayName: p.candidate.displayName,
    age: p.candidate.age,
    area: AREA_LABELS[p.candidate.areaCode],
    bio: p.candidate.bio,
    ...(p.candidate.recipientName ? { recipientName: p.candidate.recipientName, recipientAge: p.candidate.recipientAge } : {}),
    ...(p.candidate.profile ? { headline: p.candidate.profile.headline, activities: p.candidate.profile.activities, rateFen: p.candidate.profile.rateFen } : {}),
  });

  routes.get('/status', (c) => {
    const s = c.get('session');
    return c.json({
      admission: admissionOpen(store) ? 'open' : 'closed',
      eventCodeRequired: settings.eventCode !== '',
      full: countVisitors(store) >= settings.maxAccounts,
      joined: isPlainVisitor(store, s.actingPersonaId),
    });
  });

  routes.get('/candidate', (c) => {
    const role = c.req.query('role');
    if (!isAudienceRole(role)) return c.json({ error: 'invalid_role' }, 400);
    const s = c.get('session');
    if (isPlainVisitor(store, s.actingPersonaId)) return c.json({ error: 'already_joined' }, 409);
    if (!candidateBucket.take()) return c.json({ error: 'rate_limited' }, 429);
    const p: Pending = { token: randomBytes(24).toString('base64url'), candidate: proposeCandidate(role as AudienceRole, randInt, namesInUse(store)) };
    pending.set(s, p); // a newer candidate replaces the older one: only the latest can be joined
    return c.json(view(p));
  });

  routes.post('/join', async (c: Context<AppEnv>) => {
    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return c.json({ error: 'bad_request' }, 400);
    }
    const b = (typeof body === 'object' && body !== null ? body : {}) as { candidate?: unknown; eventCode?: unknown };
    if (typeof b.candidate !== 'string' || !CANDIDATE_TOKEN_RE.test(b.candidate)) return c.json({ error: 'bad_request' }, 400);
    // Everything below is synchronous: the check, the token consumption and the creating transaction cannot interleave
    // with another request (Node runs one handler step at a time; the store transaction is BEGIN IMMEDIATE).
    const s = c.get('session');
    const prior = joined.get(s);
    if (prior && prior.token === b.candidate && s.actingPersonaId === prior.personaId) {
      return c.json({ ok: true, personaId: prior.personaId, repeated: true });
    }
    if (isPlainVisitor(store, s.actingPersonaId) || s.actingPersonaId !== null) return c.json({ error: 'already_joined' }, 409);
    if (!admissionOpen(store)) return c.json({ error: 'admission_closed' }, 403);
    if (settings.eventCode !== '' && (typeof b.eventCode !== 'string' || b.eventCode.length > 64 || !codeMatches(b.eventCode, settings.eventCode))) {
      return c.json({ error: 'event_code_invalid' }, 403);
    }
    const p = pending.get(s);
    if (!p || p.token.length !== b.candidate.length || !timingSafeEqual(Buffer.from(p.token), Buffer.from(b.candidate))) {
      return c.json({ error: 'candidate_expired' }, 409);
    }
    if (!joinBucket.take()) return c.json({ error: 'rate_limited' }, 429);
    pending.delete(s); // single use
    const r = provisionVisitor(store, p.candidate, new Date(now()).toISOString(), settings.maxAccounts);
    if (!r.ok) return c.json({ error: r.error }, 403);
    s.actingPersonaId = r.personaId; // advances the session generation (M08 Option B)
    joined.set(s, { token: p.token, personaId: r.personaId });
    const generation = sessions.generationToken(s);
    if (generation) c.header('X-Session-Generation', generation);
    return c.json({ ok: true, personaId: r.personaId }, 201);
  });

  return routes;
}
