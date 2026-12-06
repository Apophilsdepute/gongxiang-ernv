// RW-B1 (AUTH-RW-B1; RW_B1_T0.md §6, C6–C8): the rewards API. Thin HTTP layer over src/store/rewards.ts.
// - GET /api/rewards/me is a pure read: it writes nothing of any kind (RW-I 11).
// - Every write goes through the accepted M08 `liveIdentity` (imported; messages.ts unchanged): the
//   X-Expected-Generation header and `expected_viewer` are mandatory, and the session, account, reset epoch and
//   generation are re-resolved after the body read. Inside the BEGIN IMMEDIATE transaction the store calls
//   `revalidate` again (the session object is still the live one, the reset epoch and the account are unchanged),
//   with no await in between.
// - Errors are {error, viewer[, field]}; 401 carries no viewer.
import { type Context, Hono } from 'hono';
import { parseEquip, parseReadCursor, parseSettings, parseShop, parseSync } from '../../domain/rewards.ts';
import { equip, markRewardsRead, purchase, rewardsOf, syncAccount, updateSettings, type RwRefusal } from '../../store/rewards.ts';
import { actingAccount } from '../acting.ts';
import type { AppEnv, AppServices } from '../app.ts';
import { liveIdentity, queryEntries, type Who } from './messages.ts';

const STATUS: Record<string, 400 | 404 | 409> = {
  invalid_body: 400,
  invalid_query: 400,
  not_found: 404,
  viewer_changed: 409,
  insufficient_points: 409,
  already_owned: 409,
  not_owned: 409,
  stale_revision: 409,
  idempotency_key_reused: 409,
};

export function rwFail(c: Context, viewer: string | null, e: RwRefusal | { ok: false; error: string; field?: string }) {
  const status = STATUS[e.error];
  if (status === undefined) return c.json({ error: 'server_error' }, 500);
  const body: Record<string, string> = { error: e.error };
  if (viewer !== null) body.viewer = viewer;
  if (e.field !== undefined) body.field = e.field;
  return c.json(body, status);
}

export function rewardsRoutes({ store, sessions, now }: AppServices) {
  const routes = new Hono<AppEnv>();
  const { who, unauth, writeBody } = liveIdentity({ store, sessions });
  const clock = () => new Date(now());

  /** C6: the in-transaction revalidation. Synchronous; called first inside the store's transaction. */
  const revalidator = (c: Context<AppEnv>, w: Who) => () => {
    const session = c.get('session');
    return (
      sessions.get(c.get('sid')) === session &&
      (store.meta('reset_epoch') ?? '0') === w.epoch &&
      sessions.generationToken(session) === w.generation &&
      actingAccount(session, store)?.id === w.account.id
    );
  };
  async function write(c: Context<AppEnv>) {
    const start = who(c);
    if (!start) return { ok: false as const, res: unauth(c) };
    return writeBody(c, start);
  }

  routes.get('/me', (c) => {
    const w = who(c);
    if (!w) return unauth(c);
    if (queryEntries(c).length > 0) return rwFail(c, w.viewer, { ok: false, error: 'invalid_query' });
    return c.json({ viewer: w.viewer, ...rewardsOf(store, w.account.id, clock()) });
  });

  routes.post('/sync', async (c) => {
    const r = await write(c);
    if (!r.ok) return r.res;
    const p = parseSync(r.body);
    if (!p.ok) return rwFail(c, r.w.viewer, p);
    const res = syncAccount(store, { account: r.w.account.id, now: clock(), revalidate: revalidator(c, r.w) });
    if (!res.ok) return rwFail(c, r.w.viewer, res);
    return c.json({ viewer: r.w.viewer, granted: res.granted, ...rewardsOf(store, r.w.account.id, clock()) });
  });

  routes.post('/shop', async (c) => {
    const r = await write(c);
    if (!r.ok) return r.res;
    const p = parseShop(r.body);
    if (!p.ok) return rwFail(c, r.w.viewer, p);
    const res = purchase(store, { account: r.w.account.id, clientId: p.clientId, item: p.item, now: clock(), revalidate: revalidator(c, r.w) });
    if (!res.ok) return rwFail(c, r.w.viewer, res);
    return c.json({ viewer: r.w.viewer, replay: res.replay, item: res.item, target_id: res.target_id, points: res.points, balance: res.balance }, res.replay ? 200 : 201);
  });

  routes.post('/equip', async (c) => {
    const r = await write(c);
    if (!r.ok) return r.res;
    const p = parseEquip(r.body);
    if (!p.ok) return rwFail(c, r.w.viewer, p);
    const res = equip(store, { account: r.w.account.id, slot: p.slot, item: p.item, now: clock(), revalidate: revalidator(c, r.w) });
    if (!res.ok) return rwFail(c, r.w.viewer, res);
    return c.json({ viewer: r.w.viewer, equipped: res.equipped });
  });

  routes.put('/settings', async (c) => {
    const r = await write(c);
    if (!r.ok) return r.res;
    const p = parseSettings(r.body);
    if (!p.ok) return rwFail(c, r.w.viewer, p);
    const res = updateSettings(store, { account: r.w.account.id, input: p, now: clock(), revalidate: revalidator(c, r.w) });
    if (!res.ok) return rwFail(c, r.w.viewer, res);
    return c.json({ viewer: r.w.viewer, settings: res.settings });
  });

  routes.post('/read', async (c) => {
    const r = await write(c);
    if (!r.ok) return r.res;
    const p = parseReadCursor(r.body);
    if (!p.ok) return rwFail(c, r.w.viewer, p);
    const res = markRewardsRead(store, { account: r.w.account.id, throughSeq: p.throughSeq, now: clock(), revalidate: revalidator(c, r.w) });
    if (!res.ok) return rwFail(c, r.w.viewer, res);
    return c.json({ viewer: r.w.viewer, read_through_seq: res.read_through_seq, unread: res.unread });
  });

  return routes;
}
