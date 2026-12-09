// M08 Batch 2 (AUTH-M08-B2; M08_PLAN.md §C.3, §C.6, §D.2–§D.4, §E.4): booking-thread authority, creation,
// sending, labels, projections, restriction and multi-party blocks on REAL bookings (Path A self, Path B
// manager with an accountless recipient, Path B with a distinct account-holding recipient). N27–N31,
// N92–N93, N102, N107–N109. Scratch databases only.
import { afterEach, describe, expect, it } from 'vitest';
import { cancel } from '../support/bookings.ts';
import { noWrite, pathA, pathB, restrict } from '../support/bookings-http.ts';
import { as, blockP, countOf, get, HANDLE, key, liftP, markRead, post, thread } from '../support/m08.ts';
import {
  auditOps,
  bt,
  cleanupApps,
  distinctRecipient,
  keysOf,
  lastAudit,
  leaksNothing,
  m8app,
  nonM08State,
  notFound,
  openBT,
  sendB,
  sent,
  threadFor,
} from '../support/m08-booking.ts';

afterEach(cleanupApps);

const NAMES = ['王阿姨', '李女士', '李奶奶', '小陈', '小周', '小林'];
const THREAD_KEYS = ['can_send', 'counterpart_read_seq', 'has_more', 'members', 'messages', 'read_only_reason', 'thread', 'viewer'];
const CONV_KEYS = ['booking_id', 'can_send', 'kind', 'last_seq', 'read_only_reason', 'thread_id', 'title', 'unread'];

describe('N27: reader set R(K) and GET without creation', () => {
  it('Path A (self): the requester-self and the companion read; everyone else gets the identical 404; GET never writes', async () => {
    const t = m8app();
    const { bookingId } = pathA.pending(t);
    for (const p of ['p-wang', 'p-chen']) {
      const m = await as(t, p);
      expect(await noWrite(t, () => bt(m, bookingId))).toEqual({ status: 200, body: { viewer: HANDLE[p], thread_id: null, can_send: true, read_only_reason: null } });
    }
    for (const p of ['p-zhou', 'p-community', 'p-moderator', 'p-li-daughter']) {
      const m = await as(t, p);
      expect(await noWrite(t, () => bt(m, bookingId))).toEqual(notFound(m));
      expect(await openBT(m, bookingId)).toEqual(notFound(m));
    }
    expect(countOf(t, 'threads')).toBe(2); // the two social seeds only
  });

  it('malformed and unknown booking ids are 404; a query on GET is 400 only after read authority', async () => {
    const t = m8app();
    const { bookingId } = pathA.pending(t);
    const wang = await as(t, 'p-wang');
    for (const id of ['bk-0000000000000000', 'x', 'BK-' + bookingId.slice(3), `${bookingId}x`]) expect(await bt(wang, id)).toEqual(notFound(wang));
    expect((await wang.c.get(`/api/messages/bookings/${bookingId}/thread?x=1`)).status).toBe(400);
    const zhou = await as(t, 'p-zhou');
    expect(await zhou.c.get(`/api/messages/bookings/${bookingId}/thread?x=1`).then(async (r) => ({ status: r.status, body: await r.json() }))).toEqual(notFound(zhou));
  });

  it('Path B (accountless 李奶奶): readers are the companion and the family manager only; no recipient principal', async () => {
    const t = m8app();
    const { bookingId } = pathB.confirmed(t);
    const li = await as(t, 'p-li-daughter');
    const chen = await as(t, 'p-chen');
    const id = await threadFor(li, bookingId);
    await sent(li, id, '家属发言（虚构）');
    const r = await thread(chen, id);
    expect(r.body.members).toEqual([{ label: 'companion' }, { label: 'family_manager' }]);
    expect((r.body.messages as { sender_label: string }[])[0]!.sender_label).toBe('family_manager');
  });

  it('N97: a distinct account-holding recipient participates as herself; the manager speaks as family manager', async () => {
    const t = m8app();
    distinctRecipient(t.store, 'p-community');
    const { bookingId } = pathB.confirmed(t);
    const self = await as(t, 'p-community');
    const li = await as(t, 'p-li-daughter');
    const chen = await as(t, 'p-chen');
    const id = await threadFor(self, bookingId);
    await sent(self, id, '本人发言（虚构）');
    await sent(li, id, '家属发言（虚构）');
    await sent(chen, id, '同学发言（虚构）');
    const r = await thread(li, id);
    expect(r.body.members).toEqual([{ label: 'companion' }, { label: 'recipient' }, { label: 'family_manager' }]);
    expect((r.body.messages as { sender_label: string; mine: boolean }[]).map((m) => [m.sender_label, m.mine])).toEqual([
      ['recipient', false],
      ['family_manager', true],
      ['companion', false],
    ]);
  });
});

