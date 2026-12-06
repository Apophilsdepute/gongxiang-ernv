// Tiny hash router: no dependency, works when served from any local port.
import { useEffect, useState } from 'preact/hooks';
import type { MessageKey } from './i18n.ts';

export type Route =
  | 'community'
  | 'discover'
  | 'messages'
  | 'me'
  | 'demo'
  | 'ops'
  | 'family'
  | 'ops-accounts'
  | 'ops-confirm'
  // M03 (T6)
  | 'orders'
  | 'order-new'
  | 'order-edit'
  | 'order'
  | 'mod'
  | 'mod-case'
  // M04 (T5)
  | 'listing'
  | 'companion'
  | 'companion-profile'
  // M05 (Batch 3 T5; B3-D1)
  | 'proposal'
  | 'negotiations'
  // M06 (Batch 3 T5; B3-Q1)
  | 'booking'
  | 'bookings'
  | 'ops-visit-consent'
  // M07 (Batch 4)
  | 'notices'
  | 'ops-visits'
  // M08 (Batch 3)
  | 'conversation'
  | 'booking-chat'
  | 'mod-messages'
  // M09 (Batch 3)
  | 'post'
  | 'compose'
  | 'post-edit'
  | 'member'
  | 'me-posts'
  | 'media-auth'
  | 'ops-media'
  | 'mod-community'
  | 'notifications'
  // M10 (Batch 3)
  | 'favorites'
  | 'plans'
  | 'plan'
  | 'review'
  | 'enforcement'
  | 'appeal'
  | 'appeals'
  | 'mod-enforcement'
  | 'mod-reviews'
  | 'mod-appeals'
  | 'policy'
  // RW-B2
  | 'rewards'
  | 'rewards-notices';

export const TABS = [
  { route: 'community', key: 'tab.community' },
  { route: 'discover', key: 'tab.discover' },
  { route: 'messages', key: 'tab.messages' },
  { route: 'me', key: 'tab.me' },
] as const satisfies readonly { route: Route; key: MessageKey }[];

/** Routes addressed by a single path segment ("#/me"). */
const SIMPLE_ROUTES: ReadonlySet<string> = new Set<Route>([
  'community',
  'discover',
  'messages',
  'me',
  'demo',
  'ops',
  'ops-accounts',
  'ops-confirm',
  'orders',
  'mod',
  'companion-profile',
  'negotiations',
  'bookings',
  'ops-visit-consent',
  'notices',
  'ops-visits',
  'mod-messages',
  // M09 (Batch 3)
  'compose',
  'me-posts',
  'media-auth',
  'ops-media',
  'mod-community',
  'notifications',
  // M10 (Batch 3)
  'favorites',
  'plans',
  'enforcement',
  'appeals',
  'mod-enforcement',
  'mod-reviews',
  'mod-appeals',
  'policy',
  // RW-B2
  'rewards',
  'rewards-notices',
]);

/** Routes with exactly one record id after them ("#/family/<id>", "#/order/<id>", "#/mod/<id>"). */
const PARAM_ROUTES: Readonly<Record<string, Route>> = {
  family: 'family',
  order: 'order',
  mod: 'mod-case',
  // M04 (T5): C03 by opaque listing ref, C05 by opaque profile id.
  listing: 'listing',
  companion: 'companion',
  // M05 (T5): negotiation detail by opaque proposal id.
  proposal: 'proposal',
  // M06 (T5): A01 booking detail by opaque bk- id.
  booking: 'booking',
  // M08 (Batch 3): a conversation by opaque th- id; the booking's chat by its bk- id.
  conversation: 'conversation',
  'booking-chat': 'booking-chat',
  // M09 (Batch 3): a post by opaque po- id; a community profile by opaque mb- handle.
  post: 'post',
  member: 'member',
  // M10 (Batch 3): a recurring plan by opaque rp- id; a booking's reviews by its bk- id; an own appeal by ap- id.
  plan: 'plan',
  review: 'review',
  appeal: 'appeal',
};

/** Record ids are simple: letters, digits and '-' (the server's id convention). */
const ID_RE = /^[a-z0-9-]{1,64}$/i;

