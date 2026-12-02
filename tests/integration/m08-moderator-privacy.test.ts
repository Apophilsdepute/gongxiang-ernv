// M08 Batch 2 (AUTH-M08-B2; M08_PLAN.md §F.2–§F.3, §E.4, IC-M8-3, IC-M8-8): moderator message-report review.
// Authority is server-derived and fresh (a stored moderator grant plus current capability); OPS privilege
// alone never moderates. Order: 401 → 403 not_moderator → 403 conflict_of_interest → 404. Conflicted reports
// are omitted from the list and refused on detail and close, whatever the moderator's current participant
// access. Evidence is one message fragment plus review metadata. Close-only, no sanctions.
// N38–N39, N99–N101. Test-only moderator grants on scratch databases (no fixture change).
import { afterEach, describe, expect, it } from 'vitest';
import { client } from '../support/client.ts';
import { json, noWrite, operatorOnly, pathB, restrict, revokeLi, type T } from '../support/bookings-http.ts';
import { as, HANDLE, markRead, SEED } from '../support/m08.ts';
import {
  cleanupApps,
  distinctRecipient,
  keysOf,
  lastAudit,
  leaksNothing,
  m8app,
  modClose,
  modGet,
  modList,
  nonM08State,
  reauthorize,
  reportMsg,
  sent,
  threadFor,
} from '../support/m08-booking.ts';

afterEach(cleanupApps);

const grantModerator = (t: T, persona: string) =>
  t.store.db.prepare("INSERT INTO role_grants (persona_id, role, origin, granted_at) VALUES (?, 'moderator', 'fixture_seed', '2026-11-17T00:00:00.000Z')").run(persona);
const seqMsg = (t: T, thread: string, seq: number) => (t.store.db.prepare('SELECT id FROM messages WHERE thread_id = ? AND seq = ?').get(thread, seq) as { id: string }).id;
const ids = (body: Record<string, unknown>) => (body.reports as { report_id: string }[]).map((r) => r.report_id);
const NAMES = ['王阿姨', '李女士', '李奶奶', '小陈', '小周', '小林', '晨光'];

/** 小陈 reports 小林's seeded request message: no moderator persona is involved. */
async function seededReport(t: T): Promise<string> {
  const chen = await as(t, 'p-chen');
  const r = await reportMsg(chen, SEED.request, seqMsg(t, SEED.request, 1), 'harassment');
  expect(r.status).toBe(201);
  return r.body.report_id as string;
}

describe('N38: moderator authority is server-derived and fresh; OPS alone never moderates', () => {
  it('no persona and an operator-only session get 401; a non-moderator or a restricted moderator gets 403 not_moderator', async () => {
    const t = m8app();
    const id = await seededReport(t);
    for (const c of [client(t.app), await operatorOnly(t)]) {
      expect(await json(await c.get('/api/mod/message-reports'))).toEqual({ status: 401, body: { error: 'no_persona' } });
      expect(await json(await c.get(`/api/mod/message-reports/${id}`))).toEqual({ status: 401, body: { error: 'no_persona' } });
      expect(await json(await c.post(`/api/mod/message-reports/${id}/close`, { outcome: 'reviewed_noted', expected_viewer: HANDLE['p-moderator'] }))).toEqual({ status: 401, body: { error: 'no_persona' } });
    }
    const chen = await as(t, 'p-chen');
    const refused = { status: 403, body: { error: 'not_moderator', viewer: HANDLE['p-chen'] } };
    expect(await modList(chen)).toEqual(refused);
    expect(await modGet(chen, id)).toEqual(refused);
    expect(await modGet(chen, 'mr-0000000000000000')).toEqual(refused); // before any lookup
    expect(await noWrite(t, () => modClose(chen, id))).toEqual(refused);
    restrict(t, 'p-moderator');
    const mod = await as(t, 'p-moderator');
    expect(await modList(mod)).toEqual({ status: 403, body: { error: 'not_moderator', viewer: HANDLE['p-moderator'] } });
  });
});

