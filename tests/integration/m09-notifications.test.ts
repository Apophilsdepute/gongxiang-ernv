// M09 Batch 2 (AUTH-M09-B2; M09_PLAN.md §F, §F.2a; OD-M9-30…33, OD-M9-45; N70–N89, N113): the in-app
// notification centre — one projection for list and count, live target and actor visibility, read state for
// social and services, the bounded services set S, messaging counts, the unchanged M07 endpoint.
import { describe, expect, it } from 'vitest';
import { V9_SEED } from '../../src/domain/fixture.ts';
import { listOwnNotifications } from '../../src/store/notifications.ts';
import { makeBookingApp, pathA, type T } from '../support/bookings-http.ts';
import type { BookingRow } from '../../src/domain/booking.ts';
import { getBooking } from '../../src/store/bookings.ts';
import { disputeVisit } from '../../src/store/visits.ts';
import { atE, okResult, toAwaiting } from '../support/visits-http.ts';
import { client } from '../support/client.ts';
import { as9, g, type M, p9 } from '../support/m09.ts';

const P = V9_SEED.posts;
const social = async (m: M) => (await g(m.c, '/api/me/notification-center?category=social')).body.items as Record<string, unknown>[];
const summary = async (m: M) => (await g(m.c, '/api/me/notification-center/summary')).body;
const PERSONAS = ['p-wang', 'p-li-daughter', 'p-chen', 'p-zhou', 'p-community', 'p-moderator'];

describe('N70–N79: lists, shapes and summary', () => {
  it('the summary has every category; rewards is contract-only; messaging equals the M08 summary', async () => {
    const t = makeBookingApp();
    const wang = await as9(t, 'p-wang');
    const s = await summary(wang);
    const m08 = (await g(wang.c, '/api/messages/summary')).body;
    expect(s).toEqual({ viewer: wang.viewer, social_unread: 1, services_unread: expect.any(Number), messaging: { unread_total: m08.unread_total, requests_incoming: m08.requests_incoming }, rewards_unread: 0 });
  });

  it('N85: for every fixture persona the social unread count equals the unread items of the list', async () => {
    const t = makeBookingApp();
    for (const p of PERSONAS) {
      const m = await as9(t, p);
      const items = await social(m);
      expect((await summary(m)).social_unread, p).toBe(items.filter((i) => !i.read).length);
    }
  });

  it('items carry an actor handle and display name only, a route target and an own-content excerpt; never ids or bodies of others', async () => {
    const t = makeBookingApp();
    const chen = await as9(t, 'p-chen');
    const items = await social(chen);
    const follower = items.find((i) => i.kind === 'new_follower')!;
    expect(follower).toMatchObject({ actor: { handle: expect.stringMatching(/^mb-/), display_name: expect.any(String) }, target: { route: 'member' }, excerpt: null });
    const commented = items.find((i) => i.kind === 'post_commented')!;
    expect(commented.excerpt).toBe('今天陪王阿姨在公园散步，她给我讲了很多老北京的故事。（虚构）'.slice(0, 40));
    expect(JSON.stringify(items)).not.toMatch(/p-community|p-wang|account_id|dedup/);
  });

  it('guests get 401; a bad category or cursor is 400', async () => {
    const t = makeBookingApp();
    expect((await g(client(t.app), '/api/me/notification-center?category=social')).status).toBe(401);
    const wang = await as9(t, 'p-wang');
    expect((await g(wang.c, '/api/me/notification-center?category=messaging')).body.error).toBe('invalid_query');
    expect((await g(wang.c, '/api/me/notification-center?category=social&cursor=zz')).body.error).toBe('invalid_cursor');
  });
});

