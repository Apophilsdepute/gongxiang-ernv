// AUTH-AUDIENCE-MVP: load test for an audience instance (a DISPOSABLE one: it creates visitor accounts).
//
//   node scripts/audience-load.mjs --base http://127.0.0.1:8830 --code <event code> --visitors 60 --minutes 10
//
// Every visitor comes from this one machine, i.e. one shared IP address, as a whole class behind a campus NAT
// would. All visitors join at once, then act concurrently: read the feed and discovery, post, comment, like, send
// message requests to each other, sync rewards; every fourth elder/student pair runs the booking journey (order →
// application → agreement → booking → venue → elder self-consent → mock payment). It reports p50/p95/max latency
// per operation and every 409, 429 and 5xx. A non-zero exit means a 5xx occurred or a join failed.
import { randomUUID } from 'node:crypto';
import { parseArgs } from 'node:util';

const { values: a } = parseArgs({
  options: { base: { type: 'string' }, code: { type: 'string', default: '' }, visitors: { type: 'string', default: '60' }, minutes: { type: 'string', default: '10' } },
});
if (!a.base) throw new Error('--base is required (the audience server, e.g. http://127.0.0.1:8830)');
const BASE = a.base.replace(/\/$/, '');
const N = Number(a.visitors);
const END = Date.now() + Number(a.minutes) * 60_000;

const stats = new Map(); // op -> { ms: number[], codes: Map<status, n> }
function record(op, ms, status) {
  let s = stats.get(op);
  if (!s) stats.set(op, (s = { ms: [], codes: new Map() }));
  s.ms.push(ms);
  s.codes.set(status, (s.codes.get(status) ?? 0) + 1);
}

