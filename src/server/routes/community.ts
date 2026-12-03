// M09 Batch 2 (AUTH-M09-B2; M09_PLAN.md §C, §D, §D.2, §E.4): the community API. A thin HTTP layer over
// src/store/community.ts. Identity comes only from the session. Guests (no acting account) read; every
// mutation is generation-bound through the imported, unchanged M08 `liveIdentity` (I-3) and answers a guest
// with 401 `login_required`. Responses carry `viewer` (the caller's own `mb-` handle, or null for a guest).
import { type Context, Hono } from 'hono';
import {
  CommunityLimiter,
  commentProjection,
  comments,
  createComment,
  createPost,
  deleteComment,
  deletePost,
  editPost,
  feed,
  fileContentReport,
  memberProfile,
  ownPost,
  ownPosts,
  parseComment,
  parseCreatePost,
  parseEditPost,
  parseEmpty,
  parseReport,
  parseVersionOnly,
  postDetail,
  type RateAction,
  readQuery,
  setFollow,
  setLike,
  commentRow,
} from '../../store/community.ts';
import { isVersion, mediaOptions, type Refusal } from '../../store/media-auth.ts';
import type { AppEnv, AppServices } from '../app.ts';
import { liveIdentity, queryEntries, type Who } from './messages.ts';

const STATUS: Record<string, 400 | 401 | 403 | 404 | 409 | 422 | 429> = {
  invalid_body: 400,
  invalid_query: 400,
  invalid_cursor: 400,
  invalid_filter: 400,
  generation_required: 400,
  self_follow: 400,
  self_report: 400,
  finding_required: 400,
  login_required: 401,
  no_persona: 401,
  account_restricted: 403,
  media_not_authorized: 403,
  interaction_not_allowed: 403,
  not_recipient_self: 403,
  not_authorized_for_recipient: 403,
  publisher_not_eligible: 403,
  not_moderator: 403,
  conflict_of_interest: 403,
  forbidden: 403,
  not_found: 404,
  post_not_found: 404,
  comment_not_found: 404,
  member_not_found: 404,
  publisher_not_found: 404,
  viewer_changed: 409,
  version_conflict: 409,
  idempotency_key_reused: 409,
  authorization_exists: 409,
  report_exists: 409,
  invalid_transition: 409,
  recipient_has_account: 409,
  content_prohibited: 422,
  rate_limited: 429,
};

/** {error, viewer[, field][, current][, rule_category]}; 401 is always `login_required` with no viewer; an unknown code is a 500. */
export function m09Fail(c: Context, viewer: string | null, e: Refusal & { rule_category?: string }, status?: 400 | 403 | 404 | 409 | 422) {
  const s = status ?? STATUS[e.error];
  if (s === undefined) return c.json({ error: 'server_error' }, 500);
  if (s === 401) return c.json({ error: 'login_required' }, 401);
  const body: Record<string, unknown> = { error: e.error, viewer };
  if (e.field !== undefined) body.field = e.field;
  if (e.current !== undefined) body.current = e.current;
  if (e.rule_category !== undefined) body.rule_category = e.rule_category;
  return c.json(body, s);
}
export const loginRequired = (c: Context) => c.json({ error: 'login_required' }, 401);

/**
 * The M09 account-write wrapper around the unchanged `liveIdentity`: a guest → 401 login_required; then the
 * M08 body read and re-resolution (401 replaced session → login_required; 409 viewer_changed; 400
 * generation_required / expected_viewer). Returns the FRESH identity and the body.
 */
export function m09Identity(services: Pick<AppServices, 'store' | 'sessions'>, onEpoch: (e: string) => void) {
  const { who, writeBody } = liveIdentity(services, onEpoch);
  async function write(c: Context<AppEnv>): Promise<{ ok: true; w: Who; body: Record<string, unknown> } | { ok: false; res: Response }> {
    const start = who(c);
    if (!start) return { ok: false, res: loginRequired(c) };
    const r = await writeBody(c, start);
    if (!r.ok) return { ok: false, res: r.res.status === 401 ? loginRequired(c) : r.res };
    return { ok: true, w: r.w, body: r.body };
  }
  return { who, write };
}

