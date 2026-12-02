// M08 Batch 1 T1 (AUTH-M08-B1; M08_PLAN.md §C.2, §D.3, §D.4, §K): pure messaging rules (N61–N72 domain level,
// N107–N109 restriction, IC-M8-7 limiter).
import { describe, expect, it } from 'vitest';
import {
  canonicalPair,
  canReadSocial,
  COUNTED_REFUSALS,
  decideCreateRequest,
  decideSocialSend,
  decideTransition,
  MESSAGING_ACTIONS,
  MessagingLimiter,
  otherMember,
  parseBlockBody,
  parseLiftBody,
  parseReadBody,
  parseRequestBody,
  parseSendBody,
  parseTransitionBody,
  RATE_LIMITS,
  readExpectedViewer,
  restrictionRefuses,
  type SocialThread,
} from '../../src/domain/messaging.ts';

const A = 'p-community';
const B = 'p-chen';
const pair = canonicalPair(A, B)!;
const thread = (over: Partial<SocialThread> = {}): SocialThread => ({
  id: 'th-0000000000000001',
  member_lo: pair.lo,
  member_hi: pair.hi,
  requester_account_id: A,
  state: 'requested',
  decided_by: null,
  version: 1,
  ...over,
});
const none = { callerBlocksOther: false, otherBlocksCaller: false };
const H = 'mb-0123456789abcdef';
const UUID = '3f2b8c1e-4d5a-4b6c-8d7e-9f0a1b2c3d4e';

describe('canonical pairs', () => {
  it('orders members and refuses self-pairs', () => {
    expect(canonicalPair('p-zhou', 'p-chen')).toEqual({ lo: 'p-chen', hi: 'p-zhou' });
    expect(canonicalPair('p-chen', 'p-zhou')).toEqual({ lo: 'p-chen', hi: 'p-zhou' });
    expect(canonicalPair('p-chen', 'p-chen')).toBeNull();
    expect(otherMember(thread(), A)).toBe(B);
    expect(otherMember(thread(), B)).toBe(A);
  });
});

describe('N61–N66: request creation (R2-S)', () => {
  const create = (caller: string, t: SocialThread | undefined, blocks = none, callerActive = true) => decideCreateRequest({ caller, callerActive, thread: t, blocks });
  it('no thread → create', () => expect(create(A, undefined)).toEqual({ kind: 'create' }));
  it('requested: requester → request_pending; other → incoming_request_pending (with thread id)', () => {
    expect(create(A, thread())).toEqual({ kind: 'refuse', error: 'request_pending', threadId: 'th-0000000000000001' });
    expect(create(B, thread())).toEqual({ kind: 'refuse', error: 'incoming_request_pending', threadId: 'th-0000000000000001' });
  });
  it('accepted: either member → conversation_exists', () => {
    const t = thread({ state: 'accepted', decided_by: B, version: 2 });
    expect(create(A, t)).toMatchObject({ error: 'conversation_exists' });
    expect(create(B, t)).toMatchObject({ error: 'conversation_exists' });
  });
  it('declined: the declined requester can never re-request (P-12); the decliner is told to reconsider', () => {
    const t = thread({ state: 'declined', decided_by: B, version: 2 });
    expect(create(A, t)).toEqual({ kind: 'refuse', error: 'request_not_allowed' });
    expect(create(B, t)).toEqual({ kind: 'refuse', error: 'incoming_request_declined_by_you', threadId: t.id });
  });
  it('a block by the target is the uniform request_not_allowed, indistinguishable from a decline (no oracle)', () => {
    expect(create(A, undefined, { callerBlocksOther: false, otherBlocksCaller: true })).toEqual({ kind: 'refuse', error: 'request_not_allowed' });
    expect(create(A, thread({ state: 'accepted', decided_by: B, version: 2 }), { callerBlocksOther: false, otherBlocksCaller: true })).toEqual({ kind: 'refuse', error: 'request_not_allowed' });
  });
  it("the caller's own block is reported as the caller's own fact", () => {
    expect(create(A, undefined, { callerBlocksOther: true, otherBlocksCaller: false })).toEqual({ kind: 'refuse', error: 'blocked_by_you' });
  });
  it('N107: a restricted account cannot create a request (checked first)', () => {
    expect(create(A, undefined, none, false)).toEqual({ kind: 'refuse', error: 'account_restricted' });
    expect(create(A, thread({ state: 'accepted', decided_by: B, version: 2 }), none, false)).toMatchObject({ error: 'account_restricted' });
  });
});

