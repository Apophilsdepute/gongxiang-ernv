// RW-B3 (AUTH-RW-B3; EXT-003 under OD-RW-22; docs/engineering/RW_B3_T0.md): the presentation-dataset builder.
//
// It drives the application ONLY through its public HTTP API, exactly as the people in the demo would: one session
// per persona (the OPS login and persona switch), the ordinary generation and viewer binding on bound writes, and
// the OPS demo clock (forward only). It imports nothing from the store and holds no database handle, so it cannot
// write rows directly, fabricate journal grants, change a balance or bypass a guard. Every step's status is checked;
// any refusal stops the build.
//
// Rewards are EARNED by the ordinary /api/rewards/sync reconciliation of real settlements, posts and comments, and
// spent only through /api/rewards/shop. The S1-b referral journey is NOT data: it is a labelled static panel.
import { randomUUID } from 'node:crypto';
import { existsSync, lstatSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';

/** Sends one request to the app (in-process `app.request`, or `fetch` against a loopback server). */
export type Send = (url: string, init: RequestInit) => Promise<Response> | Response;

export const MARKER_FILE = 'PRESENTATION_DATASET.json';
export const MARKER_KIND = 'gongxiang-ernv presentation dataset (fictional; built through the public API)';

const CHEN_PROFILE = 'cp-7e2b9c4f1a08d653';
const HAIDIAN = 'mp-6a1f0c3d9b2e4811';
const HOME_LI = 'mp-6a1f0c3d9b2e4802';
const DAY_MS = 86_400_000;
const BJ_MS = 8 * 3_600_000;

type Json = Record<string, unknown>;
type Res = { status: number; body: Json };

export class DatasetError extends Error {}

/** The only directory name a presentation dataset may live in (`<project>/data-presentation`, never `<project>/data`). */
export const PRESENTATION_DIR_NAME = 'data-presentation';
/** The only entries a presentation directory may hold: the marker and the SQLite database with its side files. */
const ALLOWED_ENTRIES = new Set([MARKER_FILE, 'demo.sqlite', 'demo.sqlite-wal', 'demo.sqlite-shm', 'demo.sqlite-journal']);
const MARKER_MAX_BYTES = 1 << 20;

const refuse = (mode: 'build' | 'serve', why: string): never => {
  throw new DatasetError(`Refusing to ${mode}: ${why}; nothing was changed.`);
};

/**
 * The directory safety check, run before a build (and again once the directory exists) and before serving.
 *
 * - The directory must be named `data-presentation`, must not be a symbolic link or a Windows junction (both are
 *   reported as links by `lstat`), and its canonical path must be exactly `<canonical parent>/data-presentation`, so
 *   neither it nor the database can be redirected into another installation.
 * - It may hold only the marker and `demo.sqlite` with its side files, each a regular file (no link, no folder).
 * - A non-empty directory needs a marker that is a regular file of this builder: valid JSON, the builder's `kind`,
 *   and status `building` (an interrupted build, which may be rebuilt) or `complete`. Anything malformed,
 *   unrecognized or foreign is refused before any change. Serving needs a `complete` marker.
 *
 * These are checks at one moment: they do not protect against another process changing the filesystem between the
 * check and the use (L-RW-B3-6).
 */
export function checkPresentationDir(dir: string, mode: 'build' | 'serve' = 'build'): void {
  const abs = resolve(dir);
  if (basename(abs) !== PRESENTATION_DIR_NAME) refuse(mode, `${abs} is not a ${PRESENTATION_DIR_NAME} directory`);
  let st;
  try {
    st = lstatSync(abs);
  } catch {
    if (mode === 'serve') refuse(mode, `${abs} does not exist: run npm run presentation:build first`);
    return; // build: the directory is created afterwards and checked again
  }
  if (st.isSymbolicLink()) refuse(mode, `${abs} is a symbolic link or junction`);
  if (!st.isDirectory()) refuse(mode, `${abs} is not a directory`);
  const canonical = realpathSync.native(abs);
  if (canonical !== join(realpathSync.native(dirname(abs)), PRESENTATION_DIR_NAME)) refuse(mode, `${abs} resolves outside its project (${canonical})`);

  const entries = readdirSync(abs);
  if (entries.length === 0) {
    if (mode === 'serve') refuse(mode, `${abs} holds no presentation dataset: run npm run presentation:build first`);
    return;
  }
  for (const e of entries) {
    if (!ALLOWED_ENTRIES.has(e)) refuse(mode, `${abs} holds ${JSON.stringify(e)}, which a presentation dataset never contains`);
    const es = lstatSync(join(abs, e));
    if (es.isSymbolicLink() || !es.isFile()) refuse(mode, `${join(abs, e)} is not a regular file`);
  }
  if (!entries.includes(MARKER_FILE)) refuse(mode, `${abs} is not empty and has no ${MARKER_FILE}`);
  const markerFile = join(abs, MARKER_FILE);
  if (lstatSync(markerFile).size > MARKER_MAX_BYTES) refuse(mode, `${markerFile} is not a presentation marker`);
  let m: unknown;
  try {
    m = JSON.parse(readFileSync(markerFile, 'utf8'));
  } catch {
    refuse(mode, `${markerFile} is not valid JSON`);
  }
  const marker = (typeof m === 'object' && m !== null ? m : {}) as { kind?: unknown; status?: unknown };
  if (marker.kind !== MARKER_KIND) refuse(mode, `${markerFile} was not written by the presentation builder`);
  if (marker.status !== 'building' && marker.status !== 'complete') refuse(mode, `${markerFile} has an unrecognized status`);
  if (mode === 'serve' && marker.status !== 'complete') refuse(mode, `the presentation build in ${abs} did not complete: run npm run presentation:build again`);
}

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
  const json = async (r: Response): Promise<Res> => ({ status: r.status, body: (await r.json()) as Json });
  return {
    get: async (path: string) => json(await raw('GET', path)),
    post: async (path: string, body: unknown = {}) => json(await raw('POST', path, body)),
    patch: async (path: string, body: unknown = {}) => json(await raw('PATCH', path, body)),
    /** A write bound to the session generation and the caller's own viewer handle (M08 Option B; RW-B1). */
    bound: async (method: 'POST' | 'PUT', path: string, body: Json = {}) => {
      const generation = (await raw('GET', '/api/session')).headers.get('x-session-generation') ?? '';
      const viewer = ((await (await raw('GET', '/api/messages/summary')).json()) as { viewer: string }).viewer;
      return json(await raw(method, path, { ...body, expected_viewer: viewer }, { 'x-expected-generation': generation }));
    },
  };
}
type Session = ReturnType<typeof sessionFor>;

