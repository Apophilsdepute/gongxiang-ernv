// Recipient projections for persona-facing routes (M02 T4; PR-012, 022, 023, 029, 030).
// Every response is filtered by canReadRecipient/canActForRecipient, computed from the
// database on each request. Unrelated and nonexistent recipients get the same 404.
import { Hono } from 'hono';
import { canActForRecipient, canReadRecipient, relationTo } from '../../domain/recipients.ts';
import type { AccountState } from '../../domain/verification.ts';
import type { Store } from '../../store/db.ts';
import { actingAccount } from '../acting.ts';
import type { AppEnv, AppServices } from '../app.ts';

type Actor = AccountState & { id: string };

/** All recipients the actor may read, with relation, ability to act and authorization label. */
export function readableRecipients(store: Store, actor: Actor) {
  const auths = store.listManagerAuths();
  return store
    .listRecipients()
    .filter((r) => canReadRecipient(actor, r, auths))
    .map((r) => {
      const relation = relationTo(actor, r, auths)!;
      const active = auths.find((a) => a.recipient_id === r.id && a.status === 'active');
      return {
        recipient: r,
        relation,
        can_act: canActForRecipient(actor, r, auths),
        // 'self' for one's own record; otherwise how the active authorization came about.
        authorization_label: relation === 'self' ? 'self' : active!.origin,
        manager_display_name: active ? (store.getPersona(active.manager_account_id)?.display_name ?? null) : null,
      };
    });
}

export function recipientRoutes({ store }: AppServices) {
  const routes = new Hono<AppEnv>();

  routes.get('/:id', (c) => {
    const actor = actingAccount(c.get('session'), store);
    if (!actor) return c.json({ error: 'no_persona' }, 401);
    const v = readableRecipients(store, actor).find((x) => x.recipient.id === c.req.param('id'));
    if (!v) return c.json({ error: 'not_found' }, 404);
    return c.json({
      id: v.recipient.id,
      display_name: store.getPersona(v.recipient.persona_id)!.display_name,
      has_account: v.recipient.self_account_id !== null,
      approx_area: v.recipient.approx_area,
      relation: v.relation,
      can_act: v.can_act,
      manager_display_name: v.manager_display_name,
      authorization_label: v.authorization_label,
    });
  });

  return routes;
}