describe('N67–N72: transitions, replay and staleness', () => {
  it('only the non-requester accepts or declines a requested thread', () => {
    expect(decideTransition(thread(), B, 'accept', 1)).toEqual({ kind: 'apply', to: 'accepted' });
    expect(decideTransition(thread(), B, 'decline', 1)).toEqual({ kind: 'apply', to: 'declined' });
    expect(decideTransition(thread(), A, 'accept', 1)).toEqual({ kind: 'refuse', error: 'invalid_transition' });
    expect(decideTransition(thread(), 'p-zhou', 'accept', 1)).toEqual({ kind: 'refuse', error: 'invalid_transition' });
  });
  it('reconsider: only the decliner, only from declined', () => {
    const d = thread({ state: 'declined', decided_by: B, version: 2 });
    expect(decideTransition(d, B, 'reconsider', 2)).toEqual({ kind: 'apply', to: 'accepted' });
    expect(decideTransition(d, A, 'reconsider', 2)).toEqual({ kind: 'refuse', error: 'invalid_transition' });
    expect(decideTransition(thread(), B, 'reconsider', 1)).toEqual({ kind: 'refuse', error: 'invalid_transition' });
    expect(decideTransition(d, B, 'accept', 2)).toEqual({ kind: 'refuse', error: 'invalid_transition' });
  });
  it('accepted is terminal: no decline, no accept, no reconsider', () => {
    const t = thread({ state: 'accepted', decided_by: B, version: 2 });
    expect(decideTransition(t, B, 'decline', 2)).toEqual({ kind: 'refuse', error: 'invalid_transition' });
    expect(decideTransition(t, B, 'reconsider', 2)).toEqual({ kind: 'refuse', error: 'invalid_transition' });
  });
  it('an exact repeat replays without a write; any other version mismatch is stale', () => {
    expect(decideTransition(thread({ state: 'accepted', decided_by: B, version: 2 }), B, 'accept', 1)).toEqual({ kind: 'replay' });
    expect(decideTransition(thread({ state: 'declined', decided_by: B, version: 2 }), B, 'decline', 1)).toEqual({ kind: 'replay' });
    expect(decideTransition(thread(), B, 'accept', 2)).toEqual({ kind: 'refuse', error: 'stale_version' });
    expect(decideTransition(thread({ state: 'declined', decided_by: B, version: 2 }), B, 'reconsider', 1)).toEqual({ kind: 'refuse', error: 'stale_version' });
  });
});

describe('blocks and sending', () => {
  it('a blocked member cannot read; a mutual block hides the thread from both; the blocker still reads', () => {
    const t = thread({ state: 'accepted', decided_by: B, version: 2 });
    expect(canReadSocial(t, A, none)).toBe(true);
    expect(canReadSocial(t, A, { callerBlocksOther: true, otherBlocksCaller: false })).toBe(true);
    expect(canReadSocial(t, A, { callerBlocksOther: false, otherBlocksCaller: true })).toBe(false);
    expect(canReadSocial(t, A, { callerBlocksOther: true, otherBlocksCaller: true })).toBe(false);
    expect(canReadSocial(t, 'p-zhou', none)).toBe(false);
  });
  it('sending needs an accepted thread and no block in either direction', () => {
    expect(decideSocialSend(thread(), A, none)).toEqual({ ok: false, error: 'request_not_accepted' });
    expect(decideSocialSend(thread(), B, none)).toEqual({ ok: false, error: 'request_not_accepted' });
    expect(decideSocialSend(thread({ state: 'declined', decided_by: B, version: 2 }), A, none)).toEqual({ ok: false, error: 'request_not_accepted' });
    const t = thread({ state: 'accepted', decided_by: B, version: 2 });
    expect(decideSocialSend(t, A, none)).toEqual({ ok: true });
    expect(decideSocialSend(t, A, { callerBlocksOther: true, otherBlocksCaller: false })).toEqual({ ok: false, error: 'send_not_allowed' });
  });
});