function ok(r: Res, step: string, expected: number[] = [200, 201]): Json {
  if (!expected.includes(r.status)) throw new DatasetError(`${step}: HTTP ${r.status} ${JSON.stringify(r.body).slice(0, 300)}`);
  return r.body;
}

async function login(send: Send, origin: string, passcode: string, personaId: string | null): Promise<Session> {
  const s = sessionFor(send, origin);
  ok(await s.post('/api/ops/login', { passcode }), 'operator login');
  if (personaId) ok(await s.post('/api/ops/switch', { personaId }), `switch to ${personaId}`);
  return s;
}

/** The Beijing calendar date (YYYY-MM-DD) of the first Monday strictly after the demo time `iso`. */
export function firstMondayAfter(iso: string): string {
  const bj = new Date(Date.parse(iso) + BJ_MS);
  let d = Date.UTC(bj.getUTCFullYear(), bj.getUTCMonth(), bj.getUTCDate());
  do d += DAY_MS;
  while (new Date(d).getUTCDay() !== 1);
  return new Date(d).toISOString().slice(0, 10);
}
const plusDays = (ymd: string, n: number) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);

// ---- The scenario script (fictional content only) ----------------------------------------------------------------

type Requester = 'wang' | 'li';
/** S1: ten weekday visits with 小陈, alternating requesters; categories within the profile's activities. */
const VISITS: { by: Requester; category: string }[] = [
  { by: 'wang', category: 'smartphone' },
  { by: 'li', category: 'chat' },
  { by: 'wang', category: 'chat' },
  { by: 'li', category: 'reading' },
  { by: 'wang', category: 'reading' },
  { by: 'li', category: 'chat' },
  { by: 'wang', category: 'smartphone' },
  { by: 'li', category: 'reading' },
  { by: 'wang', category: 'chat' },
  { by: 'li', category: 'chat' },
];