describe('N27 / §C.3: creation requires current send eligibility and is idempotent', () => {
  it('the first eligible reader creates (201, one id-only audit row); a second POST by any reader is 200 with no write', async () => {
    const t = m8app();
    const { bookingId } = pathA.pending(t);
    const wang = await as(t, 'p-wang');
    const chen = await as(t, 'p-chen');
    const r = await openBT(wang, bookingId);
    expect(r.status).toBe(201);
    expect(keysOf(r.body)).toEqual(['can_send', 'read_only_reason', 'thread_id', 'viewer']);
    expect(lastAudit(t.store)).toMatchObject({ actor: 'p-wang', operation: 'booking_thread_created' });
    expect(JSON.parse(lastAudit(t.store).detail)).toEqual({ thread_id: r.body.thread_id, booking_id: bookingId });
    const again = await noWrite(t, () => openBT(chen, bookingId));
    expect(again).toEqual({ status: 200, body: { viewer: HANDLE['p-chen'], thread_id: r.body.thread_id, can_send: true, read_only_reason: null } });
    expect((await bt(wang, bookingId)).body.thread_id).toBe(r.body.thread_id);
  });

  it('strict body: unknown keys are 400 after read authority; a missing or foreign expected_viewer is refused first', async () => {
    const t = m8app();
    const { bookingId } = pathA.pending(t);
    const wang = await as(t, 'p-wang');
    expect((await openBT(wang, bookingId, { booking_id: bookingId })).body).toMatchObject({ error: 'invalid_body', field: 'body' });
    expect((await post(wang, `/bookings/${bookingId}/thread`, {}, HANDLE['p-chen']!)).body).toEqual({ error: 'viewer_changed', viewer: HANDLE['p-wang'] });
    expect(countOf(t, 'threads')).toBe(2);
  });

  it('D-B2-2: POST on an EXISTING thread by a read-only reader (restricted, blocked or read-only phase) returns that thread with no write; a non-reader gets 404 and no thread is ever created', async () => {
    const t = m8app();
    const { bookingId } = pathA.confirmed(t);
    const wang = await as(t, 'p-wang');
    const chen = await as(t, 'p-chen');
    const id = await threadFor(wang, bookingId);
    const expectOpen = async (m: typeof chen, reason: string) =>
      expect(await noWrite(t, () => openBT(m, bookingId))).toEqual({ status: 200, body: { viewer: m.viewer, thread_id: id, can_send: false, read_only_reason: reason } });
    restrict(t, 'p-chen');
    await expectOpen(chen, 'account_restricted');
    t.store.setAccountStatus({ personaId: 'p-chen', status: 'active', reasonCode: null, since: 'x' });
    await blockP(wang, 'p-chen');
    await expectOpen(chen, 'send_not_allowed');
    await liftP(wang, 'p-chen');
    expect(cancel(t.store, bookingId, 'p-wang').ok).toBe(true);
    await expectOpen(chen, 'booking_ended');
    await expectOpen(wang, 'booking_ended');
    const zhou = await as(t, 'p-zhou');
    expect(await noWrite(t, () => openBT(zhou, bookingId))).toEqual(notFound(zhou));
    expect((t.store.db.prepare("SELECT count(*) AS n FROM threads WHERE kind = 'booking'").get() as { n: number }).n).toBe(1);
  });

  it('a restricted reader cannot create (403 account_restricted, nothing written) but may still read', async () => {
    const t = m8app();
    const { bookingId } = pathA.pending(t);
    restrict(t, 'p-wang');
    const wang = await as(t, 'p-wang');
    expect((await bt(wang, bookingId)).body).toEqual({ viewer: HANDLE['p-wang'], thread_id: null, can_send: false, read_only_reason: 'account_restricted' });
    expect(await noWrite(t, () => openBT(wang, bookingId))).toEqual({ status: 403, body: { error: 'account_restricted', viewer: HANDLE['p-wang'] } });
  });
});

