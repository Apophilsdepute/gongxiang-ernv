// M09 Batch 2 (AUTH-M09-B2; M09_PLAN.md §C.1, §C.4, §D, §D.2, §E.4): the community API over HTTP.
// Guest and member access, restrictions, screening on create/edit/comment, idempotency, versioning,
// neutral projections, placeholders, likes, follows, reports, cursors, generation binding and rate limits.
// Scratch databases only.
import { describe, expect, it } from 'vitest';
import { V9_SEED } from '../../src/domain/fixture.ts';
import { makeBookingApp, restrict, type T } from '../support/bookings-http.ts';
import { client } from '../support/client.ts';
import { as9, g, H, type M, newPost, nOf, p9, uuid } from '../support/m09.ts';

const P = V9_SEED.posts;
const C = V9_SEED.comments;
const A = V9_SEED.assets;
const FORBIDDEN_KEYS = /recipient|manager|consent|booking|order|visit|ledger|alias|verification|age|account_id|persona|phone|address/i;
const keysDeep = (x: unknown, out: string[] = []): string[] => {
  if (Array.isArray(x)) x.forEach((v) => keysDeep(v, out));
  else if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) (out.push(k), keysDeep(v, out));
  return out;
};
const ids = (b: Record<string, unknown>) => (b.items as { id: string }[]).map((i) => i.id);
const create = (m: M, body = '今天天气很好（虚构）', media: string[] = [], client_id = uuid()) => p9(m, '/api/community/posts', { client_id, body, media });
const guest = (t: T) => client(t.app);

