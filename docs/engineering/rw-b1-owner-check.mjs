// RW-B1 owner verification helper (AUTH-RW-B1-FINAL-VERIFICATION; RW_B1_WINDOWS_RUNBOOK.md).
//
// A diagnostic script for the owner's NEW, isolated sandbox only. It is not part of the application and is
// never imported by it. It uses only built-in Node.js modules:
//   - while the server runs: the app's own authorized HTTP API on 127.0.0.1 (operator login, persona switch,
//     the generation header and expected_viewer, exactly as the browser and the accepted tests do);
//   - while the server is STOPPED: a READ-ONLY open of <sandbox>\data\demo.sqlite (and of the upgrade backup).
// It refuses any address other than 127.0.0.1 and any database outside <sandbox>\data. Everything is fictional.
//
// Usage:  node rw-check.mjs <step> --dir C:\gx-rwb1-sandbox
// Steps, in runbook order:
//   v10-seed       server RUNNING on the fixture-v10 baseline: create the pre-migration data
//   snapshot       server STOPPED: record the fixture-v10 database (counts, per-table digests, max rowids)
//   after-upgrade  server STOPPED after the first start of the RW-B1 code: upgrade, backup, preservation, watermark
//   no-retro       server RUNNING: nothing before the activation is rewarded; generation and viewer guards
//   earn           server RUNNING: C5 (both participants), the earning schedule and caps over four Beijing weeks
//   spend          server RUNNING: read state, spending, idempotency, account isolation, coupon validity, badge
//   restart-check  server RUNNING after a stop and start: everything unchanged, nothing granted twice
//   expiry         server RUNNING: the coupon's individual 90-day validity at the boundary
//   reset-check    server RUNNING: reset to fixture-v11 clears rewards; a new post earns
//   db-reset       server STOPPED: the reset watermark (9/5/0) and the remaining rewards rows
// Each check prints PASS or FAIL with what was observed; the step ends with a RESULT line and exit code 0/1.
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const STEP = process.argv[2];
const dirArg = process.argv.indexOf('--dir');
const DIR = dirArg > 0 ? process.argv[dirArg + 1] : undefined;
if (!STEP || !DIR || !isAbsolute(DIR)) {
  console.error('Usage: node rw-check.mjs <step> --dir <absolute sandbox folder>');
  process.exit(2);
}
const HERE = dirname(fileURLToPath(import.meta.url));
const STATE_FILE = join(HERE, 'rw-check-state.json');
const DATA = join(resolve(DIR), 'data');
const DB_FILE = join(DATA, 'demo.sqlite');

// ---- configuration from the sandbox's own .env.local --------------------------------------------------------
function envLocal() {
  const f = join(DIR, '.env.local');
  if (!existsSync(f)) throw new Error(`${f} not found`);
  const out = {};
  for (const line of readFileSync(f, 'utf8').split(/\r?\n/)) {
    const m = /^([A-Z_]+)=(.*)$/.exec(line.trim());
    if (m) out[m[1]] = m[2];
  }
  return out;
}
const ENV = envLocal();
const PORT = Number(ENV.PORT ?? '8787');
const PASSCODE = ENV.OPERATOR_PASSCODE ?? '';
const BASE = `http://127.0.0.1:${PORT}`;