describe('N28–N31, N92–N93: sending, labels and projections', () => {
  it('thread, message and inbox projections use strict key allowlists, role labels and no handles, ids or counterpart names', async () => {
    const t = m8app();
    const { bookingId } = pathA.confirmed(t);
    const wang = await as(t, 'p-wang');
    const chen = await as(t, 'p-chen');
    const id = await threadFor(wang, bookingId);
    const msg = await sendB(wang, id, '周六见（虚构）');
    expect(msg.status).toBe(201);
    expect(keysOf(msg.body.message)).toEqual(['at', 'body', 'id', 'mine', 'sender_label', 'seq']);
    expect(msg.body.message).toMatchObject({ seq: 1, mine: true, sender_label: 'requester_self', body: '周六见（虚构）' });
    // VI-4 owner decision (unified public identity): the requester sees the companion's public display name.
    const alias = t.store.getPersona('p-chen')!.display_name;
    const names = (m: unknown) => NAMES.filter((n) => !(m === wang && n === alias));
    for (const [m, title] of [
      [wang, alias],
      [chen, '2026-12-19T10:00'],
    ] as const) {
      const r = await thread(m, id);
      expect(keysOf(r.body)).toEqual(THREAD_KEYS);
      expect(keysOf(r.body.thread)).toEqual(['booking_id', 'id', 'kind', 'title', 'version']);
      expect(r.body.thread).toEqual({ id, kind: 'booking', booking_id: bookingId, title, version: 1 });
      expect(r.body.counterpart_read_seq).toBeNull(); // no booking read receipts (OD-M8-21)
      leaksNothing(r.body, m.viewer, ['p-wang', 'p-chen', ...names(m)]);
      const inbox = await get(m, '/inbox');
      const conv = (inbox.body.conversations as Record<string, unknown>[]).find((c) => c.kind === 'booking')!;
      expect(keysOf(conv)).toEqual(CONV_KEYS);
      expect(conv).toMatchObject({ thread_id: id, booking_id: bookingId, title, last_seq: 1, unread: m === chen ? 1 : 0 });
      leaksNothing(conv, m.viewer, ['p-wang', 'p-chen', ...names(m)]);
    }
    expect((await get(chen, '/summary')).body).toEqual({ viewer: HANDLE['p-chen'], unread_total: 1, requests_incoming: 1 }); // the seeded social request
    expect((await markRead(chen, id, 1)).body).toEqual({ viewer: HANDLE['p-chen'], last_read_seq: 1 });
    expect((await thread(wang, id)).body.counterpart_read_seq).toBeNull();
    expect((await get(chen, '/summary')).body).toMatchObject({ unread_total: 0 });
    // Unrelated members never see it; social items carry no booking data.
    const zhou = await as(t, 'p-zhou');
    expect(JSON.stringify((await get(zhou, '/inbox')).body)).not.toContain(id);
    expect(await thread(zhou, id)).toEqual(notFound(zhou));
    const lin = await as(t, 'p-community');
    for (const c of (await get(lin, '/inbox')).body.conversations as Record<string, unknown>[]) expect(c).not.toHaveProperty('booking_id');
  });

  it('N28 / N88: free text is inert — words of agreement, payment or consent change no booking, consent, money or visit state', async () => {
    const t = m8app();
    const { bookingId } = pathA.pending(t);
    const wang = await as(t, 'p-wang');
    const chen = await as(t, 'p-chen');
    const id = await threadFor(wang, bookingId);
    const before = nonM08State(t.store);
    for (const text of ['我同意，价格改成500元（虚构）', '已同意到访，确认付款（虚构）', 'I accept the venue and consent to the visit']) await sent(chen, id, text);
    await sent(wang, id, '紧急！请报警（虚构）');
    expect(nonM08State(t.store)).toEqual(before);
    expect(auditOps(t.store).filter((o) => o.startsWith('message'))).toEqual([]);
  });

  it('accept, decline and reconsider do not exist for booking threads (404); the send body stays strict', async () => {
    const t = m8app();
    const { bookingId } = pathA.pending(t);
    const wang = await as(t, 'p-wang');
    const id = await threadFor(wang, bookingId);
    for (const a of ['accept', 'decline', 'reconsider']) expect(await post(wang, `/threads/${id}/${a}`, { expected_version: 1 })).toEqual(notFound(wang));
    expect((await post(wang, `/threads/${id}/messages`, { body: 'x', client_msg_id: key(), sender_label: 'companion' })).body).toMatchObject({ error: 'invalid_body' });
    expect(countOf(t, 'messages')).toBe(3);
  });

  it('N107–N109: restriction refuses only booking create and send; read, mark-read and replay still work', async () => {
    const t = m8app();
    const { bookingId } = pathA.pending(t);
    const chen = await as(t, 'p-chen');
    const id = await threadFor(chen, bookingId);
    const k = key();
    expect((await sendB(chen, id, '先发一条（虚构）', k)).status).toBe(201);
    restrict(t, 'p-chen');
    expect(await noWrite(t, () => sendB(chen, id, '受限后（虚构）'))).toEqual({ status: 403, body: { error: 'account_restricted', viewer: HANDLE['p-chen'] } });
    expect((await sendB(chen, id, '先发一条（虚构）', k)).status).toBe(200); // exact replay (IC-M8-2)
    expect((await thread(chen, id)).body).toMatchObject({ can_send: false, read_only_reason: 'account_restricted' });
    expect((await markRead(chen, id, 1)).status).toBe(200);
    const wang = await as(t, 'p-wang');
    expect((await sendB(wang, id)).status).toBe(201); // the other reader is unaffected
  });
});