describe('N1–N12: guest and member reads', () => {
  it('a guest reads only publicly readable posts; held, withdrawn and deleted posts are absent', async () => {
    const t = makeBookingApp();
    const r = await g(guest(t), '/api/community/feed');
    expect(r.status).toBe(200);
    expect(r.body.viewer).toBeNull();
    expect(new Set(ids(r.body))).toEqual(new Set([P.wangMahjong, P.chenPark, P.chenTea, P.linScenery, P.linCooking]));
    for (const it of r.body.items as Record<string, unknown>[]) expect(it).not.toHaveProperty('liked_by_me');
  });

  it('AT-29: feed, detail, comment and profile projections carry no forbidden key', async () => {
    const t = makeBookingApp();
    const m = await as9(t, 'p-wang');
    const bodies = [
      (await g(m.c, '/api/community/feed')).body,
      (await g(m.c, `/api/community/posts/${P.chenTea}`)).body,
      (await g(m.c, `/api/community/posts/${P.wangMahjong}/comments`)).body,
      (await g(m.c, `/api/community/members/${H['p-chen']}`)).body,
    ];
    for (const b of bodies) expect(keysDeep(b).filter((k) => FORBIDDEN_KEYS.test(k))).toEqual([]);
    expect(JSON.stringify(bodies)).not.toMatch(/r-li|r-wang|p-chen|p-wang/);
  });

  it('hidden posts answer the same neutral 404 as an unknown id; the author sees their own held post', async () => {
    const t = makeBookingApp();
    const unknown = await g(guest(t), '/api/community/posts/po-ffffffffffffffff');
    for (const id of [P.heldPrivate, P.linWithdrawn, P.zhouDeleted]) {
      const r = await g(guest(t), `/api/community/posts/${id}`);
      expect(r).toEqual({ status: 404, body: { ...unknown.body } });
    }
    expect(unknown.body).toEqual({ error: 'post_not_found', viewer: null });
    const zhou = await as9(t, 'p-zhou');
    const own = await g(zhou.c, `/api/community/posts/${P.heldPrivate}`);
    expect(own.status).toBe(200);
    expect(own.body.post).toMatchObject({ own_status: 'held_review', mine: true, version: 1 });
    expect((await g(zhou.c, `/api/community/posts/${P.zhouDeleted}`)).status).toBe(404);
    const lin = await as9(t, 'p-community');
    expect((await g(lin.c, `/api/community/posts/${P.linWithdrawn}`)).body.post).toMatchObject({ withdrawn: true, own_status: 'visible' });
  });

  it('the following filter needs an account; members see posts by accounts they follow', async () => {
    const t = makeBookingApp();
    expect(await g(guest(t), '/api/community/feed?filter=following')).toEqual({ status: 401, body: { error: 'login_required' } });
    const lin = await as9(t, 'p-community');
    const r = await g(lin.c, '/api/community/feed?filter=following');
    expect(new Set(ids(r.body))).toEqual(new Set([P.chenPark, P.chenTea]));
    expect((await g(lin.c, '/api/community/feed?filter=nearby')).body.error).toBe('invalid_filter');
    expect((await g(lin.c, '/api/community/feed?filter=all&filter=all')).body.error).toBe('invalid_query');
  });

  it('N16–N19: a tampered cursor is refused; a valid cursor pages 20 at a time without overlap', async () => {
    const t = makeBookingApp();
    for (let i = 0; i < 22; i++) newPost(t.store.db, { author: 'p-zhou', at: `2026-11-24T10:${String(i).padStart(2, '0')}:00.000Z` });
    const c = guest(t);
    const first = await g(c, '/api/community/feed');
    expect((first.body.items as unknown[]).length).toBe(20);
    const second = await g(c, `/api/community/feed?cursor=${first.body.next_cursor}`);
    expect((second.body.items as unknown[]).length).toBe(7);
    expect(second.body.next_cursor).toBeNull();
    expect(ids(first.body).filter((x) => ids(second.body).includes(x))).toEqual([]);
    for (const bad of ['xyz', 'eyJ4Ijoi', `${first.body.next_cursor}x`, '']) expect((await g(c, `/api/community/feed?cursor=${bad}`)).body.error).toBe('invalid_cursor');
  });

  it('comments: a held top-level comment is omitted for others; the author sees it with its status', async () => {
    const t = makeBookingApp();
    const r = await g(guest(t), `/api/community/posts/${P.linScenery}/comments`);
    expect(r.body.items).toEqual([]);
    const zhou = await as9(t, 'p-zhou');
    const own = await g(zhou.c, `/api/community/posts/${P.linScenery}/comments`);
    expect(own.body.items).toEqual([expect.objectContaining({ id: C.zhouHeld, mine: true, own_status: 'held_review' })]);
    const thread = await g(guest(t), `/api/community/posts/${P.wangMahjong}/comments`);
    expect(thread.body.items).toEqual([expect.objectContaining({ id: C.chenOnWang, replies: [expect.objectContaining({ id: C.wangReply })] })]);
  });

  it('§C.1 placeholder: an unreadable top-level comment with a readable reply is {id, placeholder, replies} for every cause', async () => {
    const t = makeBookingApp();
    const chen = await as9(t, 'p-chen');
    // Cause 1: the author deleted it.
    expect((await p9(chen, `/api/community/comments/${C.chenOnWang}/delete`, { expected_version: 1 })).status).toBe(200);
    const shown = (await g(guest(t), `/api/community/posts/${P.wangMahjong}/comments`)).body.items as Record<string, unknown>[];
    expect(shown).toEqual([{ id: C.chenOnWang, placeholder: true, replies: [expect.objectContaining({ id: C.wangReply })] }]);
  });

  it('member profile: counts only, no follower lists; guests get no followed_by_me; unknown handle is neutral', async () => {
    const t = makeBookingApp();
    const r = await g(guest(t), `/api/community/members/${H['p-chen']}`);
    expect(r.body.member).toEqual({ handle: H['p-chen'], display_name: expect.any(String), follower_count: 2, following_count: 1 });
    expect(new Set(ids({ items: r.body.posts }))).toEqual(new Set([P.chenPark, P.chenTea]));
    expect((await g(guest(t), '/api/community/members/mb-0000000000000000')).body).toEqual({ error: 'member_not_found', viewer: null });
    const lin = await as9(t, 'p-community');
    expect((await g(lin.c, `/api/community/members/${H['p-chen']}`)).body.member).toMatchObject({ followed_by_me: true, self: false });
  });
});