// ---- reporting ------------------------------------------------------------------------------------------------
let pass = 0;
let fail = 0;
function check(label, ok, seen) {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${seen === undefined ? '' : `  — observed: ${typeof seen === 'string' ? seen : JSON.stringify(seen)}`}`);
  return ok;
}
const info = (s) => console.log(`      ${s}`);
function finish() {
  console.log(`\nRESULT ${STEP}: ${pass} PASS, ${fail} FAIL`);
  process.exit(fail === 0 ? 0 : 1);
}
const loadState = () => (existsSync(STATE_FILE) ? JSON.parse(readFileSync(STATE_FILE, 'utf8')) : {});
const saveState = (patch) => writeFileSync(STATE_FILE, JSON.stringify({ ...loadState(), ...patch }, null, 2));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- HTTP: one cookie-keeping client per acting person (like one browser) ----------------------------------------
class Client {
  sid = null;
  async req(method, path, body, headers = {}) {
    const h = { origin: BASE, ...headers };
    if (body !== undefined) h['content-type'] = 'application/json';
    if (this.sid) h.cookie = `gx_sid=${this.sid}`;
    const res = await fetch(BASE + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body), redirect: 'manual' });
    for (const c of res.headers.getSetCookie()) {
      const m = /^gx_sid=([^;]*)/.exec(c);
      if (m) this.sid = m[1];
    }
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      json = { raw: text.slice(0, 200) };
    }
    return { status: res.status, body: json, headers: res.headers };
  }
  get(path) {
    return this.req('GET', path);
  }
  async generation() {
    return (await this.get('/api/session')).headers.get('x-session-generation') ?? '';
  }
}
async function operator() {
  const c = new Client();
  const r = await c.req('POST', '/api/ops/login', { passcode: PASSCODE });
  if (r.status !== 200) throw new Error(`operator login refused (${r.status} ${JSON.stringify(r.body)}). Is the server running on ${BASE}?`);
  return c;
}
async function as(persona) {
  const c = await operator();
  const r = await c.req('POST', '/api/ops/switch', { personaId: persona });
  if (r.status !== 200) throw new Error(`switch to ${persona} refused: ${JSON.stringify(r.body)}`);
  return c;
}
/** A generation-bound member write (X-Expected-Generation + expected_viewer), as the client sends it. */
async function w(c, method, path, body = {}, o = {}) {
  const g = o.generation ?? (await c.generation());
  const viewer = o.viewer ?? (await viewerOf(c));
  return c.req(method, path, { expected_viewer: viewer, ...body }, { 'x-expected-generation': g });
}
async function viewerOf(c) {
  return (await c.get('/api/messages/summary')).body.viewer;
}
async function opsState() {
  return (await (await operator()).get('/api/ops/state')).body;
}
async function ensureServer() {
  try {
    await fetch(BASE + '/api/health');
  } catch {
    throw new Error(`no server answers on ${BASE}. Start it with npm start (in ${DIR}) and run this step again.`);
  }
}

// ---- the accepted booking flows (the same API calls the accepted browser tests use for setup) ---------------------
const ORDER_WANG = '2026-12-19T10:00';
const ORDER_WANG_REF = 'l-3c9e1a7b5d20f846'; // 王阿姨's seeded mahjong order o-wang-1 (opaque discovery reference)
const CHEN_PROFILE = 'cp-7e2b9c4f1a08d653';
const HOME_LI = 'mp-6a1f0c3d9b2e4802';
const HAIDIAN = 'mp-6a1f0c3d9b2e4811';
const ok2 = (r, label) => {
  if (r.status < 200 || r.status > 299) throw new Error(`${label} refused: ${r.status} ${JSON.stringify(r.body)}`);
  return r;
};
async function clockTo(bookingId, to) {
  ok2(await (await operator()).req('POST', '/api/ops/clock', { bookingId, to }), `clock to ${to}`);
}
async function clockAdvanceDays(n) {
  const op = await operator();
  for (let i = 0; i < n; i++) ok2(await op.req('POST', '/api/ops/clock', { advance: '1d' }), 'clock +1d');
  return (await op.get('/api/ops/clock')).body.demo_time;
}
/** Path A (王阿姨's own order; companion 小陈): booked, paid, visited (arrive, consent, check-in, check-out), confirmed. */
async function closedPathA() {
  const chen = await as('p-chen');
  const wang = await as('p-wang');
  const ref = ORDER_WANG_REF;
  const p = ok2(await chen.req('POST', `/api/discover/orders/${ref}/proposals`, { startLocal: ORDER_WANG, durationMin: 120, priceFen: 8000 }), 'Path A proposal');
  const proposalId = p.body.proposal_id;
  ok2(await wang.req('POST', `/api/proposals/${proposalId}/accept`, { expectedRevision: 1 }), 'accept');
  const b = ok2(await wang.req('POST', `/api/proposals/${proposalId}/booking`, { expectedRevision: 1, meetingPlaceId: HAIDIAN }), 'booking');
  const id = b.body.booking_id;
  ok2(await chen.req('POST', `/api/bookings/${id}/venue`, { expectedVersion: 1, decision: 'accept' }), 'venue');
  ok2(await wang.req('POST', `/api/bookings/${id}/consent`, { expectedVersion: 2, decision: 'grant' }), 'consent');
  ok2(await wang.req('POST', `/api/bookings/${id}/pay`, { expectedVersion: 3, idempotencyKey: randomUUID() }), 'pay');
  await clockTo(id, 'A');
  ok2(await chen.req('POST', `/api/bookings/${id}/visit/arrive`, { expectedVersion: 0 }), 'arrive');
  ok2(await wang.req('POST', `/api/bookings/${id}/visit/arrival-decision`, { expectedVersion: 1, decision: 'grant' }), 'arrival consent');
  ok2(await chen.req('POST', `/api/bookings/${id}/visit/check-in`, { expectedVersion: 2 }), 'check-in');
  ok2(await chen.req('POST', `/api/bookings/${id}/visit/check-out`, { expectedVersion: 3 }), 'check-out');
  ok2(await wang.req('POST', `/api/bookings/${id}/visit/confirm`, { expectedVersion: 4 }), 'confirm');
  await clockTo(id, 'E');
  return id;
}
/** Path B (李女士 for accountless 李奶奶; companion 小陈; OPS records 李奶奶's consents): the same visit steps. */
async function closedPathB() {
  const li = await as('p-li-daughter');
  const chen = await as('p-chen');
  const p = ok2(
    await li.req('POST', `/api/companions/${CHEN_PROFILE}/proposals`, { recipientId: 'r-li', category: 'chat', placeType: 'home', areaCode: 'bj-xicheng', startLocal: '2026-12-21T15:00', durationMin: 90, priceFen: 9000 }),
    'Path B proposal',
  );
  const proposalId = p.body.proposal_id;
  ok2(await chen.req('POST', `/api/proposals/${proposalId}/accept`, { expectedRevision: 1 }), 'accept');
  const b = ok2(await li.req('POST', `/api/proposals/${proposalId}/booking`, { expectedRevision: 1, meetingPlaceId: HOME_LI }), 'booking');
  const id = b.body.booking_id;
  ok2(await chen.req('POST', `/api/bookings/${id}/venue`, { expectedVersion: 1, decision: 'accept' }), 'venue');
  const op = await operator();
  ok2(await op.req('POST', '/api/ops/visit-consent/open', {}), 'visit-consent open');
  ok2(await op.req('POST', '/api/ops/visit-consent', { bookingId: id, expectedVersion: 2, decision: 'grant' }), 'visit consent');
  ok2(await li.req('POST', `/api/bookings/${id}/pay`, { expectedVersion: 3, idempotencyKey: randomUUID() }), 'pay');
  await clockTo(id, 'A');
  ok2(await chen.req('POST', `/api/bookings/${id}/visit/arrive`, { expectedVersion: 0 }), 'arrive');
  const op2 = await operator();
  ok2(await op2.req('POST', '/api/ops/arrival-consent/open', {}), 'arrival-consent open');
  ok2(await op2.req('POST', '/api/ops/arrival-consent/decision', { bookingId: id, expectedVersion: 1, decision: 'grant' }), 'arrival consent');
  ok2(await chen.req('POST', `/api/bookings/${id}/visit/check-in`, { expectedVersion: 2 }), 'check-in');
  ok2(await chen.req('POST', `/api/bookings/${id}/visit/check-out`, { expectedVersion: 3 }), 'check-out');
  ok2(await li.req('POST', `/api/bookings/${id}/visit/confirm`, { expectedVersion: 4 }), 'confirm');
  await clockTo(id, 'E');
  return id;
}

// ---- community writes (rate limits count on the REAL clock: a refused attempt is retried with the same key) -------
async function paced(label, fn) {
  for (let attempt = 0; ; attempt++) {
    const r = await fn();
    if (r.status === 429 || r.body?.error === 'rate_limited') {
      if (attempt === 0) info(`${label}: the community rate limit applies (real time); waiting and retrying with the same key…`);
      await sleep(30_000);
      continue;
    }
    return ok2(r, label);
  }
}
async function newPost(c, body) {
  const client_id = randomUUID();
  const r = await paced('post', () => w(c, 'POST', '/api/community/posts', { client_id, body, media: [] }));
  if (r.body.refused) throw new Error(`post refused by screening: ${JSON.stringify(r.body)}`);
  return r.body.post?.id ?? r.body.id;
}
async function newComment(c, postId, body) {
  const client_id = randomUUID();
  const r = await paced('comment', () => w(c, 'POST', `/api/community/posts/${postId}/comments`, { client_id, body }));
  return r.body.comment?.id ?? r.body.id;
}

// ---- rewards API --------------------------------------------------------------------------------------------------
const me = async (c) => (await c.get('/api/rewards/me')).body;
const sync = async (c) => w(c, 'POST', '/api/rewards/sync');
async function reconcileAll() {
  const op = await operator();
  const g = await op.generation();
  return op.req('POST', '/api/ops/rewards/reconcile', { expected_context: 'ops_recipient_simulation' }, { 'x-expected-generation': g });
}
const kinds = (journal) => journal.map((j) => `${j.kind}:${j.points}`).reverse();

// ---- database (READ-ONLY, server stopped) ---------------------------------------------------------------------------
function openRo(file) {
  const abs = resolve(file);
  if (!abs.toLowerCase().startsWith(DATA.toLowerCase())) throw new Error(`refusing to open a database outside ${DATA}`);
  if (!existsSync(abs)) throw new Error(`${abs} not found`);
  return new DatabaseSync(abs, { readOnly: true });
}
function serverStopped() {
  // A running server holds the WAL open; the steps that read the database need the server stopped (Ctrl+C).
  return fetch(BASE + '/api/health').then(
    () => {
      throw new Error(`the server is still running on ${BASE}. Stop it with Ctrl+C, then run this step again.`);
    },
    () => undefined,
  );
}
const tablesOf = (db) => db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map((r) => r.name);
function digest(db, table, where = '') {
  const h = createHash('sha256');
  for (const r of db.prepare(`SELECT * FROM "${table}" ${where} ORDER BY rowid`).all()) h.update(JSON.stringify(r) + '\n');
  return h.digest('hex');
}
const count = (db, table) => db.prepare(`SELECT count(*) AS n FROM "${table}"`).get().n;
const maxRowid = (db, table) => db.prepare(`SELECT coalesce(max(rowid), 0) AS m FROM "${table}"`).get().m;
const meta = (db, key) => db.prepare('SELECT value FROM meta WHERE key = ?').get(key)?.value ?? null;
const RW_TABLES = ['rw_policy', 'rw_journal', 'rw_coupons', 'rw_entitlements', 'rw_equipped', 'rw_settings', 'rw_reads', 'rw_referral_codes'];

// =====================================================================================================================
const steps = {
  async 'v10-seed'() {
    await ensureServer();
    const st = await opsState();
    check('the baseline server runs fixture-v10', st.fixtureVersion === 'fixture-v10', st.fixtureVersion);
    const chen0 = await as('p-chen');
    const rw = await chen0.get('/api/rewards/me');
    check('the baseline has no rewards API (404)', rw.status === 404, rw.status);
    // Pre-migration community activity by 小陈 that would earn points if it were after the activation.
    const chen = await as('p-chen');
    const p1 = await newPost(chen, '迁移前：今天陪王阿姨在公园散步，聊了很多往事（虚构）');
    const p2 = await newPost(chen, '迁移前：周末社区活动中心有书法课，欢迎大家来（虚构）');
    const feed = (await chen.get('/api/community/feed')).body.items ?? [];
    const me0 = await viewerOf(chen);
    const others = feed.filter((p) => p.author?.handle !== me0).slice(0, 3);
    for (const [i, p] of others.entries()) await newComment(chen, p.id, `迁移前的留言第${i + 1}条，写得真好（虚构）`);
    check('小陈 published 2 posts and 3 comments on other members’ posts', Boolean(p1 && p2) && others.length === 3, { posts: [p1, p2], comments: others.length });
    const wang = await as('p-wang');
    const p3 = await newPost(wang, '迁移前：楼下新开了一家早点铺，豆浆很香（虚构）');
    check('王阿姨 published 1 post', Boolean(p3), p3);
    // A complete, paid, checked-in and confirmed visit (Path A): a final payout settlement before the activation.
    const bookingA = await closedPathA();
    check('Path A visit completed and confirmed (payout settlement before the activation)', Boolean(bookingA), bookingA);
    saveState({ pre: { chenPosts: [p1, p2], wangPost: p3, bookingA } });
    info('Now stop the server (Ctrl+C) and run: node rw-check.mjs snapshot --dir ' + DIR);
    finish();
  },

  async snapshot() {
    await serverStopped();
    const db = openRo(DB_FILE);
    const fv = meta(db, 'fixture_version');
    check('the database is fixture-v10', fv === 'fixture-v10', fv);
    const tables = tablesOf(db);
    const rw = tables.filter((t) => /^rwg?_/.test(t));
    check('no rewards table exists before the upgrade', rw.length === 0, rw);
    const digests = Object.fromEntries(tables.map((t) => [t, digest(db, t)]));
    const counts = Object.fromEntries(tables.map((t) => [t, count(db, t)]));
    const marks = { post: maxRowid(db, 'community_posts'), comment: maxRowid(db, 'post_comments'), settlement: maxRowid(db, 'visit_settlements') };
    const auditMax = maxRowid(db, 'audit_events');
    const settled = db.prepare("SELECT count(*) AS n FROM visit_settlements s JOIN visits v ON v.booking_id = s.booking_id WHERE s.outcome = 'payout' AND v.checked_in_at IS NOT NULL").get().n;
    check('at least one checked-in payout settlement exists before the upgrade', settled >= 1, settled);
    check('the pre-migration posts and comments exist', counts.community_posts >= 11 && counts.post_comments >= 8, { posts: counts.community_posts, comments: counts.post_comments });
    db.close();
    saveState({ before: { tables, digests, counts, marks, auditMax } });
    info(`Recorded ${tables.length} tables. Max rowids: posts ${marks.post}, comments ${marks.comment}, settlements ${marks.settlement}.`);
    finish();
  },

  async 'after-upgrade'() {
    await serverStopped();
    const { before } = loadState();
    if (!before) throw new Error('run the snapshot step first');
    const db = openRo(DB_FILE);
    const fv = meta(db, 'fixture_version');
    check('the database is now fixture-v11', fv === 'fixture-v11', fv);
    const tables = tablesOf(db);
    const added = tables.filter((t) => !before.tables.includes(t));
    check('exactly the 8 rewards tables were added', JSON.stringify(added.sort()) === JSON.stringify([...RW_TABLES].sort()), added);
    check('no table was removed', before.tables.every((t) => tables.includes(t)));
    const changed = before.tables.filter((t) => t !== 'meta' && t !== 'audit_events' && digest(db, t) !== before.digests[t]);
    check('every pre-existing table (except meta and audit_events) is byte-for-byte unchanged', changed.length === 0, changed);
    const auditOld = digest(db, 'audit_events', `WHERE rowid <= ${Number(before.auditMax)}`);
    check('every pre-existing audit event is unchanged', auditOld === before.digests.audit_events);
    const up = db.prepare(`SELECT operation, detail FROM audit_events WHERE rowid > ${Number(before.auditMax)} AND operation = 'fixture_upgrade'`).all();
    check('one fixture_upgrade audit event was appended', up.length === 1, up.length);
    const policy = db.prepare('SELECT * FROM rw_policy').all();
    check('one activation policy row', policy.length === 1, policy.length);
    const p = policy[0] ?? {};
    const marks = { post: p.post_rowid_mark, comment: p.comment_rowid_mark, settlement: p.settlement_rowid_mark };
    check('the watermark equals the live maximum rowids at the upgrade', JSON.stringify(marks) === JSON.stringify(before.marks), { watermark: marks, before: before.marks });
    const detail = up[0] ? JSON.parse(up[0].detail) : {};
    check('effective_at is recorded (informational only) and matches the audit detail', typeof p.effective_at === 'string' && detail.rewards_effective_at === p.effective_at, { effective_at: p.effective_at, audit: detail.rewards_effective_at });
    const rwRows = Object.fromEntries(RW_TABLES.filter((t) => t !== 'rw_policy').map((t) => [t, count(db, t)]));
    check('no reward of any kind exists after the upgrade', Object.values(rwRows).every((n) => n === 0), rwRows);
    // The verified VACUUM INTO backup taken before the upgrade.
    const rel = meta(db, 'upgrade_v11_backup_file');
    const sha = meta(db, 'upgrade_v11_backup_sha256');
    db.close();
    check('the upgrade recorded its backup file', typeof rel === 'string' && /^backups\/demo-fixture-v10-/.test(rel), rel);
    const backupFile = join(DATA, ...String(rel).split('/'));
    const bytes = existsSync(backupFile) ? readFileSync(backupFile) : null;
    const actual = bytes ? createHash('sha256').update(bytes).digest('hex') : null;
    check('the backup file exists and its SHA-256 matches the recorded value', bytes !== null && actual === sha, { recorded: sha, actual });
    const v10backups = readdirSync(join(DATA, 'backups')).filter((f) => f.startsWith('demo-fixture-v10-'));
    check('exactly one fixture-v10 backup was made', v10backups.length === 1, v10backups);
    if (bytes) {
      const b = openRo(backupFile);
      check('the backup is a fixture-v10 database', meta(b, 'fixture_version') === 'fixture-v10', meta(b, 'fixture_version'));
      const diff = before.tables.filter((t) => digest(b, t) !== before.digests[t]);
      check('the backup holds exactly the pre-upgrade content (every table digest equal)', diff.length === 0, diff);
      b.close();
    }
    saveState({ upgrade: { marks, effective_at: p.effective_at, backup: rel } });
    finish();
  },

  async 'no-retro'() {
    await ensureServer();
    const st = await opsState();
    check('the server runs fixture-v11', st.fixtureVersion === 'fixture-v11', st.fixtureVersion);
    const all = await reconcileAll();
    check('OPS reconcile-all (operator generation) grants nothing for the pre-activation data', all.status === 200 && all.body.granted === 0, all.body);
    const chen = await as('p-chen');
    const s1 = await sync(chen);
    check('小陈 sync: granted 0, balance 0, growth 0 (pre-migration posts, comments and visit not rewarded)', s1.status === 200 && s1.body.granted === 0 && s1.body.balance === 0 && s1.body.growth === 0, { status: s1.status, granted: s1.body.granted, balance: s1.body.balance, growth: s1.body.growth });
    check('小陈 received an opaque 10-character referral code', /^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{10}$/.test(s1.body.code ?? ''), s1.body.code);
    const wang = await as('p-wang');
    const s2 = await sync(wang);
    check('王阿姨 sync: granted 0, balance 0', s2.status === 200 && s2.body.granted === 0 && s2.body.balance === 0, { granted: s2.body.granted, balance: s2.body.balance });
    check('the two codes differ', s2.body.code !== s1.body.code, [s1.body.code, s2.body.code]);
    const again = await sync(chen);
    check('a second sync is a no-op with the same code', again.body.granted === 0 && again.body.code === s1.body.code, { granted: again.body.granted, code: again.body.code });
    // Guards: a missing, stale or foreign context writes nothing.
    const noGen = await chen.req('POST', '/api/rewards/sync', { expected_viewer: s1.body.viewer });
    check('a write without the generation header is refused (400)', noGen.status === 400, noGen.body);
    const g = await chen.generation();
    await chen.req('POST', '/api/ops/switch', { personaId: 'p-chen' }); // re-selecting advances the generation
    const stale = await w(chen, 'POST', '/api/rewards/sync', {}, { generation: g });
    check('a write with a stale generation is refused (409)', stale.status === 409, stale.body);
    const foreign = await w(chen, 'POST', '/api/rewards/sync', {}, { viewer: s2.body.viewer });
    check('a write naming another person as expected_viewer is refused (409 viewer_changed)', foreign.status === 409 && foreign.body.error === 'viewer_changed', foreign.body);
    const after = await me(chen);
    check('…and nothing was written by the refused requests', after.balance === 0 && after.journal.length === 0, { balance: after.balance, journal: after.journal.length });
    saveState({ codes: { chen: s1.body.code, wang: s2.body.code } });
    finish();
  },

  async earn() {
    await ensureServer();
    // C5 after the activation: a new Path B visit; both participants earn independently.
    const bookingB = await closedPathB();
    check('Path B visit completed and confirmed after the activation', Boolean(bookingB), bookingB);
    const all = await reconcileAll();
    check('OPS reconcile-all grants the new settlement (both participants)', all.status === 200 && all.body.granted >= 2, all.body);
    const chen = await as('p-chen');
    const li = await as('p-li-daughter');
    const mc = await me(chen);
    const ml = await me(li);
    check('小陈 (companion) earned first_settled 50 — the pre-migration visit did not count as his first', mc.balance === 50 && kinds(mc.journal).join() === 'first_settled:50', kinds(mc.journal));
    check('李女士 (requester) earned first_settled 50 independently', ml.balance === 50 && kinds(ml.journal).join() === 'first_settled:50', kinds(ml.journal));
    // Community earning over four Beijing weeks (the demo clock moves 7 days between them).
    const helpers = await Promise.all(['p-wang', 'p-li-daughter', 'p-zhou', 'p-community'].map(as));
    let h = 0;
    const target = async (d, i) => newPost(helpers[h++ % helpers.length], `第${d}周邻里分享第${i}条：今天学会了包饺子（虚构）`);
    const day = async (d, posts, comments) => {
      for (let i = 1; i <= posts; i++) await newPost(chen, `小陈第${d}周的第${i}篇分享：陪伴长者的小心得（虚构）`);
      for (let i = 1; i <= comments; i++) await newComment(chen, await target(d, i), `谢谢分享第${d}-${i}条，学到了（虚构）`);
      return (await sync(chen)).body;
    };
    info('Week 1: 3 posts and 6 comments by 小陈 (the third post and the sixth comment exceed the daily caps). This step waits for the real-time community rate limit; it can take up to about 30 minutes in total. Leave it running.');
    const d1 = await day(1, 3, 6);
    check('week 1: first_post 30 + post 10 + 5 × comment 3 + week 20 = 75 (third post and sixth comment not rewarded)', d1.granted === 8 && d1.balance === 125, { granted: d1.granted, balance: d1.balance });
    const totals = [125];
    for (const d of [2, 3, 4]) {
      const at = await clockAdvanceDays(7);
      info(`demo time now ${at}`);
      const r = await day(d, 2, 5);
      totals.push(r.balance);
      check(`week ${d}: 2 × post 10 + 5 × comment 3 + week 20 = 55`, r.granted === 8 && r.balance === 125 + 55 * (d - 1), { granted: r.granted, balance: r.balance });
    }
    const end = await me(chen);
    check('小陈: balance 290 and growth 290 (points and growth separate), level 1, next threshold 500', end.balance === 290 && end.growth === 290 && end.level === 1 && end.next_threshold === 500, { balance: end.balance, growth: end.growth, level: end.level, next: end.next_threshold });
    const s = await sync(chen);
    check('a further sync grants nothing (idempotent)', s.body.granted === 0 && s.body.balance === 290, { granted: s.body.granted, balance: s.body.balance });
    // The helpers (王阿姨, 李女士, 小周, 小林) earn for the posts they wrote; they are reconciled here, each separately.
    const r1 = await reconcileAll();
    check('OPS reconcile-all grants the helpers their own points (小陈 is already up to date)', r1.status === 200 && r1.body.granted > 0 && (await me(chen)).balance === 290, { granted: r1.body.granted });
    const r2 = await reconcileAll();
    check('a second reconcile-all grants nothing (idempotent)', r2.status === 200 && r2.body.granted === 0, r2.body);
    saveState({ bookingB });
    finish();
  },

  async spend() {
    await ensureServer();
    const chen = await as('p-chen');
    const wang = await as('p-wang');
    // Notification read state (the seq cursor) and the notification-centre category.
    const m0 = await me(chen);
    check('小陈 has unread rewards entries', m0.unread > 0 && m0.read_through_seq === 0, { unread: m0.unread, read_through_seq: m0.read_through_seq });
    const nc = await chen.get('/api/me/notification-center?category=rewards');
    check('the notification centre lists the rewards entries newest first, with read state', nc.status === 200 && nc.body.items.length > 0 && nc.body.items[0].seq > nc.body.items.at(-1).seq && nc.body.items.every((i) => i.read === false), { items: nc.body.items?.length, next_cursor: nc.body.next_cursor });
    const top = nc.body.items[0].seq;
    const rd = await w(chen, 'POST', '/api/rewards/read', { through_seq: top });
    check('marking read through the newest entry leaves 0 unread', rd.status === 200 && rd.body.unread === 0 && rd.body.read_through_seq === top, rd.body);
    const back = await w(chen, 'POST', '/api/rewards/read', { through_seq: 1 });
    check('the read cursor never moves backwards', back.body.read_through_seq === top && back.body.unread === 0, back.body);
    // Spending: one atomic debit and one coupon; the exact replay; a reused key; insufficient points.
    const key = randomUUID();
    const buy = await w(chen, 'POST', '/api/rewards/shop', { client_id: key, item: 'coupon_500' });
    check('buying the ¥5 coupon for 250 points succeeds (201), balance 290 → 40', buy.status === 201 && buy.body.replay === false && buy.body.points === 250 && buy.body.balance === 40, { status: buy.status, ...buy.body });
    const replay = await w(chen, 'POST', '/api/rewards/shop', { client_id: key, item: 'coupon_500' });
    check('repeating the same request is a replay (200), nothing charged twice', replay.status === 200 && replay.body.replay === true && replay.body.balance === 40 && replay.body.target_id === buy.body.target_id, { status: replay.status, ...replay.body });
    const reused = await w(chen, 'POST', '/api/rewards/shop', { client_id: key, item: 'coupon_1000' });
    check('the same key for a different item is refused (409 idempotency_key_reused)', reused.status === 409 && reused.body.error === 'idempotency_key_reused', reused.body);
    const poor = await w(chen, 'POST', '/api/rewards/shop', { client_id: randomUUID(), item: 'coupon_500' });
    check('a second coupon with 40 points is refused (409 insufficient_points)', poor.status === 409 && poor.body.error === 'insufficient_points', poor.body);
    const notOwned = await w(chen, 'POST', '/api/rewards/equip', { slot: 'neck', item: 'scarf' });
    check('equipping an item not owned is refused (409 not_owned)', notOwned.status === 409 && notOwned.body.error === 'not_owned', notOwned.body);
    const m1 = await me(chen);
    const c = m1.coupons ?? [];
    check('exactly one coupon, ¥5 face value, available, balance 40, growth still 290', c.length === 1 && c[0].face_fen === 500 && c[0].status === 'available' && m1.balance === 40 && m1.growth === 290, { coupons: c, balance: m1.balance, growth: m1.growth });
    const days = c[0] ? (Date.parse(c[0].expires_at) - Date.parse(c[0].issued_at)) / 86_400_000 : null;
    check('the coupon is valid for exactly 90 days from its own issue time', days === 90, { issued_at: c[0]?.issued_at, expires_at: c[0]?.expires_at });
    check('the purchase is one new unread entry (shop_coupon −250)', m1.unread === 1 && m1.journal[0].kind === 'shop_coupon' && m1.journal[0].points === -250, { unread: m1.unread, newest: m1.journal[0] });
    // Account isolation.
    const mw = await me(wang);
    check('王阿姨 sees only her own data: no coupon and her own code (her balance is from her own posts)', (mw.coupons ?? []).length === 0 && typeof mw.code === 'string' && mw.code !== m1.code, { balance: mw.balance, coupons: mw.coupons?.length, code: mw.code });
    const leak = JSON.stringify(mw);
    check('王阿姨’s rewards response contains nothing of 小陈 (no code, coupon or account id)', !leak.includes(m1.code) && !leak.includes(c[0]?.id ?? '§') && !/p-chen/.test(leak));
    check('小陈’s response contains no account id', !/"p-[a-z-]+"/.test(JSON.stringify(m1)));
    // The V1 level badge on 小陈's posts, as another member sees it; hiding is immediate.
    const mine = (await chen.get('/api/community/me/posts')).body.items ?? [];
    const postId = mine.find((p) => p.status === 'visible' || p.own_status === 'visible' || !p.status)?.id ?? mine[0]?.id;
    const seen = async () => (await wang.get(`/api/community/posts/${postId}`)).body.post?.author?.level_badge;
    check('王阿姨 sees level badge 1 on 小陈’s post (visible by default)', (await seen()) === 1, await seen());
    const rev = m1.settings.revision;
    const hide = await w(chen, 'PUT', '/api/rewards/settings', { expected_revision: rev, badge_visible: false });
    check('小陈 hides the badge (settings revision advances)', hide.status === 200 && hide.body.settings.badge_visible === false && hide.body.settings.revision === rev + 1, hide.body);
    check('…and 王阿姨 immediately sees no badge (null)', (await seen()) === null, await seen());
    const guest = new Client();
    const g = (await guest.get(`/api/community/posts/${postId}`)).body.post?.author?.level_badge;
    check('a guest also sees no badge while hidden', g === null || g === undefined, g);
    const staleRev = await w(chen, 'PUT', '/api/rewards/settings', { expected_revision: rev, badge_visible: true });
    check('a stale settings revision is refused (409 stale_revision)', staleRev.status === 409 && staleRev.body.error === 'stale_revision', staleRev.body);
    const show = await w(chen, 'PUT', '/api/rewards/settings', { expected_revision: rev + 1, badge_visible: true });
    check('showing it again works and 王阿姨 sees badge 1 again', show.status === 200 && (await seen()) === 1, show.body.settings);
    const keep = await me(chen);
    saveState({ couponId: c[0]?.id, restart: { chen: keep, wang: await me(wang) }, badgePost: postId });
    info('Now stop the server (Ctrl+C), start it again (npm start), then run: node rw-check.mjs restart-check --dir ' + DIR);
    finish();
  },

  async 'restart-check'() {
    await ensureServer();
    const { restart } = loadState();
    if (!restart) throw new Error('run the spend step first');
    const chen = await as('p-chen');
    const wang = await as('p-wang');
    const strip = (m) => JSON.stringify({ ...m, viewer: undefined });
    const a = await me(chen);
    const b = await me(wang);
    check('小陈’s rewards are identical after the restart (balance, growth, coupon, read state, settings, code)', strip(a) === strip(restart.chen), { balance: a.balance, growth: a.growth, unread: a.unread, coupons: a.coupons?.length });
    check('王阿姨’s rewards are identical after the restart', strip(b) === strip(restart.wang), { balance: b.balance });
    const s = await sync(chen);
    check('sync after the restart grants nothing (no duplicate award)', s.body.granted === 0 && s.body.balance === a.balance, { granted: s.body.granted, balance: s.body.balance });
    const all = await reconcileAll();
    check('OPS reconcile-all after the restart grants nothing', all.status === 200 && all.body.granted === 0, all.body);
    finish();
  },

  async expiry() {
    await ensureServer();
    const chen = await as('p-chen');
    const c0 = (await me(chen)).coupons?.[0];
    if (!c0) throw new Error('no coupon: run the spend step first');
    const op = await operator();
    const now0 = Date.parse((await op.get('/api/ops/clock')).body.demo_time);
    const toBefore = Math.floor((Date.parse(c0.expires_at) - now0) / 86_400_000) - 1;
    info(`moving the demo clock forward ${toBefore} days (one OPS clock step per day)…`);
    const t1 = await clockAdvanceDays(Math.max(0, toBefore));
    const c1 = (await me(chen)).coupons[0];
    check('one day before its expiry the coupon is still available', c1.status === 'available' && t1 < c0.expires_at, { demo_time: t1, expires_at: c1.expires_at, status: c1.status });
    const t2 = await clockAdvanceDays(2);
    const c2 = (await me(chen)).coupons[0];
    check('after its own expiry time the coupon shows expired', c2.status === 'expired' && t2 >= c0.expires_at, { demo_time: t2, status: c2.status });
    finish();
  },

  async 'reset-check'() {
    await ensureServer();
    const op = await operator();
    const { token } = (await op.req('POST', '/api/ops/reset-intent', {})).body;
    const r = await op.req('POST', '/api/ops/reset', { token, confirmText: '重置' });
    check('OPS reset succeeds', r.status === 200, r.body);
    const st = await opsState();
    check('after reset the server runs fixture-v11', st.fixtureVersion === 'fixture-v11', st.fixtureVersion);
    const chen = await as('p-chen');
    const m = await me(chen);
    check('小陈’s rewards are empty after reset (no points, coupon, code or entries)', m.balance === 0 && m.growth === 0 && (m.coupons ?? []).length === 0 && m.code === null && m.journal.length === 0, { balance: m.balance, coupons: m.coupons?.length, code: m.code, journal: m.journal.length });
    const post = await newPost(chen, '重置之后的第一篇分享：今天天气晴朗（虚构）');
    const s = await sync(chen);
    check('a new post after reset earns first_post 30 + week 20 (the reset watermark admits new rows)', s.body.granted === 2 && s.body.balance === 50 && kinds(s.body.journal).join() === 'first_post:30,week:20', { post, granted: s.body.granted, balance: s.body.balance, entries: kinds(s.body.journal ?? []) });
    info('Now stop the server (Ctrl+C) and run: node rw-check.mjs db-reset --dir ' + DIR);
    finish();
  },

  async 'db-reset'() {
    await serverStopped();
    const db = openRo(DB_FILE);
    check('the database is fixture-v11', meta(db, 'fixture_version') === 'fixture-v11', meta(db, 'fixture_version'));
    const p = db.prepare('SELECT * FROM rw_policy').get() ?? {};
    check('the reset watermark is posts 9, comments 5, settlements 0', p.post_rowid_mark === 9 && p.comment_rowid_mark === 5 && p.settlement_rowid_mark === 0, { post: p.post_rowid_mark, comment: p.comment_rowid_mark, settlement: p.settlement_rowid_mark });
    const j = db.prepare('SELECT source_kind, points FROM rw_journal ORDER BY seq').all();
    check('the only journal entries are the post-reset first_post 30 and week 20', j.map((e) => `${e.source_kind}:${e.points}`).join() === 'first_post:30,week:20', j);
    check('no coupon or entitlement remains', count(db, 'rw_coupons') === 0 && count(db, 'rw_entitlements') === 0, { coupons: count(db, 'rw_coupons'), entitlements: count(db, 'rw_entitlements') });
    const backups = readdirSync(join(DATA, 'backups')).filter((f) => f.startsWith('demo-fixture-v10-'));
    check('still exactly one fixture-v10 upgrade backup (no second upgrade on restart)', backups.length === 1, backups);
    db.close();
    finish();
  },
};

if (!Object.hasOwn(steps, STEP)) {
  console.error(`Unknown step "${STEP}". Steps: ${Object.keys(steps).join(', ')}`);
  process.exit(2);
}
console.log(`RW-B1 owner check — step "${STEP}" — sandbox ${DIR} — ${BASE}\n`);
steps[STEP]().catch((e) => {
  console.log(`FAIL  the step stopped: ${e.message}`);
  fail++;
  finish();
});
