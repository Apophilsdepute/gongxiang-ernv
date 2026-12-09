// Hono application. Every authorization decision is made here, server-side.
import { serveStatic } from '@hono/node-server/serve-static';
import { type Context, Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { getCookie, setCookie } from 'hono/cookie';
import { HTTPException } from 'hono/http-exception';
import { secureHeaders } from 'hono/secure-headers';
import { readDemoNow } from '../store/clock.ts';
import type { Store } from '../store/db.ts';
import type { Config } from './config.ts';
import { allowedHostsOnly, sameOriginJson, sameOriginJsonFixed } from './guards.ts';
import { audienceGate, audienceRoutes } from './routes/audience.ts';
import { meRoutes } from './routes/me.ts';
import { messageRoutes } from './routes/messages.ts';
import { companionRoutes } from './routes/companions.ts';
import { discoverRoutes } from './routes/discover.ts';
import { modRoutes } from './routes/mod.ts';
import { modMessageRoutes } from './routes/mod-messages.ts';
import { communityRoutes } from './routes/community.ts';
import { mediaRoutes } from './routes/media.ts';
import { mediaAuthRoutes } from './routes/media-auth.ts';
import { modCommunityRoutes } from './routes/mod-community.ts';
import { notificationCenterRoutes } from './routes/notification-center.ts';
import { opsMediaRoutes } from './routes/ops-media.ts';
import { modVisitRoutes } from './routes/mod-visits.ts';
import { opsRoutes } from './routes/ops.ts';
import { orderRoutes } from './routes/orders.ts';
import { orderProposalsHandler, proposalRoutes } from './routes/proposals.ts';
import { recipientRoutes } from './routes/recipients.ts';
import { bookingRoutes } from './routes/bookings.ts';
import { visitRoutes } from './routes/visits.ts';
import { type Session, SessionStore } from './session.ts';
import { appealRoutes } from './routes/appeals.ts';
import { favoriteRoutes, rebookRoutes } from './routes/favorites.ts';
import { modAppealRoutes } from './routes/mod-appeals.ts';
import { modEnforcementRoutes } from './routes/mod-enforcement.ts';
import { modReviewRoutes } from './routes/mod-reviews.ts';
import { recurringRoutes } from './routes/recurring.ts';
import { bookingReviewRoutes, publicReviewRoutes, reviewReportRoutes } from './routes/reviews.ts';
import { rewardsRoutes } from './routes/rewards.ts';

/** `now` is the WALL clock source (tests inject a fixed or movable one); the demo clock is derived from it. */
export type AppDeps = { config: Config; store: Store; now?: () => number };
export type AppEnv = { Variables: { sid: string; session: Session } };

const COOKIE = 'gx_sid';

function setSessionCookie(c: Context, sid: string): void {
  setCookie(c, COOKIE, sid, { httpOnly: true, sameSite: 'Strict', path: '/' });
}

/** AUTH-AUDIENCE-MVP: behind HTTPS the audience session cookie is also `Secure` (presenter cookie unchanged). */
function setSecureSessionCookie(c: Context, sid: string): void {
  setCookie(c, COOKIE, sid, { httpOnly: true, secure: true, sameSite: 'Strict', path: '/' });
}

export type AppServices = {
  config: Config;
  store: Store;
  sessions: SessionStore;
  setSessionCookie: typeof setSessionCookie;
  /** M07 §C.6 G2: the demo clock for all domain logic (max(wall + offset, high_water, mem_floor)); never writes. */
  now: () => number;
  /** M07 OD-M7-22: the real wall clock, for security timers only (login limiter, reset-token TTL). */
  realNow: () => number;
};

export function createApp({ config, store, now: wall = Date.now }: AppDeps) {
  const sessions = new SessionStore();
  const audience = config.audience;
  const sessionCookie = audience?.publicOrigin.startsWith('https://') ? setSecureSessionCookie : setSessionCookie;
  const services: AppServices = { config, store, sessions, setSessionCookie: sessionCookie, now: () => readDemoNow(store, wall()), realNow: wall };
  const app = new Hono<AppEnv>();

  // First check on every request, before anything else runs (DNS-rebinding protection).
  app.use('*', allowedHostsOnly(config.port, audience ? new URL(audience.publicOrigin).host : undefined));

  app.use(
    secureHeaders({
      contentSecurityPolicy: {
        defaultSrc: ["'self'"],
        connectSrc: ["'self'"],
        imgSrc: ["'self'", 'data:'],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
      },
      referrerPolicy: 'no-referrer',
    }),
  );
  app.use('/api/*', async (c, next) => {
    await next();
    c.header('Cache-Control', 'no-store');
    // Lets clients detect a reset and drop stale state (T8).
    c.header('X-Demo-Epoch', store.meta('reset_epoch') ?? '0');
  });
  app.use('/api/*', bodyLimit({ maxSize: 16 * 1024 }));
  app.use('/api/*', audience ? sameOriginJsonFixed(audience.publicOrigin) : sameOriginJson);

  // Session: an unknown or missing cookie always yields a fresh, non-operator session.
  app.use('/api/*', async (c, next) => {
    let sid = getCookie(c, COOKIE);
    let session = sessions.get(sid);
    if (!sid || !session) {
      sid = sessions.create();
      session = sessions.get(sid)!;
      sessionCookie(c, sid);
    }
    c.set('sid', sid);
    c.set('session', session);
    await next();
  });

  // AUTH-AUDIENCE-MVP: every audience API call needs this session's own joined visitor account (server-enforced);
  // seeded NPCs and privileged accounts can never be acted as.
  if (audience) {
    app.use('/api/*', audienceGate(services));
    app.route('/api/audience', audienceRoutes(services));
  }

  app.get('/api/health', (c) =>
    c.json({
      ok: true,
      environment: store.meta('environment'),
      fixtureVersion: store.meta('fixture_version'),
    }),
  );

  // RW-B3 (EXT-003): whether this server is serving the presentation dataset (labels only; changes no rule).
  app.get('/api/demo-info', (c) => c.json({ presentation_dataset: config.presentation === true }));

  app.get('/api/session', (c) => {
    const s = c.get('session');
    // M08 Batch 3 (AUTH-M08-B3-T0-DECISIONS, Option B): the authoritative generation synchronization point.
    // Read synchronously from the same live session object as the body, so the token always matches the
    // identity this response reports (JSON contract unchanged).
    const generation = sessions.generationToken(s);
    if (generation) c.header('X-Session-Generation', generation);
    if (audience) return c.json({ operator: false, actingPersonaId: s.actingPersonaId, audience: true });
    return c.json({ operator: s.operator, actingPersonaId: s.actingPersonaId });
  });

  // M09 Batch 2 (AUTH-M09-B2): mounted before /api/me and /api/mod so their own routers never shadow them.
  app.route('/api/me/notification-center', notificationCenterRoutes(services));
  // M10 Batch 2 (AUTH-M10-B2): mounted before /api/mod and the accepted /api/bookings and /api/companions routers;
  // no path overlaps an accepted route.
  if (!audience) {
    app.route('/api/mod/enforcement', modEnforcementRoutes(services));
    app.route('/api/mod/reviews', modReviewRoutes(services));
    app.route('/api/mod/appeals', modAppealRoutes(services));
  }
  app.route('/api/favorites', favoriteRoutes(services));
  app.route('/api/recurring-plans', recurringRoutes(services));
  app.route('/api/reviews', reviewReportRoutes(services));
  app.route('/api/appeals', appealRoutes(services));
  app.route('/api/bookings', bookingReviewRoutes(services));
  app.route('/api/bookings', rebookRoutes(services));
  app.route('/api/companions', publicReviewRoutes(services));
  // RW-B1 (AUTH-RW-B1): the rewards API; no path overlaps an accepted route.
  app.route('/api/rewards', rewardsRoutes(services));
  if (!audience) app.route('/api/mod/community', modCommunityRoutes(services));
  app.route('/api/community', communityRoutes(services));
  app.route('/api/media', mediaRoutes(services));
  app.route('/api/media-authorizations', mediaAuthRoutes(services));
  if (config.demoMode && !audience) app.route('/api/ops/media-authorizations', opsMediaRoutes(services));
  app.route('/api/me', meRoutes(services));
  // M08 (AUTH-M08-B1, AUTH-M08-B2): social and booking messaging, reports; moderator review is mounted below.
  app.route('/api/messages', messageRoutes(services));
  app.route('/api/recipients', recipientRoutes(services));
  // M05 Batch 2 (B2-D1): E03 applicant list, behind the exact M03 canReadOrder gate.
  app.get('/api/orders/:id/proposals', orderProposalsHandler(services.store, services.now));
  app.route('/api/orders', orderRoutes(services));
  // AUTH-AUDIENCE-MVP: no moderator routes exist on the audience instance.
  if (!audience) {
    app.route('/api/mod', modRoutes(services));
    app.route('/api/mod', modVisitRoutes(services)); // M07 Batch 3 (queue, V8p/V8r, V15)
    app.route('/api/mod/message-reports', modMessageRoutes(services)); // M08 Batch 2 (message reports)
  }
  app.route('/api/discover', discoverRoutes(services));
  app.route('/api/companions', companionRoutes(services));
  app.route('/api/proposals', proposalRoutes(services));
  app.route('/api/bookings', bookingRoutes(services)); // M06 Batch 2
  app.route('/api/bookings', visitRoutes(services)); // M07 Batch 2 (POST /:id/visit/*)

  // Operator routes exist only in demo mode (M00 D3); otherwise they are 404.
  if (config.demoMode && !audience) app.route('/api/ops', opsRoutes(services));

  // Classroom mode: serve the built client (only files inside dist/client).
  app.use('*', serveStatic({ root: config.clientDir }));

  app.notFound((c) => c.json({ error: 'not_found' }, 404));
  // The 16 KB body limit raises HTTPException(413); answer it as such (owner-approved Batch 2
  // correction). Everything else stays the sanitized generic 500: no message, stack or SQLite detail.
  app.onError((err, c) =>
    err instanceof HTTPException && err.status === 413
      ? c.json({ error: 'payload_too_large' }, 413)
      : c.json({ error: 'server_error' }, 500),
  );

  return { app, sessions };
}