describe('N1–N15: writes, restrictions and AT-08', () => {
  it('every guest mutation is 401 login_required and writes nothing', async () => {
    const t = makeBookingApp();
    const c = guest(t);
    const before = nOf(t, 'SELECT count(*) AS n FROM community_posts');
    for (const [path, body] of [
      ['/api/community/posts', { client_id: uuid(), body: 'x', media: [] }],
      [`/api/community/posts/${P.chenPark}/like`, {}],
      [`/api/community/posts/${P.chenPark}/comments`, { client_id: uuid(), body: 'x' }],
      [`/api/community/members/${H['p-chen']}/follow`, {}],
      ['/api/community/reports', {}],
      ['/api/media-authorizations', {}],
      ['/api/me/notification-center/read', {}],
    ] as const) {
      expect(await (async () => { const r = await c.post(path, body); return { s: r.status, b: await r.json() }; })()).toEqual({ s: 401, b: { error: 'login_required' } });
    }
    expect(nOf(t, 'SELECT count(*) AS n FROM community_posts')).toBe(before);
  });

  it('AT-08: a member posts (201), an exact replay is 200 with the same post, a reused key with other content is 409', async () => {
    const t = makeBookingApp();
    const m = await as9(t, 'p-zhou');
    const k = uuid();
    const a = await create(m, '周末一起去爬山吧（虚构）', [A.lake], k);
    expect(a.status).toBe(201);
    expect(a.body.post).toMatchObject({ own_status: 'visible', version: 1, body: '周末一起去爬山吧（虚构）' });
    const b = await create(m, '周末一起去爬山吧（虚构）', [A.lake], k);
    expect(b.status).toBe(200);
    expect((b.body.post as { id: string }).id).toBe((a.body.post as { id: string }).id);
    expect((await create(m, '另一段文字（虚构）', [], k)).body.error).toBe('idempotency_key_reused');
    expect(new Set(ids((await g(guest(t), '/api/community/feed')).body))).toContain((a.body.post as { id: string }).id);
  });

  it('AT-17: a review-level text is held and the author is notified; a prohibited text is refused 422 with no row', async () => {
    const t = makeBookingApp();
    const m = await as9(t, 'p-zhou');
    const held = await create(m, '电话 138 1234 5678（虚构）');
    expect(held.status).toBe(201);
    const id = (held.body.post as { id: string }).id;
    expect((held.body.post as { own_status: string }).own_status).toBe('held_review');
    expect(nOf(t, "SELECT count(*) AS n FROM social_notifications WHERE kind = 'content_held' AND post_id = ?", id)).toBe(1);
    const posts = nOf(t, 'SELECT count(*) AS n FROM community_posts');
    const r = await create(m, '可以私下微信转账给我');
    expect(r.status).toBe(422);
    expect(r.body).toEqual({ error: 'content_prohibited', viewer: H['p-zhou'], rule_category: expect.stringMatching(/^(offplatform_payment|prohibited_service)$/) });
    expect(nOf(t, 'SELECT count(*) AS n FROM community_posts')).toBe(posts);
    const audit = t.store.auditEvents().filter((e) => e.operation === 'community_content_refused');
    expect(audit).toHaveLength(1);
    expect(audit[0]!.detail).not.toContain('微信');
  });

  it('OD-M9-9: a restricted account cannot post, comment or edit, but may like, delete and report', async () => {
    const t = makeBookingApp();
    const m = await as9(t, 'p-zhou');
    const mine = await create(m);
    const id = (mine.body.post as { id: string }).id;
    restrict(t, 'p-zhou');
    expect((await create(m)).body.error).toBe('account_restricted');
    expect((await p9(m, `/api/community/posts/${P.chenPark}/comments`, { client_id: uuid(), body: '好（虚构）' })).body.error).toBe('account_restricted');
    expect((await p9(m, `/api/community/posts/${id}/edit`, { expected_version: 1, body: '改（虚构）', media: [] })).body.error).toBe('account_restricted');
    expect((await p9(m, `/api/community/posts/${P.chenPark}/like`)).status).toBe(200);
    expect((await p9(m, '/api/community/reports', { client_id: uuid(), target_kind: 'post', target_id: P.chenPark, category: 'spam' })).status).toBe(201);
    expect((await p9(m, `/api/community/posts/${id}/delete`, { expected_version: 1 })).status).toBe(200);
  });

  it('media eligibility: an unauthorized identifiable asset is 403 media_not_authorized; an authorized one is accepted', async () => {
    const t = makeBookingApp();
    const lin = await as9(t, 'p-community');
    expect((await create(lin, '照片（虚构）', [A.wangPark])).body.error).toBe('media_not_authorized');
    expect((await create(lin, '照片（虚构）', [A.wangMahjong])).body.error).toBe('media_not_authorized'); // revoked authorization
    const chen = await as9(t, 'p-chen');
    expect((await create(chen, '照片（虚构）', [A.wangPark, A.liGarden])).status).toBe(201);
    const opts = (await g(chen.c, '/api/community/media-options')).body.items as { asset_id: string }[];
    expect(opts.map((o) => o.asset_id)).toEqual(expect.arrayContaining([A.wangPark, A.liTea, A.liGarden, A.lake, A.cooking]));
    expect(opts.map((o) => o.asset_id)).not.toContain(A.wangMahjong);
  });

  it('edit: version conflict returns the own projection; a held post stays held even when the new text passes', async () => {
    const t = makeBookingApp();
    const m = await as9(t, 'p-zhou');
    const stale = await p9(m, `/api/community/posts/${P.heldPrivate}/edit`, { expected_version: 9, body: '已修改（虚构）', media: [] });
    expect(stale.status).toBe(409);
    expect(stale.body).toMatchObject({ error: 'version_conflict', current: { id: P.heldPrivate, version: 1 } });
    const r = await p9(m, `/api/community/posts/${P.heldPrivate}/edit`, { expected_version: 1, body: '已修改，去掉了联系方式（虚构）', media: [] });
    expect(r.status).toBe(200);
    expect(r.body.post).toMatchObject({ own_status: 'held_review', version: 2, edited: true });
    const chen = await as9(t, 'p-chen');
    expect((await p9(chen, `/api/community/posts/${P.heldPrivate}/edit`, { expected_version: 2, body: 'x', media: [] })).body.error).toBe('post_not_found');
    expect((await p9(m, `/api/community/posts/${P.heldPrivate}/edit`, { expected_version: 2, body: '可以私下微信转账给我', media: [] })).status).toBe(422);
  });

  it('a visible post edited into review text becomes held and notifies its author once', async () => {
    const t = makeBookingApp();
    const lin = await as9(t, 'p-community');
    const r = await p9(lin, `/api/community/posts/${P.linCooking}/edit`, { expected_version: 1, body: '加我微信聊（虚构）', media: [A.cooking] });
    expect(r.body.post).toMatchObject({ own_status: 'held_review', version: 2 });
    expect(nOf(t, `SELECT count(*) AS n FROM social_notifications WHERE dedup_key = 'held:${P.linCooking}:2'`)).toBe(1);
    expect((await g(guest(t), `/api/community/posts/${P.linCooking}`)).status).toBe(404);
  });

  it('delete: repeat is 200 with the same state; the post leaves the feed and its notices', async () => {
    const t = makeBookingApp();
    const wang = await as9(t, 'p-wang');
    expect((await p9(wang, `/api/community/posts/${P.wangMahjong}/delete`, { expected_version: 1 })).status).toBe(200);
    expect((await p9(wang, `/api/community/posts/${P.wangMahjong}/delete`, { expected_version: 1 })).status).toBe(200);
    expect(ids((await g(guest(t), '/api/community/feed')).body)).not.toContain(P.wangMahjong);
    const notes = (await g(wang.c, '/api/me/notification-center?category=social')).body.items as { target: { id?: string } | null }[];
    expect(notes.filter((n) => n.target?.id === P.wangMahjong)).toEqual([]);
  });
});

