// M09 Batch 2 (AUTH-M09-B2; M09_PLAN.md §F, §F.2a; OD-M9-30…33, OD-M9-45): the in-app notification centre.
// In-app only. The list and the unread count use ONE projection function, so a count never reveals an item the
// list would hide (N85). Services are defined over S = the unchanged listOwnNotifications (≤ 100 eligible).
import {
  type NotificationCategory,
  idsToRecord,
  NOTICE_PAGE_SIZE,
  pageOfS,
  projectable,
  servicesUnread,
  type SocialNotificationRow,
  SOCIAL_NOTIFICATION_ID_RE,
  throughToRecord,
  excerpt,
} from '../domain/notification-center.ts';
import { commentRow, decodeCursor, encodeCursor, postRow, readableComment, readablePost, actorVisible } from './community.ts';
import type { Store } from './db.ts';
import { isoOf } from './media-auth.ts';
import { handleOf, summary as messagingSummary } from './messaging.ts';
import { listOwnNotifications, type NotificationItem } from './notifications.ts';
import { type AccountNoticeItem, markAccountNoticesReadInTx, visibleAccountNotices } from './account-notices.ts';
import { unreadCount as rewardsUnreadCount } from './rewards.ts';

type Target = { route: 'post'; id: string } | { route: 'member'; handle: string } | { route: 'booking'; id: string };
export type SocialItem = {
  id: string;
  kind: SocialNotificationRow['kind'];
  actor: { handle: string; display_name: string } | null;
  target: Target | null;
  excerpt: string | null;
  reason?: string | null;
  at: string;
  read: boolean;
};

const ownPostOk = (store: Store, viewer: string, postId: string) => {
  const p = postRow(store, postId);
  return !!p && p.author_account_id === viewer && p.status !== 'deleted';
};
const postReadableOrOwn = (store: Store, viewer: string, postId: string) => {
  const p = postRow(store, postId);
  return !!p && ((p.author_account_id === viewer && p.status !== 'deleted') || readablePost(store, viewer, p));
};
const ownExcerpt = (store: Store, viewer: string, postId: string | null): string | null => {
  if (postId === null) return null;
  const p = postRow(store, postId);
  if (!p || p.author_account_id !== viewer || p.status === 'deleted') return null;
  const r = store.db.prepare('SELECT body FROM post_revisions WHERE post_id = ? AND rev = ?').get(p.id, p.current_rev) as { body: string };
  return excerpt(r.body);
};

/** The removal reason category of the decision a content_removed notice names (dedup `removed:<decision>`). */
const removalReasonOf = (store: Store, key: string) =>
  (store.db.prepare('SELECT reason_code FROM content_decisions WHERE id = ?').get(key.slice('removed:'.length)) as { reason_code: string | null } | undefined)?.reason_code ?? null;

