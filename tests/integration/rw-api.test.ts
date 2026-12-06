// RW-B1 (AUTH-RW-B1; RW_B1_T0.md §6, §7.1 C6, C8, badge C1, privacy RW-I 6, I-21): the rewards HTTP API.
// Generation-bound writes (stale-session interleavings parked at the body read, as in AUTH-M08-B1-FIX-1), pure GETs,
// the in-transaction revalidation, OPS reconcile-all behind the operator generation, the notification-centre
// category and the V1 social badge. Scratch databases only.
import { afterEach, describe, expect, it } from 'vitest';
import { syncAccount } from '../../src/store/rewards.ts';
import { type C, json, makeBookingApp, operatorOnly, type T } from '../support/bookings-http.ts';
import { ORIGIN } from '../support/client.ts';
import { as10, generation, get, H, type U, w } from '../support/m10.ts';
import { credit, journal, post } from '../support/rw.ts';
import { TEST_PASSCODE } from '../support/app.ts';

const opened: T[] = [];
afterEach(() => {
  for (const x of opened.splice(0)) x.cleanup();
});
function app(): T {
  const t = makeBookingApp();
  opened.push(t);
  return t;
}
const rows = (t: T, table: string) => (t.store.db.prepare(`SELECT count(*) AS n FROM ${table}`).get() as { n: number }).n;
const changes = (t: T) => (t.store.db.prepare('SELECT total_changes() AS n').get() as { n: number }).n;
const k = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const D = '2026-12-02T02:00:00.000Z';

/** A POST whose JSON body is held back until `release()`; `reading` resolves once the handler awaits the body. */
function parked(t: T, c: C, path: string, body: Record<string, unknown>) {
  let started!: () => void;
  const reading = new Promise<void>((r) => (started = r));
  let open!: () => void;
  const gate = new Promise<void>((r) => (open = r));
  let sent = false;
  const bytes = new TextEncoder().encode(JSON.stringify(body));
  const res = generation(c).then((g) => {
    const stream = new ReadableStream<Uint8Array>({
      async pull(ctrl) {
        if (sent) return;
        started();
        await gate;
        sent = true;
        ctrl.enqueue(bytes);
        ctrl.close();
      },
    });
    return t.app.request(
      new Request(ORIGIN + path, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'content-length': String(bytes.length), origin: ORIGIN, cookie: `gx_sid=${c.sid}`, 'x-expected-generation': g },
        body: stream,
        duplex: 'half',
      } as RequestInit),
    );
  });
  return { reading, release: () => open(), response: async () => json(await res) };
}