describe('N107–N109: restriction is action-specific (IC-M8-1)', () => {
  it('refuses exactly request creation and booking-thread creation/sending', () => {
    const refused = MESSAGING_ACTIONS.filter((a) => restrictionRefuses(a, false));
    expect(refused).toEqual(['create_request', 'create_booking_thread', 'send_booking']);
    expect(MESSAGING_ACTIONS.filter((a) => restrictionRefuses(a, true))).toEqual([]);
  });
});

describe('strict bodies', () => {
  it('expected_viewer must be a well-formed handle', () => {
    expect(readExpectedViewer({ expected_viewer: H })).toEqual({ ok: true, expectedViewer: H });
    for (const b of [null, [], 'x', {}, { expected_viewer: 'p-chen' }, { expected_viewer: 1 }]) expect(readExpectedViewer(b).ok).toBe(false);
  });
  it('request body: exact keys, handle, UUID v4, valid text', () => {
    const good = { to: H, body: ' 你好 ', client_msg_id: UUID, expected_viewer: H };
    expect(parseRequestBody(good)).toEqual({ ok: true, to: H, body: '你好', clientMsgId: UUID });
    expect(parseRequestBody({ ...good, sender: 'p-chen' })).toMatchObject({ ok: false, field: 'body' });
    expect(parseRequestBody({ ...good, to: 'p-chen' })).toMatchObject({ ok: false, field: 'to' });
    expect(parseRequestBody({ ...good, client_msg_id: UUID.toUpperCase() })).toMatchObject({ ok: false, field: 'client_msg_id' });
    expect(parseRequestBody({ ...good, body: '\u202e' })).toMatchObject({ ok: false, field: 'body' });
    const { expected_viewer: _, ...missing } = good;
    expect(parseRequestBody(missing).ok).toBe(false);
  });
  it('send, transition, read, block and lift bodies are strict', () => {
    expect(parseSendBody({ body: 'hi', client_msg_id: UUID, expected_viewer: H })).toEqual({ ok: true, body: 'hi', clientMsgId: UUID });
    expect(parseSendBody({ body: 'hi', client_msg_id: UUID, expected_viewer: H, thread_id: 'x' }).ok).toBe(false);
    expect(parseTransitionBody({ expected_version: 1, expected_viewer: H })).toEqual({ ok: true, expectedVersion: 1 });
    for (const v of [0, -1, 1.5, '1', null]) expect(parseTransitionBody({ expected_version: v, expected_viewer: H }).ok).toBe(false);
    expect(parseReadBody({ seq: 0, expected_viewer: H })).toEqual({ ok: true, seq: 0 });
    for (const v of [-1, 2001, 1.5, '3']) expect(parseReadBody({ seq: v, expected_viewer: H }).ok).toBe(false);
    expect(parseBlockBody({ handle: H, expected_viewer: H })).toEqual({ ok: true, handle: H });
    expect(parseBlockBody({ handle: 'p-wang', expected_viewer: H }).ok).toBe(false);
    expect(parseLiftBody({ expected_viewer: H })).toEqual({ ok: true });
    expect(parseLiftBody({ expected_viewer: H, handle: H }).ok).toBe(false);
  });
});

