// M08 Batch 3 T2 (AUTH-M08-B3-T0-DECISIONS, Proposal C): the client identity generation and the messaging
// client. Stale results never restore private state; a missing viewer is never a match; a viewer or
// generation mismatch advances the identity; mutations are unavailable until the identity is established
// and are bound to the capture of the moment they were created; out-of-order session reads are ignored;
// BroadcastChannel signals carry nothing but the generic type and are never re-broadcast.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  __resetIdentityForTests,
  advance,
  announceIdentityChange,
  applySync,
  beginSync,
  canMutate,
  capture,
  checkResponse,
  currentViewer,
  identityGeneration,
  isCurrent,
  markUncertain,
  onIdentityChange,
  setResync,
} from '../../src/client/identity.ts';
import { messagingErrorKey, readOnlyKey, roleKey } from '../../src/client/messages.ts';
import { bodyLength, mutate, newClientMsgId, readOnce } from '../../src/client/messaging.ts';

const TOKEN_A = '0123456789abcdef.4';
const TOKEN_B = '0123456789abcdef.6';
const sync = (snapshot: string, token: string | null) => applySync(beginSync(), snapshot, token);

beforeEach(() => __resetIdentityForTests());
afterEach(() => vi.unstubAllGlobals());

describe('identity generation', () => {
  it('a capture stays current until the identity advances; every advance clears the server token and viewer', () => {
    sync('true|p-wang', TOKEN_A);
    expect(checkResponse(capture(), { viewer: 'mb-0000000000000001' }, TOKEN_A)).toBe('ok');
    const c = capture();
    expect(isCurrent(c)).toBe(true);
    expect(canMutate(c)).toBe(true);
    advance();
    expect(isCurrent(c)).toBe(false);
    expect(canMutate(c)).toBe(false);
    expect(currentViewer()).toBeNull();
    expect(canMutate(capture())).toBe(false); // nothing is established until the next authoritative read
  });

  it('applySync ignores an out-of-order (older) session read', () => {
    const first = beginSync();
    const second = beginSync();
    expect(applySync(second, 'true|p-chen', TOKEN_B)).toBe(true);
    expect(applySync(first, 'true|p-wang', TOKEN_A)).toBe(false); // the older answer never wins
    expect(capture().server).toBe(TOKEN_B);
  });

  it('a session read issued before an identity change can no longer restore the old token (review L4)', () => {
    sync('true|p-wang', TOKEN_A);
    const inFlight = beginSync();
    announceIdentityChange();
    expect(applySync(inFlight, 'true|p-wang', TOKEN_A)).toBe(false);
    expect(capture().server).toBeNull();
  });

  it('a changed persona snapshot advances; A → B → A seen only as a newer generation token advances too', () => {
    let n = 0;
    onIdentityChange(() => n++);
    sync('true|p-wang', TOKEN_A);
    expect(n).toBe(0);
    sync('true|p-chen', TOKEN_B);
    expect(n).toBe(1);
    sync('true|p-chen', '0123456789abcdef.8'); // same persona, newer generation (e.g. A → B → A elsewhere)
    expect(n).toBe(2);
    sync('true|p-chen', '0123456789abcdef.8');
    expect(n).toBe(2);
  });

  it('checkResponse: missing viewer is never a match; a different viewer or a newer token advances; a stale capture is dropped', () => {
    const resync = vi.fn();
    setResync(resync);
    sync('true|p-wang', TOKEN_A);
    const c = capture();
    expect(checkResponse(c, {}, TOKEN_A)).toBe('missing');
    expect(checkResponse(c, { viewer: '' }, TOKEN_A)).toBe('missing');
    expect(checkResponse(c, null, TOKEN_A)).toBe('missing');
    expect(currentViewer()).toBeNull();
    expect(checkResponse(c, { viewer: 'mb-000000000000000a' }, TOKEN_A)).toBe('ok');
    const g = identityGeneration();
    expect(checkResponse(c, { viewer: 'mb-000000000000000b' }, TOKEN_A)).toBe('mismatch');
    expect(identityGeneration()).toBe(g + 1);
    expect(resync).toHaveBeenCalledTimes(1);
    expect(checkResponse(c, { viewer: 'mb-000000000000000a' }, TOKEN_A)).toBe('stale');
    sync('true|p-wang', TOKEN_A);
    expect(checkResponse(capture(), { viewer: 'mb-000000000000000a' }, TOKEN_B)).toBe('mismatch'); // a newer token on a current answer
  });
});

describe('transient session failures (security review L2)', () => {
  it('an uncertain identity blocks mutations without advancing; the next good read restores them', () => {
    sync('true|p-wang', TOKEN_A);
    checkResponse(capture(), { viewer: 'mb-0000000000000001' }, TOKEN_A);
    const g = identityGeneration();
    markUncertain();
    expect(identityGeneration()).toBe(g); // drafts and pending sends survive a network blip
    expect(canMutate(capture())).toBe(false);
    sync('true|p-wang', TOKEN_A);
    expect(canMutate(capture())).toBe(true);
    expect(identityGeneration()).toBe(g);
  });
});

