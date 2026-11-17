// Hono application. Every authorization decision is made here, server-side.
import { Hono } from 'hono';
import { secureHeaders } from 'hono/secure-headers';
import type { Store } from '../store/db.ts';
import type { Config } from './config.ts';

export type AppDeps = { config: Config; store: Store };

export function createApp({ store }: AppDeps) {
  const app = new Hono();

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
  });

  app.get('/api/health', (c) =>
    c.json({
      ok: true,
      environment: store.meta('environment'),
      fixtureVersion: store.meta('fixture_version'),
    }),
  );

  app.notFound((c) => c.json({ error: 'not_found' }, 404));
  app.onError((_err, c) => c.json({ error: 'server_error' }, 500));

  return { app };
}