/** The single §F.2 projection: null = hidden (omitted from the list AND the count). */
export function projectSocial(store: Store, viewer: string, n: SocialNotificationRow): SocialItem | null {
  const hasActor = n.actor_account_id !== null;
  const actorOk = !hasActor || actorVisible(store, viewer, n.actor_account_id!);
  let target: Target | null = null;
  let targetOk = true;
  let hasTarget = true;
  switch (n.kind) {
    case 'post_liked':
      // The like must still be active (it was active when written; an unlike hides the notice).
      targetOk =
        ownPostOk(store, viewer, n.post_id!) &&
        store.db.prepare('SELECT 1 FROM post_likes WHERE post_id = ? AND account_id = ? AND active = 1').get(n.post_id, n.actor_account_id) !== undefined;
      target = { route: 'post', id: n.post_id! };
      break;
    case 'post_commented':
    case 'comment_replied': {
      const c = commentRow(store, n.comment_id!);
      targetOk = !!c && readableComment(store, viewer, c) && postReadableOrOwn(store, viewer, n.post_id!);
      target = { route: 'post', id: n.post_id! };
      break;
    }
    case 'new_follower':
      hasTarget = false;
      targetOk = store.db.prepare('SELECT 1 FROM member_follows WHERE follower_id = ? AND followee_id = ? AND active = 1').get(n.actor_account_id, viewer) !== undefined;
      target = actorOk ? { route: 'member', handle: handleOf(store, n.actor_account_id!)! } : null;
      break;
    default: {
      // Actorless notices about the recipient's own content; navigation goes to the post.
      if (n.post_id !== null) {
        targetOk = ownPostOk(store, viewer, n.post_id);
        target = { route: 'post', id: n.post_id };
      } else {
        const c = commentRow(store, n.comment_id!);
        targetOk = !!c && c.author_account_id === viewer && c.status !== 'deleted' && postReadableOrOwn(store, viewer, c.post_id);
        target = c ? { route: 'post', id: c.post_id } : null;
      }
    }
  }
  if (!projectable({ hasTarget: true, targetReadableOrOwn: targetOk, hasActor, actorVisible: actorOk })) return null;
  void hasTarget;
  return {
    id: n.id,
    kind: n.kind,
    actor: hasActor ? { handle: handleOf(store, n.actor_account_id!)!, display_name: store.getPersona(n.actor_account_id!)?.display_name ?? '' } : null,
    target,
    excerpt: n.kind === 'new_follower' ? null : ownExcerpt(store, viewer, n.post_id),
    ...(n.kind === 'content_removed' ? { reason: removalReasonOf(store, n.dedup_key) } : {}),
    at: n.created_at,
    read: n.read_at !== null,
  };
}

function socialAll(store: Store, viewer: string): { row: SocialNotificationRow; item: SocialItem }[] {
  const rows = store.db.prepare('SELECT * FROM social_notifications WHERE recipient_account_id = ? ORDER BY created_at DESC, id DESC').all(viewer) as SocialNotificationRow[];
  const out: { row: SocialNotificationRow; item: SocialItem }[] = [];
  for (const row of rows) {
    const item = projectSocial(store, viewer, row);
    if (item) out.push({ row, item });
  }
  return out;
}

export type ServiceItem = NotificationItem & { read: boolean; target: Target };
const readServiceIds = (store: Store, viewer: string) =>
  new Set((store.db.prepare('SELECT notification_id FROM notice_reads WHERE account_id = ?').all(viewer) as { notification_id: string }[]).map((r) => r.notification_id));

export function listCategory(store: Store, viewer: string, category: 'social' | 'services', cursor: string | undefined, now: Date) {
  if (category === 'social') {
    const all = socialAll(store, viewer);
    let start = 0;
    if (cursor !== undefined) {
      const c = decodeCursor(cursor, SOCIAL_NOTIFICATION_ID_RE);
      if (!c) return 'invalid_cursor' as const;
      const i = all.findIndex((x) => x.row.id === c.id && x.row.created_at === c.at);
      start = i === -1 ? 0 : i + 1;
    }
    const page = all.slice(start, start + NOTICE_PAGE_SIZE);
    const last = page.at(-1);
    return { items: page.map((x) => x.item), next_cursor: last && start + NOTICE_PAGE_SIZE < all.length ? encodeCursor(last.row.created_at, last.row.id) : null };
  }
  const s = listOwnNotifications(store, viewer, now);
  let cur: { at: string; id: string } | null = null;
  if (cursor !== undefined) {
    cur = decodeCursor(cursor, /^[A-Za-z0-9_-]{1,64}$/);
    if (!cur) return 'invalid_cursor' as const;
  }
  const read = readServiceIds(store, viewer);
  const merged = mergeServices(
    s.map((n): ServiceItem => ({ ...n, read: read.has(n.id), target: { route: 'booking', id: n.booking_id } })),
    visibleAccountNotices(store, viewer, now).map((x) => x.item),
  );
  const p = pageOfS(merged, cur);
  return {
    items: p.items,
    next_cursor: p.next ? encodeCursor(p.next.at, p.next.id) : null,
  };
}

/**
 * M10 (§F.2, I-18): the services category is S (unchanged) merged with the viewer's visible account notices, newest
 * first. A stable merge: S keeps its own order, and on an equal time S comes first, so with no account notice the
 * list, its pages and cursors are exactly the accepted ones.
 */