describe('BroadcastChannel signalling', () => {
  it('an announcement advances locally and posts only { type: "identity" }; a received signal advances and resyncs without re-broadcasting', async () => {
    const peer = new BroadcastChannel('gx-identity');
    (peer as unknown as { unref?: () => void }).unref?.();
    const seen: unknown[] = [];
    peer.onmessage = (e) => seen.push(e.data);
    const g = identityGeneration();
    announceIdentityChange();
    expect(identityGeneration()).toBe(g + 1);
    await new Promise((r) => setTimeout(r, 30));
    expect(seen).toEqual([{ type: 'identity' }]);
    const resync = vi.fn();
    setResync(resync);
    peer.postMessage({ type: 'identity' });
    await new Promise((r) => setTimeout(r, 30));
    expect(identityGeneration()).toBe(g + 2);
    expect(resync).toHaveBeenCalledTimes(1);
    expect(seen).toEqual([{ type: 'identity' }]); // nothing was re-broadcast
    peer.postMessage({ type: 'other', viewer: 'mb-0000000000000001' });
    await new Promise((r) => setTimeout(r, 30));
    expect(identityGeneration()).toBe(g + 2); // anything else is ignored
    peer.close();
  });
});

describe('messaging client: bound mutations and stale results', () => {
  function stubFetch(handler: (url: string, init?: RequestInit) => { status: number; body: unknown; generation?: string }) {
    const calls: { url: string; init?: RequestInit }[] = [];
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      const r = handler(url, init);
      return new Response(JSON.stringify(r.body), { status: r.status, headers: { 'content-type': 'application/json', ...(r.generation ? { 'x-session-generation': r.generation } : {}) } });
    });
    return calls;
  }

  it('mutations are refused locally (never sent) until the identity is established', async () => {
    const calls = stubFetch(() => ({ status: 201, body: {} }));
    expect(await mutate('/api/messages/blocks', { handle: 'mb-0000000000000002' })).toEqual({ kind: 'unavailable' });
    sync('true|p-wang', TOKEN_A);
    expect(await mutate('/api/messages/blocks', { handle: 'mb-0000000000000002' })).toEqual({ kind: 'unavailable' }); // viewer not yet known
    expect(calls).toEqual([]);
  });

  it('a mutation carries the capture’s token and viewer; a retry with the original capture is never re-bound after an identity change', async () => {
    sync('true|p-wang', TOKEN_A);
    checkResponse(capture(), { viewer: 'mb-0000000000000001' }, TOKEN_A);
    const calls = stubFetch(() => ({ status: 201, body: { viewer: 'mb-0000000000000001', message: {} }, generation: TOKEN_A }));
    const cap = capture();
    const r = await mutate('/api/messages/threads/th-0000000000000001/messages', { body: 'x', client_msg_id: newClientMsgId() }, cap);
    expect(r).toMatchObject({ kind: 'done', status: 201 });
    expect((calls[0]!.init!.headers as Record<string, string>)['x-expected-generation']).toBe(TOKEN_A);
    expect(JSON.parse(String(calls[0]!.init!.body))).toMatchObject({ expected_viewer: 'mb-0000000000000001' });
    advance();
    sync('true|p-wang', TOKEN_B);
    checkResponse(capture(), { viewer: 'mb-0000000000000001' }, TOKEN_B);
    expect(await mutate('/api/messages/threads/th-0000000000000001/messages', { body: 'x', client_msg_id: 'same' }, cap)).toEqual({ kind: 'unavailable' }); // old capture
    expect(calls).toHaveLength(1);
  });

  it('a delayed answer that arrives after an identity change is discarded (mutation and read)', async () => {
    sync('true|p-wang', TOKEN_A);
    checkResponse(capture(), { viewer: 'mb-0000000000000001' }, TOKEN_A);
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    vi.stubGlobal('fetch', async () => {
      await gate;
      return new Response(JSON.stringify({ viewer: 'mb-0000000000000001', reports: [] }), { status: 200, headers: { 'x-session-generation': TOKEN_A } });
    });
    const pendingWrite = mutate('/api/messages/blocks', { handle: 'mb-0000000000000002' });
    const pendingRead = readOnce('/api/mod/message-reports');
    advance(); // e.g. a switch in this tab or a signal from another
    release();
    expect(await pendingWrite).toEqual({ kind: 'stale' });
    expect(await pendingRead).toBeNull();
  });

  it('409 viewer_changed and 401 advance the identity and request a resync', async () => {
    const resync = vi.fn();
    setResync(resync);
    for (const [status, body] of [
      [409, { error: 'viewer_changed', viewer: 'mb-0000000000000001' }],
      [401, { error: 'no_persona' }],
    ] as const) {
      sync('true|p-wang', TOKEN_A);
      checkResponse(capture(), { viewer: 'mb-0000000000000001' }, TOKEN_A);
      stubFetch(() => ({ status, body }));
      const g = identityGeneration();
      expect(await mutate('/api/messages/blocks', { handle: 'mb-0000000000000002' })).toEqual({ kind: 'stale' });
      expect(identityGeneration()).toBe(g + 1);
    }
    expect(resync).toHaveBeenCalledTimes(2);
  });
});

describe('neutral copy and helpers', () => {
  it('refusals about other participants map to the same neutral copy', () => {
    for (const code of ['request_not_allowed', 'send_not_allowed', 'conflict_of_interest', 'something_new', undefined]) expect(messagingErrorKey(403, code)).toBe('error.msg.generic');
    expect(messagingErrorKey(404, 'not_found')).toBe('conv.unavailable');
    expect(messagingErrorKey(0, 'x')).toBe('error.offline');
    expect(readOnlyKey('booking_closed')).toBe('reason.booking_closed');
    expect(readOnlyKey('unexpected')).toBe('reason.send_not_allowed');
    expect(roleKey('family_manager')).toBe('role.family_manager');
    expect(roleKey('<script>')).toBe('role.participant');
  });
  it('client message ids are lowercase UUID v4; body length counts code points after trimming', () => {
    for (let i = 0; i < 20; i++) expect(newClientMsgId()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(bodyLength('  😀😀 \r\n')).toBe(2);
  });
});