describe('N80–N86: live visibility (hidden items are omitted, never redacted or counted)', () => {
  it('a block hides the actor\'s notices from list and count; lifting restores them', async () => {
    const t = makeBookingApp();
    const wang = await as9(t, 'p-wang');
    const before = await social(wang);
    const { as: as8, blockP, liftP } = await import('../support/m08.ts');
    const w8 = await as8(t, 'p-wang');
    await blockP(w8, 'p-community');
    const during = await social(wang);
    expect(during.length).toBe(before.length - 1);
    expect((await summary(wang)).social_unread).toBe(0);
    await liftP(w8, 'p-community');
    expect((await social(wang)).length).toBe(before.length);
  });

  it('an unlike hides the like notice; a deleted comment hides its comment notice; a deleted post hides its notices', async () => {
    const t = makeBookingApp();
    const comm = await as9(t, 'p-community');
    await p9(comm, `/api/community/posts/${P.wangMahjong}/unlike`);
    const wang = await as9(t, 'p-wang');
    expect((await social(wang)).filter((i) => i.kind === 'post_liked')).toHaveLength(1);
    const chen = await as9(t, 'p-chen');
    await p9(chen, `/api/community/comments/${V9_SEED.comments.chenOnWang}/delete`, { expected_version: 1 });
    expect((await social(wang)).filter((i) => i.kind === 'post_commented')).toHaveLength(0);
    await p9(wang, `/api/community/posts/${P.wangMahjong}/delete`, { expected_version: 1 });
    expect(await social(wang)).toEqual([]);
    expect((await summary(wang)).social_unread).toBe(0);
  });
});

describe('N87–N89: read state', () => {
  it('mark read by ids only affects projectable own items; through marks the rest; both are generation-bound', async () => {
    const t = makeBookingApp();
    const chen = await as9(t, 'p-chen');
    const items = await social(chen);
    const unread = items.filter((i) => !i.read).map((i) => i.id as string);
    expect(unread.length).toBeGreaterThan(1);
    const other = (t.store.db.prepare("SELECT id FROM social_notifications WHERE recipient_account_id = 'p-wang' AND read_at IS NULL").get() as { id: string }).id;
    const r = await p9(chen, '/api/me/notification-center/read', { category: 'social', ids: [unread[0], other] });
    expect(r.body).toEqual({ viewer: chen.viewer, updated: 1 });
    expect(t.store.db.prepare('SELECT read_at FROM social_notifications WHERE id = ?').get(other)).toEqual({ read_at: null });
    expect((await p9(chen, '/api/me/notification-center/read', { category: 'social', through: '2099-01-01T00:00:00.000Z' })).body.updated).toBe(unread.length - 1);
    expect((await summary(chen)).social_unread).toBe(0);
    const noGen = await chen.c.post('/api/me/notification-center/read', { category: 'social', ids: [unread[0]], expected_viewer: chen.viewer }, { headers: { 'x-expected-generation': 'x' } });
    expect(noGen.status).toBe(400);
    expect((await p9(chen, '/api/me/notification-center/read', { category: 'social', ids: [], through: 'x' })).body.error).toBe('invalid_body');
  });

  it('F.2a: services list, unread and mark-read stay within S; the M07 endpoint is byte-identical before and after', async () => {
    const t = makeBookingApp();
    const a = getBooking(t.store, pathA.confirmed(t).bookingId) as BookingRow;
    toAwaiting(t.store, a);
    okResult(disputeVisit(t.store, { actorId: 'p-wang', bookingId: a.id, input: { expectedVersion: 4, reasonCode: 'other' }, now: atE(a, 10) }));
    t.set(atE(a, 30));
    const chen = await as9(t, 'p-chen');
    const s = listOwnNotifications(t.store, 'p-chen', new Date(t.clock.ms));
    expect(s.length).toBeGreaterThan(0);
    const m07Before = await (await chen.c.get('/api/me/notifications')).text();
    const page = await g(chen.c, '/api/me/notification-center?category=services');
    expect(page.body.items).toEqual(s.slice(0, 20).map((n) => ({ ...n, read: false, target: { route: 'booking', id: n.booking_id } })));
    expect((await summary(chen)).services_unread).toBe(s.length);
    const wangNotice = (t.store.db.prepare("SELECT id FROM mock_notifications WHERE account_id = 'p-wang'").get() as { id: string } | undefined)?.id ?? 'x';
    expect((await p9(chen, '/api/me/notification-center/read', { category: 'services', ids: [wangNotice, s[0]!.id] })).body.updated).toBe(1);
    expect(t.store.db.prepare("SELECT count(*) AS n FROM notice_reads WHERE account_id <> 'p-chen'").get()).toEqual({ n: 0 });
    expect((await p9(chen, '/api/me/notification-center/read', { category: 'services', through: '2099-01-01T00:00:00.000Z' })).body.updated).toBe(s.length - 1);
    expect((await summary(chen)).services_unread).toBe(0);
    expect(await (await chen.c.get('/api/me/notifications')).text()).toBe(m07Before);
  });
});

void ({} as T);
