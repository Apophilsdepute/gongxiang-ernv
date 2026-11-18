// The acting persona's own record. The persona ID always comes from the
// server-side session, never from the request.
import { Hono } from 'hono';
import { canEditBio, isValidBio } from '../../domain/access.ts';
import { canModerate } from '../../domain/order-rules.ts';
import { CHECK_TYPES, capabilitiesOf } from '../../domain/verification.ts';
import { actingAccount } from '../acting.ts';
import type { AppEnv, AppServices } from '../app.ts';
import { readableRecipients } from './recipients.ts';

export function meRoutes({ store }: AppServices) {
  const me = new Hono<AppEnv>();

  me.get('/', (c) => {
    const account = actingAccount(c.get('session'), store);
    const p = account && store.getPersona(account.id);
    if (!account || !p) return c.json({ error: 'no_persona' }, 401);
    return c.json({
      id: p.id,
      display_name: p.display_name,
      age: p.age,
      area_label: p.area_label,
      role_label: p.role_label,
      bio: p.bio,
      // Simulated statuses only; evidence references stay operator-only (Q2).
      status: account.status,
      verification: Object.fromEntries(CHECK_TYPES.map((t) => [t, account.checks[t] ?? 'none'])),
      capabilities: capabilitiesOf(account),
      // Server-derived from the stored role grant + active, verified account (OD-8); never from input.
      roles: canModerate(account, store.listRoleGrants()) ? ['moderator'] : [],
    });
  });

  me.get('/recipients', (c) => {
    const account = actingAccount(c.get('session'), store);
    if (!account) return c.json({ error: 'no_persona' }, 401);
    return c.json(
      readableRecipients(store, account).map((v) => ({
        id: v.recipient.id,
        display_name: store.getPersona(v.recipient.persona_id)!.display_name,
        has_account: v.recipient.self_account_id !== null,
        relation: v.relation,
        can_act: v.can_act,
        authorization_label: v.authorization_label,
      })),
    );
  });

  me.patch('/bio', async (c) => {
    const session = c.get('session');
    const id = actingAccount(session, store)?.id;
    if (!id || !canEditBio(session, id)) return c.json({ error: 'no_persona' }, 401);

    const body = (await c.req.json().catch(() => null)) as { bio?: unknown } | null;
    const bio = body?.bio;
    if (!isValidBio(bio)) {
      return c.json({ error: 'invalid_bio' }, 400);
    }
    store.updateBio(id, bio);
    return c.json({ ok: true, bio });
  });

  return me;
}
