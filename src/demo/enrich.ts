// AUTH-DEMO-POLISH: the demonstration ENRICHMENT layer (fictional NPC population and activity).
//
// It runs AFTER the unchanged presentation dataset (src/presentation/dataset.ts), on the same database, and is
// separate from it: fixture-v11, the presentation builder and every accepted expectation are untouched.
//
// What it does, in this order:
//  1. Provisions the fictional NPC accounts in ONE transaction, with exactly the row shapes the fixture and the
//     audience provisioning use (no schema change; deterministic ids `p-n-<16 hex>`; every verification row marked
//     simulated; no `role_grants` row, so no NPC can moderate). Student NPCs get a listed companion profile, elders a
//     self recipient profile, family members an accountless relative with a simulated manager authorization.
//  2. Drives everything else through the app's own public HTTP API, in-process, one ordinary session per person:
//     posts, comments, replies, likes, follows, message requests, acceptance and messages, open requests, the
//     rewards reconciliation and purchases. Every authorization, consent, screening, coherence, rate and rewards
//     rule applies exactly as for any user. The demo clock moves forward only, through the ordinary OPS clock.
//  3. Checks every outcome (a held post, a refused like or an unpublished request stops the build).
//
// NPCs are seeded fictional accounts. Nothing here runs after the build: no NPC ever replies to anyone.
import { createHash, randomUUID } from 'node:crypto';
import { createApp } from '../server/app.ts';
import type { Config } from '../server/config.ts';
import { parseProfileRow } from '../domain/companions.ts';
import { AREA_LABELS } from '../domain/audience-names.ts';
import type { Store } from '../store/db.ts';
import { CONVERSATIONS, FOLLOWS, NPCS, POSTS, PRINCIPALS, REQUESTS, ROLE_LABEL, type Npc } from './content.ts';

type Json = Record<string, unknown>;
const DAY_MS = 86_400_000;
const BJ_MS = 8 * 3_600_000;
export const ENRICH_EVIDENCE = 'demo-enrichment-simulated';
/** The internal alias the M04 table requires; never shown (every public surface shows the display name). */
export const NPC_ALIAS = '社区陪伴者';

export class EnrichError extends Error {}

const h16 = (s: string) => createHash('sha256').update(`qzz-demo-enrichment:${s}`).digest('hex').slice(0, 16);
export const npcId = (key: string) => `p-n-${h16(`persona:${key}`)}`;
const ids = (n: Npc) => ({
  persona: npcId(n.key),
  handle: `mb-${h16(`handle:${n.key}`)}`,
  profile: `cp-${h16(`profile:${n.key}`)}`,
  recipient: `r-n-${h16(`recipient:${n.key}`)}`,
  relative: `p-nr-${h16(`relative:${n.key}`)}`,
  authorization: `ma-n-${h16(`auth:${n.key}`)}`,
});