type Who = 'wang' | 'li' | 'chen' | 'zhou' | 'lin';
/** S2: community activity after the visit of the same day (posts by index; comments refer to a post index). */
const COMMUNITY: { day: number; posts?: { by: Who; body: string }[]; comments?: { by: Who; post: number; body: string }[]; likes?: { by: Who; post: number }[] }[] = [
  { day: 0, posts: [{ by: 'wang', body: '学会视频通话了！在公园石凳上练了好几遍，刚给孙子打过去，小家伙一接通就喊奶奶 😄' }], comments: [{ by: 'chen', post: 0, body: '阿姨按键比上周稳多了～下回咱们练发语音，按住说话就行' }], likes: [{ by: 'lin', post: 0 }] },
  { day: 1, posts: [{ by: 'li', body: '这周在上海连着加班。下午妈妈来电话，说小陈陪她聊了一下午，胡同里的老事儿讲得停不下来——听声音就知道她心情不错。' }], comments: [{ by: 'wang', post: 1, body: '老姐姐有人陪着唠唠，比啥都强。' }, { by: 'chen', post: 1, body: '奶奶讲的什刹海滑冰那段，我记了满满一页，下次还想接着听 📝' }] },
  { day: 2, posts: [{ by: 'chen', body: '陪伴第三天的小总结：少说，多听。长辈讲到一半停下来想词的时候，别急着替她接话，等一等就好。' }], comments: [{ by: 'zhou', post: 2, body: '“等一等”这个太对了，我以前总忍不住替人把话说完。' }, { by: 'lin', post: 2, body: '收藏了，回家跟老人聊天也试试。' }] },
  { day: 3, posts: [{ by: 'zhou', body: '周六早上去公园，跟着一群叔叔阿姨打了半套太极，动作全靠模仿，腿到现在还是酸的。下周有一起去的同学吗？' }], comments: [{ by: 'chen', post: 3, body: '带我一个！不过我可能连半套都撑不下来哈哈' }], likes: [{ by: 'wang', post: 3 }] },
  { day: 4, posts: [{ by: 'lin', body: '降温了，明早只有3度 🧣 出门遛弯的街坊记得戴好帽子围巾。' }], comments: [{ by: 'wang', post: 4, body: '得嘞，我那条红围巾该拿出来了。' }, { by: 'li', post: 4, body: '刚打电话跟我妈说了，她说棉坎肩早就翻出来了。' }] },
  { day: 7, posts: [{ by: 'wang', body: '现在早上起来，自己点开手机看天气、刷新闻，不用再去问楼下邻居了。字也调大了，看着一点不费劲 👍' }], comments: [{ by: 'chen', post: 5, body: '连字号都会调了！这个我还没教呢，阿姨自己摸索出来的吧' }, { by: 'li', post: 5, body: '王阿姨真行，我妈看了也说要学。' }] },
  { day: 8, posts: [{ by: 'li', body: '人在外地，最怕的就是妈妈一个人在家闷着。现在每周有人上门陪她说说话，周末视频的时候，她的话都比以前多了。' }], comments: [{ by: 'zhou', post: 6, body: '能听到这样的反馈，挺受鼓励的。' }], likes: [{ by: 'chen', post: 6 }] },
  { day: 9, posts: [{ by: 'chen', body: '数了一下，再过两次就满十次陪伴了。从第一次紧张到忘词，到现在被长辈们拉着“再坐会儿”，挺感慨的。' }], comments: [{ by: 'wang', post: 7, body: '下周还来啊，麻将桌给你留个位置 😄' }, { by: 'li', post: 7, body: '这几周辛苦啦小陈，我妈常念叨你。' }] },
  { day: 10, posts: [{ by: 'zhou', body: '陪长辈散步的一点体会：走慢点，看到长椅就坐一会儿。很多话题都是坐下来以后才聊开的。' }], comments: [{ by: 'lin', post: 8, body: '长椅这个细节好，我们小区门口那几张正合适。' }, { by: 'wang', post: 8, body: '可不是，我这腿走两站地就得歇歇。' }] },
];
/** The visit day offsets from W1 Monday: W1 Mon–Fri, then W2 Mon–Fri. */
const VISIT_DAYS = [0, 1, 2, 3, 4, 7, 8, 9, 10, 11];
/** S2b (OD-RW-B3-1 follow-up): one post by 小陈 on the Monday of a third Beijing week (an ordinary post plus that week's participation). */
const W3_POST = '第三周开始啦。这周课排得满，时间有点挤，不过约好的陪伴一个都不会挪。';
/**
 * VI-4 (natural fictional content): presentation-only biographies, set through the ordinary own-bio API (M02) so the
 * frozen fixture is untouched; an ordinary reset restores the fixture biographies. Every one keeps （虚构人物）.
 */
