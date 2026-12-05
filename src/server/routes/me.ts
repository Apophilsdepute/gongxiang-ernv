// The acting persona's own record. The persona ID always comes from the
// server-side session, never from the request.
import { Hono } from 'hono';
import { canEditBio, isValidBio } from '../../domain/access.ts';
import { ownProfileView } from '../../domain/companions.ts';
import { canBrowseOrders } from '../../domain/discovery.ts';
import { canModerate } from '../../domain/order-rules.ts';
import { CHECK_TYPES, capabilitiesOf } from '../../domain/verification.ts';
import { actingAccount } from '../acting.ts';
import type { AppEnv, AppServices } from '../app.ts';
import { loadProfile, viewerCanBrowseCompanions } from './companions.ts';
import { sendError } from './orders.ts';
import { listOwnNotifications } from '../../store/notifications.ts';
import { readableRecipients } from './recipients.ts';
import { ownEnforcement, recomputeOnRead } from '../../store/enforcement.ts';

export function meRoutes({ store, now }: AppServices) {
  const me = new Hono<AppEnv>();

  me.get('/', (c) => {
    // M10 (§C.4): an expired action is recomputed on read; writes only when the derived status differs.
    const first = actingAccount(c.get('session'), store);
    if (first) recomputeOnRead(store, first.id, now());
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
      // M04 (T4): which discovery views the client may offer. Derived from the database on
      // every request; the discovery and profile routes re-check independently (D1, D4).
      discovery: { orders: canBrowseOrders(account), companions: viewerCanBrowseCompanions(store, account) },
    });
  });

  // M10 (§C.4, §C.6): own actions in category terms with appeal state; no reporter, signal or moderator data.
  me.get('/enforcement', (c) => {
    const first = actingAccount(c.get('session'), store);
    if (!first) return c.json({ error: 'no_persona' }, 401);
    if (new URL(c.req.url).searchParams.size > 0) return c.json({ error: 'invalid_query' }, 400);
    recomputeOnRead(store, first.id, now());
    return c.json(ownEnforcement(store, first.id, new Date(now())));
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

  // M04 (T4): the owner's READ-ONLY companion profile (OD-M4-8). Looked up only by the acting
  // persona; no id is accepted. No write route exists.
  me.get('/companion-profile', (c) => {
    const account = actingAccount(c.get('session'), store);
    if (!account) return sendError(c, { error: 'no_persona' });
    if (new URL(c.req.url).search !== '') return sendError(c, { error: 'invalid_filter', field: 'query' });
    const p = loadProfile(store, store.getCompanionProfileByPersona(account.id));
    if (!p) return sendError(c, { error: 'not_found' });
    return c.json(ownProfileView(p, account));
  });

  // M07 Batch 4 (AUTH-M07-B4 §9): the acting account's own simulated notices, READ-ONLY. The account
  // comes only from the session; no id or query is accepted; eligibility is re-derived per booking.
  me.get('/notifications', (c) => {
    const account = actingAccount(c.get('session'), store);
    if (!account) return sendError(c, { error: 'no_persona' });
    if (c.req.url.includes('?')) return sendError(c, { error: 'invalid_filter', field: 'query' }); // even a bare '?'
    const items = listOwnNotifications(store, account.id, new Date(now()));
    return c.json({ items, total: items.length });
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