/** Step 1: the NPC accounts, all or nothing. Refuses to run twice. */
export function provisionNpcs(store: Store, nowIso: string): number {
  return store.transaction(() => {
    const db = store.db;
    const existing = db.prepare("SELECT count(*) AS n FROM personas WHERE id GLOB 'p-n-*'").get() as { n: number };
    if (existing.n > 0) throw new EnrichError('enrichment: NPC accounts already exist (build a fresh dataset first)');
    const taken = new Set((db.prepare('SELECT display_name FROM personas').all() as { display_name: string }[]).map((r) => r.display_name));
    const persona = db.prepare('INSERT INTO personas (id, display_name, age, area_label, role_label, kind, switchable, bio) VALUES (?, ?, ?, ?, ?, ?, 0, ?)');
    const check = db.prepare("INSERT INTO mock_verifications (persona_id, check_type, result, decided_at, evidence_ref_mock) VALUES (?, ?, 'passed', ?, ?)");
    for (const n of NPCS) {
      if (taken.has(n.name)) throw new EnrichError(`enrichment: the name ${n.name} is already in use`);
      taken.add(n.name);
      const id = ids(n);
      persona.run(id.persona, n.name, n.age, AREA_LABELS[n.area], ROLE_LABEL[n.kind], 'account', n.bio);
      db.prepare("INSERT INTO account_status (persona_id, status, reason_code, since) VALUES (?, 'active', NULL, ?)").run(id.persona, nowIso);
      const checks = n.kind === 'student' ? ['phone', 'identity', 'student', 'orientation'] : ['phone', 'identity'];
      for (const t of checks) check.run(id.persona, t, nowIso, ENRICH_EVIDENCE);
      db.prepare('INSERT INTO member_handles (account_id, handle) VALUES (?, ?)').run(id.persona, id.handle);
      if (n.kind === 'student' && n.profile) {
        const p = n.profile;
        db.prepare(
          `INSERT INTO companion_profiles (id, persona_id, public_alias, headline, activities, rate_fen, rate_unit, availability, service_areas, listing_status, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, 'per_hour', ?, ?, 'listed', ?)`,
        ).run(id.profile, id.persona, NPC_ALIAS, p.headline, JSON.stringify(p.activities), p.rateYuan * 100, JSON.stringify(p.availability), JSON.stringify(p.areas), nowIso);
        const row = db.prepare('SELECT * FROM companion_profiles WHERE id = ?').get(id.profile) as Parameters<typeof parseProfileRow>[0];
        if (!parseProfileRow({ ...row }, n.name).ok) throw new EnrichError(`enrichment: the companion profile of ${n.name} failed validation`);
      }
      if (n.kind === 'elder') {
        db.prepare('INSERT INTO recipient_profiles (id, persona_id, self_account_id, approx_area) VALUES (?, ?, ?, ?)').run(id.recipient, id.persona, id.persona, AREA_LABELS[n.area]);
      }
      if (n.kind === 'family' && n.recipient) {
        persona.run(id.relative, n.recipient.name, n.recipient.age, AREA_LABELS[n.area], '受助老人 · 无账号', 'recipient_profile', `由${n.name}协助安排陪伴，本人不使用本应用。`);
        db.prepare('INSERT INTO recipient_profiles (id, persona_id, self_account_id, approx_area) VALUES (?, ?, NULL, ?)').run(id.recipient, id.relative, AREA_LABELS[n.area]);
        db.prepare(
          "INSERT INTO manager_authorizations (id, recipient_id, manager_account_id, status, origin, created_at, effective_at, revoked_at) VALUES (?, ?, ?, 'active', 'demo_simulation', ?, ?, NULL)",
        ).run(id.authorization, id.recipient, id.persona, nowIso, nowIso);
      }
    }
    store.appendAudit({ actor: 'demo-enrichment', operation: 'npc_provisioned', detail: String(NPCS.length) });
    return NPCS.length;
  });
}

/** A small deterministic PRNG (mulberry32), so every build has the same likes. */
function prng(seed: number) {
  let a = seed >>> 0;
  return (n: number) => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * n);
  };
}

export const bjDatePlus = (iso: string, n: number) => new Date(Date.parse(iso) + BJ_MS + n * DAY_MS).toISOString().slice(0, 10);

export type EnrichmentSummary = {
  npc_accounts: number;
  posts: number;
  comments: number;
  likes: number;
  follows: number;
  conversations: number;
  messages: number;
  pending_requests: number;
  open_requests: number;
  wardrobe: string[];
  demo_time: string;
};

/**
 * Steps 2–3. `wall` is the app's wall clock (tests pass a fixed one); `passcode` the build's one-time operator
 * passcode (the configuration must have demoMode on: the build config, never the served audience config).
 */