/**
 * Hash → route + parameter. A malformed id keeps the route but yields an empty parameter,
 * which the screen shows as "no access" (it is never sent to the server as typed).
 * Unknown shapes fall back to the community tab.
 *   #/orders            → orders
 *   #/orders/new        → order-new
 *   #/orders/<id>/edit  → order-edit (<id>)
 *   #/order/<id>        → order (<id>)
 *   #/mod               → mod
 *   #/mod/<id>          → mod-case (<id>)
 *   #/listing/<ref>     → listing (C03, opaque listing ref)
 *   #/companion/<id>    → companion (C05 profile)
 *   #/companion-profile → companion-profile (own read-only profile)
 *   #/proposal/<id>     → proposal (M05 negotiation detail, opaque ng- id)
 *   #/negotiations      → negotiations (M05 我的协商)
 *   #/booking/<id>      → booking (M06 A01, opaque bk- id)
 *   #/bookings          → bookings (M06 我的预约)
 *   #/ops-visit-consent → ops-visit-consent (M06 OPS simulated recipient visit consent)
 */
export function parseLocation(hash: string): { route: Route; param: string } {
  const parts = hash.replace(/^#\/?/, '').split('/');
  const [first = '', second, third] = parts;
  const id = (s: string | undefined) => (s !== undefined && ID_RE.test(s) ? s : '');

  if (parts.length === 1 && SIMPLE_ROUTES.has(first)) return { route: first as Route, param: '' };
  if (parts.length === 2 && first === 'orders' && second === 'new') return { route: 'order-new', param: '' };
  if (parts.length === 2 && Object.hasOwn(PARAM_ROUTES, first)) return { route: PARAM_ROUTES[first]!, param: id(second) };
  if (parts.length === 3 && first === 'orders' && third === 'edit') return { route: 'order-edit', param: id(second) };
  if (parts.length === 3 && first === 'post' && third === 'edit') return { route: 'post-edit', param: id(second) };
  return { route: 'community', param: '' };
}

export function parseRoute(hash: string): Route {
  return parseLocation(hash).route;
}

/** The record id after the route ("#/family/r-li" → "r-li"), or '' if absent or malformed. */
export function parseParam(hash: string): string {
  return parseLocation(hash).param;
}

/** Where a session lands after a reset or when its state becomes stale. */
export function startRoute(session: { operator: boolean }): Route {
  return session.operator ? 'ops' : 'me';
}

export function navigate(route: Route): void {
  location.hash = `#/${route}`;
}

/** Hash for a route that takes an id (only simple ids are ever produced). */
export function hrefFor(route: 'order' | 'order-edit' | 'mod-case' | 'listing' | 'companion' | 'proposal' | 'booking' | 'conversation' | 'booking-chat' | 'post' | 'post-edit' | 'member' | 'plan' | 'review' | 'appeal', id: string): string {
  if (!ID_RE.test(id)) return '#/me';
  switch (route) {
    case 'order':
      return `#/order/${id}`;
    case 'order-edit':
      return `#/orders/${id}/edit`;
    case 'mod-case':
      return `#/mod/${id}`;
    case 'listing':
      return `#/listing/${id}`;
    case 'companion':
      return `#/companion/${id}`;
    case 'proposal':
      return `#/proposal/${id}`;
    case 'booking':
      return `#/booking/${id}`;
    case 'conversation':
      return `#/conversation/${id}`;
    case 'booking-chat':
      return `#/booking-chat/${id}`;
    case 'post':
      return `#/post/${id}`;
    case 'post-edit':
      return `#/post/${id}/edit`;
    case 'member':
      return `#/member/${id}`;
    case 'plan':
      return `#/plan/${id}`;
    case 'review':
      return `#/review/${id}`;
    case 'appeal':
      return `#/appeal/${id}`;
  }
}

/** Current route plus its parameter; re-renders when either changes. */
export function useRoute(): { route: Route; param: string } {
  const [hash, setHash] = useState(() => location.hash);
  useEffect(() => {
    const onChange = () => setHash(location.hash);
    addEventListener('hashchange', onChange);
    return () => removeEventListener('hashchange', onChange);
  }, []);
  return parseLocation(hash);
}