describe('N39 / N100: evidence is one message fragment and review metadata', () => {
  it('list and detail use a strict allowlist: no names, handles, account ids, booking ids, other messages or the reporter', async () => {
    const t = m8app();
    const id = await seededReport(t);
    const mod = await as(t, 'p-moderator');
    const list = await noWrite(t, () => modList(mod));
    expect(list.status).toBe(200);
    expect(keysOf(list.body)).toEqual(['reports', 'viewer']);
    expect(list.body.viewer).toBe(HANDLE['p-moderator']);
    const item = (list.body.reports as Record<string, unknown>[])[0]!;
    expect(keysOf(item)).toEqual(['category', 'closed_at', 'message', 'outcome', 'report_id', 'reported_at', 'status', 'thread_kind']);
    expect(keysOf(item.message)).toEqual(['at', 'body', 'sender_role']);
    expect(item).toMatchObject({ report_id: id, category: 'harassment', status: 'open', outcome: null, closed_at: null, thread_kind: 'social', message: { sender_role: 'member' } });
    leaksNothing(list.body, mod.viewer, ['p-', 'th-', 'bk-', 'ms-', ...NAMES]);
    const detail = await noWrite(t, () => modGet(mod, id));
    expect(detail.body).toEqual({ viewer: HANDLE['p-moderator'], report: item });
  });

  it('booking evidence carries only the sender’s role label', async () => {
    const t = m8app();
    const { bookingId } = pathB.confirmed(t);
    const li = await as(t, 'p-li-daughter');
    const chen = await as(t, 'p-chen');
    const th = await threadFor(li, bookingId);
    const m = await sent(li, th, '家属消息（虚构）');
    const r = await reportMsg(chen, th, m.id, 'scam_or_off_platform_payment');
    const mod = await as(t, 'p-moderator');
    const d = await modGet(mod, r.body.report_id as string);
    expect(d.body.report).toMatchObject({ thread_kind: 'booking', message: { body: '家属消息（虚构）', sender_role: 'family_manager' } });
    leaksNothing(d.body, mod.viewer, ['p-', 'th-', 'bk-', 'ms-', ...NAMES]);
  });
});

describe('D-B2-3 / D-B2-4: added fields and stale-identity precedence reveal nothing', () => {
  it('closed evidence adds only an outcome enum and a timestamp; a stale-identity close is the identical 409 for real and unknown reports, before any authority or lookup', async () => {
    const t = m8app();
    const id = await seededReport(t);
    const mod = await as(t, 'p-moderator');
    expect((await modClose(mod, id, 'reviewed_no_action')).status).toBe(200);
    const d = await modGet(mod, id);
    const report = d.body.report as Record<string, unknown>;
    expect(report.outcome).toBe('reviewed_no_action');
    expect(String(report.closed_at)).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    leaksNothing(d.body, mod.viewer, ['p-', 'th-', 'bk-', 'ms-', 'closed_by', ...NAMES]);
    for (const [who, persona] of [
      [mod, 'p-moderator'],
      [await as(t, 'p-chen'), 'p-chen'],
    ] as const) {
      const real = await noWrite(t, () => modClose(who, id, 'reviewed_noted', HANDLE['p-zhou']));
      const unknown = await noWrite(t, () => modClose(who, 'mr-0000000000000000', 'reviewed_noted', HANDLE['p-zhou']));
      expect(real).toEqual({ status: 409, body: { error: 'viewer_changed', viewer: HANDLE[persona] } });
      expect(unknown).toEqual(real);
    }
  });
});

describe('N39: close-only triage', () => {
  it('close is strict, audited by id, changes nothing else, replays exactly and refuses any other change', async () => {
    const t = m8app();
    const id = await seededReport(t);
    const mod = await as(t, 'p-moderator');
    for (const outcome of ['sanction', 'ban', '', 'REVIEWED_NOTED']) expect((await modClose(mod, id, outcome)).body).toMatchObject({ error: 'invalid_body', field: 'outcome' });
    expect(await modClose(mod, id, 'reviewed_noted', HANDLE['p-chen'])).toEqual({ status: 409, body: { error: 'viewer_changed', viewer: HANDLE['p-moderator'] } });
    const before = nonM08State(t.store);
    const r = await modClose(mod, id, 'reviewed_noted');
    expect(r.status).toBe(200);
    expect(r.body.report).toMatchObject({ report_id: id, status: 'closed', outcome: 'reviewed_noted' });
    expect(t.store.db.prepare('SELECT closed_by FROM message_reports WHERE id = ?').get(id)).toEqual({ closed_by: 'p-moderator' });
    expect(lastAudit(t.store)).toMatchObject({ actor: 'p-moderator', operation: 'message_report_closed' });
    expect(JSON.parse(lastAudit(t.store).detail)).toEqual({ report_id: id });
    expect(nonM08State(t.store)).toEqual(before); // no sanction, notice or other state
    expect((await noWrite(t, () => modClose(mod, id, 'reviewed_noted'))).status).toBe(200); // exact replay
    expect(await noWrite(t, () => modClose(mod, id, 'reviewed_no_action'))).toEqual({ status: 409, body: { error: 'invalid_transition', viewer: HANDLE['p-moderator'] } });
    for (const bad of ['mr-0000000000000000', 'x']) expect(await modClose(mod, bad)).toEqual({ status: 404, body: { error: 'not_found', viewer: HANDLE['p-moderator'] } });
  });
});