const BIOS: Record<Who, string> = {
  wang: '退休前在副食店干了三十年。爱打麻将，最近在跟手机较劲。（虚构人物）',
  li: '在上海上班，妈妈在北京。周末一定视频。（虚构人物）',
  chen: '大三，学计算机。爱听老北京的故事，手机问题尽管问。（虚构人物）',
  zhou: '研一，周末常去公园，太极还在入门阶段。（虚构人物）',
  lin: '在这片儿住了好几年，天冷天热都会提醒一声。（虚构人物）',
};
/** S6 (OD-RW-B3-1): double-blind M10 reviews on the second-week visits (indices 5–9, all inside the 7-day window). */
const REVIEWS: { visit: number; client: { stars: number; tags: string[]; text: string }; companion: { stars: number; tags: string[] } }[] = [
  { visit: 5, client: { stars: 5, tags: ['patient', 'good_listener'], text: '聊得特别投机，老人家这两天还一直念叨。' }, companion: { stars: 5, tags: ['welcoming', 'clear_arrangements'] } },
  { visit: 6, client: { stars: 5, tags: ['punctual', 'helpful'], text: '讲得慢，一步一步教，忘了再问也不嫌烦 👍' }, companion: { stars: 5, tags: ['welcoming', 'punctual'] } },
  { visit: 7, client: { stars: 4, tags: ['friendly'], text: '提前到了，陪老人读了半份报纸，走前还把下次的安排说得清清楚楚。' }, companion: { stars: 5, tags: ['respectful'] } },
  { visit: 8, client: { stars: 5, tags: ['patient', 'respectful'], text: '聊得真痛快，下回还约！' }, companion: { stars: 5, tags: ['clear_arrangements'] } },
];

export type PersonaSummary = {
  balance: number;
  growth: number;
  level: number;
  journal: Record<string, number>;
  coupons: string[];
  owned: string[];
  equipped: Record<string, string>;
  goal: string | null;
  badge_visible: boolean;
};
export type DatasetSummary = {
  kind: string;
  fixture_version: string;
  visits_completed: number;
  /** Released client → companion reviews in 小陈's public projection, and their stars (M10). */
  public_reviews: number[];
  /** Active favourites of 小陈's profile, by persona (M10). */
  favorites: string[];
  posts: number;
  comments: number;
  likes: number;
  personas: Record<string, PersonaSummary>;
  /** What is a working function and what is simulated in this dataset (shown in the report and the labels). */
  functional: string[];
  simulated: string[];
};

/** The two fixture-v8 social threads (the seeded request to 小陈 and the accepted 王阿姨 ↔ 小林 conversation). */
const V8_SEED_THREADS = { request: 'th-4c9a2e7f1b6d0835', conversation: 'th-8e1d5b3a9c7f2064' } as const;
/** S7 (VI-5): fictional social messages, in order. */
const S7_MESSAGES: [Who, string, string][] = [
  ['chen', V8_SEED_THREADS.request, '小林你好！视频通话其实不难，先把微信里的“视频通话”按钮找出来，放大字号，老人一眼就能看到。'],
  ['lin', V8_SEED_THREADS.request, '太好了，谢谢！我奶奶眼睛不太好，按钮放大这个办法我今晚就试试。'],
  ['chen', V8_SEED_THREADS.request, '再把常联系的家人设成星标，点开就能直接打。周六社区活动室见，我带上练习的小卡片～'],
  ['lin', V8_SEED_THREADS.conversation, '王阿姨，周六上午社区活动室有手机小课堂，您要不要一起来？'],
  ['wang', V8_SEED_THREADS.conversation, '好呀！我正想学怎么发语音，上回按住说话老是松手太早。'],
  ['lin', V8_SEED_THREADS.conversation, '那我给您占个靠窗的位子，九点半开始，不着急慢慢来。'],
];

