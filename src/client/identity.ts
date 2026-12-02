// M08 Batch 3 (OD-M8-30, IC-M8-4; AUTH-M08-B3-T0-DECISIONS Proposal C): the client identity generation.
//
// - `local` is a monotonic counter advanced on every observed identity change: a server-confirmed switch,
//   login, logout, reset or OPS context (announced by the accepted handlers), a same-browser
//   BroadcastChannel signal, a reset-epoch change, a changed session snapshot or generation token seen in
//   an AUTHORITATIVE `/api/session` read, a viewer mismatch or missing viewer in a messaging response,
//   and a 401.
// - Every messaging operation captures `local` (and the server generation token) when it is created; a
//   result whose capture is no longer current is discarded, so a stale response can never restore
//   private state, and a pending send or retry is never re-bound to a newer identity.
// - `server` is the authoritative token from the latest ordered `/api/session` read; until it is known,
//   messaging mutations are unavailable.
// - BroadcastChannel messages carry only `{ type: 'identity' }` (no ids, tokens, names, content, drafts
//   or evidence), are posted only after the server confirmed the change, and are never re-broadcast.
//   Delivery is same-origin, same-profile and best effort; the server remains the enforcement for writes.

type Listener = () => void;

let local = 0;
let server: string | null = null;
/** True after a FAILED session read (offline / 5xx): mutations wait, but nothing is discarded (security review L2). */
let uncertain = false;
let viewer: string | null = null;
let lastSnapshot: string | null = null;
let issued = 0;
let applied = 0;
/** True once an authoritative session read has been applied since the last identity change. */
let synced = false;
const listeners = new Set<Listener>();
const syncListeners = new Set<Listener>();
let resync: (() => void) | null = null;

const CHANNEL = 'gx-identity';
const channel: BroadcastChannel | null = typeof BroadcastChannel === 'function' ? new BroadcastChannel(CHANNEL) : null;
// Under Node (unit tests) an open channel would keep the process alive; browsers have no `unref`.
(channel as { unref?: () => void } | null)?.unref?.();
channel?.addEventListener('message', (e: MessageEvent) => {
  if ((e.data as { type?: unknown } | null)?.type !== 'identity') return;
  advance(); // never re-broadcast
  resync?.();
});

/** What an operation captures at creation. */
export type Capture = { local: number; server: string | null };

export const capture = (): Capture => ({ local, server });
export const isCurrent = (c: Capture): boolean => c.local === local;
/** Mutations need an established identity: a known server generation and a current capture. */
export const canMutate = (c: Capture): c is { local: number; server: string } => !uncertain && c.server !== null && c.local === local && server === c.server;

/** A session read failed transiently: block mutations until the next successful read; keep the identity. */
export function markUncertain(): void {
  uncertain = true;
}
export const currentViewer = (): string | null => viewer;
/**
 * Whether the session has been re-read since the last identity change (AUTH-M08-B3-FIX-1). Messaging
 * screens are not rendered until it is, so an identity change observed on another screen is followed by
 * an authoritative read when messaging is entered.
 */
export const isSynced = (): boolean => synced;
export const identityGeneration = (): number => local;

/** Invalidates every private messaging state; the identity must be re-established before mutating. */
export function advance(): void {
  local += 1;
  applied = issued; // a session read issued before this change can no longer restore the old token (review L4)
  synced = false;
  server = null;
  viewer = null;
  for (const l of [...listeners]) l();
}

/** Called by the accepted identity handlers ONLY after the server confirmed the change. */
export function announceIdentityChange(): void {
  advance();
  channel?.postMessage({ type: 'identity' });
}

/** Notified when an authoritative session read re-establishes the identity after a change (read-only use). */
export function onSync(l: Listener): () => void {
  syncListeners.add(l);
  return () => syncListeners.delete(l);
}

export function onIdentityChange(l: Listener): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** App registers how to re-read the authoritative session (`/api/session`). */
export function setResync(fn: (() => void) | null): void {
  resync = fn;
}
export const requestResync = (): void => resync?.();

/** Starts an ordered session read (concurrent refreshes may complete out of order). */
export const beginSync = (): number => ++issued;

/**
 * Applies an authoritative `/api/session` read. An older read than one already applied is ignored (false).
 * A changed snapshot (operator, persona) or a changed generation token — e.g. A → B → A performed in
 * another tab — advances the identity before the new token is adopted.
 */
export function applySync(seq: number, snapshot: string, generation: string | null): boolean {
  if (seq <= applied) return false;
  applied = seq;
  uncertain = false;
  // After an identity change (not synced) every earlier state is already invalidated and no messaging screen
  // is rendered, so this read only establishes the new identity (AUTH-M08-B3-FIX-1); a change detected
  // while synced (e.g. A → B → A missed elsewhere) advances it.
  const changed = synced && ((lastSnapshot !== null && snapshot !== lastSnapshot) || (server !== null && generation !== server));
  if (changed) advance();
  lastSnapshot = snapshot;
  server = generation;
  const was = synced;
  synced = true;
  if (!was) for (const l of [...syncListeners]) l(); // the identity is (re-)established (also after a change detected here)
  return true;
}

export type ViewerCheck = 'ok' | 'stale' | 'missing' | 'mismatch';

/**
 * Validates a messaging response against the identity its request was created under. A missing viewer is
 * never a match. The first viewer seen for the current identity is adopted; a different one advances the
 * identity (and asks for a resync). A differing generation token on a current response does the same.
 */
export function checkResponse(c: Capture, body: unknown, generation: string | null | undefined): ViewerCheck {
  if (!isCurrent(c)) return 'stale';
  if (generation && server !== null && generation !== server) {
    advance();
    resync?.();
    return 'mismatch';
  }
  const v = (body as { viewer?: unknown } | null)?.viewer;
  if (typeof v !== 'string' || v.length === 0) return 'missing';
  if (viewer === null) {
    viewer = v;
    return 'ok';
  }
  if (v === viewer) return 'ok';
  advance();
  resync?.();
  return 'mismatch';
}

/** Test support only: resets the module state between unit tests. */
export function __resetIdentityForTests(): void {
  local = 0;
  server = null;
  uncertain = false;
  viewer = null;
  lastSnapshot = null;
  issued = 0;
  applied = 0;
  synced = false;
  listeners.clear();
  syncListeners.clear();
  resync = null;
}
