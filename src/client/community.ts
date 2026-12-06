// M09 Batch 3 (M09_PLAN.md §H, §D.1, §D.2): the client side of the community, media authorization, community
// moderation and the OPS media simulation. Every M09 read and write goes through here.
// - Reads reuse the accepted identity generation (identity.ts): an answer whose capture is no longer current
//   is discarded; a member answer must carry the established viewer (checkResponse, D-B3-2 semantics); a
//   guest answer is applied only for a guest capture and only with `viewer: null` (a viewer appearing means
//   the identity changed elsewhere: the identity advances and the session is re-read).
// - Member writes use messaging.ts `mutate` unchanged (generation-bound, `expected_viewer`, stale discard).
// - The OPS recipient simulation has no viewer: its reads must carry the OPS context and the established
//   generation token; its writes are sent with that token and `expected_context`, and a 401 or
//   `operator_context_changed` advances the identity (the panel remounts).
// - Nothing here is authorization: the server decides; this keeps stale private data off the screen.
import { useEffect, useState } from 'preact/hooks';
import { api } from './api.ts';
import type { Locale, MessageKey } from './i18n.ts';
import { advance, canMutate, type Capture, capture, checkResponse, isCurrent, onIdentityChange, requestResync } from './identity.ts';
import { LIVE_INTERVAL_MS } from './live.ts';
import { newClientMsgId } from './messaging.ts';

// ---- Server shapes ---------------------------------------------------------------------------------------

export type Title = { zh: string; en: string };
export type MediaItem = { asset_id: string; kind: 'photo' | 'video'; title: Title; shown?: boolean };
/** RW-B2: `level_badge` is the RW-B1 V1 badge (a level number, or null when hidden); shown as a localized name. */
export type Author = { handle: string; display_name: string; level_badge?: number | null };
export type PostCard = {
  id: string;
  author: Author;
  excerpt: string;
  media: MediaItem[];
  like_count: number;
  comment_count: number;
  liked_by_me?: boolean;
  published_at: string;
  edited: boolean;
};
export type OwnPost = Omit<PostCard, 'excerpt'> & { body: string; own_status: 'visible' | 'held_review' | 'removed'; withdrawn: boolean; removal_reason: string | null; version: number };
export type PostDetail = (PostCard & { body: string; mine: false }) | (OwnPost & { liked_by_me: boolean; mine: true });
export type Page<T> = { viewer: string | null; items: T[]; next_cursor: string | null };
export type CommentView =
  | { id: string; placeholder: true; replies: CommentView[] }
  | { id: string; placeholder?: undefined; author: Author; body: string; at: string; mine: boolean; own_status?: string; version?: number; replies: CommentView[] };
export type MemberPage = {
  viewer: string | null;
  member: Author & { follower_count: number; following_count: number; followed_by_me?: boolean; self?: boolean };
  posts: PostCard[];
  next_cursor: string | null;
};
export type MediaOption = { asset_id: string; kind: 'photo' | 'video'; title: Title; authorized: true };
export type AuthView = {
  id: string;
  recipient_id?: string;
  recipient_display_name: string;
  publisher?: { handle: string | null; display_name: string };
  kinds: ('photo' | 'video')[];
  media_scope?: 'all_depicting_at_grant' | 'selected';
  asset_titles: Title[];
  status: 'active' | 'revoked';
  granted_via?: string;
  revoked_via?: string | null;
  granted_at: string;
  revoked_at: string | null;
  version: number;
};
export type AssetChoice = { asset_id: string; kind: 'photo' | 'video'; title: Title };
export type AccountAuthList = {
  viewer: string;
  recipients: { id: string; display_name: string; relation: 'self' | 'manager'; assets?: AssetChoice[] }[];
  for_my_recipients: AuthView[];
  granted_to_me: AuthView[];
};
export type OpsAuthList = {
  context: typeof OPS_CONTEXT;
  recipients: { id: string; display_name: string; assets: AssetChoice[] }[];
  authorizations: AuthView[];
  publishers: Author[];
};
export type QueueItem = { kind: 'post' | 'comment'; id: string; held: boolean; report_categories: Record<string, number>; priority: boolean; since: string };
export type Evidence = {
  kind: 'post' | 'comment';
  id: string;
  status: string;
  version: number;
  withdrawn?: boolean;
  body: string;
  last_visible_body: string | null;
  parent_post_excerpt: string | null;
  parent_comment_excerpt: string | null;
  rule_ids: { stored: string[]; live: string[] };
  report_categories: Record<string, number>;
  media: { asset_id: string; kind: string; title: Title | null; depicts_fictional_recipient: boolean; authorization: string; servable: boolean }[];
  author_role: string;
  decisions: { action: string; reason_code: string | null; at: string }[];
};

