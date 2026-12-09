// AUTH-AUDIENCE-MVP: visitors genuinely interact through the EXISTING routes and rules, in a built audience world
// (the unchanged presentation dataset plus the audience seed). Community, messaging, discovery and the booking
// journey as far as the existing consent rules allow without the operator; independent rewards.
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildAudience } from '../../src/audience/cli.ts';
import { createApp } from '../../src/server/app.ts';
import { audienceConfig } from '../../src/server/config.ts';
import { setAdmission } from '../../src/store/audience.ts';
import { openStore, type Store } from '../../src/store/db.ts';

const ORIGIN = 'https://demo.example.test';
let root: string;
let store: Store;
let app: ReturnType<typeof createApp>['app'];

beforeAll(async () => {
  root = mkdtempSync(join(tmpdir(), 'gx-audi-'));
  const config = audienceConfig({ AUDIENCE_ORIGIN: ORIGIN }, root);
  await buildAudience(config);
  store = openStore(config.dataDir);
  setAdmission(store, 'open');
  app = createApp({ config, store }).app;
}, 60_000);
afterAll(() => {
  store?.close();
  rmSync(root, { recursive: true, force: true });
});

type R = { status: number; body: any };
function visitor() {
  let sid: string | undefined;
  const raw = async (method: string, path: string, body?: unknown, extra: Record<string, string> = {}) => {
    const h: Record<string, string> = { host: 'demo.example.test', ...extra };
    if (method !== 'GET') {
      h['content-type'] = 'application/json';
      h.origin = ORIGIN;
    }
    if (sid) h.cookie = `gx_sid=${sid}`;
    const res = await app.request(`${ORIGIN}${path}`, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
    for (const s of res.headers.getSetCookie()) {
      const m = s.match(/^gx_sid=([^;]*)/);
      if (m) sid = m[1];
    }
    return res;
  };
  const j = async (r: Response): Promise<R> => ({ status: r.status, body: await r.json().catch(() => ({})) });
  const v = {
    get: async (p: string) => j(await raw('GET', p)),
    post: async (p: string, b: unknown = {}) => j(await raw('POST', p, b)),
    bound: async (p: string, b: Record<string, unknown> = {}) => {
      const generation = (await raw('GET', '/api/session')).headers.get('x-session-generation') ?? '';
      const viewer = (await v.get('/api/messages/summary')).body.viewer as string;
      return j(await raw('POST', p, { ...b, expected_viewer: viewer }, { 'x-expected-generation': generation }));
    },
    async join(role: 'student' | 'family' | 'elder') {
      const c = await v.get(`/api/audience/candidate?role=${role}`);
      const r = await v.post('/api/audience/join', { candidate: c.body.candidate });
      expect(r.status).toBe(201);
      v.id = r.body.personaId as string;
      v.name = c.body.displayName as string;
      v.handle = (await v.get('/api/messages/summary')).body.viewer as string;
      return v;
    },
    id: '',
    name: '',
    handle: '',
  };
  return v;
}

describe('the built audience world', () => {
  it('has open requests to discover and seeded NPCs that cannot be acted as', async () => {
    const s = await visitor().join('student');
    const d = await s.get('/api/discover/orders');
    expect(d.status).toBe(200);
    expect(d.body.items.length).toBeGreaterThanOrEqual(7);
    expect(s.id).toMatch(/^p-v-/);
    expect((await s.get('/api/session')).body.actingPersonaId).toBe(s.id);
  });
});

describe('visitor-to-visitor interaction', () => {
  it('community: a post, a comment and a like between two visitors, shown with display names', async () => {
    const a = await visitor().join('elder');
    const b = await visitor().join('student');
    const post = await a.bound('/api/community/posts', { client_id: randomUUID(), body: '大家好，第一次来体验！', media: [] });
    expect(post.status).toBe(201);
    const pid = post.body.post.id as string;
    expect((await b.bound(`/api/community/posts/${pid}/comments`, { client_id: randomUUID(), body: '欢迎欢迎！' })).status).toBe(201);
    expect((await b.bound(`/api/community/posts/${pid}/like`)).body.liked).toBe(true);
    const feed = JSON.stringify((await b.get('/api/community/feed')).body);
    expect(feed).toContain(a.name);
    expect(feed).not.toContain('体验陪伴者'); // the internal alias is never shown
    const nc = JSON.stringify((await a.get('/api/me/notification-center?category=social')).body);
    expect(nc).toContain(b.name);
  });

  it('messaging: a request, acceptance and replies both ways; an NPC never replies', async () => {
    const a = await visitor().join('family');
    const b = await visitor().join('student');
    const req = await b.bound('/api/messages/requests', { to: a.handle, body: '您好，我是体验同学！', client_msg_id: randomUUID() });
    expect(req.status).toBe(201);
    const tid = req.body.thread_id as string;
    expect((await a.bound(`/api/messages/threads/${tid}/accept`, { expected_version: 1 })).status).toBe(200);
    expect((await a.bound(`/api/messages/threads/${tid}/messages`, { body: '你好，欢迎！', client_msg_id: randomUUID() })).status).toBe(201);
    const thread = JSON.stringify((await b.get(`/api/messages/threads/${tid}`)).body);
    expect(thread).toContain('你好，欢迎！');
    // To an NPC: the request is stored, and nothing ever answers it.
    const wangHandle = (store.db.prepare("SELECT handle FROM member_handles WHERE account_id = 'p-wang'").get() as { handle: string }).handle;
    const toNpc = await b.bound('/api/messages/requests', { to: wangHandle, body: '王阿姨好！', client_msg_id: randomUUID() });
    expect(toNpc.status).toBe(201);
    const t2 = (await b.get(`/api/messages/threads/${toNpc.body.thread_id}`)).body;
    expect(JSON.stringify(t2)).not.toMatch(/"sender[^"]*":"p-wang"/);
  });

  it('booking journey: an elder visitor requests, a student visitor applies, both agree, consent and mock payment', async () => {
    const elder = await visitor().join('elder');
    const student = await visitor().join('student');
    const rec = (await elder.get('/api/me/recipients')).body as { id: string; can_act: boolean }[];
    const recipientId = rec.find((r) => r.can_act)!.id;
    const demoNow = Date.now(); // 60 days ahead is well after the built demo time
    const day = new Date(demoNow + 60 * 86_400_000).toISOString().slice(0, 10);
    const order = await elder.post('/api/orders', {
      recipientId, category: 'chat', duration_min: 60, price_fen: 6000, schedule_kind: 'fixed', fixed_start: `${day}T15:00`, place_type: 'public', area_code: 'bj-haidian',
    });
    expect(order.status, JSON.stringify(order.body)).toBe(201);
    expect((await elder.post(`/api/orders/${order.body.id}/submit`, { expectedRevision: 1 })).body.status).toBe('published');
    const items = (await student.get('/api/discover/orders')).body.items as { ref: string; fixed_start: string }[];
    const ref = items.find((i) => i.fixed_start === `${day}T15:00`)!.ref;
    const prop = await student.post(`/api/discover/orders/${ref}/proposals`, { startLocal: `${day}T15:00`, durationMin: 60, priceFen: 6000 });
    expect(prop.status, JSON.stringify(prop.body)).toBe(201);
    const pid = prop.body.proposal_id as string;
    expect((await elder.post(`/api/proposals/${pid}/accept`, { expectedRevision: 1 })).body.status).toBe('agreed');
    const opts = (await elder.get(`/api/proposals/${pid}/booking-options`)).body;
    const place = opts.venues[0];
    expect(opts.can_create, JSON.stringify(opts)).toBe(true);
    const booking = await elder.post(`/api/proposals/${pid}/booking`, { expectedRevision: 1, meetingPlaceId: place.meeting_place_id });
    expect(booking.status, JSON.stringify(booking.body)).toBe(201);
    const bid = booking.body.booking_id as string;
    expect((await student.post(`/api/bookings/${bid}/venue`, { expectedVersion: 1, decision: 'accept' })).status).toBe(200);
    expect((await elder.post(`/api/bookings/${bid}/consent`, { expectedVersion: 2, decision: 'grant' })).status).toBe(200);
    const paid = await elder.post(`/api/bookings/${bid}/pay`, { expectedVersion: 3, idempotencyKey: randomUUID() });
    expect(paid.status, JSON.stringify(paid.body)).toBe(200);
    expect(JSON.stringify((await student.get(`/api/bookings/${bid}`)).body)).toContain('confirmed');
  });

  it('family journey: agreement and booking work; the relative\'s consent cannot be given by the family visitor', async () => {
    const fam = await visitor().join('family');
    const student = await visitor().join('student');
    const rec = (await fam.get('/api/me/recipients')).body as { id: string; can_act: boolean }[];
    const recipientId = rec.find((r) => r.can_act)!.id;
    const day = new Date(Date.now() + 61 * 86_400_000).toISOString().slice(0, 10);
    const order = await fam.post('/api/orders', {
      recipientId, category: 'reading', duration_min: 60, price_fen: 6000, schedule_kind: 'fixed', fixed_start: `${day}T10:00`, place_type: 'public', area_code: 'bj-xicheng',
    });
    expect((await fam.post(`/api/orders/${order.body.id}/submit`, { expectedRevision: 1 })).body.status).toBe('published');
    const ref = ((await student.get('/api/discover/orders')).body.items as { ref: string; fixed_start: string }[]).find((i) => i.fixed_start === `${day}T10:00`)!.ref;
    const pid = (await student.post(`/api/discover/orders/${ref}/proposals`, { startLocal: `${day}T10:00`, durationMin: 60, priceFen: 6000 })).body.proposal_id as string;
    expect((await fam.post(`/api/proposals/${pid}/accept`, { expectedRevision: 1 })).body.status).toBe('agreed');
    const venue = (await fam.get(`/api/proposals/${pid}/booking-options`)).body.venues[0].meeting_place_id;
    const bid = (await fam.post(`/api/proposals/${pid}/booking`, { expectedRevision: 1, meetingPlaceId: venue })).body.booking_id as string;
    expect((await student.post(`/api/bookings/${bid}/venue`, { expectedVersion: 1, decision: 'accept' })).status).toBe(200);
    const consent = await fam.post(`/api/bookings/${bid}/consent`, { expectedVersion: 2, decision: 'grant' });
    expect(consent.status).toBeGreaterThanOrEqual(400);
    expect(consent.status).toBeLessThan(500);
    expect((await fam.post('/api/ops/visit-consent', { bookingId: bid, expectedVersion: 2, decision: 'grant' })).status).toBe(404);
  });

  it('rewards are independent per visitor', async () => {
    const a = await visitor().join('elder');
    const b = await visitor().join('student');
    await a.bound('/api/community/posts', { client_id: randomUUID(), body: '今天天气不错，出门走走。', media: [] });
    await a.bound('/api/rewards/sync');
    await b.bound('/api/rewards/sync');
    const ra = (await a.get('/api/rewards/me')).body;
    const rb = (await b.get('/api/rewards/me')).body;
    expect(JSON.stringify(ra)).not.toBe(JSON.stringify(rb));
    expect(ra.balance).toBeGreaterThan(rb.balance);
  });
});