describe('C6: generation-bound sync', () => {
  it('sync grants, creates the code once and returns only the caller\'s own data', async () => {
    const t = app();
    post(t.store.db, 'p-zhou', D);
    const zhou = await as10(t, 'p-zhou');
    const r = await w(zhou, 'POST', '/api/rewards/sync');
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ viewer: H['p-zhou'], granted: 2, balance: 50, growth: 50, level: 1, next_threshold: 500 });
    expect(r.body.code).toMatch(/^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{10}$/);
    expect(JSON.stringify(r.body)).not.toMatch(/p-zhou|p-wang|account_id/);
    expect((await w(zhou, 'POST', '/api/rewards/sync')).body).toMatchObject({ granted: 0, code: r.body.code });
  });

  it('a missing or malformed generation header → 400 before any write; a stale one → 409', async () => {
    const t = app();
    const zhou = await as10(t, 'p-zhou');
    const before = changes(t);
    const raw = async (headers: Record<string, string>) => json(await zhou.c.req('POST', '/api/rewards/sync', { body: { expected_viewer: zhou.viewer }, headers }));
    expect((await raw({})).body.error).toBe('generation_required');
    expect((await raw({ 'x-expected-generation': 'nope' })).body.error).toBe('generation_required');
    const g = await generation(zhou.c);
    await zhou.c.post('/api/ops/switch', { personaId: 'p-zhou' }); // a re-selection advances the generation
    expect((await raw({ 'x-expected-generation': g })).status).toBe(409);
    expect((await w(zhou, 'POST', '/api/rewards/sync', {}, { noViewer: true })).body).toMatchObject({ error: 'invalid_body' });
    expect((await w(zhou, 'POST', '/api/rewards/sync', { expected_viewer: H['p-wang'] })).body).toMatchObject({ error: 'viewer_changed' });
    expect((await w(zhou, 'POST', '/api/rewards/sync', { extra: 1 })).body).toMatchObject({ error: 'invalid_body', field: 'body' });
    expect([rows(t, 'rw_journal'), rows(t, 'rw_referral_codes')]).toEqual([0, 0]);
    expect(changes(t)).toBe(before);
  });

  const interleavings: [string, (t: T, c: C) => Promise<void>, number][] = [
    ['persona switch (A → B)', async (_t, c) => void (await c.post('/api/ops/switch', { personaId: 'p-wang' })), 409],
    ['A → B → A', async (_t, c) => {
      await c.post('/api/ops/switch', { personaId: 'p-wang' });
      await c.post('/api/ops/switch', { personaId: 'p-zhou' });
    }, 409],
    ['logout (session replaced)', async (_t, c) => void (await c.post('/api/ops/logout', {})), 401],
    ['login again (session replaced)', async (_t, c) => void (await c.post('/api/ops/login', { passcode: TEST_PASSCODE })), 401],
    ['reset', async (t) => {
      const op = await operatorOnly(t);
      const token = (await json(await op.post('/api/ops/reset-intent', {}))).body.token;
      expect((await op.post('/api/ops/reset', { token, confirmText: 'RESET' })).status).toBe(200);
    }, 401],
  ];
  for (const [name, change, status] of interleavings) {
    it(`${name} during the body read → ${status}, no row`, async () => {
      const t = app();
      post(t.store.db, 'p-zhou', D);
      const zhou = await as10(t, 'p-zhou');
      const p = parked(t, zhou.c, '/api/rewards/sync', { expected_viewer: zhou.viewer });
      await p.reading;
      await change(t, zhou.c);
      p.release();
      expect((await p.response()).status).toBe(status);
      expect([rows(t, 'rw_journal'), rows(t, 'rw_referral_codes')]).toEqual([0, 0]);
    });
  }

  it('a change detected inside the transaction (revalidation false) writes nothing', () => {
    const t = app();
    post(t.store.db, 'p-zhou', D);
    expect(syncAccount(t.store, { account: 'p-zhou', now: new Date(D), revalidate: () => false })).toEqual({ ok: false, error: 'viewer_changed' });
    expect([rows(t, 'rw_journal'), rows(t, 'rw_referral_codes')]).toEqual([0, 0]);
  });

  it('the in-transaction check compares the reset epoch: a reset between the body read and the write is refused', async () => {
    const t = app();
    post(t.store.db, 'p-zhou', D);
    const zhou = await as10(t, 'p-zhou');
    // Simulate an epoch change that the post-body identity check did not see, by bumping the epoch through the
    // store between two synchronous steps: the route's revalidator must reject it inside the transaction.
    const epoch = t.store.meta('reset_epoch');
    const orig = t.store.transactionStrict.bind(t.store);
    t.store.transactionStrict = ((fn: () => { ok: boolean }) => {
      t.store.db.prepare("UPDATE meta SET value = ? WHERE key = 'reset_epoch'").run(String(Number(epoch) + 1));
      return orig(fn as never);
    }) as never;
    const r = await w(zhou, 'POST', '/api/rewards/sync');
    t.store.transactionStrict = orig;
    expect(r).toEqual({ status: 409, body: { error: 'viewer_changed', viewer: zhou.viewer } });
    expect([rows(t, 'rw_journal'), rows(t, 'rw_referral_codes')]).toEqual([0, 0]);
  });
});

describe('GETs write nothing (RW-I 11)', () => {
  it('GET /api/rewards/me and the notification-centre rewards category leave total_changes unchanged', async () => {
    const t = app();
    post(t.store.db, 'p-zhou', D);
    const zhou = await as10(t, 'p-zhou');
    const before = changes(t);
    const me = await get(zhou.c, '/api/rewards/me');
    expect(me.body).toMatchObject({ viewer: zhou.viewer, balance: 0, code: null, journal: [] });
    expect((await get(zhou.c, '/api/me/notification-center?category=rewards')).body).toMatchObject({ category: 'rewards', items: [] });
    expect(changes(t)).toBe(before);
    expect((await get(zhou.c, '/api/rewards/me?x=1')).status).toBe(400);
    expect((await json(await (await operatorOnly(t)).get('/api/rewards/me'))).status).toBe(401);
  });
});