export const OPS_CONTEXT = 'ops_recipient_simulation' as const;
export const newClientId = newClientMsgId;
export const titleOf = (t: Title | null | undefined, locale: Locale) => (t ? (locale === 'en' ? t.en : t.zh) : '');
/** Same-origin media URL for one authorization context (the server re-checks live authorization on every request). */
export const mediaSrc = (assetId: string, ctx: { post: string } | { compose: true } | { mod: string }) => {
  if (!/^ma-[0-9a-f]{16}$/.test(assetId)) return '';
  const q = 'post' in ctx ? `post=${encodeURIComponent(ctx.post)}` : 'compose' in ctx ? 'compose=1' : `mod=${encodeURIComponent(ctx.mod)}`;
  return `/api/media/${assetId}?${q}`;
};

// ---- Response checks -------------------------------------------------------------------------------------

export type Check = 'ok' | 'stale' | 'missing' | 'mismatch';

/**
 * A member capture uses the accepted checkResponse. A guest capture accepts only `viewer: null` and a token
 * that matches its own; a viewer appearing (or a changed token) means the identity changed: advance + re-read.
 */
export function checkM09(cap: Capture, guest: boolean, body: unknown, generation: string | null | undefined): Check {
  if (!isCurrent(cap)) return 'stale';
  if (!guest) return checkResponse(cap, body, generation);
  const changedToken = !!generation && cap.server !== null && generation !== cap.server;
  const v = (body as { viewer?: unknown } | null)?.viewer;
  if (changedToken || (v !== null && v !== undefined)) {
    advance();
    requestResync();
    return 'mismatch';
  }
  return v === null ? 'ok' : 'missing';
}

/** OPS answers carry the OPS context and the established token; anything else is never applied. */
export function checkOps(cap: Capture, body: unknown, generation: string | null | undefined): Check {
  if (!isCurrent(cap)) return 'stale';
  if (cap.server === null || generation !== cap.server) {
    if (generation && cap.server !== null) {
      advance();
      requestResync();
      return 'mismatch';
    }
    return 'missing';
  }
  return (body as { context?: unknown } | null)?.context === OPS_CONTEXT ? 'ok' : 'missing';
}

// ---- Reads -----------------------------------------------------------------------------------------------

export type Live<T> = { status: number | 'neutral' | null; data: T | null; failing: boolean; reload: () => void };
const isFinal = (s: number) => s === 401 || s === 403 || s === 404;

/**
 * A polled, identity-bound read. `mode`: 'guest' | 'member' (session prop at mount; M09 screens remount on
 * every identity change) or 'ops'. Out-of-order answers are dropped; 401/403/404 are final for the screen.
 */
export function useM9Live<T>(path: string | null, mode: 'guest' | 'member' | 'ops', intervalMs = LIVE_INTERVAL_MS): Live<T> {
  const [state, setState] = useState<Omit<Live<T>, 'reload'>>({ status: null, data: null, failing: false });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (path === null) return;
    let alive = true;
    let issued = 0;
    let applied = 0;
    let final = false;
    const load = async () => {
      const seq = ++issued;
      const cap = capture();
      const res = await api.get<T>(path);
      if (!alive || final || seq < applied || !isCurrent(cap)) return;
      applied = seq;
      if (res.status === 200) {
        const c = mode === 'ops' ? checkOps(cap, res.data, res.generation) : checkM09(cap, mode === 'guest', res.data, res.generation);
        if (c === 'ok') setState({ status: 200, data: res.data, failing: false });
        else if (c === 'missing') setState({ status: 'neutral', data: null, failing: false });
      } else if (isFinal(res.status) || res.status === 409) {
        final = true;
        // An OPS read refused for a persona context: re-read the session (a changed snapshot advances the identity).
        if (res.status === 409 && mode === 'ops') requestResync();
        if (res.status === 401) {
          advance();
          requestResync();
        }
        setState({ status: res.status, data: null, failing: false });
      } else {
        setState((prev) => (prev.status === 200 ? { ...prev, failing: true } : { status: res.status, data: null, failing: true }));
      }
    };
    void load();
    const timer = setInterval(() => !final && void load(), intervalMs);
    const onVisible = () => document.visibilityState === 'visible' && !final && void load();
    document.addEventListener('visibilitychange', onVisible);
    const off = onIdentityChange(() => {
      alive = false;
      setState({ status: null, data: null, failing: false });
    });
    return () => {
      alive = false;
      clearInterval(timer);
      off();
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [path, mode, intervalMs, tick]);
  return { ...state, reload: () => setTick((n) => n + 1) };
}