export async function enrichDemo(store: Store, config: Config, opts: { passcode: string; wall?: () => number }): Promise<EnrichmentSummary> {
  if (!config.demoMode) throw new EnrichError('enrichment: needs the offline build configuration (operator routes)');
  const origin = `http://localhost:${config.port}`;
  const personaOf = (who: string): string => (Object.hasOwn(PRINCIPALS, who) ? PRINCIPALS[who as keyof typeof PRINCIPALS] : npcFor(who));
  const npcByKey = new Map(NPCS.map((n) => [n.key, n]));
  const npcFor = (key: string) => {
    if (!npcByKey.has(key)) throw new EnrichError(`enrichment: unknown actor ${key}`);
    return npcId(key);
  };

  // A fresh app instance per segment: the per-account rate limiters live in memory per instance (they are a
  // safeguard for live users; the offline build spreads its actions over simulated hours instead).
  let app!: ReturnType<typeof createApp>;
  const sids = new Map<string, string>();
  const freshApp = () => {
    app = createApp({ config, store, ...(opts.wall ? { now: opts.wall } : {}) });
    sids.clear();
  };
  const call = async (sid: string, method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
    const h: Record<string, string> = { cookie: `gx_sid=${sid}`, ...headers };
    if (method !== 'GET') {
      h['content-type'] = 'application/json';
      h.origin = origin;
    }
    const res = await app.app.request(origin + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await res.text();
    return { status: res.status, headers: res.headers, body: (text ? JSON.parse(text) : {}) as Json };
  };
  const sidFor = (who: string) => {
    let sid = sids.get(who);
    if (!sid) {
      sid = app.sessions.create({ actingPersonaId: personaOf(who) });
      sids.set(who, sid);
    }
    return sid;
  };
  /** A bound write as `who` (generation and viewer, like the client). Retries once on a fresh app after a 429. */
  const act = async (who: string, method: string, path: string, body: Json = {}, step = path): Promise<Json> => {
    for (let attempt = 0; attempt < 2; attempt++) {
      const sid = sidFor(who);
      const generation = (await call(sid, 'GET', '/api/session')).headers.get('x-session-generation') ?? '';
      const viewer = String((await call(sid, 'GET', '/api/messages/summary')).body.viewer);
      const r = await call(sid, method, path, { ...body, expected_viewer: viewer }, { 'x-expected-generation': generation });
      if (r.status === 429 && attempt === 0) {
        freshApp();
        await opLogin();
        continue;
      }
      if (r.status !== 200 && r.status !== 201) throw new EnrichError(`${step} (${who}): HTTP ${r.status} ${JSON.stringify(r.body).slice(0, 300)}`);
      return r.body;
    }
    throw new EnrichError(`${step}: rate limited twice`);
  };
  let opSid = '';
  const opLogin = async () => {
    opSid = app.sessions.create({});
    const r = await call(opSid, 'POST', '/api/ops/login', { passcode: opts.passcode });
    if (r.status !== 200) throw new EnrichError(`operator login: HTTP ${r.status}`);
    // The login replaces the session (fixation protection): continue with the new operator session.
    const fresh = r.headers.getSetCookie().map((s) => s.match(/^gx_sid=([^;]+)/)?.[1]).find(Boolean);
    if (!fresh) throw new EnrichError('operator login: no session cookie');
    opSid = fresh;
  };
  const demoNow = async () => {
    const r = await call(opSid, 'GET', '/api/ops/clock');
    if (r.status !== 200 || typeof r.body.demo_time !== 'string') throw new EnrichError(`clock: HTTP ${r.status}`);
    return r.body.demo_time;
  };
  const advanceQuarter = async () => {
    const r = await call(opSid, 'POST', '/api/ops/clock', { advance: '15m' });
    if (r.status !== 200) throw new EnrichError(`clock +15m: HTTP ${r.status} ${JSON.stringify(r.body)}`);
  };

  freshApp();
  await opLogin();
  const n = provisionNpcs(store, await demoNow());
  const handleOf = (who: string) => {
    const row = store.db.prepare('SELECT handle FROM member_handles WHERE account_id = ?').get(personaOf(who)) as { handle: string } | undefined;
    if (!row) throw new EnrichError(`enrichment: no member handle for ${who}`);
    return row.handle;
  };

  // ---- The timeline: posts, comments, likes and conversations over simulated quarter-hours ----
  // `t` in the content is in hours; the timeline runs in 15-minute slots (the OPS clock's smallest step).
  const Q = 4;
  const LAST = 41 * Q;
  type Ev = { t: number; order: number; run: () => Promise<void> };
  const events: Ev[] = [];
  const add = (slot: number, run: () => Promise<void>) => events.push({ t: Math.min(LAST, slot), order: events.length, run });
  const postIds: string[] = [];
  let comments = 0;
  let likes = 0;
  let messages = 0;
  let conversations = 0;
  let pending = 0;
  const rand = prng(20261217);
  const everyone = [...Object.keys(PRINCIPALS), ...NPCS.map((x) => x.key)];

  POSTS.forEach((p, i) => {
    add(p.t * Q, async () => {
      const r = await act(p.by, 'POST', '/api/community/posts', { client_id: randomUUID(), body: p.body, media: p.media ? [p.media] : [] }, `post ${i}`);
      const post = r.post as Json;
      if (post.own_status !== 'visible') throw new EnrichError(`post ${i}: not published (${String(post.own_status)})`);
      if (p.media && !(post.media as { shown: boolean }[]).every((m) => m.shown)) throw new EnrichError(`post ${i}: media not shown`);
      postIds[i] = String(post.id);
    });
    const made: string[] = [];
    (p.comments ?? []).forEach((c, j) => {
      add(p.t * Q + (c.lag === undefined ? 2 + 3 * j : c.lag * Q), async () => {
        const parent = c.reply === undefined ? null : made[c.reply];
        if (c.reply !== undefined && !parent) throw new EnrichError(`post ${i} comment ${j}: reply target missing`);
        const r = await act(c.by, 'POST', `/api/community/posts/${postIds[i]}/comments`, { client_id: randomUUID(), body: c.body, ...(parent ? { parent_id: parent } : {}) }, `post ${i} comment ${j}`);
        made[j] = String((r.comment as Json).id);
        comments++;
      });
    });
    // Uneven, deterministic engagement: popular posts collect more likes from distinct people.
    const wanted = p.pop === 3 ? 9 + rand(6) : p.pop === 2 ? 4 + rand(4) : 1 + rand(3);
    const pool = everyone.filter((x) => x !== p.by);
    for (let k = 0; k < wanted && pool.length > 0; k++) {
      const who = pool.splice(rand(pool.length), 1)[0]!;
      add(p.t * Q + 1 + rand(12), async () => {
        await act(who, 'POST', `/api/community/posts/${postIds[i]}/like`, {}, `post ${i} like`);
        likes++;
      });
    }
  });

  // A conversation unfolds one line per quarter-hour: the request, then the acceptance with the first reply, …
  for (const cv of CONVERSATIONS) {
    const [first, ...rest] = cv.lines;
    if (!first || first[0] !== cv.from) throw new EnrichError('conversation: the first line must be the requester');
    let thread = '';
    add(cv.t * Q, async () => {
      const r = await act(cv.from, 'POST', '/api/messages/requests', { to: handleOf(cv.to), body: first[1], client_msg_id: randomUUID() }, `request ${cv.from}→${cv.to}`);
      thread = String(r.thread_id);
      messages++;
      conversations++;
      if (cv.pending) pending++;
    });
    if (cv.pending) continue;
    rest.forEach(([who, body], k) =>
      add(cv.t * Q + 1 + k, async () => {
        if (k === 0) await act(cv.to, 'POST', `/api/messages/threads/${thread}/accept`, { expected_version: 1 }, `accept ${cv.to}`);
        await act(who, 'POST', `/api/messages/threads/${thread}/messages`, { client_msg_id: randomUUID(), body }, `message ${who}`);
        messages++;
      }),
    );
  }

  let follows = 0;
  FOLLOWS.forEach(([a, b], i) =>
    add((i % 20) * Q, async () => {
      await act(a, 'POST', `/api/community/members/${handleOf(b)}/follow`, {}, `follow ${a}→${b}`);
      follows++;
    }),
  );

  events.sort((x, y) => x.t - y.t || x.order - y.order);
  let slot = 0;
  for (const ev of events) {
    while (slot < ev.t) {
      await advanceQuarter();
      slot++;
      freshApp(); // a new simulated quarter-hour: the in-memory limiters start over
      await opLogin();
    }
    await ev.run();
  }

  // ---- Rewards: the ordinary reconciliation, then purchases with EARNED points through the ordinary shop ----
  const wardrobe: string[] = [];
  for (const who of Object.keys(PRINCIPALS)) await act(who, 'POST', '/api/rewards/sync', {}, `sync ${who}`);
  // AUTH-DEMO-FINAL-POLISH: 小陈 keeps her earned points (she already owns and wears the flower from the accepted
  // dataset), so the presenter can show a real spendable balance; only 王阿姨 buys here.
  for (const [who, item, slot] of [['wang', 'flower', 'hand']] as const) {
    const me = (await call(sidFor(who), 'GET', '/api/rewards/me')).body;
    const price = { flower: 200 }[item];
    if (typeof me.balance !== 'number' || me.balance < price || (me.owned as string[]).includes(item)) continue; // only with earned points
    await act(who, 'POST', '/api/rewards/shop', { client_id: randomUUID(), item }, `${who} buys ${item}`);
    await act(who, 'POST', '/api/rewards/equip', { slot, item }, `${who} equips ${item}`);
    wardrobe.push(`${who}:${item}`);
  }

  // ---- Open requests, dated after the demo time the enrichment ends at ----
  const end = await demoNow();
  let open = 0;
  for (const [i, r] of REQUESTS.entries()) {
    const npc = npcByKey.get(r.by);
    if (!npc) throw new EnrichError(`request ${i}: unknown requester ${r.by}`);
    const date = bjDatePlus(end, r.day);
    const schedule = r.window
      ? { schedule_kind: 'flexible', window_from: date, window_to: bjDatePlus(end, r.day + r.window.span), window_band: r.window.band }
      : { schedule_kind: 'fixed', fixed_start: `${date}T${r.time}` };
    const sid = sidFor(r.by);
    const created = await call(sid, 'POST', '/api/orders', {
      recipientId: ids(npc).recipient,
      category: r.category,
      duration_min: r.minutes,
      price_fen: r.yuan * 100,
      ...schedule,
      place_type: r.place,
      area_code: npc.area,
      description: r.text,
    });
    if (created.status !== 201) throw new EnrichError(`request ${i}: create HTTP ${created.status} ${JSON.stringify(created.body).slice(0, 300)}`);
    const submitted = await call(sid, 'POST', `/api/orders/${String(created.body.id)}/submit`, { expectedRevision: 1 });
    if (submitted.body.status !== 'published') throw new EnrichError(`request ${i}: not published (${JSON.stringify(submitted.body).slice(0, 200)})`);
    open++;
  }

  return { npc_accounts: n, posts: POSTS.length, comments, likes, follows, conversations, messages, pending_requests: pending, open_requests: open, wardrobe, demo_time: end };
}
