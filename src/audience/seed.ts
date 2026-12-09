// AUTH-AUDIENCE-MVP: the audience world's extra activity, added AFTER the unchanged presentation dataset.
//
// Like the presentation builder, it drives the app ONLY through its public HTTP API (the OPS login and persona switch,
// available in-process during the offline build only; the served audience instance has no OPS routes). It adds:
//  - fresh published requests from 王阿姨 and 李女士 dated 1–7 days after the current demo time, so discovery is
//    never empty after the presentation dataset has moved the clock forward;
//  - one welcome post by 小林.
// NPCs never reply to visitors: nothing here runs after the build.
import { randomUUID } from 'node:crypto';
import type { Send } from '../presentation/dataset.ts';

type Json = Record<string, unknown>;
const DAY_MS = 86_400_000;
const BJ_MS = 8 * 3_600_000;

export class SeedError extends Error {}

function sessionFor(send: Send, origin: string) {
  let sid: string | undefined;
  const raw = async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
    const h: Record<string, string> = { ...headers };
    if (method !== 'GET') {
      h['content-type'] = 'application/json';
      h.origin = origin;
    }
    if (sid) h.cookie = `gx_sid=${sid}`;
    const res = await send(origin + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
    for (const s of res.headers.getSetCookie()) {
      const m = s.match(/^gx_sid=([^;]*)/);
      if (m) sid = m[1] || undefined;
    }
    return res;
  };
  const json = async (r: Response) => ({ status: r.status, body: (await r.json()) as Json });
  return {
    get: async (path: string) => json(await raw('GET', path)),
    post: async (path: string, body: unknown = {}) => json(await raw('POST', path, body)),
    bound: async (path: string, body: Json) => {
      const generation = (await raw('GET', '/api/session')).headers.get('x-session-generation') ?? '';
      const viewer = ((await (await raw('GET', '/api/messages/summary')).json()) as { viewer: string }).viewer;
      return json(await raw('POST', path, { ...body, expected_viewer: viewer }, { 'x-expected-generation': generation }));
    },
  };
}

function ok(r: { status: number; body: Json }, step: string, expected = [200, 201]): Json {
  if (!expected.includes(r.status)) throw new SeedError(`${step}: HTTP ${r.status} ${JSON.stringify(r.body).slice(0, 300)}`);
  return r.body;
}

/** Beijing calendar date `n` days after the demo time `iso`. */
export const bjDatePlus = (iso: string, n: number) => new Date(Date.parse(iso) + BJ_MS + n * DAY_MS).toISOString().slice(0, 10);

const REQUESTS: { by: 'wang' | 'li'; day: number; time: string; category: string; place: 'public' | 'home'; area: string; minutes: number; priceFen: number; description: string }[] = [
  { by: 'wang', day: 1, time: '14:00', category: 'mahjong', place: 'public', area: 'bj-haidian', minutes: 120, priceFen: 10000, description: '社区活动室三缺一，想找个会打麻将的同学一起玩。' },
  { by: 'li', day: 2, time: '15:00', category: 'chat', place: 'home', area: 'bj-xicheng', minutes: 90, priceFen: 9000, description: '想请同学陪我妈妈聊聊天，她爱讲老北京的事。' },
  { by: 'wang', day: 3, time: '10:00', category: 'smartphone', place: 'public', area: 'bj-haidian', minutes: 60, priceFen: 6000, description: '想学用手机发语音和视频通话。' },
  { by: 'li', day: 4, time: '15:00', category: 'reading', place: 'home', area: 'bj-xicheng', minutes: 60, priceFen: 6000, description: '妈妈眼睛不太好，想请人帮她念念报纸。' },
  { by: 'wang', day: 5, time: '09:00', category: 'park_walk', place: 'public', area: 'bj-haidian', minutes: 90, priceFen: 8000, description: '天气好的话想去公园走走，坐坐长椅聊聊天。' },
  { by: 'li', day: 6, time: '14:00', category: 'chat', place: 'home', area: 'bj-xicheng', minutes: 90, priceFen: 9000, description: '周末想请同学陪妈妈说说话。' },
  { by: 'wang', day: 7, time: '15:00', category: 'chat', place: 'public', area: 'bj-haidian', minutes: 60, priceFen: 6000, description: '下午在小区花园晒太阳，欢迎来聊天。' },
];

const WELCOME = '欢迎来体验青助助！这里的人物、订单和付款都是虚构的，请不要填写任何真实的个人信息。点赞、评论、发帖都可以试试 👋';

export type AudienceSeedSummary = { requests_published: number; welcome_post: boolean };

export async function seedAudienceActivity(send: Send, opts: { origin: string; passcode: string }): Promise<AudienceSeedSummary> {
  const login = async (personaId: string) => {
    const s = sessionFor(send, opts.origin);
    ok(await s.post('/api/ops/login', { passcode: opts.passcode }), 'operator login');
    ok(await s.post('/api/ops/switch', { personaId }), `switch to ${personaId}`);
    return s;
  };
  const op = sessionFor(send, opts.origin);
  ok(await op.post('/api/ops/login', { passcode: opts.passcode }), 'operator login');
  const demoTime = String(ok(await op.get('/api/ops/clock'), 'clock').demo_time);
  const who = { wang: await login('p-wang'), li: await login('p-li-daughter') };
  let published = 0;
  for (const r of REQUESTS) {
    const s = who[r.by];
    const created = ok(
      await s.post('/api/orders', {
        recipientId: r.by === 'wang' ? 'r-wang' : 'r-li',
        category: r.category,
        duration_min: r.minutes,
        price_fen: r.priceFen,
        schedule_kind: 'fixed',
        fixed_start: `${bjDatePlus(demoTime, r.day)}T${r.time}`,
        place_type: r.place,
        area_code: r.area,
        description: r.description,
      }),
      `request day ${r.day}: create`,
      [201],
    );
    const submitted = ok(await s.post(`/api/orders/${String(created.id)}/submit`, { expectedRevision: 1 }), `request day ${r.day}: submit`);
    if (submitted.status !== 'published') throw new SeedError(`request day ${r.day}: not published (${String(submitted.status)})`);
    published += 1;
  }
  const lin = await login('p-community');
  ok(await lin.bound('/api/community/posts', { client_id: randomUUID(), body: WELCOME, media: [] }), 'welcome post', [201]);
  return { requests_published: published, welcome_post: true };
}