/** A one-shot bound read (older pages). `null` = stale or not applicable. */
export async function readOnce9<T>(path: string, mode: 'guest' | 'member'): Promise<{ status: number; data: T | null } | null> {
  const cap = capture();
  const res = await api.get<T>(path);
  if (!isCurrent(cap)) return null;
  if (res.status === 200) return checkM09(cap, mode === 'guest', res.data, res.generation) === 'ok' ? { status: 200, data: res.data } : null;
  if (res.status === 401) {
    advance();
    requestResync();
    return null;
  }
  return { status: res.status, data: null };
}

// ---- OPS writes (operator-generation guard, §D.1) ---------------------------------------------------------

export type OpsResult<T> = { kind: 'done'; status: number; data: T | null } | { kind: 'stale' } | { kind: 'unavailable' };

/** Sends an OPS simulation write bound to the established generation; refused locally without one. */
export async function opsMutate<T>(path: string, body: Record<string, unknown>, cap: Capture = capture()): Promise<OpsResult<T>> {
  if (!canMutate(cap)) return { kind: 'unavailable' };
  const res = await api.postBound<T>(path, { ...body, expected_context: OPS_CONTEXT }, cap.server);
  if (!isCurrent(cap)) return { kind: 'stale' };
  const err = (res.data as { error?: string } | null)?.error;
  if (res.status === 401 || (res.status === 409 && (err === 'operator_context_changed' || err === 'context_requires_no_persona'))) {
    advance();
    requestResync();
    return { kind: 'stale' };
  }
  if (res.status === 0) return { kind: 'done', status: 0, data: null };
  const c = checkOps(cap, res.data, res.generation);
  if (c === 'stale' || c === 'mismatch') return { kind: 'stale' };
  return { kind: 'done', status: c === 'missing' ? -1 : res.status, data: c === 'ok' ? res.data : null };
}

// ---- G3: the community profile → M08 request handoff ---------------------------------------------------------

/**
 * OD-M9-B3-T0 G3: a single-use, in-memory, identity-bound preselection for the unchanged M08 request composer.
 * It is dropped on any identity change (switch, logout, reset), never persisted and never sends anything; the
 * composer applies it only if the handle is in its freshly authorized member directory and not blocked.
 */
let requestTarget: { handle: string; cap: Capture } | null = null;
onIdentityChange(() => {
  requestTarget = null;
});
export function setRequestTarget(handle: string): void {
  requestTarget = /^mb-[0-9a-f]{16}$/.test(handle) ? { handle, cap: capture() } : null;
}
/** Takes (and clears) the pending target if it belongs to the current identity. */
export function takeRequestTarget(): string | null {
  const t = requestTarget;
  requestTarget = null;
  return t && isCurrent(t.cap) ? t.handle : null;
}
/** Test support only. */
export const __peekRequestTarget = () => requestTarget;

// ---- Error copy ---------------------------------------------------------------------------------------------

const ERROR_KEYS: Record<string, MessageKey> = {
  login_required: 'm9.err.login',
  account_restricted: 'm9.err.restricted',
  media_not_authorized: 'm9.err.media',
  content_prohibited: 'm9.err.prohibited',
  invalid_transition: 'm9.err.transition',
  version_conflict: 'm9.err.version',
  interaction_not_allowed: 'm9.err.interaction',
  post_not_found: 'm9.err.unavailable',
  comment_not_found: 'm9.err.unavailable',
  member_not_found: 'm9.err.unavailable',
  not_found: 'm9.err.unavailable',
  self_follow: 'm9.err.generic',
  self_report: 'm9.err.selfReport',
  report_exists: 'm9.err.reportExists',
  rate_limited: 'm9.err.rate',
  idempotency_key_reused: 'm9.err.generic',
  not_recipient_self: 'm9.err.notSelf',
  not_authorized_for_recipient: 'm9.err.notManager',
  authorization_exists: 'm9.err.authExists',
  publisher_not_found: 'm9.err.publisher',
  publisher_not_eligible: 'm9.err.publisher',
  recipient_has_account: 'm9.err.generic',
  conflict_of_interest: 'm9.err.conflict',
  finding_required: 'm9.err.finding',
  not_moderator: 'm9.err.notModerator',
  invalid_body: 'm9.err.invalid',
};
export function m9ErrorKey(status: number, code: unknown): MessageKey {
  if (status === 0) return 'error.offline';
  if (status === -1) return 'error.msg.neutral';
  return (typeof code === 'string' && ERROR_KEYS[code]) || 'm9.err.generic';
}
export const errCode = (data: unknown): unknown => (data as { error?: unknown } | null)?.error;
