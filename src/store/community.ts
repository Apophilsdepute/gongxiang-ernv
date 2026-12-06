// M09 Batch 2 (AUTH-M09-B2; M09_PLAN.md §C.1, §C.3, §C.4, §D, §E.4, §E.5; final clarifications 1, 2, 4): the
// trusted community store. Identity is always the server-derived caller; bodies never carry an actor.
//
// - Readability is ONE predicate (`readablePost`): visible, not media-withdrawn, an author visible to the
//   viewer (no block either way) and every current asset LIVE-servable for the author. Feed, detail,
//   comments, profiles, counts, notifications and the media route all use it.
// - Every mutation runs in `transactionStrict` (BEGIN IMMEDIATE) and re-reads restriction, visibility,
//   blocks, media authorization and versions inside the transaction. Refusals roll back; a prohibited text
//   commits ONLY its audit event (`community_content_refused`, ids and rule ids, never the body).
// - A post revision's media rows are verified complete (= media_count) before COMMIT.
// - Notifications are written in the event's transaction, only while the target is in the state the kind
//   describes (deferred Batch 1 review item): content_held only for a held target, post_liked only for an
//   active like, post_commented / comment_replied only for a visible comment.
// - The moderator conflict of interest is historical (§C.3) and checked before existence.
import { levelBadgeOf } from './rewards.ts';
import {
  COMMENT_BODY_MAX,
  type CommentStatus,
  commentTransition,
  type CommunityPostRow,
  CONTENT_REPORT_CATEGORIES,
  type ContentReportCategory,
  clearsWithdrawal,
  decodeFeedCursor,
  encodeFeedCursor,
  eventOf,
  FEED_PAGE_SIZE,
  FINDINGS,
  isPubliclyReadable,
  missingAcknowledgements,
  MOD_ACTIONS,
  type ModAction,
  normalizeCommentBody,
  normalizePostBody,
  POST_ID_RE,
  POST_MEDIA_MAX,
  type PostCommentRow,
  type PostStatus,
  postTransition,
  PROTECTED_REPORT_CATEGORIES,
  REMOVE_REASONS,
  type RemoveReason,
  COMMENT_ID_RE,
} from '../domain/community.ts';
import { PROTECTED_RULE_IDS, refusalCategory, screenCommunityText, STORABLE_RULE_IDS } from '../domain/community-screening.ts';
import { catalogEntry, SYNTHETIC_LABEL } from '../domain/media-catalog.ts';
import { IDEMPOTENCY_KEY_RE } from '../domain/booking.ts';
import { dedupKey, type SocialKind } from '../domain/notification-center.ts';
import { capabilitiesOf } from '../domain/verification.ts';
import type { Store } from './db.ts';
import { assetFacts, ineligibleFor, isoOf, isVersion, newId, onlyKeys, type Refusal, refuse, servableFor } from './media-auth.ts';
import { accountOfHandle, handleOf, isModerator, pairBlocks } from './messaging.ts';
import { appendAudit } from './schema.ts';
import { onReportFiledInTx } from './enforcement.ts';

export type W = { store: Store; caller: string; now: Date };
const at = (w: { now: Date }, ...floors: string[]) => floors.reduce((m, f) => (f > m ? f : m), isoOf(w.now));
const MEDIA_RE = /^ma-[0-9a-f]{16}$/;

// ---- Identity, blocks, visibility --------------------------------------------------------------------------

const isAccount = (store: Store, id: string) => (store.db.prepare("SELECT 1 FROM personas WHERE id = ? AND kind = 'account'").get(id) as unknown) !== undefined;
export function blockedEither(store: Store, a: string, b: string): boolean {
  if (a === b) return false;
  const x = pairBlocks(store, a, b);
  return x.callerBlocksOther || x.otherBlocksCaller;
}
/** The account is a member with a handle, and (for a signed-in viewer) no block exists either way. */
export function actorVisible(store: Store, viewer: string | null, account: string): boolean {
  if (!isAccount(store, account) || handleOf(store, account) === undefined) return false;
  return viewer === null || !blockedEither(store, viewer, account);
}
// RW-B1 (OD-RW-6 V1, C1, Q6): the level badge in authorized author projections only; read live (immediate hide).
const authorOf = (store: Store, account: string) => ({ handle: handleOf(store, account)!, display_name: store.getPersona(account)?.display_name ?? '', level_badge: levelBadgeOf(store, account) });

export const postRow = (store: Store, id: string) =>
  POST_ID_RE.test(id) ? (store.db.prepare('SELECT * FROM community_posts WHERE id = ?').get(id) as CommunityPostRow | undefined) : undefined;
export const commentRow = (store: Store, id: string) =>
  COMMENT_ID_RE.test(id) ? (store.db.prepare('SELECT * FROM post_comments WHERE id = ?').get(id) as PostCommentRow | undefined) : undefined;
const revisionOf = (store: Store, p: Pick<CommunityPostRow, 'id' | 'current_rev'>, rev = p.current_rev) =>
  store.db.prepare('SELECT * FROM post_revisions WHERE post_id = ? AND rev = ?').get(p.id, rev) as { body: string; outcome: string; rule_ids: string; media_count: number; created_at: string };
export const mediaOf = (store: Store, postId: string, rev: number) =>
  (store.db.prepare('SELECT asset_id FROM post_media WHERE post_id = ? AND rev = ? ORDER BY position').all(postId, rev) as { asset_id: string }[]).map((m) => m.asset_id);

/** THE shared readability predicate (§C.1, §D I-1, I-4). */
export function readablePost(store: Store, viewer: string | null, p: CommunityPostRow): boolean {
  if (!isPubliclyReadable(p) || !actorVisible(store, viewer, p.author_account_id)) return false;
  return mediaOf(store, p.id, p.current_rev).every((a) => servableFor(store, a, p.author_account_id));
}
/** A comment is readable when visible, its author is visible to the viewer and its post is readable. */
export function readableComment(store: Store, viewer: string | null, c: PostCommentRow, post?: CommunityPostRow): boolean {
  const p = post ?? postRow(store, c.post_id);
  return c.status === 'visible' && !!p && actorVisible(store, viewer, c.author_account_id) && readablePost(store, viewer, p);
}

// ---- Projections ----------------------------------------------------------------------------------------------

const EXCERPT = 120;
const cut = (s: string, n: number) => [...s].slice(0, n).join('');
function mediaItems(store: Store, p: CommunityPostRow) {
  return mediaOf(store, p.id, p.current_rev).map((id) => {
    const e = catalogEntry(id);
    // I-5: an identifiable asset's catalogue title names its fictional subject, so projections show the neutral label.
    return { asset_id: id, kind: e?.kind ?? 'photo', title: e?.depicts_identifiable ? SYNTHETIC_LABEL : (e?.title ?? SYNTHETIC_LABEL) };
  });
}
function likeCount(store: Store, viewer: string | null, postId: string): number {
  const rows = store.db.prepare('SELECT account_id FROM post_likes WHERE post_id = ? AND active = 1').all(postId) as { account_id: string }[];
  return viewer === null ? rows.length : rows.filter((r) => !blockedEither(store, viewer, r.account_id)).length;
}
function commentCount(store: Store, viewer: string | null, p: CommunityPostRow): number {
  const rows = store.db.prepare("SELECT author_account_id FROM post_comments WHERE post_id = ? AND status = 'visible'").all(p.id) as { author_account_id: string }[];
  return rows.filter((r) => actorVisible(store, viewer, r.author_account_id)).length;
}
const likedBy = (store: Store, viewer: string, postId: string) => store.db.prepare('SELECT 1 FROM post_likes WHERE post_id = ? AND account_id = ? AND active = 1').get(postId, viewer) !== undefined;

/** PostCard (§E.4): guests get no `liked_by_me`. */
export function postCard(store: Store, viewer: string | null, p: CommunityPostRow) {
  const rev = revisionOf(store, p);
  return {
    id: p.id,
    author: authorOf(store, p.author_account_id),
    excerpt: cut(rev.body, EXCERPT),
    media: mediaItems(store, p),
    like_count: likeCount(store, viewer, p.id),
    comment_count: commentCount(store, viewer, p),
    ...(viewer === null ? {} : { liked_by_me: likedBy(store, viewer, p.id) }),
    published_at: p.published_at,
    edited: p.current_rev > 1,
  };
}
const removalReason = (store: Store, target: 'post' | 'comment', id: string) =>
  (
    store.db
      .prepare(`SELECT reason_code FROM content_decisions WHERE ${target === 'post' ? 'target_post_id' : 'target_comment_id'} = ? AND action = 'remove' ORDER BY created_at DESC, id DESC LIMIT 1`)
      .get(id) as { reason_code: RemoveReason } | undefined
  )?.reason_code ?? null;
