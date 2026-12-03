// M08 Batch 3: the client side of messaging and moderator report review. Every request goes through here.
// - Reads poll like useLive, but each answer is checked against the identity generation captured when the
//   request was issued (identity.ts): a stale answer is discarded, a missing `viewer` is never a match
//   (the data is not applied; neutral copy is shown), a mismatched viewer or generation token advances the
//   identity, and a 401 advances the identity and re-reads the session. 403/404 are final for the screen.
// - Mutations are bound to the identity snapshot they were created under: `X-Expected-Generation` carries
//   that snapshot's server token and `expected_viewer` its viewer. Without an established identity they
//   are refused locally (never sent); a result that arrives after an identity change is discarded.
// - Nothing here is authorization: the server decides everything; this only keeps stale private data off
//   the screen and stale operations off the wire.
import { useEffect, useState } from 'preact/hooks';
import { api, createApi } from './api.ts';
import { advance, canMutate, type Capture, capture, checkResponse, currentViewer, isCurrent, onIdentityChange, onSync, requestResync } from './identity.ts';
import { LIVE_INTERVAL_MS } from './live.ts';

// ---- Server shapes (all carry the caller's own `viewer`) -------------------------------------------------

export type SocialConversation = { thread_id: string; kind: 'social'; title: string; counterpart_handle: string; unread: number; last_seq: number; can_send: boolean; read_only_reason: string | null };
export type BookingConversation = { thread_id: string; kind: 'booking'; booking_id: string; title: string; unread: number; last_seq: number; can_send: boolean; read_only_reason: string | null };
export type Inbox = {
  viewer: string;
  conversations: (SocialConversation | BookingConversation)[];
  requests: { incoming: { thread_id: string; from_handle: string; from_name: string; at: string }[]; outgoing: { thread_id: string; to_handle: string; to_name: string; status: 'pending' | 'not_accepted' }[] };
};
export type Summary = { viewer: string; unread_total: number; requests_incoming: number };
export type Members = { viewer: string; members: { handle: string; display_name: string; blocked_by_me: boolean }[] };
export type Declined = { viewer: string; declined: { thread_id: string; from_handle: string; from_name: string; version: number }[] };
export type BlockList = { viewer: string; blocked: { handle: string; display_name: string }[] };
export type Message = { id: string; seq: number; mine: boolean; sender_label: string; body: string; at: string };
export type ThreadView = {
  viewer: string;
  thread: { id: string; kind: 'social' | 'booking'; title: string; version: number; counterpart_handle?: string; status?: string; booking_id?: string };
  members: { label: string }[];
  messages: Message[];
  has_more: boolean;
  can_send: boolean;
  read_only_reason: string | null;
  counterpart_read_seq: number | null;
};
export type BookingThread = { viewer: string; thread_id: string | null; can_send: boolean; read_only_reason: string | null };
export type ReportEvidence = {
  report_id: string;
  category: string;
  status: 'open' | 'closed';
  outcome: string | null;
  reported_at: string;
  closed_at: string | null;
  thread_kind: 'social' | 'booking';
  message: { body: string; at: string; sender_role: string };
};

/** Report categories and close outcomes: the server's closed catalogues (structured only). */
export const REPORT_CATEGORIES = ['harassment', 'spam', 'scam_or_off_platform_payment', 'safety_concern', 'inappropriate', 'other'] as const;
export const REPORT_OUTCOMES = ['reviewed_no_action', 'reviewed_noted'] as const;
export const BODY_MAX = 500;

// ---- Reads -------------------------------------------------------------------------------------------

/**
 * `status`: null while loading; 200 with data; 401/403/404 final; 'neutral' when an answer lacked the
 * caller's viewer (never applied); 0 offline / 5xx keep the last good data with `failing`.
 */
export type MsgLive<T> = { status: number | 'neutral' | null; data: T | null; failing: boolean; reload: () => void };
const isFinal = (s: number) => s === 401 || s === 403 || s === 404;

export function useMsgLive<T>(path: string | null, intervalMs = LIVE_INTERVAL_MS): MsgLive<T> {
  const [state, setState] = useState<Omit<MsgLive<T>, 'reload'>>({ status: null, data: null, failing: false });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (path === null) return;
    let alive = true;
    let issued = 0;
    let applied = 0;
    let final = false;
    let timer: ReturnType<typeof setInterval> | undefined;
    const stop = () => {
      if (timer !== undefined) clearInterval(timer);
      timer = undefined;
      document.removeEventListener('visibilitychange', onVisible);
    };
    const load = async () => {
      const seq = ++issued;
      const cap = capture();
      const res = await api.get<T>(path);
      if (!alive || final || seq < applied || !isCurrent(cap)) return; // out of order or stale identity
      applied = seq;
      if (res.status === 200) {
        const check = checkResponse(cap, res.data, res.generation);
        if (check === 'ok') setState({ status: 200, data: res.data, failing: false });
        else if (check === 'missing') setState({ status: 'neutral', data: null, failing: false });
        // 'mismatch' advanced the identity (screens remount); 'stale' is dropped
      } else if (isFinal(res.status)) {
        final = true;
        if (res.status === 401) {
          advance();
          requestResync();
        }
        setState({ status: res.status, data: null, failing: false });
        stop();
      } else {
        setState((prev) => (prev.status === 200 ? { ...prev, failing: true } : { status: res.status, data: null, failing: true }));
      }
    };
    const onVisible = () => document.visibilityState === 'visible' && void load();
    const offIdentity = onIdentityChange(() => {
      alive = false;
      stop();
      setState({ status: null, data: null, failing: false });
      setTick((n) => n + 1); // restart for the new identity (security review L1: a mounted badge kept polling stopped)
    });
    void load();
    timer = setInterval(load, intervalMs);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      alive = false;
      stop();
      offIdentity();
    };
  }, [path, intervalMs, tick]);
  return { ...state, reload: () => setTick((n) => n + 1) };
}