function visitor() {
  let sid;
  const raw = async (op, method, path, body, headers = {}) => {
    const h = { ...headers };
    if (method !== 'GET') {
      h['content-type'] = 'application/json';
      h.origin = BASE;
    }
    if (sid) h.cookie = `gx_sid=${sid}`;
    const t = performance.now();
    let res;
    try {
      res = await fetch(BASE + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
    } catch {
      record(op, performance.now() - t, 'network_error');
      return { status: 0, body: {}, headers: new Headers() };
    }
    const text = await res.text();
    record(op, performance.now() - t, res.status);
    for (const c of res.headers.getSetCookie()) {
      const m = c.match(/^gx_sid=([^;]*)/);
      if (m) sid = m[1];
    }
    let parsed = {};
    try {
      parsed = text ? JSON.parse(text) : {};
    } catch {}
    return { status: res.status, body: parsed, headers: res.headers };
  };
  const v = {
    get: (op, p) => raw(op, 'GET', p),
    post: (op, p, b = {}) => raw(op, 'POST', p, b),
    async bound(op, p, b = {}) {
      const g = (await raw('session', 'GET', '/api/session')).headers.get('x-session-generation') ?? '';
      return raw(op, 'POST', p, { ...b, expected_viewer: v.handle }, { 'x-expected-generation': g });
    },
    id: '',
    handle: '',
    role: '',
  };
  return v;
}

const pick = (xs) => xs[Math.floor(Math.random() * xs.length)];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- 1. Everyone joins at once ------------------------------------------------------------------------------------
const roles = ['student', 'elder', 'family'];
const vs = Array.from({ length: N }, (_, i) => Object.assign(visitor(), { role: roles[i % 3] }));
const t0 = performance.now();
const joined = await Promise.all(
  vs.map(async (v) => {
    const c = await v.get('candidate', `/api/audience/candidate?role=${v.role}`);
    if (c.status !== 200) return false;
    const j = await v.post('join', '/api/audience/join', { candidate: c.body.candidate, eventCode: a.code });
    if (j.status !== 201) return false;
    v.id = j.body.personaId;
    v.handle = (await v.get('summary', '/api/messages/summary')).body.viewer;
    return true;
  }),
);
const joinSeconds = (performance.now() - t0) / 1000;
const joinedCount = joined.filter(Boolean).length;
console.log(`joined ${joinedCount}/${N} in ${joinSeconds.toFixed(1)} s (all from one IP address)`);

// ---- 2. Booking journeys (elder ↔ student pairs) ------------------------------------------------------------------
async function bookingJourney(elder, student, k) {
  const rec = (await elder.get('recipients', '/api/me/recipients')).body;
  const recipientId = Array.isArray(rec) ? rec.find((r) => r.can_act)?.id : undefined;
  if (!recipientId) return 'no_recipient';
  const day = new Date(Date.now() + (60 + k) * 86_400_000).toISOString().slice(0, 10);
  const o = await elder.post('order_create', '/api/orders', {
    recipientId, category: 'chat', duration_min: 60, price_fen: 6000, schedule_kind: 'fixed', fixed_start: `${day}T10:00`, place_type: 'public', area_code: 'bj-haidian',
  });
  if (o.status !== 201) return `order ${o.status}`;
  const s = await elder.post('order_submit', `/api/orders/${o.body.id}/submit`, { expectedRevision: 1 });
  if (s.body.status !== 'published') return 'not_published';
  const items = (await student.get('discover', '/api/discover/orders')).body.items ?? [];
  const ref = items.find((i) => i.fixed_start === `${day}T10:00`)?.ref;
  if (!ref) return 'not_discovered';
  const p = await student.post('apply', `/api/discover/orders/${ref}/proposals`, { startLocal: `${day}T10:00`, durationMin: 60, priceFen: 6000 });
  if (p.status !== 201) return `apply ${p.status}`;
  const pid = p.body.proposal_id;
  if ((await elder.post('accept', `/api/proposals/${pid}/accept`, { expectedRevision: 1 })).body.status !== 'agreed') return 'not_agreed';
  const opts = (await elder.get('booking_options', `/api/proposals/${pid}/booking-options`)).body;
  const b = await elder.post('booking', `/api/proposals/${pid}/booking`, { expectedRevision: 1, meetingPlaceId: opts.venues?.[0]?.meeting_place_id });
  if (b.status !== 201) return `booking ${b.status}`;
  const bid = b.body.booking_id;
  if ((await student.post('venue', `/api/bookings/${bid}/venue`, { expectedVersion: 1, decision: 'accept' })).status !== 200) return 'venue';
  if ((await elder.post('consent', `/api/bookings/${bid}/consent`, { expectedVersion: 2, decision: 'grant' })).status !== 200) return 'consent';
  const pay = await elder.post('pay', `/api/bookings/${bid}/pay`, { expectedVersion: 3, idempotencyKey: randomUUID() });
  return pay.status === 200 ? 'confirmed' : `pay ${pay.status}`;
}
const elders = vs.filter((v) => v.id && v.role === 'elder');
const students = vs.filter((v) => v.id && v.role === 'student');
const pairs = elders.filter((_, i) => i % 4 === 0).map((e, i) => [e, students[i % students.length], i]);
const journeys = Promise.all(pairs.map(([e, s, k]) => bookingJourney(e, s, k)));

// ---- 3. Everyone acts until the end -------------------------------------------------------------------------------
async function act(v) {
  const posts = [];
  while (Date.now() < END) {
    const r = Math.random();
    if (r < 0.3) {
      const f = await v.get('feed', '/api/community/feed');
      for (const p of f.body.items ?? []) if (p.id) posts.push(p.id);
    } else if (r < 0.4) {
      const p = await v.bound('post', '/api/community/posts', { client_id: randomUUID(), body: `体验观众的随手一帖 ${Math.floor(Math.random() * 1e6)}`, media: [] });
      if (p.body.post?.id) posts.push(p.body.post.id);
    } else if (r < 0.55 && posts.length) {
      await v.bound('like', `/api/community/posts/${pick(posts)}/like`);
    } else if (r < 0.65 && posts.length) {
      await v.bound('comment', `/api/community/posts/${pick(posts)}/comments`, { client_id: randomUUID(), body: '说得好！' });
    } else if (r < 0.72) {
      const other = pick(vs.filter((o) => o !== v && o.handle));
      if (other) await v.bound('message_request', '/api/messages/requests', { to: other.handle, body: '你好，交个朋友！', client_msg_id: randomUUID() });
    } else if (r < 0.82) {
      await v.get(v.role === 'student' ? 'discover' : 'companions', v.role === 'student' ? '/api/discover/orders' : '/api/companions');
    } else if (r < 0.9) {
      await v.get('inbox', '/api/messages/inbox');
    } else {
      await v.bound('rewards_sync', '/api/rewards/sync');
      await v.get('rewards', '/api/rewards/me');
    }
    await sleep(500 + Math.random() * 2500); // a person reading and tapping
  }
}
await Promise.all(vs.filter((v) => v.id).map(act));
const journeyResults = await journeys;

// ---- Report -------------------------------------------------------------------------------------------------------
const pct = (xs, p) => {
  const s = [...xs].sort((x, y) => x - y);
  return s.length ? s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))] : 0;
};
let total = 0;
let fivexx = 0;
const rows = [];
for (const [op, s] of [...stats].sort()) {
  total += s.ms.length;
  const codes = Object.fromEntries(s.codes);
  for (const [c, n] of s.codes) if (typeof c === 'number' && c >= 500) fivexx += n;
  if (s.codes.has('network_error')) fivexx += s.codes.get('network_error');
  rows.push({ op, n: s.ms.length, p50: Math.round(pct(s.ms, 50)), p95: Math.round(pct(s.ms, 95)), max: Math.round(Math.max(...s.ms)), codes: JSON.stringify(codes) });
}
console.table(rows);
const summary = {
  visitors: N,
  joined: joinedCount,
  join_seconds: Number(joinSeconds.toFixed(1)),
  minutes: Number(a.minutes),
  requests: total,
  status_409: rows.reduce((n, r) => n + (JSON.parse(r.codes)['409'] ?? 0), 0),
  status_429: rows.reduce((n, r) => n + (JSON.parse(r.codes)['429'] ?? 0), 0),
  status_5xx_or_network: fivexx,
  booking_journeys: journeyResults,
};
console.log(JSON.stringify(summary, null, 2));
process.exit(fivexx > 0 || joinedCount < N ? 1 : 0);