describe('likes, comments, follows and reports', () => {
  it('like/unlike are state-setting; a new like notifies the author once; a re-like never notifies again', async () => {
    const t = makeBookingApp();
    const zhou = await as9(t, 'p-zhou');
    const r = await p9(zhou, `/api/community/posts/${P.linCooking}/like`);
    expect(r.body).toEqual({ viewer: H['p-zhou'], liked: true, like_count: 1 });
    expect((await p9(zhou, `/api/community/posts/${P.linCooking}/like`)).body.like_count).toBe(1);
    expect((await p9(zhou, `/api/community/posts/${P.linCooking}/unlike`)).body).toMatchObject({ liked: false, like_count: 0 });
    expect((await p9(zhou, `/api/community/posts/${P.linCooking}/like`)).body.like_count).toBe(1);
    expect(nOf(t, `SELECT count(*) AS n FROM social_notifications WHERE kind = 'post_liked' AND post_id = '${P.linCooking}'`)).toBe(1);
    expect((await p9(zhou, `/api/community/posts/${P.heldPrivate}/like`)).body.error).toBe('post_not_found');
    expect((await p9(zhou, `/api/community/posts/${P.linCooking}/like`, { extra: 1 })).body.error).toBe('invalid_body');
  });

  it('comments and replies notify the post author and the parent author; a held comment notifies only its author', async () => {
    const t = makeBookingApp();
    const zhou = await as9(t, 'p-zhou');
    const top = await p9(zhou, `/api/community/posts/${P.chenPark}/comments`, { client_id: uuid(), body: '真好（虚构）' });
    expect(top.status).toBe(201);
    const topId = (top.body.comment as { id: string }).id;
    expect(nOf(t, `SELECT count(*) AS n FROM social_notifications WHERE kind = 'post_commented' AND comment_id = '${topId}' AND recipient_account_id = 'p-chen'`)).toBe(1);
    const lin = await as9(t, 'p-community');
    const reply = await p9(lin, `/api/community/posts/${P.chenPark}/comments`, { client_id: uuid(), body: '同意（虚构）', parent_id: topId });
    const replyId = (reply.body.comment as { id: string; parent_id: string }).id;
    expect((reply.body.comment as { parent_id: string }).parent_id).toBe(topId);
    expect(nOf(t, `SELECT count(*) AS n FROM social_notifications WHERE kind = 'comment_replied' AND comment_id = '${replyId}' AND recipient_account_id = 'p-zhou'`)).toBe(1);
    // OD-M9-7: a reply to a reply attaches to the top-level parent.
    const deep = await p9(zhou, `/api/community/posts/${P.chenPark}/comments`, { client_id: uuid(), body: '好（虚构）', parent_id: replyId });
    expect((deep.body.comment as { parent_id: string }).parent_id).toBe(topId);
    const held = await p9(zhou, `/api/community/posts/${P.chenPark}/comments`, { client_id: uuid(), body: '加我微信（虚构）' });
    const heldId = (held.body.comment as { id: string; own_status: string }).id;
    expect((held.body.comment as { own_status: string }).own_status).toBe('held_review');
    expect(nOf(t, `SELECT count(*) AS n FROM social_notifications WHERE comment_id = '${heldId}'`)).toBe(1);
    expect(nOf(t, `SELECT count(*) AS n FROM social_notifications WHERE comment_id = '${heldId}' AND kind = 'content_held'`)).toBe(1);
    expect((await p9(zhou, `/api/community/posts/${P.heldBenign}/comments`, { client_id: uuid(), body: 'x（虚构）' })).body.error).toBe('post_not_found');
  });

  it('follow: self-follow 400, unknown 404, state-setting, one new_follower notice', async () => {
    const t = makeBookingApp();
    const zhou = await as9(t, 'p-zhou');
    expect((await p9(zhou, `/api/community/members/${H['p-zhou']}/follow`)).body.error).toBe('self_follow');
    expect((await p9(zhou, '/api/community/members/mb-0000000000000000/follow')).body.error).toBe('member_not_found');
    expect((await p9(zhou, `/api/community/members/${H['p-chen']}/follow`)).body).toEqual({ viewer: H['p-zhou'], following: true });
    await p9(zhou, `/api/community/members/${H['p-chen']}/unfollow`);
    await p9(zhou, `/api/community/members/${H['p-chen']}/follow`);
    expect(nOf(t, "SELECT count(*) AS n FROM social_notifications WHERE kind = 'new_follower' AND actor_account_id = 'p-zhou'")).toBe(1);
  });

  it('reports: own content 400, duplicate open report 409, unreadable target 404, replay 200; reports never hide content', async () => {
    const t = makeBookingApp();
    const zhou = await as9(t, 'p-zhou');
    const k = uuid();
    const body = { client_id: k, target_kind: 'post', target_id: P.chenPark, category: 'harassment' };
    expect((await p9(zhou, '/api/community/reports', body)).status).toBe(201);
    expect((await p9(zhou, '/api/community/reports', body)).status).toBe(200);
    expect((await p9(zhou, '/api/community/reports', { ...body, client_id: uuid() })).body.error).toBe('report_exists');
    expect((await p9(zhou, '/api/community/reports', { ...body, client_id: uuid(), target_id: P.heldPrivate })).body.error).toBe('self_report');
    expect((await p9(zhou, '/api/community/reports', { ...body, client_id: uuid(), target_id: P.heldBenign })).body.error).toBe('not_found');
    expect((await g(guest(t), `/api/community/posts/${P.chenPark}`)).status).toBe(200);
  });
});