const PERSONAS: Record<Who | 'zhou', string> = { wang: 'p-wang', li: 'p-li-daughter', chen: 'p-chen', zhou: 'p-zhou', lin: 'p-community' };

/**
 * Builds the dataset. It FIRST performs the ordinary OPS reset (back to the fixture, removing any earlier dataset),
 * then runs S1–S4, and returns a summary of the outcomes (calendar dates and opaque ids are not part of it).
 */
export async function buildPresentationDataset(send: Send, opts: { origin: string; passcode: string }): Promise<DatasetSummary> {
  const { origin, passcode } = opts;
  const op = await login(send, origin, passcode, null);

  // Reset to the fixture through the legitimate two-step OPS reset.
  const intent = ok(await op.post('/api/ops/reset-intent', {}), 'reset intent');
  ok(await op.post('/api/ops/reset', { token: intent.token, confirmText: '重置' }), 'reset');
  const state = ok(await op.get('/api/ops/state'), 'ops state');

  const p: Record<string, Session> = {};
  for (const [k, id] of Object.entries(PERSONAS)) p[k] = await login(send, origin, passcode, id);

  const clock = ok(await op.get('/api/ops/clock'), 'clock');
  const w1 = firstMondayAfter(String(clock.demo_time));

  // S0 (VI-4): the presentation biographies.
  for (const k of Object.keys(BIOS) as Who[]) ok(await p[k]!.patch('/api/me/bio', { bio: BIOS[k] }), `bio ${k}`);

  const posts: string[] = [];
  const bookings: string[] = [];
  let comments = 0;
  let likes = 0;

  for (let i = 0; i < VISITS.length; i++) {
    const v = VISITS[i]!;
    const day = plusDays(w1, VISIT_DAYS[i]!);
    const req = p[v.by]!;
    const chen = p.chen!;
    const step = `visit ${i + 1} (${day})`;
    const proposal = ok(
      await req.post(`/api/companions/${CHEN_PROFILE}/proposals`, {
        recipientId: v.by === 'wang' ? 'r-wang' : 'r-li',
        category: v.category,
        placeType: v.by === 'wang' ? 'public' : 'home',
        areaCode: v.by === 'wang' ? 'bj-haidian' : 'bj-xicheng',
        startLocal: `${day}T15:00`,
        durationMin: 90,
        priceFen: 9000,
      }),
      `${step}: proposal`,
    );
    const pid = String(proposal.proposal_id);
    ok(await chen.post(`/api/proposals/${pid}/accept`, { expectedRevision: 1 }), `${step}: accept`);
    const booking = ok(await req.post(`/api/proposals/${pid}/booking`, { expectedRevision: 1, meetingPlaceId: v.by === 'wang' ? HAIDIAN : HOME_LI }), `${step}: booking`);
    const id = String(booking.booking_id);
    bookings.push(id);
    ok(await chen.post(`/api/bookings/${id}/venue`, { expectedVersion: 1, decision: 'accept' }), `${step}: venue`);
    if (v.by === 'wang') ok(await req.post(`/api/bookings/${id}/consent`, { expectedVersion: 2, decision: 'grant' }), `${step}: consent`);
    else {
      // 李奶奶 has no account: the OPS simulated recipient channel records her consent (M06).
      ok(await op.post('/api/ops/visit-consent/open', {}), `${step}: consent channel`);
      ok(await op.post('/api/ops/visit-consent', { bookingId: id, expectedVersion: 2, decision: 'grant' }), `${step}: simulated consent`);
    }
    ok(await req.post(`/api/bookings/${id}/pay`, { expectedVersion: 3, idempotencyKey: randomUUID() }), `${step}: mock payment`);
    ok(await op.post('/api/ops/clock', { bookingId: id, to: 'A' }), `${step}: clock to arrival`);
    ok(await chen.post(`/api/bookings/${id}/visit/arrive`, { expectedVersion: 0 }), `${step}: arrive`);
    if (v.by === 'wang') ok(await req.post(`/api/bookings/${id}/visit/arrival-decision`, { expectedVersion: 1, decision: 'grant' }), `${step}: arrival consent`);
    else {
      ok(await op.post('/api/ops/arrival-consent/open', {}), `${step}: arrival channel`);
      ok(await op.post('/api/ops/arrival-consent/decision', { bookingId: id, expectedVersion: 1, decision: 'grant' }), `${step}: simulated arrival consent`);
    }
    ok(await chen.post(`/api/bookings/${id}/visit/check-in`, { expectedVersion: 2 }), `${step}: check-in`);
    ok(await chen.post(`/api/bookings/${id}/visit/check-out`, { expectedVersion: 3 }), `${step}: check-out`);
    ok(await req.post(`/api/bookings/${id}/visit/confirm`, { expectedVersion: 4 }), `${step}: requester confirmation`);
    ok(await op.post('/api/ops/clock', { bookingId: id, to: 'E' }), `${step}: clock to slot end`);

    // S2: the community activity of the same day (published at the current demo time).
    for (const c of COMMUNITY.filter((x) => x.day === VISIT_DAYS[i])) {
      for (const post of c.posts ?? []) {
        const r = ok(await p[post.by]!.bound('POST', '/api/community/posts', { client_id: randomUUID(), body: post.body, media: [] }), `${step}: post`, [201]);
        posts.push(String((r.post as Json).id));
      }
      for (const cm of c.comments ?? []) {
        ok(await p[cm.by]!.bound('POST', `/api/community/posts/${posts[cm.post]}/comments`, { client_id: randomUUID(), body: cm.body }), `${step}: comment`, [201]);
        comments++;
      }
      for (const l of c.likes ?? []) {
        ok(await p[l.by]!.bound('POST', `/api/community/posts/${posts[l.post]}/like`, {}), `${step}: like`);
        likes++;
      }
    }
  }

  // S6 (M10): double-blind reviews by both sides (released once both are in), then the requesters' favourites.
  for (const r of REVIEWS) {
    const id = bookings[r.visit]!;
    const by = p[VISITS[r.visit]!.by]!;
    ok(await by.bound('POST', `/api/bookings/${id}/review`, { client_id: randomUUID(), ...r.client }), `review of visit ${r.visit + 1} by the requester`, [201]);
    ok(await p.chen!.bound('POST', `/api/bookings/${id}/review`, { client_id: randomUUID(), ...r.companion }), `review of visit ${r.visit + 1} by 小陈`, [201]);
  }
  ok(await p.wang!.bound('PUT', `/api/favorites/${CHEN_PROFILE}`), 'wang favourites 小陈');
  ok(await p.li!.bound('PUT', `/api/favorites/${CHEN_PROFILE}?recipient=r-li`), 'li favourites 小陈 for 李奶奶');

  // S2b: the operator moves the demo clock forward into the third Beijing week (forward only, one day at a time);
  // 小陈 posts once. The ordinary rules then grant a post and that week's participation (no special grant).
  for (let d = 0; d < 3; d++) ok(await op.post('/api/ops/clock', { advance: '1d' }), 'clock +1 day');
  const w3 = ok(await op.get('/api/ops/clock'), 'clock');
  if (new Date(Date.parse(String(w3.demo_time)) + BJ_MS).toISOString().slice(0, 10) !== plusDays(w1, 14)) {
    throw new DatasetError(`clock: expected the third week's Monday, got ${String(w3.demo_time)}`);
  }
  {
    const r = ok(await p.chen!.bound('POST', '/api/community/posts', { client_id: randomUUID(), body: W3_POST, media: [] }), 'week 3: post', [201]);
    posts.push(String((r.post as Json).id));
  }

  // S3: the ordinary reconciliation, once per persona.
  for (const k of Object.keys(PERSONAS)) ok(await p[k]!.bound('POST', '/api/rewards/sync'), `sync ${k}`);

  // S4: spending and preferences through the ordinary rewards API.
  ok(await p.wang!.bound('POST', '/api/rewards/shop', { client_id: randomUUID(), item: 'coupon_500' }), 'wang buys a ¥5 coupon', [201]);
  ok(await p.li!.bound('POST', '/api/rewards/shop', { client_id: randomUUID(), item: 'coupon_500' }), 'li buys a ¥5 coupon', [201]);
  ok(await p.chen!.bound('POST', '/api/rewards/shop', { client_id: randomUUID(), item: 'flower' }), 'chen buys the flower', [201]);
  ok(await p.chen!.bound('POST', '/api/rewards/equip', { slot: 'hand', item: 'flower' }), 'chen equips the flower');
  ok(await p.chen!.bound('PUT', '/api/rewards/settings', { expected_revision: 0, goal_item: 'shell' }), 'chen sets a goal');
  ok(await p.zhou!.bound('PUT', '/api/rewards/settings', { expected_revision: 0, badge_visible: false }), 'zhou hides the badge');

  // S7 (VI-5): a short, active social conversation through the ordinary messaging API (messages earn no rewards).
  // 小陈 accepts 小林's seeded request; 王阿姨 and 小林 continue their seeded conversation.
  ok(await p.chen!.bound('POST', `/api/messages/threads/${V8_SEED_THREADS.request}/accept`, { expected_version: 1 }), 'chen accepts the request');
  for (const [who, thread, body] of S7_MESSAGES) {
    ok(await p[who]!.bound('POST', `/api/messages/threads/${thread}/messages`, { client_msg_id: randomUUID(), body }), `message by ${who}`, [200, 201]);
  }

  const personas: Record<string, PersonaSummary> = {};
  for (const [k, id] of Object.entries(PERSONAS)) {
    const me = ok(await p[k]!.get('/api/rewards/me'), `rewards of ${k}`);
    // The full journal, paged through the notification centre (GET /api/rewards/me shows only the recent window).
    const journal: Record<string, number> = {};
    let sum = 0;
    let cursor: string | null = null;
    do {
      const page = ok(await p[k]!.get(`/api/me/notification-center?category=rewards${cursor ? `&cursor=${cursor}` : ''}`), `journal of ${k}`);
      for (const j of page.items as { kind: string; points: number }[]) {
        journal[j.kind] = (journal[j.kind] ?? 0) + 1;
        sum += j.points;
      }
      cursor = page.next_cursor as string | null;
    } while (cursor);
    if (sum !== Number(me.balance)) throw new DatasetError(`rewards of ${k}: balance ${String(me.balance)} is not the journal sum ${sum}`);
    personas[id] = {
      balance: Number(me.balance),
      growth: Number(me.growth),
      level: Number(me.level),
      journal,
      coupons: (me.coupons as { face_fen: number; status: string }[]).map((c) => `${c.face_fen}:${c.status}`).sort(),
      owned: [...(me.owned as string[])].sort(),
      equipped: me.equipped as Record<string, string>,
      goal: (me.settings as { goal_item: string | null }).goal_item,
      badge_visible: (me.settings as { badge_visible: boolean }).badge_visible,
    };
  }

  const pub = ok(await p.wang!.get(`/api/companions/${CHEN_PROFILE}/reviews`), 'public reviews');
  const public_reviews = (pub.items as { stars: number }[]).map((x) => x.stars).sort();
  const favorites: string[] = [];
  for (const [k, q] of [['wang', ''], ['li', '?recipient=r-li']] as const) {
    const f = ok(await p[k]!.get(`/api/favorites${q}`), `favourites of ${k}`);
    if ((f.favorites as { profile_id?: string; id?: string }[]).length > 0) favorites.push(PERSONAS[k]);
  }

  return {
    kind: MARKER_KIND,
    fixture_version: String(state.fixtureVersion),
    visits_completed: VISITS.length,
    public_reviews,
    favorites,
    posts: posts.length,
    comments,
    likes,
    personas,
    functional: [
      'bookings, visits and payout settlements (the accepted M06/M07 flows)',
      'community posts, comments and likes',
      'double-blind reviews and favourites (the accepted M10 flows)',
      'points and growth earned by reconciliation; coupons and cosmetics bought with earned points',
    ],
    simulated: [
      'payments (mock ledger, no real money)',
      '李奶奶’s consents (OPS simulated recipient channel)',
      'the demo clock (moved forward by the operator)',
      'the referral journey (a labelled static panel; referral registration is not a function)',
    ],
  };
}

/** The marker: written as `building` before the first change (so a failed build can be rebuilt), `complete` at the end. */
export const presentationMarker = (summary: DatasetSummary | null, at: string) =>
  summary ? { kind: MARKER_KIND, status: 'complete' as const, built_at: at, summary } : { kind: MARKER_KIND, status: 'building' as const, started_at: at };
export const markerPath = (dir: string) => join(dir, MARKER_FILE);