describe('N99–N101: historical-involvement conflict of interest', () => {
  it('a moderator who is a member of the social thread never sees, opens or closes its reports; another moderator does', async () => {
    const t = m8app();
    grantModerator(t, 'p-wang');
    const lin = await as(t, 'p-community');
    const r = await reportMsg(lin, SEED.conversation, seqMsg(t, SEED.conversation, 2)); // 王阿姨's message
    const id = r.body.report_id as string;
    const wang = await as(t, 'p-wang');
    expect(ids((await modList(wang)).body)).not.toContain(id);
    expect(await modGet(wang, id)).toEqual({ status: 403, body: { error: 'conflict_of_interest', viewer: HANDLE['p-wang'] } });
    expect(await noWrite(t, () => modClose(wang, id))).toEqual({ status: 403, body: { error: 'conflict_of_interest', viewer: HANDLE['p-wang'] } });
    const mod = await as(t, 'p-moderator');
    expect(ids((await modList(mod)).body)).toContain(id);
  });

  it('the bound manager stays conflicted after revocation and after re-authorization (generation B); a replacement manager is not involved', async () => {
    const t = m8app();
    grantModerator(t, 'p-li-daughter');
    grantModerator(t, 'p-wang');
    const { bookingId } = pathB.confirmed(t);
    const li = await as(t, 'p-li-daughter');
    const chen = await as(t, 'p-chen');
    const th = await threadFor(li, bookingId);
    const m = await sent(chen, th, '同学消息（虚构）');
    const r = await reportMsg(li, th, m.id, 'inappropriate');
    const id = r.body.report_id as string;
    const conflicted = async () => {
      expect(ids((await modList(li)).body)).not.toContain(id);
      expect(await modGet(li, id)).toEqual({ status: 403, body: { error: 'conflict_of_interest', viewer: HANDLE['p-li-daughter'] } });
      expect(await modClose(li, id)).toEqual({ status: 403, body: { error: 'conflict_of_interest', viewer: HANDLE['p-li-daughter'] } });
    };
    await conflicted();
    await revokeLi(t); // participant access lost — the conflict remains
    await conflicted();
    reauthorize(t.store, 'p-li-daughter');
    await conflicted();
    // 王阿姨 as a later replacement manager for 李奶奶 was never involved in this thread: she may review it.
    t.store.transaction(() => t.store.setManagerAuthStatus('ma-li-2', 'revoked', '2026-12-01T04:00:00.000Z')); // one active manager per recipient
    reauthorize(t.store, 'p-wang', 'ma-li-9');
    const wang = await as(t, 'p-wang');
    expect(ids((await modList(wang)).body)).toContain(id);
    expect((await modClose(wang, id, 'reviewed_noted')).status).toBe(200);
  });

  it('historical involvement alone: a former participant who only sent or only read stays conflicted after leaving the booking (review M1)', async () => {
    for (const how of ['sent', 'read'] as const) {
      const t = m8app();
      distinctRecipient(t.store, 'p-wang'); // requester-capable, so a moderator grant is effective
      const { bookingId } = pathB.confirmed(t);
      const self = await as(t, 'p-wang');
      const li = await as(t, 'p-li-daughter');
      const chen = await as(t, 'p-chen');
      const th = await threadFor(li, bookingId);
      const target = await sent(chen, th, '同学消息（虚构）');
      if (how === 'sent') await sent(self, th, '本人消息（虚构）');
      else expect((await markRead(self, th, 1)).status).toBe(200);
      const r = await reportMsg(li, th, target.id, 'other');
      const id = r.body.report_id as string;
      // Test-only: the account is unlinked from the recipient (no longer a structural party) and becomes a moderator.
      t.store.db.prepare("UPDATE recipient_profiles SET self_account_id = NULL WHERE id = 'r-li'").run();
      grantModerator(t, 'p-wang');
      expect(ids((await modList(self)).body), how).not.toContain(id);
      expect(await modGet(self, id), how).toEqual({ status: 403, body: { error: 'conflict_of_interest', viewer: HANDLE['p-wang'] } });
      expect(await noWrite(t, () => modClose(self, id)), how).toEqual({ status: 403, body: { error: 'conflict_of_interest', viewer: HANDLE['p-wang'] } });
      const mod = await as(t, 'p-moderator');
      expect(ids((await modList(mod)).body), how).toContain(id);
    }
  });

  it('a moderator who reported, sent or read in a thread is conflicted on every report in it', async () => {
    const t = m8app();
    grantModerator(t, 'p-wang');
    const wang = await as(t, 'p-wang');
    const lin = await as(t, 'p-community');
    const own = await reportMsg(wang, SEED.conversation, seqMsg(t, SEED.conversation, 1)); // 王阿姨 reports 小林
    const other = await reportMsg(lin, SEED.conversation, seqMsg(t, SEED.conversation, 2));
    for (const id of [own.body.report_id, other.body.report_id] as string[]) {
      expect(await modGet(wang, id)).toMatchObject({ status: 403, body: { error: 'conflict_of_interest' } });
    }
    expect((await modList(wang)).body.reports).toEqual([]);
  });
});