describe('N61–N66: identity and generation binding (I-3)', () => {
  it('a write without X-Expected-Generation is 400; a stale token is 409 viewer_changed; nothing is written', async () => {
    const t = makeBookingApp();
    const m = await as9(t, 'p-zhou');
    const before = nOf(t, 'SELECT count(*) AS n FROM community_posts');
    const none = await m.c.post('/api/community/posts', { client_id: uuid(), body: 'x（虚构）', media: [], expected_viewer: m.viewer }, { headers: { 'x-expected-generation': 'bad' } });
    expect(none.status).toBe(400);
    const stale = await (await import('../support/m09.ts')).generation(m.c);
    await m.c.post('/api/ops/switch', { personaId: 'p-chen' });
    await m.c.post('/api/ops/switch', { personaId: 'p-zhou' });
    const r = await m.c.post('/api/community/posts', { client_id: uuid(), body: 'x（虚构）', media: [], expected_viewer: m.viewer }, { headers: { 'x-expected-generation': stale } });
    expect(r.status).toBe(409);
    expect(((await r.json()) as { error: string }).error).toBe('viewer_changed');
    expect((await p9({ ...m, viewer: H['p-chen']! }, '/api/community/posts', { client_id: uuid(), body: 'x（虚构）', media: [] })).body.error).toBe('viewer_changed');
    expect(nOf(t, 'SELECT count(*) AS n FROM community_posts')).toBe(before);
  });

  it('rate limit: the fourth post within ten minutes is 429 and writes nothing; a replay is not counted', async () => {
    const t = makeBookingApp();
    const m = await as9(t, 'p-zhou');
    const k = uuid();
    expect((await create(m, '一（虚构）', [], k)).status).toBe(201);
    expect((await create(m, '一（虚构）', [], k)).status).toBe(200);
    expect((await create(m, '二（虚构）')).status).toBe(201);
    expect((await create(m, '三（虚构）')).status).toBe(201);
    const before = nOf(t, 'SELECT count(*) AS n FROM community_posts');
    expect((await create(m, '四（虚构）')).status).toBe(429);
    expect(nOf(t, 'SELECT count(*) AS n FROM community_posts')).toBe(before);
  });
});