describe('shop, equip, settings, read over HTTP', () => {
  it('purchase 201, replay 200, mismatch 409, shortfall 409; equip and settings', async () => {
    const t = app();
    const zhou = await as10(t, 'p-zhou');
    credit(t.store, 'p-zhou', 700);
    expect((await w(zhou, 'POST', '/api/rewards/shop', { client_id: k(1), item: 'coupon_500' })).status).toBe(201);
    expect((await w(zhou, 'POST', '/api/rewards/shop', { client_id: k(1), item: 'coupon_500' })).body).toMatchObject({ replay: true, balance: 450 });
    expect((await w(zhou, 'POST', '/api/rewards/shop', { client_id: k(1), item: 'flower' })).body.error).toBe('idempotency_key_reused');
    expect((await w(zhou, 'POST', '/api/rewards/shop', { client_id: k(2), item: 'coupon_1000' })).body.error).toBe('insufficient_points');
    expect((await w(zhou, 'POST', '/api/rewards/shop', { client_id: k(3), item: 'lv5_medal' })).body).toMatchObject({ error: 'invalid_body', field: 'item' });
    expect((await w(zhou, 'POST', '/api/rewards/shop', { client_id: k(4), item: 'scarf' })).status).toBe(201);
    expect((await w(zhou, 'POST', '/api/rewards/equip', { slot: 'neck', item: 'scarf' })).body).toMatchObject({ equipped: { neck: 'scarf' } });
    expect((await w(zhou, 'POST', '/api/rewards/equip', { slot: 'head', item: 'scarf' })).body).toMatchObject({ error: 'invalid_body', field: 'item' });
    expect((await w(zhou, 'PUT', '/api/rewards/settings', { expected_revision: 0, goal_item: 'coupon_2000' })).body).toMatchObject({ settings: { goal_item: 'coupon_2000', revision: 1 } });
    expect((await w(zhou, 'PUT', '/api/rewards/settings', { expected_revision: 0, badge_visible: false })).body.error).toBe('stale_revision');
    const me = (await get(zhou.c, '/api/rewards/me')).body;
    expect(me).toMatchObject({ balance: 150, goal: { item: 'coupon_2000', points: 1000, progress: 150 }, owned: ['scarf'], equipped: { neck: 'scarf' } });
  });

  it('C8 over HTTP: the read cursor is bounded and forward-only; the summary counts unread rewards', async () => {
    const t = app();
    const zhou = await as10(t, 'p-zhou');
    credit(t.store, 'p-zhou', 10);
    credit(t.store, 'p-zhou', 10);
    const list = (await get(zhou.c, '/api/me/notification-center?category=rewards')).body.items as { seq: number; read: boolean }[];
    expect(list.map((i) => [i.seq, i.read])).toEqual([[2, false], [1, false]]);
    expect((await get(zhou.c, '/api/me/notification-center/summary')).body.rewards_unread).toBe(2);
    credit(t.store, 'p-zhou', 10); // arrives after the list was shown
    expect((await w(zhou, 'POST', '/api/rewards/read', { through_seq: 2 })).body).toMatchObject({ read_through_seq: 2, unread: 1 });
    expect((await get(zhou.c, '/api/me/notification-center/summary')).body.rewards_unread).toBe(1);
    expect((await w(zhou, 'POST', '/api/rewards/read', { through_seq: 1 })).body).toMatchObject({ read_through_seq: 2 });
    expect((await w(zhou, 'POST', '/api/rewards/read', { through_seq: -1 })).body).toMatchObject({ error: 'invalid_body', field: 'through_seq' });
    expect((await get(zhou.c, '/api/me/notification-center?category=rewards&cursor=0')).body.error).toBe('invalid_cursor');
    expect(((await get(zhou.c, '/api/me/notification-center?category=rewards&cursor=3')).body.items as { seq: number }[]).map((i) => i.seq)).toEqual([2, 1]);
  });
});

