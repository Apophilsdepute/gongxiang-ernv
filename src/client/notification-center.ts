// M09 Batch 3 (M09_PLAN.md §F, §F.3): client helpers for 消息 → 通知. The server projects every item live
// (hidden items are omitted, never redacted, and never counted); the client only maps an item's closed
// `target` to an existing route and validates its id before building a link.
import type { MessageKey } from './i18n.ts';
import { hrefFor } from './router.ts';

export type Target = { route: 'post'; id: string } | { route: 'member'; handle: string } | { route: 'booking'; id: string };
export type SocialItem = {
  id: string;
  kind: string;
  actor: { handle: string; display_name: string } | null;
  target: Target | null;
  excerpt: string | null;
  reason?: string | null;
  at: string;
  read: boolean;
};
export type ServiceItem = { id: string; booking_id: string; type: string; at: string; read: boolean; target: Target };
export type CenterSummary = { viewer: string; social_unread: number; services_unread: number; messaging: { unread_total: number; requests_incoming: number }; rewards_unread: number };

const SOCIAL_KINDS = ['post_liked', 'post_commented', 'comment_replied', 'new_follower', 'post_media_withdrawn', 'content_held', 'content_removed', 'content_approved', 'content_restored'] as const;
export const socialKindKey = (k: string): MessageKey => ((SOCIAL_KINDS as readonly string[]).includes(k) ? (`m9.n.${k}` as MessageKey) : 'm9.n.other');

/** The link for a notice target, or null when the target is absent or malformed (no link is rendered). */
export function targetHref(target: Target | null | undefined): string | null {
  if (!target) return null;
  const ok = (id: unknown, re: RegExp) => typeof id === 'string' && re.test(id);
  switch (target.route) {
    case 'post':
      return ok(target.id, /^po-[0-9a-f]{16}$/) ? hrefFor('post', target.id) : null;
    case 'member':
      return ok(target.handle, /^mb-[0-9a-f]{16}$/) ? hrefFor('member', target.handle) : null;
    case 'booking':
      return ok(target.id, /^bk-[0-9a-f]{16}$/) ? hrefFor('booking', target.id) : null;
    default:
      return null;
  }
}

/** The `through` bound for "mark all read": the newest item time seen (server times, ISO with ms). */
export function throughOf(items: readonly { at: string }[]): string | null {
  let max: string | null = null;
  for (const i of items) if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(i.at) && (max === null || i.at > max)) max = i.at;
  return max;
}

/** The 通知 segment's own count (§F.3): social + services; the 消息 tab badge stays the accepted M08 count. */
export const centerCount = (s: CenterSummary | null) => (s ? s.social_unread + s.services_unread : 0);