describe('IC-M8-7: MessagingLimiter', () => {
  const make = () => {
    let now = 1_000_000;
    const l = new MessagingLimiter(() => now);
    l.syncEpoch('0');
    return { l, advance: (ms: number) => (now += ms) };
  };
  it('messages: 10 per 10 s and 60 per 60 s, per account', () => {
    const { l, advance } = make();
    for (let i = 0; i < 10; i++) {
      expect(l.messageAllowed(A)).toBe(true);
      l.recordMessage(A);
    }
    expect(l.messageAllowed(A)).toBe(false);
    expect(l.messageAllowed(B)).toBe(true); // keyed by account
    advance(10_001);
    expect(l.messageAllowed(A)).toBe(true);
  });
  it('messages: the 60-per-minute rule binds on its own (a burst, then 30 s of quiet)', () => {
    const { l, advance } = make();
    for (let i = 0; i < 60; i++) l.recordMessage(A); // recorded directly: the 10/10 s check is not consulted here
    advance(30_000);
    expect(l.messageAllowed(A)).toBe(false); // the 10 s window is empty; 60 remain within the minute
    advance(30_001);
    expect(l.messageAllowed(A)).toBe(true);
  });
  it('request creations: 3 per 10 min and 10 per hour', () => {
    const { l, advance } = make();
    for (let i = 0; i < 3; i++) l.recordCreation(A);
    expect(l.creationAllowed(A)).toBe(false);
    advance(10 * 60_000 + 1);
    expect(l.creationAllowed(A)).toBe(true);
    for (let i = 0; i < 7; i++) {
      l.recordCreation(A);
      advance(4 * 60_000);
    }
    expect(l.creationAllowed(A)).toBe(false); // 10 within the hour
  });
  it('refusals: 10 within 10 min lock the account for 10 min', () => {
    const { l, advance } = make();
    for (let i = 0; i < 9; i++) l.recordRefusal(A);
    expect(l.refusalLocked(A)).toBe(false);
    l.recordRefusal(A);
    expect(l.refusalLocked(A)).toBe(true);
    expect(l.refusalLocked(B)).toBe(false);
    advance(10 * 60_000 + 1);
    expect(l.refusalLocked(A)).toBe(false);
  });
  it('a reset epoch change clears every counter', () => {
    const { l } = make();
    for (let i = 0; i < 10; i++) l.recordRefusal(A);
    for (let i = 0; i < 3; i++) l.recordCreation(A);
    l.syncEpoch('0');
    expect(l.refusalLocked(A)).toBe(true);
    l.syncEpoch('1');
    expect(l.refusalLocked(A)).toBe(false);
    expect(l.creationAllowed(A)).toBe(true);
  });
  it('the counted-refusal list excludes viewer, body and idempotency errors and the caller-own block', () => {
    for (const e of ['viewer_changed', 'invalid_body', 'idempotency_key_reused', 'rate_limited', 'blocked_by_you']) expect(COUNTED_REFUSALS).not.toContain(e);
    expect(RATE_LIMITS.refusedRequests.max).toBe(10);
  });
});

describe('B1 code review findings 3 and 7', () => {
  it('finding 3: a replay is recognised only for the edge that produced the state', () => {
    // requested → declined (v2) → reconsidered (v3): an accept "replay" at v2 was never a legal accept
    const r = thread({ state: 'accepted', decided_by: B, version: 3 });
    expect(decideTransition(r, B, 'accept', 2)).toEqual({ kind: 'refuse', error: 'invalid_transition' });
    expect(decideTransition(r, B, 'reconsider', 2)).toEqual({ kind: 'replay' });
    expect(decideTransition(thread({ state: 'accepted', decided_by: B, version: 2 }), B, 'reconsider', 1)).toEqual({ kind: 'refuse', error: 'invalid_transition' });
  });
  it('finding 7: probes during a lockout neither count nor extend it', () => {
    let now = 1_000_000;
    const l = new MessagingLimiter(() => now);
    l.syncEpoch('0');
    for (let i = 0; i < 10; i++) l.recordRefusal(A);
    expect(l.refusalLocked(A)).toBe(true);
    now += 9 * 60_000;
    for (let i = 0; i < 20; i++) l.recordRefusal(A); // ignored while locked
    now += 60_000 + 1;
    expect(l.refusalLocked(A)).toBe(false);
  });
});