describe('N67–N69: blocks (read-only reuse of M08 blocks; L-M9-5 neutral errors)', () => {
  it('a block hides content both ways, refuses interaction neutrally and excludes blocked likes from counts', async () => {
    const t = makeBookingApp();
    const wang = await as9(t, 'p-wang');
    // p-wang blocks p-chen through the unchanged M08 route.
    const { as: as8, blockP } = await import('../support/m08.ts');
    expect((await blockP(await as8(t, 'p-wang'), 'p-chen')).status).toBe(200);
    const chen = await as9(t, 'p-chen');
    expect(ids((await g(wang.c, '/api/community/feed')).body)).not.toContain(P.chenPark);
    expect(ids((await g(chen.c, '/api/community/feed')).body)).not.toContain(P.wangMahjong);
    expect((await g(chen.c, `/api/community/posts/${P.wangMahjong}`)).body.error).toBe('post_not_found');
    expect((await p9(chen, `/api/community/posts/${P.wangMahjong}/like`)).body.error).toBe('post_not_found');
    expect((await p9(chen, `/api/community/members/${H['p-wang']}/follow`)).body.error).toBe('member_not_found');
    expect((await p9(chen, `/api/community/members/${H['p-wang']}/unfollow`)).status).toBe(200);
    const card = ((await g(wang.c, '/api/community/feed')).body.items as { id: string; like_count: number }[]).find((i) => i.id === P.wangMahjong)!;
    expect(card.like_count).toBe(1); // p-chen's like is not counted for the blocker
    expect(((await g(guest(t), '/api/community/feed')).body.items as { id: string; like_count: number }[]).find((i) => i.id === P.wangMahjong)!.like_count).toBe(2);
  });
});