describe('OPS reconcile-all (operator generation)', () => {
  const OPS_CTX = { expected_context: 'ops_recipient_simulation' };
  it('refused for a persona session and without the operator generation; with it, reconciles every account', async () => {
    const t = app();
    post(t.store.db, 'p-zhou', D);
    post(t.store.db, 'p-wang', D);
    const zhou = await as10(t, 'p-zhou');
    expect((await w(zhou, 'POST', '/api/ops/rewards/reconcile', OPS_CTX, { noViewer: true })).status).toBe(409); // has an acting persona
    const op = await operatorOnly(t);
    expect((await json(await op.req('POST', '/api/ops/rewards/reconcile', { body: OPS_CTX }))).body.error).toBe('generation_required');
    const g = await generation(op);
    expect((await json(await op.req('POST', '/api/ops/rewards/reconcile', { body: {}, headers: { 'x-expected-generation': g } }))).body).toMatchObject({ error: 'invalid_body' });
    expect(rows(t, 'rw_journal')).toBe(0);
    const r = await json(await op.req('POST', '/api/ops/rewards/reconcile', { body: OPS_CTX, headers: { 'x-expected-generation': g } }));
    expect(r).toEqual({ status: 200, body: { accounts: 7, granted: 4, excluded: [] } });
    const guest = await json(await (await import('../support/client.ts')).client(t.app).post('/api/ops/rewards/reconcile', OPS_CTX));
    expect(guest.status).toBe(403);
  });
});

describe('badge (OD-RW-6 V1; C1) and privacy', () => {
  const feedAuthor = async (u: U, handle: string) =>
    ((await get(u.c, '/api/community/feed')).body.items as { author: { handle: string; level_badge: number | null } }[]).find((i) => i.author.handle === handle)?.author;

  it('visible by default as the level number only; hidden immediately; never points, history or codes', async () => {
    const t = app();
    const wang = await as10(t, 'p-wang');
    const zhou = await as10(t, 'p-zhou');
    credit(t.store, 'p-wang', 1600);
    expect(await feedAuthor(zhou, H['p-wang']!)).toEqual({ handle: H['p-wang'], display_name: expect.any(String), level_badge: 3 });
    expect((await w(wang, 'PUT', '/api/rewards/settings', { expected_revision: 0, badge_visible: false })).status).toBe(200);
    expect((await feedAuthor(zhou, H['p-wang']!))!.level_badge).toBeNull();
    const body = JSON.stringify((await get(zhou.c, '/api/community/feed')).body);
    expect(body).not.toMatch(/balance|growth|points|journal|code/);
  });

  it('a viewer the owner blocked, or is blocked by, sees no badge: the author entry itself is not projected (M08 blocks)', async () => {
    const t = app();
    credit(t.store, 'p-wang', 1600);
    const { as: as8, blockP } = await import('../support/m08.ts');
    expect((await blockP(await as8(t, 'p-wang'), 'p-chen')).status).toBe(200);
    const chen = await as10(t, 'p-chen');
    const zhou = await as10(t, 'p-zhou');
    expect(await feedAuthor(chen, H['p-wang']!)).toBeUndefined(); // blocked by the owner
    expect((await feedAuthor(zhou, H['p-wang']!))!.level_badge).toBe(3); // an unrelated viewer
    expect(JSON.stringify((await get(chen.c, '/api/community/feed')).body)).not.toContain(H['p-wang']!);
  });

  it('rewards never change enforcement, matching or moderation inputs (I-21): enforcement rows are untouched', async () => {
    const t = app();
    post(t.store.db, 'p-zhou', D);
    const before = ['enforcement_actions', 'risk_signals', 'appeals', 'account_status'].map((x) => rows(t, x));
    const zhou = await as10(t, 'p-zhou');
    await w(zhou, 'POST', '/api/rewards/sync');
    expect(['enforcement_actions', 'risk_signals', 'appeals', 'account_status'].map((x) => rows(t, x))).toEqual(before);
    expect(journal(t.store).length).toBeGreaterThan(0);
  });
});
