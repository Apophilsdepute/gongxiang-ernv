// M09 Batch 1 T1 (AUTH-M09-B1; M09_PLAN.md §F; OD-M9-30…33, OD-M9-45; final clarification 2): pure
// in-app notification-centre domain. In-app only: never SMS, email, push or WeChat. No I/O.

export const NOTIFICATION_CATEGORIES = ['social', 'services', 'messaging', 'rewards'] as const;
export type NotificationCategory = (typeof NOTIFICATION_CATEGORIES)[number];
/** Categories with an item list and read state in M09 (messaging is counts only; rewards contract only). */
export const LISTED_CATEGORIES = ['social', 'services'] as const;

export const SOCIAL_KINDS = [
  'post_liked',
  'post_commented',
  'comment_replied',
  'new_follower',
  'post_media_withdrawn',
  'content_held',
  'content_removed',
  'content_approved',
  'content_restored',
] as const;
export type SocialKind = (typeof SOCIAL_KINDS)[number];
/** Actorless system events: `actor_account_id` is NULL exactly for these (§F.2). */
export const ACTORLESS_KINDS: readonly SocialKind[] = ['post_media_withdrawn', 'content_held', 'content_removed', 'content_approved', 'content_restored'];
/** Reserved for a later rewards milestone (contract only, no producer in M09). */
export const RESERVED_REWARD_KINDS = ['points', 'level', 'referral', 'coupon', 'expiry'] as const;

export const SOCIAL_NOTIFICATION_ID_RE = /^sn-[0-9a-f]{16}$/;
export const EXCERPT_MAX = 40;
export const NOTICE_PAGE_SIZE = 20;

export type SocialNotificationRow = {
  id: string;
  recipient_account_id: string;
  kind: SocialKind;
  actor_account_id: string | null;
  post_id: string | null;
  comment_id: string | null;
  dedup_key: string;
  created_at: string;
  read_at: string | null;
};
export type NoticeReadRow = { notification_id: string; account_id: string; read_at: string };

/** Target shape per kind (final clarification 2): which target columns are set. */
export type TargetShape = 'post' | 'post_and_comment' | 'none' | 'post_or_comment';
export const KIND_SHAPE: Readonly<Record<SocialKind, TargetShape>> = {
  post_liked: 'post',
  post_commented: 'post_and_comment',
  comment_replied: 'post_and_comment',
  new_follower: 'none',
  post_media_withdrawn: 'post',
  content_held: 'post_or_comment',
  content_removed: 'post_or_comment',
  content_approved: 'post_or_comment',
  content_restored: 'post_or_comment',
};

/** True when the row's actor and target columns match its kind (the same rule as the SQL CHECK). */
export function shapeOk(n: Pick<SocialNotificationRow, 'kind' | 'actor_account_id' | 'post_id' | 'comment_id'>): boolean {
  const actorless = ACTORLESS_KINDS.includes(n.kind);
  if (actorless !== (n.actor_account_id === null)) return false;
  switch (KIND_SHAPE[n.kind]) {
    case 'post':
      return n.post_id !== null && n.comment_id === null;
    case 'post_and_comment':
      return n.post_id !== null && n.comment_id !== null;
    case 'none':
      return n.post_id === null && n.comment_id === null;
    case 'post_or_comment':
      return (n.post_id === null) !== (n.comment_id === null);
  }
}

/** Deduplication keys (§F.2): repeats are idempotent at the database level. */
export const dedupKey = {
  like: (post: string, actor: string) => `like:${post}:${actor}`,
  comment: (comment: string) => `comment:${comment}`,
  reply: (comment: string) => `reply:${comment}`,
  follow: (follower: string, followee: string) => `follow:${follower}:${followee}`,
  withdrawn: (takedown: string) => `withdrawn:${takedown}`,
  held: (target: string, version: number) => `held:${target}:${version}`,
  removed: (decision: string) => `removed:${decision}`,
  approved: (decision: string) => `content_approved:${decision}`,
  restored: (decision: string) => `content_restored:${decision}`,
};

/** The 40-character excerpt of the viewer's OWN current revision (code points). */
export const excerpt = (body: string) => [...body].slice(0, EXCERPT_MAX).join('');

/**
 * §F.2 live visibility: an item is projected only if ALL hold for the recipient now — the target (if any)
 * is readable or is the recipient's own content; the actor (if any) is visible (no block either way, an
 * existing handle). Hidden items are omitted entirely (never redacted, counted or excerpted).
 */
export function projectable(x: { hasTarget: boolean; targetReadableOrOwn: boolean; hasActor: boolean; actorVisible: boolean }): boolean {
  return (!x.hasTarget || x.targetReadableOrOwn) && (!x.hasActor || x.actorVisible);
}

// ---- Services category over the bounded list S (§F.2a) -----------------------------------------------------

export type ServiceNotice = { id: string; at: string };

/**
 * Pagination over S (already ordered at DESC, id ASC by the unchanged listOwnNotifications): 20 per page;
 * an opaque cursor `(at, id)` not present in S restarts from the top.
 */
export function pageOfS<T extends ServiceNotice>(s: readonly T[], cursor: ServiceNotice | null): { items: T[]; next: ServiceNotice | null } {
  let start = 0;
  if (cursor) {
    const i = s.findIndex((n) => n.id === cursor.id && n.at === cursor.at);
    start = i === -1 ? 0 : i + 1;
  }
  const items = s.slice(start, start + NOTICE_PAGE_SIZE);
  const last = items.at(-1);
  return { items, next: last && start + NOTICE_PAGE_SIZE < s.length ? { at: last.at, id: last.id } : null };
}

/** Mark read by ids: only ids currently in S are recorded; others are ignored silently. */
export function idsToRecord(s: readonly ServiceNotice[], ids: readonly string[], alreadyRead: ReadonlySet<string>): string[] {
  const inS = new Set(s.map((n) => n.id));
  return [...new Set(ids)].filter((id) => inS.has(id) && !alreadyRead.has(id));
}

/** Mark all read through a time: exactly the members of S at or before it. */
export function throughToRecord(s: readonly ServiceNotice[], through: string, alreadyRead: ReadonlySet<string>): string[] {
  return s.filter((n) => n.at <= through && !alreadyRead.has(n.id)).map((n) => n.id);
}

/** Unread services total: members of S without a read row (bounded by NOTIFICATION_LIMIT). */
export const servicesUnread = (s: readonly ServiceNotice[], read: ReadonlySet<string>) => s.filter((n) => !read.has(n.id)).length;