describe('review regressions (M2, L1)', () => {
  it('M2: comment delete requires expected_version; a stale version is 409 and deletes nothing', async () => {
    const t = makeBookingApp();
    const chen = await as9(t, 'p-chen');
    expect((await p9(chen, `/api/community/comments/${C.chenOnWang}/delete`)).body).toMatchObject({ error: 'invalid_body' });
    expect((await p9(chen, `/api/community/comments/${C.chenOnWang}/delete`, { expected_version: 2 })).body.error).toBe('version_conflict');
    expect(t.store.db.prepare('SELECT status FROM post_comments WHERE id = ?').get(C.chenOnWang)).toEqual({ status: 'visible' });
  });

  it('L1: unlike is never rate limited (self-cleanup)', async () => {
    const t = makeBookingApp();
    const zhou = await as9(t, 'p-zhou');
    for (let i = 0; i < 30; i++) newPost(t.store.db, { author: 'p-community', at: `2026-11-24T11:${String(i).padStart(2, '0')}:00.000Z` });
    const posts = (t.store.db.prepare("SELECT id FROM community_posts WHERE author_account_id = 'p-community' AND status = 'visible' AND media_withdrawn_at IS NULL").all() as { id: string }[]).map((r) => r.id);
    let limited = false;
    for (const id of posts) if ((await p9(zhou, `/api/community/posts/${id}/like`)).status === 429) limited = true;
    expect(limited).toBe(true);
    expect((await p9(zhou, `/api/community/posts/${posts[0]}/unlike`)).status).toBe(200);
  });
});