describe('§C.6 / N102: multi-party blocks', () => {
  it('a block bars sending for the two parties involved only; the uninvolved reader still sends; everyone still reads; lifting restores', async () => {
    const t = m8app();
    distinctRecipient(t.store, 'p-community');
    const { bookingId } = pathB.confirmed(t);
    const self = await as(t, 'p-community');
    const li = await as(t, 'p-li-daughter');
    const chen = await as(t, 'p-chen');
    const id = await threadFor(li, bookingId);
    const before = nonM08State(t.store);
    expect((await blockP(chen, 'p-li-daughter')).body).toEqual({ viewer: HANDLE['p-chen'], active: true });
    for (const m of [chen, li]) {
      expect(await noWrite(t, () => sendB(m, id))).toEqual({ status: 403, body: { error: 'send_not_allowed', viewer: m.viewer } });
      expect((await thread(m, id)).body).toMatchObject({ can_send: false, read_only_reason: 'send_not_allowed' });
    }
    expect((await sendB(self, id)).status).toBe(201);
    for (const m of [chen, li, self]) expect((await thread(m, id)).status).toBe(200);
    expect(nonM08State(t.store)).toEqual(before); // booking, consent, visit, money, notices, clock untouched
    expect((await liftP(chen, 'p-li-daughter')).body).toEqual({ viewer: HANDLE['p-chen'], active: false });
    for (const m of [chen, li]) expect((await sendB(m, id)).status).toBe(201);
  });

  it('N110–N114: an exact replay after a block answers 200 with no write; a new key is refused send_not_allowed (review L5)', async () => {
    const t = m8app();
    const { bookingId } = pathA.confirmed(t);
    const wang = await as(t, 'p-wang');
    const chen = await as(t, 'p-chen');
    const id = await threadFor(wang, bookingId);
    const k = key();
    expect((await sendB(wang, id, '屏蔽前（虚构）', k)).status).toBe(201);
    await blockP(chen, 'p-wang');
    expect((await noWrite(t, () => sendB(wang, id, '屏蔽前（虚构）', k))).status).toBe(200);
    expect(await noWrite(t, () => sendB(wang, id, '屏蔽后（虚构）'))).toEqual({ status: 403, body: { error: 'send_not_allowed', viewer: HANDLE['p-wang'] } });
    expect(await noWrite(t, () => sendB(wang, id, '另一正文（虚构）', k))).toEqual({ status: 409, body: { error: 'idempotency_key_reused', viewer: HANDLE['p-wang'] } });
  });

  it('a reader blocked by another reader is refused neutrally, without saying who blocked whom, and cannot create the thread', async () => {
    const t = m8app();
    const { bookingId } = pathA.pending(t);
    const wang = await as(t, 'p-wang');
    const chen = await as(t, 'p-chen');
    await blockP(wang, 'p-chen');
    expect(await noWrite(t, () => openBT(chen, bookingId))).toEqual({ status: 403, body: { error: 'send_not_allowed', viewer: HANDLE['p-chen'] } });
    expect((await bt(chen, bookingId)).body).toEqual({ viewer: HANDLE['p-chen'], thread_id: null, can_send: false, read_only_reason: 'send_not_allowed' });
  });
});