function mergeServices(s: readonly ServiceItem[], a: readonly AccountNoticeItem[]): (ServiceItem | AccountNoticeItem)[] {
  const out: (ServiceItem | AccountNoticeItem)[] = [];
  let i = 0;
  let j = 0;
  while (i < s.length || j < a.length) {
    if (j >= a.length || (i < s.length && s[i]!.at >= a[j]!.at)) out.push(s[i++]!);
    else out.push(a[j++]!);
  }
  return out;
}

export function centerSummary(store: Store, viewer: string, now: Date) {
  const social = socialAll(store, viewer).filter((x) => !x.item.read).length;
  const s = listOwnNotifications(store, viewer, now);
  const m = messagingSummary(store, viewer, now);
  const accountUnread = visibleAccountNotices(store, viewer, now).filter((x) => !x.item.read).length;
  return { social_unread: social, services_unread: servicesUnread(s, readServiceIds(store, viewer)) + accountUnread, messaging: { unread_total: m.unread_total, requests_incoming: m.requests_incoming }, rewards_unread: rewardsUnreadCount(store, viewer) };
}

export type ReadInput = { category: Extract<NotificationCategory, 'social' | 'services'>; ids?: string[]; through?: string };
const ISO_MS_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
export function parseRead(input: unknown): { ok: true; v: ReadInput } | { ok: false; error: 'invalid_body'; field: string } {
  const bad = (field: string) => ({ ok: false as const, error: 'invalid_body' as const, field });
  if (typeof input !== 'object' || input === null || Array.isArray(input)) return bad('body');
  const o = input as Record<string, unknown>;
  const keys = Object.keys(o);
  if (keys.some((k) => !['category', 'ids', 'through', 'expected_viewer'].includes(k)) || !keys.includes('expected_viewer')) return bad('body');
  if (o.category !== 'social' && o.category !== 'services') return bad('category');
  if ((o.ids === undefined) === (o.through === undefined)) return bad('ids');
  if (o.ids !== undefined && (!Array.isArray(o.ids) || o.ids.length === 0 || o.ids.length > 100 || !o.ids.every((x) => typeof x === 'string' && x.length <= 64))) return bad('ids');
  if (o.through !== undefined && (typeof o.through !== 'string' || !ISO_MS_RE.test(o.through) || Number.isNaN(Date.parse(o.through)))) return bad('through');
  return { ok: true, v: { category: o.category, ids: o.ids as string[] | undefined, through: o.through as string | undefined } };
}

/** Marks read only items the viewer could see now (projectable social items; members of S for services). */
export function markRead(store: Store, viewer: string, v: ReadInput, now: Date): number {
  return store.transactionStrict(() => {
    const nowIso = isoOf(now);
    if (v.category === 'social') {
      const visible = socialAll(store, viewer).filter((x) => !x.item.read);
      const pick = v.ids ? visible.filter((x) => v.ids!.includes(x.row.id)) : visible.filter((x) => x.row.created_at <= v.through!);
      const upd = store.db.prepare('UPDATE social_notifications SET read_at = ? WHERE id = ? AND read_at IS NULL');
      for (const x of pick) upd.run(x.row.created_at > nowIso ? x.row.created_at : nowIso, x.row.id);
      return { ok: true as const, n: pick.length };
    }
    const s = listOwnNotifications(store, viewer, now);
    const read = readServiceIds(store, viewer);
    const ids = v.ids ? idsToRecord(s, v.ids, read) : throughToRecord(s, v.through!, read);
    const at = new Map(s.map((n) => [n.id, n.at]));
    const ins = store.db.prepare('INSERT INTO notice_reads (notification_id, account_id, read_at) VALUES (?, ?, ?)');
    for (const id of ids) ins.run(id, viewer, at.get(id)! > nowIso ? at.get(id)! : nowIso);
    // M10: account notices through the same single projection (only visible, unread ones).
    const an = markAccountNoticesReadInTx(store, viewer, now, (x) => (v.ids ? v.ids.includes(x.id) : x.at <= v.through!));
    return { ok: true as const, n: ids.length + an };
  }).n;
}
