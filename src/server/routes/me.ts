// The acting persona's own record. The persona ID always comes from the
// server-side session, never from the request.
import { Hono } from 'hono';
import { canEditBio } from '../../domain/access.ts';
import type { AppEnv, AppServices } from '../app.ts';

export const MAX_BIO_CHARS = 200;

export function meRoutes({ store }: AppServices) {
  const me = new Hono<AppEnv>();

  me.get('/', (c) => {
    const id = c.get('session').actingPersonaId;
    const p = id ? store.getPersona(id) : undefined;
    if (!p) return c.json({ error: 'no_persona' }, 401);
    return c.json({
      id: p.id,
      display_name: p.display_name,
      age: p.age,
      area_label: p.area_label,
      role_label: p.role_label,
      bio: p.bio,
    });
  });

  me.patch('/bio', async (c) => {
    const session = c.get('session');
    const id = session.actingPersonaId;
    if (!id || !canEditBio(session, id)) return c.json({ error: 'no_persona' }, 401);

    const body = (await c.req.json().catch(() => null)) as { bio?: unknown } | null;
    const bio = body?.bio;
    if (typeof bio !== 'string' || [...bio].length > MAX_BIO_CHARS) {
      return c.json({ error: 'invalid_bio' }, 400);
    }
    store.updateBio(id, bio);
    return c.json({ ok: true, bio });
  });

  return me;
}
