// M08 Batch 2 (AUTH-M08-B2; M08_PLAN.md §F.1, §E.4, IC-M8-1, IC-M8-6): message reports. The reporter must be
// a CURRENT reader, the message must belong to that thread, a reporter cannot report their own message and
// reports each message at most once. Categories come from the closed catalogue. A report causes nothing
// else: no sanction, notice, block, thread or booking change; audit rows carry ids only. N36–N44, N107.
import { afterEach, describe, expect, it } from 'vitest';
import { noWrite, pathB, restrict } from '../support/bookings-http.ts';
import { as, blockP, countOf, HANDLE, post, SEED } from '../support/m08.ts';
import { cleanupApps, keysOf, lastAudit, m8app, nonM08State, notFound, reportMsg, sent, threadFor } from '../support/m08-booking.ts';

afterEach(cleanupApps);

const seqMsg = (t: ReturnType<typeof m8app>, thread: string, seq: number) =>
  (t.store.db.prepare('SELECT id FROM messages WHERE thread_id = ? AND seq = ?').get(thread, seq) as { id: string }).id;

describe('N36–N37: report eligibility', () => {
  it('a current reader reports another member’s message once: 201, one id-only audit row, nothing else changes', async () => {
    const t = m8app();
    const chen = await as(t, 'p-chen'); // the recipient of the seeded request (小林 → 小陈)
    const msg = seqMsg(t, SEED.request, 1);
    const before = nonM08State(t.store);
    const threads = JSON.stringify(t.store.db.prepare('SELECT * FROM threads ORDER BY id').all());
    const r = await reportMsg(chen, SEED.request, msg, 'spam');
    expect(r.status).toBe(201);
    expect(keysOf(r.body)).toEqual(['category', 'report_id', 'status', 'viewer']);
    expect(r.body).toMatchObject({ viewer: HANDLE['p-chen'], category: 'spam', status: 'open' });
    expect(lastAudit(t.store)).toMatchObject({ actor: 'p-chen', operation: 'message_report_filed' });
    expect(JSON.parse(lastAudit(t.store).detail)).toEqual({ report_id: r.body.report_id });
    expect(lastAudit(t.store).detail).not.toContain('你好');
    expect(nonM08State(t.store)).toEqual(before);
    expect(JSON.stringify(t.store.db.prepare('SELECT * FROM threads ORDER BY id').all())).toBe(threads); // the request is not declined
    expect(countOf(t, 'blocks')).toBe(0);
    expect(await noWrite(t, () => reportMsg(chen, SEED.request, msg, 'other'))).toEqual({ status: 409, body: { error: 'report_exists', viewer: HANDLE['p-chen'] } });
  });

  it('self-report is 400; a message from another thread, an unknown or malformed id, or a non-reader is the identical 404', async () => {
    const t = m8app();
    const lin = await as(t, 'p-community');
    const wang = await as(t, 'p-wang');
    const own = seqMsg(t, SEED.conversation, 1); // 小林's own message
    const other = seqMsg(t, SEED.request, 1);
    expect(await noWrite(t, () => reportMsg(lin, SEED.conversation, own))).toEqual({ status: 400, body: { error: 'self_report', viewer: HANDLE['p-community'] } });
    expect(await reportMsg(wang, SEED.conversation, other)).toEqual(notFound(wang)); // not in that thread
    for (const id of ['ms-0000000000000000', 'x', own.toUpperCase()]) expect(await reportMsg(wang, SEED.conversation, id)).toEqual(notFound(wang));
    const zhou = await as(t, 'p-zhou');
    expect(await noWrite(t, () => reportMsg(zhou, SEED.conversation, own))).toEqual(notFound(zhou));
  });

  it('a blocked-out party cannot read and therefore cannot report (404); the blocker still can', async () => {
    const t = m8app();
    const wang = await as(t, 'p-wang');
    const lin = await as(t, 'p-community');
    await blockP(wang, 'p-community');
    const wangsMsg = seqMsg(t, SEED.conversation, 2);
    const linsMsg = seqMsg(t, SEED.conversation, 1);
    expect(await reportMsg(lin, SEED.conversation, wangsMsg)).toEqual(notFound(lin));
    expect((await reportMsg(wang, SEED.conversation, linsMsg)).status).toBe(201);
  });

  it('strict body: unknown keys, free text and categories outside the catalogue are 400 after read authority', async () => {
    const t = m8app();
    const chen = await as(t, 'p-chen');
    const msg = seqMsg(t, SEED.request, 1);
    for (const category of ['violence', '', 'HARASSMENT', 1]) expect((await reportMsg(chen, SEED.request, msg, category as string)).body).toMatchObject({ error: 'invalid_body', field: 'category' });
    expect((await post(chen, `/threads/${SEED.request}/messages/${msg}/report`, { category: 'spam', note: '自由文本' })).body).toMatchObject({ error: 'invalid_body', field: 'body' });
    expect(countOf(t, 'message_reports')).toBe(0);
  });

  it('N107: a restricted reader may still report (IC-M8-1)', async () => {
    const t = m8app();
    restrict(t, 'p-chen');
    const chen = await as(t, 'p-chen');
    expect((await reportMsg(chen, SEED.request, seqMsg(t, SEED.request, 1), 'safety_concern')).status).toBe(201);
  });

  it('booking threads: the companion reports the manager’s message; every catalogue category is accepted once per message', async () => {
    const t = m8app();
    const { bookingId } = pathB.confirmed(t);
    const li = await as(t, 'p-li-daughter');
    const chen = await as(t, 'p-chen');
    const id = await threadFor(li, bookingId);
    const ids = [];
    for (let i = 0; i < 6; i++) ids.push((await sent(li, id, `消息${i}（虚构）`)).id);
    const cats = ['harassment', 'spam', 'scam_or_off_platform_payment', 'safety_concern', 'inappropriate', 'other'];
    for (const [i, c] of cats.entries()) expect((await reportMsg(chen, id, ids[i]!, c)).status).toBe(201);
    expect(await reportMsg(li, id, ids[0]!)).toEqual({ status: 400, body: { error: 'self_report', viewer: HANDLE['p-li-daughter'] } });
    expect(countOf(t, 'message_reports')).toBe(6);
  });
});