/** A one-shot bound read (older pages, evidence detail). `null` = stale or not applicable. */
export async function readOnce<T>(path: string): Promise<{ status: number; data: T | null } | null> {
  const cap = capture();
  const res = await api.get<T>(path);
  if (!isCurrent(cap)) return null;
  if (res.status === 200) {
    const check = checkResponse(cap, res.data, res.generation);
    if (check !== 'ok') return check === 'missing' ? { status: -1, data: null } : null;
  } else if (res.status === 401) {
    advance();
    requestResync();
    return null;
  }
  return { status: res.status, data: res.status === 200 ? res.data : null };
}

// ---- Mutations ----------------------------------------------------------------------------------------

/** A mutation result. `unavailable`: refused locally (no established identity) — nothing was sent. */
export type MutResult<T> = { kind: 'done'; status: number; data: T | null } | { kind: 'stale' } | { kind: 'unavailable' };

/**
 * Sends a mutation bound to `cap` (captured when the user created the operation — a retry passes the
 * ORIGINAL capture, so it is never re-bound to a newer identity).
 */
export async function mutate<T>(path: string, body: Record<string, unknown>, cap: Capture = capture()): Promise<MutResult<T>> {
  const viewer = currentViewer();
  if (!canMutate(cap) || viewer === null) return { kind: 'unavailable' };
  const res = await api.postBound<T>(path, { ...body, expected_viewer: viewer }, cap.server);
  if (!isCurrent(cap)) return { kind: 'stale' };
  if (res.status === 401) {
    advance();
    requestResync();
    return { kind: 'stale' };
  }
  if (res.status === 409 && (res.data as { error?: string } | null)?.error === 'viewer_changed') {
    advance();
    requestResync();
    return { kind: 'stale' };
  }
  const check = res.data === null ? 'missing' : checkResponse(cap, res.data, res.generation);
  if (check === 'stale' || check === 'mismatch') return { kind: 'stale' };
  if (check === 'missing') return { kind: 'done', status: res.status === 0 ? 0 : -1, data: null };
  return { kind: 'done', status: res.status, data: res.data };
}

/** A lowercase UUID v4 for `client_msg_id` (created once per message; reused by its retries). */
export function newClientMsgId(): string {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6]! & 0x0f) | 0x40;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** Client-side length check mirroring the server (code points); the server remains authoritative. */
export const bodyLength = (s: string) => [...s.replace(/\r\n/g, '\n').trim()].length;

/**
 * The badge count of one summary response (AUTH-M08-B3-FIX-1), or null when the answer belongs to an
 * earlier identity and must be dropped. A count is applied only for an ESTABLISHED identity (a known,
 * current, confirmed generation token) whose token the response carries, and whose viewer — when the
 * identity's viewer is already known — matches; anything else yields no private count (0). Pure: it never
 * adopts a viewer or advances the identity.
 */
export function badgeCount(cap: Capture, res: { status: number; data: unknown; generation?: string | null }): number | null {
  if (!isCurrent(cap)) return null;
  if (!canMutate(cap) || res.status !== 200 || res.generation !== cap.server) return 0;
  const d = res.data as Partial<Summary> | null;
  if (!d || typeof d.viewer !== 'string' || d.viewer.length === 0) return 0;
  const known = currentViewer();
  if (known !== null && known !== d.viewer) return 0;
  const part = (v: unknown) => (Number.isSafeInteger(v) && (v as number) >= 0 ? (v as number) : null);
  const a = part(d.unread_total);
  const b = part(d.requests_incoming);
  return a === null || b === null ? 0 : a + b;
}

/**
 * Unread total for the tab badge, only while a persona acts. It polls through its OWN api instance and has
 * no side effects: it never advances the identity, re-reads the session or reports an epoch change, so
 * the accepted M01–M07 screens behave exactly as before. A count from an earlier identity is discarded.
 */
const badgeApi = createApi();
export function useUnread(enabled: boolean): number {
  const [count, setCount] = useState(0);
  useEffect(() => {
    setCount(0);
    if (!enabled) return;
    let alive = true;
    let issued = 0;
    let applied = 0;
    const load = async () => {
      const seq = ++issued;
      const cap = capture();
      const res = await badgeApi.get<Summary>('/api/messages/summary');
      if (!alive || seq < applied) return; // out of order
      const n = badgeCount(cap, res);
      if (n === null) return; // an earlier identity's answer
      applied = seq;
      setCount(n);
    };
    void load();
    const timer = setInterval(load, 6000);
    const off = onIdentityChange(() => {
      setCount(0);
      void load();
    });
    const offSync = onSync(() => void load()); // a read only: the count reappears once the identity is re-established
    return () => {
      alive = false;
      clearInterval(timer);
      off();
      offSync();
    };
  }, [enabled]);
  return count;
}