/** The author's own view of a non-deleted post: status, overlay, version and the removal reason category only. */
export function ownPost(store: Store, p: CommunityPostRow) {
  const rev = revisionOf(store, p);
  return {
    id: p.id,
    author: authorOf(store, p.author_account_id),
    body: rev.body,
    media: mediaItems(store, p).map((m) => ({ ...m, shown: p.media_withdrawn_at === null && servableFor(store, m.asset_id, p.author_account_id) })),
    own_status: p.status,
    withdrawn: p.media_withdrawn_at !== null,
    removal_reason: p.status === 'removed' ? removalReason(store, 'post', p.id) : null,
    version: p.version,
    like_count: likeCount(store, p.author_account_id, p.id),
    comment_count: commentCount(store, p.author_account_id, p),
    published_at: p.published_at,
    edited: p.current_rev > 1,
  };
}

// ---- Cursors ----------------------------------------------------------------------------------------------------

const ISO_MS_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
export function encodeCursor(atIso: string, id: string): string {
  return Buffer.from(JSON.stringify([atIso, id]), 'utf8').toString('base64url');
}
/** Strict: canonical base64url of [ISO-ms, id matching idRe]; else null. */
export function decodeCursor(value: string, idRe: RegExp): { at: string; id: string } | null {
  if (!/^[A-Za-z0-9_-]{1,200}$/.test(value)) return null;
  let v: unknown;
  try {
    v = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  if (!Array.isArray(v) || v.length !== 2 || typeof v[0] !== 'string' || typeof v[1] !== 'string') return null;
  const [a, id] = v as [string, string];
  if (!ISO_MS_RE.test(a) || Number.isNaN(Date.parse(a)) || new Date(a).toISOString() !== a || !idRe.test(id)) return null;
  return encodeCursor(a, id) === value ? { at: a, id } : null;
}

/** Strict query parsing: only the listed keys, each at most once. Null = invalid. */
export function readQuery(entries: [string, string][], allowed: readonly string[]): Record<string, string> | null {
  const out: Record<string, string> = {};
  for (const [k, v] of entries) {
    if (!allowed.includes(k) || k in out) return null;
    out[k] = v;
  }
  return out;
}

// ---- Feed, detail, profile, own posts ------------------------------------------------------------------------------

type Page<T> = { items: T[]; next_cursor: string | null };
function pageReadable(store: Store, viewer: string | null, rows: CommunityPostRow[]): Page<ReturnType<typeof postCard>> {
  const items: ReturnType<typeof postCard>[] = [];
  let last: CommunityPostRow | undefined;
  let more = false;
  for (const p of rows) {
    if (!readablePost(store, viewer, p)) continue;
    if (items.length === FEED_PAGE_SIZE) {
      more = true;
      break;
    }
    items.push(postCard(store, viewer, p));
    last = p;
  }
  return { items, next_cursor: more && last ? encodeFeedCursor({ published_at: last.published_at, id: last.id }) : null };
}
const AFTER = "(published_at < ? OR (published_at = ? AND id < ?))";

export function feed(store: Store, viewer: string | null, filter: 'all' | 'following', cursor: string | undefined): Page<ReturnType<typeof postCard>> | 'invalid_cursor' {
  const c = cursor === undefined ? null : decodeFeedCursor(cursor);
  if (cursor !== undefined && !c) return 'invalid_cursor';
  const where = ["status = 'visible'", 'media_withdrawn_at IS NULL'];
  const args: string[] = [];
  if (filter === 'following') {
    where.push('author_account_id IN (SELECT followee_id FROM member_follows WHERE follower_id = ? AND active = 1)');
    args.push(viewer!);
  }
  if (c) {
    where.push(AFTER);
    args.push(c.published_at, c.published_at, c.id);
  }
  const rows = store.db.prepare(`SELECT * FROM community_posts WHERE ${where.join(' AND ')} ORDER BY published_at DESC, id DESC`).all(...args) as CommunityPostRow[];
  return pageReadable(store, viewer, rows);
}

/** Post detail: the readable projection, or the author's own view of a non-deleted post. Undefined = neutral 404. */
export function postDetail(store: Store, viewer: string | null, id: string) {
  const p = postRow(store, id);
  if (!p) return undefined;
  if (viewer !== null && p.author_account_id === viewer && p.status !== 'deleted') return { ...ownPost(store, p), liked_by_me: likedBy(store, viewer, p.id), mine: true };
  if (!readablePost(store, viewer, p)) return undefined;
  return { ...postCard(store, viewer, p), body: revisionOf(store, p).body, mine: false };
}

export function ownPosts(store: Store, viewer: string, cursor: string | undefined) {
  const c = cursor === undefined ? null : decodeFeedCursor(cursor);
  if (cursor !== undefined && !c) return 'invalid_cursor' as const;
  const rows = store.db
    .prepare(`SELECT * FROM community_posts WHERE author_account_id = ? AND status <> 'deleted'${c ? ` AND ${AFTER}` : ''} ORDER BY published_at DESC, id DESC LIMIT ?`)
    .all(...(c ? [viewer, c.published_at, c.published_at, c.id] : [viewer]), FEED_PAGE_SIZE + 1) as CommunityPostRow[];
  const items = rows.slice(0, FEED_PAGE_SIZE);
  const last = items.at(-1);
  return { items: items.map((p) => ownPost(store, p)), next_cursor: rows.length > FEED_PAGE_SIZE && last ? encodeFeedCursor({ published_at: last.published_at, id: last.id }) : null };
}

const followCount = (store: Store, viewer: string | null, col: 'follower_id' | 'followee_id', account: string) => {
  const other = col === 'follower_id' ? 'followee_id' : 'follower_id';
  const rows = store.db.prepare(`SELECT ${other} AS a FROM member_follows WHERE ${col} = ? AND active = 1`).all(account) as { a: string }[];
  return rows.filter((r) => actorVisible(store, viewer, r.a)).length;
};

export function memberProfile(store: Store, viewer: string | null, handle: string, cursor: string | undefined) {
  const account = accountOfHandle(store, handle);
  if (!account || !actorVisible(store, viewer, account)) return undefined;
  const c = cursor === undefined ? null : decodeFeedCursor(cursor);
  if (cursor !== undefined && !c) return 'invalid_cursor' as const;
  const rows = store.db
    .prepare(`SELECT * FROM community_posts WHERE author_account_id = ? AND status = 'visible' AND media_withdrawn_at IS NULL${c ? ` AND ${AFTER}` : ''} ORDER BY published_at DESC, id DESC`)
    .all(...(c ? [account, c.published_at, c.published_at, c.id] : [account])) as CommunityPostRow[];
  const page = pageReadable(store, viewer, rows);
  return {
    member: {
      handle,
      display_name: store.getPersona(account)?.display_name ?? '',
      follower_count: followCount(store, viewer, 'followee_id', account),
      following_count: followCount(store, viewer, 'follower_id', account),
      ...(viewer === null ? {} : { followed_by_me: store.db.prepare('SELECT 1 FROM member_follows WHERE follower_id = ? AND followee_id = ? AND active = 1').get(viewer, account) !== undefined, self: viewer === account }),
    },
    posts: page.items,
    next_cursor: page.next_cursor,
  };
}

// ---- Comments (§C.1 placeholder rule) ------------------------------------------------------------------------------

type CommentView =
  | { id: string; placeholder: true; replies: CommentView[] }
  | { id: string; author: { handle: string; display_name: string; level_badge: number | null }; body: string; at: string; mine: boolean; own_status?: CommentStatus; version?: number; replies: CommentView[] };
function commentView(store: Store, viewer: string | null, c: PostCommentRow, post: CommunityPostRow): CommentView | null {
  const own = viewer !== null && c.author_account_id === viewer && c.status !== 'deleted';
  if (!own && !readableComment(store, viewer, c, post)) return null;
  return {
    id: c.id,
    author: authorOf(store, c.author_account_id),
    body: c.body,
    at: c.created_at,
    mine: own,
    ...(own ? { own_status: c.status, version: c.version } : {}),
    replies: [],
  };
}

export function comments(store: Store, viewer: string | null, postId: string, cursor: string | undefined) {
  const p = postRow(store, postId);
  if (!p || !readablePost(store, viewer, p)) return undefined;
  const c = cursor === undefined ? null : decodeCursor(cursor, COMMENT_ID_RE);
  if (cursor !== undefined && !c) return 'invalid_cursor' as const;
  const tops = store.db
    .prepare(`SELECT * FROM post_comments WHERE post_id = ? AND parent_id IS NULL${c ? ' AND (created_at > ? OR (created_at = ? AND id > ?))' : ''} ORDER BY created_at ASC, id ASC`)
    .all(...(c ? [p.id, c.at, c.at, c.id] : [p.id])) as PostCommentRow[];
  const replyStmt = store.db.prepare('SELECT * FROM post_comments WHERE parent_id = ? ORDER BY created_at ASC, id ASC');
  const items: CommentView[] = [];
  let last: PostCommentRow | undefined;
  let more = false;
  for (const t of tops) {
    const replies = (replyStmt.all(t.id) as PostCommentRow[]).map((r) => commentView(store, viewer, r, p)).filter((x): x is CommentView => x !== null);
    const v = commentView(store, viewer, t, p);
    // §C.1: an unreadable top-level comment with a readable reply is the neutral placeholder; otherwise omitted.
    const shown: CommentView | null = v ? { ...v, replies } : replies.length > 0 ? { id: t.id, placeholder: true, replies } : null;
    if (!shown) continue;
    if (items.length === FEED_PAGE_SIZE) {
      more = true;
      break;
    }
    items.push(shown);
    last = t;
  }
  return { items, next_cursor: more && last ? encodeCursor(last.created_at, last.id) : null };
}

// ---- Body parsers -----------------------------------------------------------------------------------------------------

type BodyFail = { ok: false; error: 'invalid_body'; field: string };
const bad = (field: string): BodyFail => ({ ok: false, error: 'invalid_body', field });
const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const EV = 'expected_viewer';

function mediaList(x: unknown): string[] | null {
  if (!Array.isArray(x) || x.length > POST_MEDIA_MAX || !x.every((a) => typeof a === 'string' && MEDIA_RE.test(a)) || new Set(x).size !== x.length) return null;
  return x as string[];
}
export type PostInput = { clientId: string; body: string; media: string[] };
export function parseCreatePost(input: unknown): { ok: true; v: PostInput } | BodyFail {
  if (!isRecord(input) || !onlyKeys(input, ['client_id', 'body', 'media', EV])) return bad('body');
  if (typeof input.client_id !== 'string' || !IDEMPOTENCY_KEY_RE.test(input.client_id)) return bad('client_id');
  const b = normalizePostBody(input.body);
  if (!b.ok) return bad('body');
  const m = mediaList(input.media);
  return m ? { ok: true, v: { clientId: input.client_id, body: b.body, media: m } } : bad('media');
}
export function parseEditPost(input: unknown): { ok: true; v: { expectedVersion: number; body: string; media: string[] } } | BodyFail {
  if (!isRecord(input) || !onlyKeys(input, ['expected_version', 'body', 'media', EV])) return bad('body');
  if (!isVersion(input.expected_version)) return bad('expected_version');
  const b = normalizePostBody(input.body);
  if (!b.ok) return bad('body');
  const m = mediaList(input.media);
  return m ? { ok: true, v: { expectedVersion: input.expected_version, body: b.body, media: m } } : bad('media');
}
export function parseVersionOnly(input: unknown): { ok: true; expectedVersion: number } | BodyFail {
  if (!isRecord(input) || !onlyKeys(input, ['expected_version', EV])) return bad('body');
  return isVersion(input.expected_version) ? { ok: true, expectedVersion: input.expected_version } : bad('expected_version');
}
export function parseEmpty(input: unknown): { ok: true } | BodyFail {
  return isRecord(input) && onlyKeys(input, [EV]) ? { ok: true } : bad('body');
}
export function parseComment(input: unknown): { ok: true; v: { clientId: string; body: string; parentId: string | null } } | BodyFail {
  if (!isRecord(input) || !onlyKeys(input, ['client_id', 'body', EV], ['parent_id'])) return bad('body');
  if (typeof input.client_id !== 'string' || !IDEMPOTENCY_KEY_RE.test(input.client_id)) return bad('client_id');
  const b = normalizeCommentBody(input.body);
  if (!b.ok || [...b.body].length > COMMENT_BODY_MAX) return bad('body');
  const parent = input.parent_id;
  if (parent !== undefined && (typeof parent !== 'string' || !COMMENT_ID_RE.test(parent))) return bad('parent_id');
  return { ok: true, v: { clientId: input.client_id, body: b.body, parentId: (parent as string | undefined) ?? null } };
}
export function parseReport(input: unknown): { ok: true; v: { clientId: string; kind: 'post' | 'comment'; id: string; category: ContentReportCategory } } | BodyFail {
  if (!isRecord(input) || !onlyKeys(input, ['client_id', 'target_kind', 'target_id', 'category', EV])) return bad('body');
  if (typeof input.client_id !== 'string' || !IDEMPOTENCY_KEY_RE.test(input.client_id)) return bad('client_id');
  const kind = input.target_kind;
  if (kind !== 'post' && kind !== 'comment') return bad('target_kind');
  if (typeof input.target_id !== 'string' || !(kind === 'post' ? POST_ID_RE : COMMENT_ID_RE).test(input.target_id)) return bad('target_id');
  if (typeof input.category !== 'string' || !(CONTENT_REPORT_CATEGORIES as readonly string[]).includes(input.category)) return bad('category');
  return { ok: true, v: { clientId: input.client_id, kind, id: input.target_id, category: input.category as ContentReportCategory } };
}
export type DecideInput = { expectedVersion: number; action: ModAction; reason: RemoveReason | null; finding: 'false_positive' | null; ack: string[] };
export function parseDecide(input: unknown): { ok: true; v: DecideInput } | BodyFail {
  if (!isRecord(input) || !onlyKeys(input, ['expected_version', 'action', EV], ['reason_code', 'finding', 'ack_codes'])) return bad('body');
  if (!isVersion(input.expected_version)) return bad('expected_version');
  const action = input.action;
  if (typeof action !== 'string' || !(MOD_ACTIONS as readonly string[]).includes(action)) return bad('action');
  const reason = input.reason_code;
  if (action === 'remove') {
    if (typeof reason !== 'string' || !(REMOVE_REASONS as readonly string[]).includes(reason)) return bad('reason_code');
  } else if (reason !== undefined) return bad('reason_code');
  const finding = input.finding;
  if (finding !== undefined && !(FINDINGS as readonly unknown[]).includes(finding)) return bad('finding');
  const ack = input.ack_codes;
  const allowed = [...STORABLE_RULE_IDS, ...CONTENT_REPORT_CATEGORIES] as readonly string[];
  if (ack !== undefined && (!Array.isArray(ack) || ack.length > 20 || !ack.every((a) => typeof a === 'string' && allowed.includes(a)) || new Set(ack).size !== ack.length)) return bad('ack_codes');
  if (ack !== undefined && finding === undefined) return bad('ack_codes');
  return {
    ok: true,
    v: { expectedVersion: input.expected_version, action: action as ModAction, reason: (reason as RemoveReason | undefined) ?? null, finding: (finding as 'false_positive' | undefined) ?? null, ack: (ack as string[] | undefined) ?? [] },
  };
}

// ---- Notifications (written in the event's transaction) ---------------------------------------------------------------

/** Inserts a social notification unless its dedup key exists (repeats are idempotent; §F.2). */
export function notify(store: Store, n: { recipient: string; kind: SocialKind; actor: string | null; post: string | null; comment: string | null; key: string; at: string }): void {
  if (n.actor !== null && n.actor === n.recipient) return;
  if (store.db.prepare('SELECT 1 FROM social_notifications WHERE dedup_key = ?').get(n.key) !== undefined) return;
  store.db
    .prepare('INSERT INTO social_notifications (id, recipient_account_id, kind, actor_account_id, post_id, comment_id, dedup_key, created_at, read_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL)')
    .run(newId('sn'), n.recipient, n.kind, n.actor, n.post, n.comment, n.key, n.at);
}
/** Comment notices for a VISIBLE comment only (target-state check): post author, then the parent's author. */
function notifyComment(store: Store, c: PostCommentRow, atIso: string): void {
  if (c.status !== 'visible') return;
  const p = postRow(store, c.post_id)!;
  notify(store, { recipient: p.author_account_id, kind: 'post_commented', actor: c.author_account_id, post: p.id, comment: c.id, key: dedupKey.comment(c.id), at: atIso });
  if (c.parent_id !== null) {
    const parent = commentRow(store, c.parent_id)!;
    if (parent.author_account_id !== p.author_account_id)
      notify(store, { recipient: parent.author_account_id, kind: 'comment_replied', actor: c.author_account_id, post: p.id, comment: c.id, key: dedupKey.reply(c.id), at: atIso });
  }
}

// ---- Post writes ------------------------------------------------------------------------------------------------------

export type Refused = { ok: true; refused: string };
export type PostResult = { ok: true; refused?: undefined; replay: boolean; post: CommunityPostRow } | Refused | Refusal;

const refuseContent = (w: W, target: string | null, ruleIds: string[], atIso: string): Refused => {
  appendAudit(w.store.db, { actor: w.caller, operation: 'community_content_refused', detail: JSON.stringify({ target, rule_ids: ruleIds }), at: atIso });
  return { ok: true, refused: refusalCategory(ruleIds) };
};
const activeCaller = (store: Store, caller: string) => store.getAccountState(caller)?.status === 'active';

function writeRevision(store: Store, postId: string, rev: number, body: string, s: { outcome: string; rule_ids: string[]; rules_version: string }, media: string[], atIso: string): void {
  store.db
    .prepare('INSERT INTO post_revisions (post_id, rev, body, outcome, rule_ids, rules_version, media_count, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .run(postId, rev, body, s.outcome, JSON.stringify(s.rule_ids), s.rules_version, media.length, atIso);
  const ins = store.db.prepare('INSERT INTO post_media (post_id, rev, position, asset_id) VALUES (?, ?, ?, ?)');
  media.forEach((a, i) => ins.run(postId, rev, i, a));
  // Creation-transaction completeness (AUTH-M09-B2): the declared media are all present before COMMIT.
  if (mediaOf(store, postId, rev).length !== media.length) throw new Error('post revision media incomplete');
}

export function createPost(w: W, v: PostInput, rateOk: boolean): PostResult {
  const { store, caller } = w;
  return store.transactionStrict((): PostResult => {
    if (!activeCaller(store, caller)) return refuse('account_restricted');
    const prior = store.db.prepare('SELECT * FROM community_posts WHERE author_account_id = ? AND client_id = ?').get(caller, v.clientId) as CommunityPostRow | undefined;
    if (prior) {
      const r1 = revisionOf(store, prior, 1);
      const same = r1.body === v.body && JSON.stringify(mediaOf(store, prior.id, 1)) === JSON.stringify(v.media);
      return same ? { ok: true, replay: true, post: prior } : refuse('idempotency_key_reused');
    }
    if (ineligibleFor(store, caller, v.media).length > 0) return refuse('media_not_authorized');
    const atIso = at(w);
    const s = screenCommunityText(v.body);
    if (s.outcome === 'hold_prohibited') return refuseContent(w, null, s.rule_ids, atIso);
    if (!rateOk) return refuse('rate_limited');
    const id = newId('po');
    const status: PostStatus = s.outcome === 'pass' ? 'visible' : 'held_review';
    store.db
      .prepare('INSERT INTO community_posts (id, author_account_id, status, media_withdrawn_at, version, current_rev, client_id, created_at, published_at, updated_at) VALUES (?, ?, ?, NULL, 1, 1, ?, ?, ?, ?)')
      .run(id, caller, status, v.clientId, atIso, atIso, atIso);
    writeRevision(store, id, 1, v.body, s, v.media, atIso);
    if (status === 'held_review') notify(store, { recipient: caller, kind: 'content_held', actor: null, post: id, comment: null, key: dedupKey.held(id, 1), at: atIso });
    appendAudit(store.db, { actor: caller, operation: 'community_post_created', detail: JSON.stringify({ id, status, media: v.media.length }), at: atIso });
    return { ok: true, replay: false, post: postRow(store, id)! };
  });
}

/** Assets recorded in this post's takedowns (the pinned sets of the authorizations that took it down). */
const takedownAssets = (store: Store, postId: string) =>
  new Set(
    (
      store.db
        .prepare('SELECT DISTINCT x.asset_id FROM media_takedowns t JOIN media_authorization_assets x ON x.authorization_id = t.authorization_id WHERE t.post_id = ?')
        .all(postId) as { asset_id: string }[]
    ).map((r) => r.asset_id),
  );

export function editPost(w: W, id: string, v: { expectedVersion: number; body: string; media: string[] }, rateOk: boolean): PostResult {
  const { store, caller } = w;
  return store.transactionStrict((): PostResult => {
    const p = postRow(store, id);
    if (!p || p.author_account_id !== caller || p.status === 'deleted') return refuse('post_not_found');
    const cur = revisionOf(store, p);
    const curMedia = mediaOf(store, p.id, p.current_rev);
    const withdrawnSet = takedownAssets(store, p.id);
    if (!activeCaller(store, caller)) {
      // OD-M9-9: a restricted author may only remove withdrawn media (same text, a subset of the media, none withdrawn).
      const cleanup = p.media_withdrawn_at !== null && v.body === cur.body && v.media.every((a) => curMedia.includes(a)) && clearsWithdrawal(v.media, withdrawnSet);
      if (!cleanup) return refuse('account_restricted');
    }
    if (p.version !== v.expectedVersion) return refuse('version_conflict', { current: ownPost(store, p) });
    if (p.status !== 'visible' && p.status !== 'held_review') return refuse('invalid_transition');
    if (ineligibleFor(store, caller, v.media).length > 0) return refuse('media_not_authorized');
    const atIso = at(w, p.updated_at);
    const s = screenCommunityText(v.body);
    if (s.outcome === 'hold_prohibited') return refuseContent(w, p.id, s.rule_ids, atIso);
    if (!rateOk) return refuse('rate_limited');
    const t = postTransition(p.status, 'author_edit', s.outcome);
    if (!t.ok) return refuse('invalid_transition');
    const rev = p.current_rev + 1;
    writeRevision(store, p.id, rev, v.body, s, v.media, atIso);
    // The overlay clears only when no asset recorded in this post's takedowns remains (N125); a re-grant never clears it.
    const withdrawnAt = p.media_withdrawn_at !== null && clearsWithdrawal(v.media, withdrawnSet) ? null : p.media_withdrawn_at;
    store.db.prepare('UPDATE community_posts SET status = ?, current_rev = ?, version = ?, updated_at = ?, media_withdrawn_at = ? WHERE id = ?').run(t.to, rev, p.version + 1, atIso, withdrawnAt, p.id);
    if (p.status === 'visible' && t.to === 'held_review') notify(store, { recipient: caller, kind: 'content_held', actor: null, post: p.id, comment: null, key: dedupKey.held(p.id, p.version + 1), at: atIso });
    appendAudit(store.db, { actor: caller, operation: 'community_post_edited', detail: JSON.stringify({ id: p.id, rev, status: t.to }), at: atIso });
    return { ok: true, replay: false, post: postRow(store, p.id)! };
  });
}

export function deletePost(w: W, id: string, expectedVersion: number): PostResult {
  const { store, caller } = w;
  return store.transactionStrict((): PostResult => {
    const p = postRow(store, id);
    if (!p || p.author_account_id !== caller) return refuse('post_not_found');
    if (p.status === 'deleted') return { ok: true, replay: true, post: p };
    if (p.version !== expectedVersion) return refuse('version_conflict', { current: ownPost(store, p) });
    const atIso = at(w, p.updated_at);
    store.db.prepare("UPDATE community_posts SET status = 'deleted', version = version + 1, updated_at = ? WHERE id = ?").run(atIso, p.id);
    appendAudit(store.db, { actor: caller, operation: 'community_post_deleted', detail: JSON.stringify({ id: p.id }), at: atIso });
    return { ok: true, replay: false, post: postRow(store, p.id)! };
  });
}

// ---- Likes and follows ---------------------------------------------------------------------------------------------------

export type LikeResult = { ok: true; liked: boolean; like_count: number; changed: boolean } | Refusal;
export function setLike(w: W, id: string, liked: boolean, rateOk: boolean): LikeResult {
  const { store, caller } = w;
  return store.transactionStrict((): LikeResult => {
    const p = postRow(store, id);
    if (!p || !readablePost(store, caller, p)) return refuse('post_not_found');
    const row = store.db.prepare('SELECT active, updated_at FROM post_likes WHERE post_id = ? AND account_id = ?').get(p.id, caller) as { active: number; updated_at: string } | undefined;
    const current = row?.active === 1;
    if (current === liked) return { ok: true, liked, like_count: likeCount(store, caller, p.id), changed: false };
    if (liked && !rateOk) return refuse('rate_limited'); // unlike is self-cleanup: never limited
    const atIso = at(w, row?.updated_at ?? '');
    if (!row) store.db.prepare('INSERT INTO post_likes (post_id, account_id, active, updated_at) VALUES (?, ?, 1, ?)').run(p.id, caller, atIso);
    else store.db.prepare('UPDATE post_likes SET active = ?, updated_at = ? WHERE post_id = ? AND account_id = ?').run(liked ? 1 : 0, atIso, p.id, caller);
    // Target state: the like is active now (a re-like after an unlike never notifies again: dedup).
    if (liked) notify(store, { recipient: p.author_account_id, kind: 'post_liked', actor: caller, post: p.id, comment: null, key: dedupKey.like(p.id, caller), at: atIso });
    return { ok: true, liked, like_count: likeCount(store, caller, p.id), changed: true };
  });
}

export type FollowResult = { ok: true; following: boolean; changed: boolean } | Refusal;
export function setFollow(w: W, handle: string, follow: boolean, rateOk: boolean): FollowResult {
  const { store, caller } = w;
  return store.transactionStrict((): FollowResult => {
    const target = accountOfHandle(store, handle);
    if (!target || !isAccount(store, target)) return refuse('member_not_found');
    if (target === caller) return refuse('self_follow');
    const row = store.db.prepare('SELECT active, updated_at FROM member_follows WHERE follower_id = ? AND followee_id = ?').get(caller, target) as { active: number; updated_at: string } | undefined;
    const current = row?.active === 1;
    // Unfollow is always allowed (self-cleanup); follow is refused across a block (the profile is hidden: 404).
    if (follow && blockedEither(store, caller, target)) return refuse('member_not_found');
    if (current === follow) return { ok: true, following: follow, changed: false };
    if (follow && !rateOk) return refuse('rate_limited');
    const atIso = at(w, row?.updated_at ?? '');
    if (!row) store.db.prepare('INSERT INTO member_follows (follower_id, followee_id, active, updated_at) VALUES (?, ?, 1, ?)').run(caller, target, atIso);
    else store.db.prepare('UPDATE member_follows SET active = ?, updated_at = ? WHERE follower_id = ? AND followee_id = ?').run(follow ? 1 : 0, atIso, caller, target);
    if (follow) notify(store, { recipient: target, kind: 'new_follower', actor: caller, post: null, comment: null, key: dedupKey.follow(caller, target), at: atIso });
    return { ok: true, following: follow, changed: true };
  });
}

// ---- Comment writes ------------------------------------------------------------------------------------------------------

export type CommentResult = { ok: true; refused?: undefined; replay: boolean; comment: PostCommentRow } | Refused | Refusal;
export function createComment(w: W, postId: string, v: { clientId: string; body: string; parentId: string | null }, rateOk: boolean): CommentResult {
  const { store, caller } = w;
  return store.transactionStrict((): CommentResult => {
    if (!activeCaller(store, caller)) return refuse('account_restricted');
    const p = postRow(store, postId);
    if (!p || !readablePost(store, caller, p)) return refuse('post_not_found');
    let parent: PostCommentRow | undefined;
    if (v.parentId !== null) {
      parent = commentRow(store, v.parentId);
      if (parent?.parent_id) parent = commentRow(store, parent.parent_id); // OD-M9-7: a reply to a reply attaches to the top level
      if (!parent || parent.post_id !== p.id || parent.status !== 'visible') return refuse('comment_not_found');
      if (blockedEither(store, caller, parent.author_account_id)) return refuse('interaction_not_allowed');
      if (!readableComment(store, caller, parent, p)) return refuse('comment_not_found');
    }
    const prior = store.db.prepare('SELECT * FROM post_comments WHERE author_account_id = ? AND client_id = ?').get(caller, v.clientId) as PostCommentRow | undefined;
    if (prior) {
      const same = prior.post_id === p.id && prior.body === v.body && prior.parent_id === (parent?.id ?? null);
      return same ? { ok: true, replay: true, comment: prior } : refuse('idempotency_key_reused');
    }
    const atIso = at(w, p.created_at, parent?.created_at ?? '');
    const s = screenCommunityText(v.body);
    if (s.outcome === 'hold_prohibited') return refuseContent(w, p.id, s.rule_ids, atIso);
    if (!rateOk) return refuse('rate_limited');
    const id = newId('co');
    const status: CommentStatus = s.outcome === 'pass' ? 'visible' : 'held_review';
    store.db
      .prepare(
        `INSERT INTO post_comments (id, post_id, parent_id, author_account_id, body, status, version, outcome, rule_ids, rules_version, client_id, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?)`,
      )
      .run(id, p.id, parent?.id ?? null, caller, v.body, status, s.outcome, JSON.stringify(s.rule_ids), s.rules_version, v.clientId, atIso, atIso);
    const c = commentRow(store, id)!;
    if (status === 'held_review') notify(store, { recipient: caller, kind: 'content_held', actor: null, post: null, comment: id, key: dedupKey.held(id, 1), at: atIso });
    else notifyComment(store, c, atIso);
    appendAudit(store.db, { actor: caller, operation: 'community_comment_created', detail: JSON.stringify({ id, post: p.id, status }), at: atIso });
    return { ok: true, replay: false, comment: c };
  });
}

export function deleteComment(w: W, id: string, expectedVersion: number): CommentResult {
  const { store, caller } = w;
  return store.transactionStrict((): CommentResult => {
    const c = commentRow(store, id);
    if (!c || c.author_account_id !== caller) return refuse('comment_not_found');
    if (c.status === 'deleted') return { ok: true, replay: true, comment: c };
    if (c.version !== expectedVersion) return refuse('version_conflict', { current: c.version });
    const atIso = at(w, c.updated_at);
    store.db.prepare("UPDATE post_comments SET status = 'deleted', version = version + 1, updated_at = ? WHERE id = ?").run(atIso, c.id);
    appendAudit(store.db, { actor: caller, operation: 'community_comment_deleted', detail: JSON.stringify({ id: c.id }), at: atIso });
    return { ok: true, replay: false, comment: commentRow(store, c.id)! };
  });
}

export const commentProjection = (c: PostCommentRow) => ({ id: c.id, post_id: c.post_id, parent_id: c.parent_id, body: c.body, own_status: c.status, version: c.version, at: c.created_at });

// ---- Reports --------------------------------------------------------------------------------------------------------------

export type ReportResult = { ok: true; replay: boolean; id: string } | Refusal;
export function fileContentReport(w: W, v: { clientId: string; kind: 'post' | 'comment'; id: string; category: ContentReportCategory }, rateOk: boolean): ReportResult {
  const { store, caller } = w;
  return store.transactionStrict((): ReportResult => {
    let author: string;
    let created: string;
    if (v.kind === 'post') {
      const p = postRow(store, v.id);
      if (!p || !(readablePost(store, caller, p) || (p.author_account_id === caller && p.status !== 'deleted'))) return refuse('not_found');
      author = p.author_account_id;
      created = p.created_at;
    } else {
      const c = commentRow(store, v.id);
      if (!c || !(readableComment(store, caller, c) || (c.author_account_id === caller && c.status !== 'deleted'))) return refuse('not_found');
      author = c.author_account_id;
      created = c.created_at;
    }
    if (author === caller) return refuse('self_report');
    const prior = store.db.prepare('SELECT * FROM content_reports WHERE reporter_account_id = ? AND client_id = ?').get(caller, v.clientId) as
      | { id: string; target_post_id: string | null; target_comment_id: string | null; category: string }
      | undefined;
    if (prior) {
      const same = (v.kind === 'post' ? prior.target_post_id : prior.target_comment_id) === v.id && prior.category === v.category;
      return same ? { ok: true, replay: true, id: prior.id } : refuse('idempotency_key_reused');
    }
    const col = v.kind === 'post' ? 'target_post_id' : 'target_comment_id';
    if (store.db.prepare(`SELECT 1 FROM content_reports WHERE reporter_account_id = ? AND ${col} = ? AND status = 'open'`).get(caller, v.id) !== undefined) return refuse('report_exists');
    if (!rateOk) return refuse('rate_limited');
    const id = newId('cr');
    const atIso = at(w, created);
    store.db
      .prepare("INSERT INTO content_reports (id, target_post_id, target_comment_id, reporter_account_id, category, status, client_id, created_at, closed_at, closed_by, outcome) VALUES (?, ?, ?, ?, ?, 'open', ?, ?, NULL, NULL, NULL)")
      .run(id, v.kind === 'post' ? v.id : null, v.kind === 'comment' ? v.id : null, caller, v.category, v.clientId, atIso);
    appendAudit(store.db, { actor: caller, operation: 'content_report_filed', detail: JSON.stringify({ id, category: v.category }), at: atIso });
    // M10 Batch 2 (§C.5, §Q.5): additive risk-signal hook in the same transaction; the report itself is unchanged.
    onReportFiledInTx(store, { sourceKind: 'content_report', sourceId: id, reporter: caller, subject: author, category: v.category, t: Date.parse(atIso) });
    return { ok: true, replay: false, id };
  });
}

// ---- Moderation (§C.3) -----------------------------------------------------------------------------------------------------

export type TargetKind = 'post' | 'comment';
type Target = { kind: TargetKind; id: string; author: string; status: PostStatus; version: number; created_at: string; post: CommunityPostRow };
function targetOf(store: Store, kind: TargetKind, id: string): Target | undefined {
  if (kind === 'post') {
    const p = postRow(store, id);
    return p ? { kind, id, author: p.author_account_id, status: p.status, version: p.version, created_at: p.created_at, post: p } : undefined;
  }
  const c = commentRow(store, id);
  const p = c ? postRow(store, c.post_id) : undefined;
  // A comment whose post the author deleted is gone with it (§C.1: nobody sees a deleted post's content).
  return c && p && p.status !== 'deleted' ? { kind, id, author: c.author_account_id, status: c.status, version: c.version, created_at: c.created_at, post: p } : undefined;
}

/** Assets in ANY revision of the post. */
const allPostAssets = (store: Store, postId: string) => (store.db.prepare('SELECT DISTINCT asset_id FROM post_media WHERE post_id = ?').all(postId) as { asset_id: string }[]).map((r) => r.asset_id);

/** contentInvolved (§C.3): every account that is or ever was involved, evaluated over the stored history. */
export function contentInvolved(store: Store, t: Target): Set<string> {
  const out = new Set<string>([t.author]);
  const col = t.kind === 'post' ? 'target_post_id' : 'target_comment_id';
  const add = (sql: string, ...args: string[]) => (store.db.prepare(sql).all(...args) as { a: string | null }[]).forEach((r) => r.a && out.add(r.a));
  add(`SELECT DISTINCT reporter_account_id AS a FROM content_reports WHERE ${col} = ?`, t.id);
  if (t.kind === 'comment') {
    out.add(t.post.author_account_id);
    add('SELECT p.author_account_id AS a FROM post_comments c JOIN post_comments p ON p.id = c.parent_id WHERE c.id = ?', t.id);
  } else {
    add('SELECT DISTINCT author_account_id AS a FROM post_comments WHERE post_id = ?', t.id);
  }
  const assets = allPostAssets(store, t.post.id);
  for (const asset of assets) {
    for (const s of store.db.prepare('SELECT recipient_id FROM media_asset_subjects WHERE asset_id = ?').all(asset) as { recipient_id: string }[]) {
      add('SELECT self_account_id AS a FROM recipient_profiles WHERE id = ?', s.recipient_id);
      add("SELECT manager_account_id AS a FROM manager_authorizations WHERE recipient_id = ? AND (status = 'active' OR effective_at IS NOT NULL)", s.recipient_id);
      add('SELECT grantor_account_id AS a FROM media_authorizations WHERE recipient_id = ?', s.recipient_id);
    }
    add('SELECT DISTINCT a.publisher_account_id AS a FROM media_authorizations a JOIN media_authorization_assets x ON x.authorization_id = a.id WHERE x.asset_id = ?', asset);
  }
  return out;
}

const openReports = (store: Store, t: { kind: TargetKind; id: string }) =>
  store.db.prepare(`SELECT id, category FROM content_reports WHERE ${t.kind === 'post' ? 'target_post_id' : 'target_comment_id'} = ? AND status = 'open'`).all(t.id) as { id: string; category: string }[];
const bodyOf = (store: Store, t: Target) => (t.kind === 'post' ? revisionOf(store, t.post).body : commentRow(store, t.id)!.body);
const storedRuleIds = (store: Store, t: Target): string[] => JSON.parse(t.kind === 'post' ? revisionOf(store, t.post).rule_ids : commentRow(store, t.id)!.rule_ids) as string[];

function assetAuthState(store: Store, assetId: string, author: string): 'active' | 'revoked' | 'none' {
  if (servableFor(store, assetId, author)) return 'active';
  const ever = store.db
    .prepare('SELECT 1 FROM media_authorizations a JOIN media_authorization_assets x ON x.authorization_id = a.id WHERE x.asset_id = ? AND a.publisher_account_id = ?')
    .get(assetId, author);
  return ever ? 'revoked' : 'none';
}
const roleOf = (store: Store, account: string): 'member' | 'student' | 'senior' => {
  const s = store.getAccountState(account);
  if (!s) return 'member';
  if (capabilitiesOf(s).companion) return 'student';
  return s.age >= 60 ? 'senior' : 'member';
};
const PRIORITY = new Set<string>(PROTECTED_REPORT_CATEGORIES);

/** Live media check for approval (§C.3 precondition 2): every current asset eligible now and no overlay. */
const mediaLiveOk = (store: Store, t: Target) => t.post.media_withdrawn_at === null && mediaOf(store, t.post.id, t.post.current_rev).every((a) => servableFor(store, a, t.post.author_account_id));

/** §C.3 evidence (exact projection). Media: title, kind, identifiability and authorization state; image URLs only when servable now. */
export function evidence(store: Store, t: Target) {
  const p = t.post;
  const stored = storedRuleIds(store, t);
  const live = screenCommunityText(bodyOf(store, t)).rule_ids;
  const reports = openReports(store, t);
  const categories: Record<string, number> = {};
  for (const r of reports) categories[r.category] = (categories[r.category] ?? 0) + 1;
  let lastVisible: string | null = null;
  if (t.kind === 'post' && p.current_rev > 1 && t.status === 'held_review') {
    const r = store.db.prepare("SELECT body FROM post_revisions WHERE post_id = ? AND rev < ? AND outcome = 'pass' ORDER BY rev DESC LIMIT 1").get(p.id, p.current_rev) as { body: string } | undefined;
    lastVisible = r?.body ?? null;
  }
  const comment = t.kind === 'comment' ? commentRow(store, t.id)! : undefined;
  const parent = comment?.parent_id ? commentRow(store, comment.parent_id) : undefined;
  return {
    kind: t.kind,
    id: t.id,
    status: t.status,
    version: t.version,
    withdrawn: t.kind === 'post' ? p.media_withdrawn_at !== null : undefined,
    body: bodyOf(store, t),
    last_visible_body: lastVisible,
    parent_post_excerpt: t.kind === 'comment' ? cut(revisionOf(store, p).body, 200) : null,
    parent_comment_excerpt: parent && parent.status !== 'deleted' ? cut(parent.body, 200) : null,
    rule_ids: { stored, live },
    report_categories: categories,
    media:
      t.kind === 'post'
        ? mediaOf(store, p.id, p.current_rev).map((id) => {
            const f = assetFacts(store, id);
            const e = catalogEntry(id);
            const auth = f && f.identifiable ? assetAuthState(store, id, p.author_account_id) : 'none';
            // No recipient names or ids (§C.3): an identifiable asset's catalogue title names its subject, so it is omitted.
            return {
              asset_id: id,
              kind: e?.kind ?? 'photo',
              title: f?.identifiable ? null : (e?.title ?? null),
              depicts_fictional_recipient: !!f?.identifiable,
              authorization: auth,
              servable: !f?.identifiable || auth === 'active',
            };
          })
        : [],
    author_role: roleOf(store, t.author),
    decisions: (
      store.db
        .prepare(`SELECT action, reason_code, created_at FROM content_decisions WHERE ${t.kind === 'post' ? 'target_post_id' : 'target_comment_id'} = ? ORDER BY created_at, id`)
        .all(t.id) as { action: string; reason_code: string | null; created_at: string }[]
    ).map((d) => ({ action: d.action, reason_code: d.reason_code, at: d.created_at })),
  };
}

type QueueItem = { kind: TargetKind; id: string; held: boolean; report_categories: Record<string, number>; priority: boolean; since: string };
/** The moderator queue: held targets and open-reported targets, conflicted ones omitted; priority reports first, then oldest. */
export function modQueue(store: Store, moderator: string, cursor: string | undefined) {
  const keys = new Map<string, { kind: TargetKind; id: string }>();
  const addKey = (kind: TargetKind, id: string) => keys.set(`${kind}:${id}`, { kind, id });
  for (const r of store.db.prepare("SELECT id FROM community_posts WHERE status = 'held_review'").all() as { id: string }[]) addKey('post', r.id);
  for (const r of store.db.prepare("SELECT id FROM post_comments WHERE status = 'held_review'").all() as { id: string }[]) addKey('comment', r.id);
  for (const r of store.db.prepare("SELECT target_post_id AS p, target_comment_id AS c FROM content_reports WHERE status = 'open'").all() as { p: string | null; c: string | null }[]) {
    if (r.p) addKey('post', r.p);
    else if (r.c) addKey('comment', r.c);
  }
  const items: QueueItem[] = [];
  for (const k of keys.values()) {
    const t = targetOf(store, k.kind, k.id);
    if (!t || t.status === 'deleted' || contentInvolved(store, t).has(moderator)) continue;
    const reports = openReports(store, t);
    const cats: Record<string, number> = {};
    for (const r of reports) cats[r.category] = (cats[r.category] ?? 0) + 1;
    const firstReport = (
      store.db.prepare(`SELECT min(created_at) AS m FROM content_reports WHERE ${t.kind === 'post' ? 'target_post_id' : 'target_comment_id'} = ? AND status = 'open'`).get(t.id) as { m: string | null }
    ).m;
    const since = t.status === 'held_review' ? (firstReport && firstReport < t.created_at ? firstReport : t.created_at) : (firstReport ?? t.created_at);
    items.push({ kind: t.kind, id: t.id, held: t.status === 'held_review', report_categories: cats, priority: reports.some((r) => PRIORITY.has(r.category)), since });
  }
  items.sort((a, b) => Number(b.priority) - Number(a.priority) || a.since.localeCompare(b.since) || `${a.kind}:${a.id}`.localeCompare(`${b.kind}:${b.id}`));
  let start = 0;
  if (cursor !== undefined) {
    const c = decodeCursor(cursor, /^(post:po|comment:co)-[0-9a-f]{16}$/);
    if (!c) return 'invalid_cursor' as const;
    const i = items.findIndex((x) => x.since === c.at && `${x.kind}:${x.id}` === c.id);
    start = i === -1 ? 0 : i + 1;
  }
  const page = items.slice(start, start + FEED_PAGE_SIZE);
  const last = page.at(-1);
  return { items: page, next_cursor: last && start + FEED_PAGE_SIZE < items.length ? encodeCursor(last.since, `${last.kind}:${last.id}`) : null };
}

/** Detail for a moderator: 'conflict' is answered before existence (§C.3). */
export function modTarget(store: Store, moderator: string, kind: TargetKind, id: string): Target | 'conflict' | undefined {
  const t = targetOf(store, kind, id);
  if (t && contentInvolved(store, t).has(moderator)) return 'conflict';
  if (!t || t.status === 'deleted') return undefined;
  // I-6: a moderator sees only moderation targets — held, with an open report, or already decided (restore).
  const col = t.kind === 'post' ? 'target_post_id' : 'target_comment_id';
  const decided = store.db.prepare(`SELECT 1 FROM content_decisions WHERE ${col} = ?`).get(t.id) !== undefined;
  if (t.status !== 'held_review' && openReports(store, t).length === 0 && !decided) return undefined;
  return t;
}
export const modEvidenceFor = (store: Store, moderator: string, kind: TargetKind, id: string) => {
  const t = modTarget(store, moderator, kind, id);
  return t === 'conflict' || t === undefined ? t : evidence(store, t);
};

export type DecideResult = { ok: true; target: Target } | Refusal;
export function decide(w: W, kind: TargetKind, id: string, v: DecideInput): DecideResult {
  const { store, caller } = w;
  return store.transactionStrict((): DecideResult => {
    const acct = store.getAccountState(caller);
    if (!acct || acct.status !== 'active' || !isModerator(store, caller)) return refuse('not_moderator');
    const t = modTarget(store, caller, kind, id);
    if (t === 'conflict') return refuse('conflict_of_interest');
    if (!t) return refuse('not_found');
    if (t.version !== v.expectedVersion) return refuse('version_conflict', { current: evidence(store, t) });
    const reports = openReports(store, t);
    if (v.action === 'keep' && (reports.length === 0 || t.status !== 'visible')) return refuse('invalid_transition');
    const tr = v.action === 'keep' ? { ok: true as const, to: t.status } : t.kind === 'post' ? postTransition(t.status, eventOf(v.action)) : commentTransition(t.status, eventOf(v.action));
    if (!tr.ok) return refuse('invalid_transition');
    let ack: string[] = [];
    if (v.action !== 'remove') {
      // §C.3 approval preconditions, re-checked inside this transaction.
      const live = screenCommunityText(bodyOf(store, t));
      if (live.outcome === 'hold_prohibited') return refuse('content_prohibited');
      if (t.kind === 'post' && !mediaLiveOk(store, t)) return refuse('media_not_authorized');
      const ruleIds = v.action === 'keep' ? live.rule_ids : [...new Set([...storedRuleIds(store, t), ...live.rule_ids])];
      const missing = missingAcknowledgements({ ruleIds, reportCategories: reports.map((r) => r.category), protectedRuleIds: PROTECTED_RULE_IDS, finding: v.finding, ackCodes: v.ack });
      if (missing.length > 0) return refuse('finding_required');
      ack = v.ack;
    }
    const atIso = at(w, t.created_at, t.kind === 'post' ? t.post.updated_at : commentRow(store, t.id)!.updated_at);
    const did = newId('cd');
    store.db
      .prepare(
        'INSERT INTO content_decisions (id, target_post_id, target_comment_id, target_version, moderator_account_id, action, reason_code, finding, ack_codes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      )
      .run(did, t.kind === 'post' ? t.id : null, t.kind === 'comment' ? t.id : null, t.version, caller, v.action, v.reason, v.action === 'remove' ? null : v.finding, JSON.stringify(v.action === 'remove' || v.finding === null ? [] : ack), atIso);
    if (v.action !== 'keep') {
      const table = t.kind === 'post' ? 'community_posts' : 'post_comments';
      store.db.prepare(`UPDATE ${table} SET status = ?, version = version + 1, updated_at = ? WHERE id = ?`).run(tr.to, atIso, t.id);
    }
    const close = store.db.prepare("UPDATE content_reports SET status = 'closed', closed_at = ?, closed_by = ?, outcome = ? WHERE id = ?");
    for (const r of reports) close.run(atIso, caller, v.action === 'remove' ? 'actioned' : 'no_action', r.id);
    // Actorless outcome notices to the CURRENT author only (no moderator identity), in the target's new state.
    const target = { post: t.kind === 'post' ? t.id : null, comment: t.kind === 'comment' ? t.id : null };
    if (v.action === 'remove') notify(store, { recipient: t.author, kind: 'content_removed', actor: null, ...target, key: dedupKey.removed(did), at: atIso });
    if (v.action === 'approve') notify(store, { recipient: t.author, kind: 'content_approved', actor: null, ...target, key: dedupKey.approved(did), at: atIso });
    if (v.action === 'restore') notify(store, { recipient: t.author, kind: 'content_restored', actor: null, ...target, key: dedupKey.restored(did), at: atIso });
    if (t.kind === 'comment' && (v.action === 'approve' || v.action === 'restore')) notifyComment(store, commentRow(store, t.id)!, atIso);
    appendAudit(store.db, { actor: caller, operation: 'content_decision', detail: JSON.stringify({ id: did, kind: t.kind, target: t.id, action: v.action, reports: reports.length }), at: atIso });
    return { ok: true, target: targetOf(store, t.kind, t.id)! };
  });
}

/**
 * M10 Batch 2 (AUTH-M10-B2; M10_PLAN.md §C.6, §Q.6, I-12): the restore of a REVERSED appeal of an M09 `remove`
 * decision, inside the caller's (appeal) transaction, ONLY after revalidation. Every check runs before any write;
 * on any failure nothing is written and the reason category is returned (the appeal then records
 * `reversed_restore_blocked`). A newer valid decision is never overridden. The moderator must be the appeal's
 * independent decider and not involved in the content (checked here again). The restore itself is the accepted
 * M09 `restore` decision: a `content_decisions` row, the status change and the author's notice.
 */
export type RestoreBlock = 'superseded' | 'version_changed' | 'target_deleted' | 'screening' | 'media_unauthorized' | 'author_suspended';
export function restoreAfterAppealInTx(store: Store, p: { moderator: string; decisionId: string; t: number }): { ok: true } | { ok: false; reason: RestoreBlock } {
  if (!store.db.isTransaction) throw new Error('restoreAfterAppealInTx must run inside the caller\'s transaction');
  const d = store.db.prepare('SELECT * FROM content_decisions WHERE id = ?').get(p.decisionId) as
    | { id: string; target_post_id: string | null; target_comment_id: string | null; target_version: number; action: string; created_at: string }
    | undefined;
  if (!d || d.action !== 'remove') return { ok: false, reason: 'superseded' };
  const kind: TargetKind = d.target_post_id !== null ? 'post' : 'comment';
  const id = (d.target_post_id ?? d.target_comment_id)!;
  const t = targetOf(store, kind, id);
  // 4. the target still exists and is not author-deleted (a comment of a deleted post is gone with it).
  if (!t || t.status === 'deleted') return { ok: false, reason: 'target_deleted' };
  if (contentInvolved(store, t).has(p.moderator)) return { ok: false, reason: 'superseded' }; // never reached: the caller checks first
  // 1–2. the appealed removal is still the effective decision: nothing decided after it.
  const col = kind === 'post' ? 'target_post_id' : 'target_comment_id';
  const later = store.db.prepare(`SELECT 1 FROM content_decisions WHERE ${col} = ? AND id <> ? AND created_at >= ?`).get(id, d.id, d.created_at);
  if (later !== undefined || t.status !== 'removed') return { ok: false, reason: 'superseded' };
  // 3. the version the removal produced is unchanged.
  if (t.version !== d.target_version + 1) return { ok: false, reason: 'version_changed' };
  // 6. current screening: any rule match keeps it hidden (a held result is never restored by an appeal).
  if (screenCommunityText(bodyOf(store, t)).outcome !== 'pass') return { ok: false, reason: 'screening' };
  // 7. live media authorization for every pinned asset; a media-withdrawn post stays withdrawn.
  if (kind === 'post' && !mediaLiveOk(store, t)) return { ok: false, reason: 'media_unauthorized' };
  // 8. the author is not under an active suspension.
  const susp = store.db
    .prepare(
      `SELECT 1 FROM enforcement_actions a WHERE a.subject_account_id = ? AND a.kind = 'suspension' AND (a.ends_at IS NULL OR a.ends_at > ?)
         AND NOT EXISTS (SELECT 1 FROM enforcement_lifts l WHERE l.action_id = a.id)`,
    )
    .get(t.author, isoOf(new Date(p.t)));
  if (susp !== undefined) return { ok: false, reason: 'author_suspended' };
  const atIso = at({ now: new Date(p.t) }, t.created_at, kind === 'post' ? t.post.updated_at : commentRow(store, t.id)!.updated_at, d.created_at);
  const did = newId('cd');
  store.db
    .prepare(
      'INSERT INTO content_decisions (id, target_post_id, target_comment_id, target_version, moderator_account_id, action, reason_code, finding, ack_codes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    )
    .run(did, kind === 'post' ? id : null, kind === 'comment' ? id : null, t.version, p.moderator, 'restore', null, null, '[]', atIso);
  store.db.prepare(`UPDATE ${kind === 'post' ? 'community_posts' : 'post_comments'} SET status = 'visible', version = version + 1, updated_at = ? WHERE id = ?`).run(atIso, id);
  const target = { post: kind === 'post' ? id : null, comment: kind === 'comment' ? id : null };
  notify(store, { recipient: t.author, kind: 'content_restored', actor: null, ...target, key: dedupKey.restored(did), at: atIso });
  if (kind === 'comment') notifyComment(store, commentRow(store, id)!, atIso);
  appendAudit(store.db, { actor: p.moderator, operation: 'content_decision', detail: JSON.stringify({ id: did, kind, target: id, action: 'restore', reports: 0, appeal: true }), at: atIso });
  return { ok: true };
}

/** The appeal-independence set of an M09 decision's target (contentInvolved), for the appeal queue. */
export function contentDecisionInvolved(store: Store, decisionId: string): Set<string> | null {
  const d = store.db.prepare('SELECT target_post_id, target_comment_id, moderator_account_id FROM content_decisions WHERE id = ?').get(decisionId) as
    | { target_post_id: string | null; target_comment_id: string | null; moderator_account_id: string }
    | undefined;
  if (!d) return null;
  const kind: TargetKind = d.target_post_id !== null ? 'post' : 'comment';
  const t = targetOf(store, kind, (d.target_post_id ?? d.target_comment_id)!);
  const out = t ? contentInvolved(store, t) : new Set<string>();
  out.add(d.moderator_account_id);
  return out;
}

/**
 * M10 follow-up (AUTH-M10-B2-FOLLOWUP item 1): the historical involvement in the TARGET of an M09 decision cited as
 * suspension evidence (contentInvolved; the deciding moderator is not added: citing one's own removal is escalation,
 * not a party conflict). Null for an unknown decision.
 */
export function contentEvidenceInvolved(store: Store, decisionId: string): Set<string> | null {
  const d = store.db.prepare('SELECT target_post_id, target_comment_id FROM content_decisions WHERE id = ?').get(decisionId) as
    | { target_post_id: string | null; target_comment_id: string | null }
    | undefined;
  if (!d) return null;
  const t = targetOf(store, d.target_post_id !== null ? 'post' : 'comment', (d.target_post_id ?? d.target_comment_id)!);
  return t ? contentInvolved(store, t) : null;
}

export { STORABLE_RULE_IDS };

// ---- Rate limits (OD-M9-27, illustrative; in memory, L-M9-6) ------------------------------------------------------

export const RATE_LIMITS = {
  create: [{ max: 3, ms: 10 * 60_000 }, { max: 10, ms: 60 * 60_000 }],
  edit: [{ max: 10, ms: 10 * 60_000 }],
  comment: [{ max: 10, ms: 60_000 }, { max: 60, ms: 60 * 60_000 }],
  like: [{ max: 30, ms: 60_000 }],
  follow: [{ max: 20, ms: 60_000 }],
  report: [{ max: 10, ms: 60 * 60_000 }],
  grant: [{ max: 10, ms: 60 * 60_000 }],
} as const;
export type RateAction = keyof typeof RATE_LIMITS;

/** Counts committed actions on the REAL clock (security timers never follow the demo clock); cleared on a reset epoch change. */
export class CommunityLimiter {
  readonly #now: () => number;
  #epoch: string | null = null;
  #log = new Map<string, number[]>();
  constructor(now: () => number) {
    this.#now = now;
  }
  syncEpoch(epoch: string): void {
    if (this.#epoch !== null && this.#epoch !== epoch) this.#log.clear();
    this.#epoch = epoch;
  }
  allows(account: string, action: RateAction): boolean {
    const now = this.#now();
    const list = this.#log.get(`${action}:${account}`) ?? [];
    return RATE_LIMITS[action].every((w) => list.filter((t) => t > now - w.ms).length < w.max);
  }
  record(account: string, action: RateAction): void {
    const now = this.#now();
    const keep = Math.max(...RATE_LIMITS[action].map((w) => w.ms));
    const key = `${action}:${account}`;
    const list = (this.#log.get(key) ?? []).filter((t) => t > now - keep);
    list.push(now);
    this.#log.set(key, list);
  }
}