export function communityRoutes({ store, sessions, now, realNow }: AppServices) {
  const routes = new Hono<AppEnv>();
  const limiter = new CommunityLimiter(realNow);
  const { who, write } = m09Identity({ store, sessions }, (e) => limiter.syncEpoch(e));
  const writer = (w: Who) => ({ store, caller: w.account.id, now: new Date(now()) });
  const viewerOf = (c: Context<AppEnv>) => {
    const w = who(c);
    return { w, id: w?.account.id ?? null, viewer: w?.viewer ?? null };
  };
  const q = (c: Context, allowed: readonly string[]) => readQuery(queryEntries(c), allowed);
  const rate = (w: Who, a: RateAction) => limiter.allows(w.account.id, a);
  const counted = (w: Who, a: RateAction) => limiter.record(w.account.id, a);

  // ---- Reads -----------------------------------------------------------------------------------------------

  routes.get('/feed', (c) => {
    const v = viewerOf(c);
    const query = q(c, ['filter', 'cursor']);
    if (!query) return m09Fail(c, v.viewer, { ok: false, error: 'invalid_query' });
    const filter = query.filter ?? 'all';
    if (filter !== 'all' && filter !== 'following') return m09Fail(c, v.viewer, { ok: false, error: 'invalid_filter' });
    if (filter === 'following' && v.id === null) return loginRequired(c);
    const page = feed(store, v.id, filter, query.cursor);
    if (page === 'invalid_cursor') return m09Fail(c, v.viewer, { ok: false, error: 'invalid_cursor' });
    return c.json({ viewer: v.viewer, ...page });
  });

  routes.get('/posts/:id', (c) => {
    const v = viewerOf(c);
    if (!q(c, []) ) return m09Fail(c, v.viewer, { ok: false, error: 'invalid_query' });
    const post = postDetail(store, v.id, c.req.param('id'));
    return post ? c.json({ viewer: v.viewer, post }) : m09Fail(c, v.viewer, { ok: false, error: 'post_not_found' });
  });

  routes.get('/posts/:id/comments', (c) => {
    const v = viewerOf(c);
    const query = q(c, ['cursor']);
    if (!query) return m09Fail(c, v.viewer, { ok: false, error: 'invalid_query' });
    const page = comments(store, v.id, c.req.param('id'), query.cursor);
    if (page === undefined) return m09Fail(c, v.viewer, { ok: false, error: 'post_not_found' });
    if (page === 'invalid_cursor') return m09Fail(c, v.viewer, { ok: false, error: 'invalid_cursor' });
    return c.json({ viewer: v.viewer, ...page });
  });

  routes.get('/members/:handle', (c) => {
    const v = viewerOf(c);
    const query = q(c, ['cursor']);
    if (!query) return m09Fail(c, v.viewer, { ok: false, error: 'invalid_query' });
    const m = memberProfile(store, v.id, c.req.param('handle'), query.cursor);
    if (m === undefined) return m09Fail(c, v.viewer, { ok: false, error: 'member_not_found' });
    if (m === 'invalid_cursor') return m09Fail(c, v.viewer, { ok: false, error: 'invalid_cursor' });
    return c.json({ viewer: v.viewer, ...m });
  });

  routes.get('/media-options', (c) => {
    const w = who(c);
    if (!w) return loginRequired(c);
    if (!q(c, [])) return m09Fail(c, w.viewer, { ok: false, error: 'invalid_query' });
    return c.json({ viewer: w.viewer, items: mediaOptions(store, w.account.id) });
  });

  routes.get('/me/posts', (c) => {
    const w = who(c);
    if (!w) return loginRequired(c);
    const query = q(c, ['cursor']);
    if (!query) return m09Fail(c, w.viewer, { ok: false, error: 'invalid_query' });
    const page = ownPosts(store, w.account.id, query.cursor);
    if (page === 'invalid_cursor') return m09Fail(c, w.viewer, { ok: false, error: 'invalid_cursor' });
    return c.json({ viewer: w.viewer, ...page });
  });

  // ---- Posts -----------------------------------------------------------------------------------------------

  routes.post('/posts', async (c) => {
    const r = await write(c);
    if (!r.ok) return r.res;
    const p = parseCreatePost(r.body);
    if (!p.ok) return m09Fail(c, r.w.viewer, p);
    const res = createPost(writer(r.w), p.v, rate(r.w, 'create'));
    if (!res.ok) return m09Fail(c, r.w.viewer, res);
    if (res.refused !== undefined) return m09Fail(c, r.w.viewer, { ok: false, error: 'content_prohibited', rule_category: res.refused });
    if (!res.replay) counted(r.w, 'create');
    return c.json({ viewer: r.w.viewer, post: ownPost(store, res.post) }, res.replay ? 200 : 201);
  });

  routes.post('/posts/:id/edit', async (c) => {
    const r = await write(c);
    if (!r.ok) return r.res;
    const p = parseEditPost(r.body);
    if (!p.ok) return m09Fail(c, r.w.viewer, p);
    const res = editPost(writer(r.w), c.req.param('id'), p.v, rate(r.w, 'edit'));
    if (!res.ok) return m09Fail(c, r.w.viewer, res);
    if (res.refused !== undefined) return m09Fail(c, r.w.viewer, { ok: false, error: 'content_prohibited', rule_category: res.refused });
    counted(r.w, 'edit');
    return c.json({ viewer: r.w.viewer, post: ownPost(store, res.post) });
  });

  routes.post('/posts/:id/delete', async (c) => {
    const r = await write(c);
    if (!r.ok) return r.res;
    const p = parseVersionOnly(r.body);
    if (!p.ok) return m09Fail(c, r.w.viewer, p);
    const res = deletePost(writer(r.w), c.req.param('id'), p.expectedVersion);
    if (!res.ok) return m09Fail(c, r.w.viewer, res);
    if (res.refused !== undefined) return m09Fail(c, r.w.viewer, { ok: false, error: 'server_error' });
    return c.json({ viewer: r.w.viewer, post: { id: res.post.id, own_status: res.post.status, version: res.post.version } });
  });

  for (const [path, liked] of [['like', true], ['unlike', false]] as const) {
    routes.post(`/posts/:id/${path}`, async (c) => {
      const r = await write(c);
      if (!r.ok) return r.res;
      const p = parseEmpty(r.body);
      if (!p.ok) return m09Fail(c, r.w.viewer, p);
      const res = setLike(writer(r.w), c.req.param('id'), liked, rate(r.w, 'like'));
      if (!res.ok) return m09Fail(c, r.w.viewer, res);
      if (res.changed && liked) counted(r.w, 'like');
      return c.json({ viewer: r.w.viewer, liked: res.liked, like_count: res.like_count });
    });
  }

  // ---- Comments ---------------------------------------------------------------------------------------------

  routes.post('/posts/:id/comments', async (c) => {
    const r = await write(c);
    if (!r.ok) return r.res;
    const p = parseComment(r.body);
    if (!p.ok) return m09Fail(c, r.w.viewer, p);
    const res = createComment(writer(r.w), c.req.param('id'), p.v, rate(r.w, 'comment'));
    if (!res.ok) return m09Fail(c, r.w.viewer, res);
    if (res.refused !== undefined) return m09Fail(c, r.w.viewer, { ok: false, error: 'content_prohibited', rule_category: res.refused });
    if (!res.replay) counted(r.w, 'comment');
    return c.json({ viewer: r.w.viewer, comment: commentProjection(res.comment) }, res.replay ? 200 : 201);
  });

  routes.post('/comments/:id/delete', async (c) => {
    const r = await write(c);
    if (!r.ok) return r.res;
    const b = r.body;
    const keys = Object.keys(b);
    if (keys.some((k) => k !== 'expected_viewer' && k !== 'expected_version') || (b.expected_version !== undefined && !isVersion(b.expected_version)))
      return m09Fail(c, r.w.viewer, { ok: false, error: 'invalid_body', field: 'body' });
    // `expected_version` is optional (§E.4 lists `{}`); without it the current version of the caller's own comment is used.
    const own = commentRow(store, c.req.param('id'));
    const version = (b.expected_version as number | undefined) ?? (own && own.author_account_id === r.w.account.id ? own.version : 0);
    const res = deleteComment(writer(r.w), c.req.param('id'), version);
    if (!res.ok) return m09Fail(c, r.w.viewer, res);
    if (res.refused !== undefined) return m09Fail(c, r.w.viewer, { ok: false, error: 'server_error' });
    return c.json({ viewer: r.w.viewer, comment: commentProjection(res.comment) });
  });

  // ---- Follows and reports -----------------------------------------------------------------------------------

  for (const [path, follow] of [['follow', true], ['unfollow', false]] as const) {
    routes.post(`/members/:handle/${path}`, async (c) => {
      const r = await write(c);
      if (!r.ok) return r.res;
      const p = parseEmpty(r.body);
      if (!p.ok) return m09Fail(c, r.w.viewer, p);
      const res = setFollow(writer(r.w), c.req.param('handle'), follow, rate(r.w, 'follow'));
      if (!res.ok) return m09Fail(c, r.w.viewer, res);
      if (res.changed && follow) counted(r.w, 'follow');
      return c.json({ viewer: r.w.viewer, following: res.following });
    });
  }

  routes.post('/reports', async (c) => {
    const r = await write(c);
    if (!r.ok) return r.res;
    const p = parseReport(r.body);
    if (!p.ok) return m09Fail(c, r.w.viewer, p);
    const res = fileContentReport(writer(r.w), p.v, rate(r.w, 'report'));
    if (!res.ok) return m09Fail(c, r.w.viewer, res);
    if (!res.replay) counted(r.w, 'report');
    return c.json({ viewer: r.w.viewer, report: { id: res.id } }, res.replay ? 200 : 201);
  });

  return routes;
}
