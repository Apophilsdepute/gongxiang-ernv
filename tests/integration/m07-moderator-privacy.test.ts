// M07 Batch 3 T2 (AUTH-M07-B3): the moderator HTTP API — N35 (moderator only; OPS → 404), N36 over HTTP,
// N37 (urgent incidents first), N39 (OPS files incidents for accountless recipients only), N40 (the
// moderator never receives D3), explicit response allowlists, GET read-only snapshots, the unchanged
// M03 /api/mod/cases contract, notices and no outbound network. Scratch databases only.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BookingRow } from '../../src/domain/booking.ts';
import { getBooking } from '../../src/store/bookings.ts';
import { disputeVisit, fileIncident, stopVisit } from '../../src/store/visits.ts';
import { client } from '../support/client.ts';
import { agreedPathB, confirmBooking, KEY2, PLACES } from '../support/bookings.ts';
import { actingAs, type C, json, makeBookingApp, noWrite, operatorOnly, opsContext, pathA, type T } from '../support/bookings-http.ts';
import { blockedAttempts } from '../support/no-network.ts';
import { atE, okResult, toAwaiting, toInProgress } from '../support/visits-http.ts';

const opened: T[] = [];
afterEach(() => {
  for (const x of opened.splice(0)) x.cleanup();
});
function app(): T {
  const t = makeBookingApp();
  opened.push(t);
  return t;
}
const MOD = 'p-moderator';
const VISIT_ITEM_KEYS = [
  'allowed_actions',
  'blocking_incidents',
  'booking_id',
  'conflict_of_interest',
  'dispute',
  'effective_status',
  'money',
  'payout_blocked_by',
  'review_reason',
  'settlement',
  'visit_state',
  'visit_version',
];
const INCIDENT_ITEM_KEYS = [
  'allowed_actions',
  'blocking',
  'booking_id',
  'category',
  'conflict_of_interest',
  'created_at',
  'demo_notice',
  'effective_status',
  'incident_id',
  'post_settlement',
  'reporter_role',
  'settlement',
  'severity',
  'status',
  'updated_at',
];
/** Nothing private: no CJK text (names, addresses, D3), no persona, authorization or place ids, no free text. */
const PRIVATE = /[㐀-鿿]|\bp-[a-z]|\bma-[a-z0-9]|\bmp-[0-9a-f]|detail|address|phone|contact(?!ed")|consent|verification|description|reporter_account/i;

const bookingOf = (t: T, id: string) => getBooking(t.store, id) as BookingRow;
/** Path A (王阿姨, order-origin) confirmed; disputed at E+10 (visit version 5). */
function confirmedA(t: T) {
  return bookingOf(t, pathA.confirmed(t).bookingId);
}
/** Path B (accountless 李奶奶, manager 李女士), its own payment key so both can coexist. */
function confirmedB(t: T) {
  return confirmBooking(t.store, agreedPathB(t.store), PLACES.homeLi, KEY2);
}
function disputedA(t: T, b: BookingRow = confirmedA(t)) {
  const bookingId = b.id;
  toAwaiting(t.store, b);
  okResult(disputeVisit(t.store, { actorId: 'p-wang', bookingId, input: { expectedVersion: 4, reasonCode: 'conduct_concern' }, now: atE(b, 10) }));
  t.set(atE(b, 30));
  return b;
}
/** Path B (accountless 李奶奶): in progress, then STOP through the OPS recipient channel → needs_review. */
async function needsReviewB(t: T, b: BookingRow) {
  const bookingId = b.id;
  toInProgress(t.store, b);
  const ops = await opsContext(t);
  t.set(atE(b, -20));
  expect((await ops.post('/api/ops/arrival-consent/stop', { bookingId, expectedVersion: 3 })).status).toBe(200);
  t.set(atE(b, 30));
  return b;
}
const resolve = (c: C, id: string, body: unknown) => c.post(`/api/mod/visits/${id}/resolve`, body);
const triage = (c: C, id: string, body: unknown = {}) => c.post(`/api/mod/incidents/${id}/triage`, body);
const close = (c: C, id: string, body: unknown = {}) => c.post(`/api/mod/incidents/${id}/close`, body);

describe('N35: moderator only — OPS, participants, no session and ungranted or restricted accounts get the identical 404', () => {
  it('every moderator route, for known, unknown and malformed ids and any body, answers 404 not_found and writes nothing', async () => {
    const t = app();
    const b = disputedA(t);
    const inc = okResult(fileIncident(t.store, { actorId: 'p-chen', bookingId: b.id, input: { category: 'other', severity: 'urgent' }, now: atE(b, 20) })).incidentId!;
    const callers: [string, C][] = [
      ['no session', client(t.app)],
      ['OPS only', await operatorOnly(t)],
      ['OPS recipient context', await opsContext(t)],
      ['requester', await actingAs(t, 'p-wang')],
      ['companion', await actingAs(t, 'p-chen')],
      ['ungranted verified account', await actingAs(t, 'p-zhou')],
    ];
    for (const [label, c] of callers) {
      const r0 = await noWrite(t, async () => json(await c.get('/api/mod/queue')));
      expect(r0, label).toEqual({ status: 404, body: { error: 'not_found' } });
      for (const id of [b.id, 'bk-ffffffffffffffff', 'nope']) {
        for (const body of [{ expectedVersion: 5, outcome: 'payout' }, { junk: 1 }, 'x']) {
          expect(await noWrite(t, async () => json(await resolve(c, id, body))), `${label} ${id}`).toEqual({ status: 404, body: { error: 'not_found' } });
        }
      }
      for (const id of [inc, 'in-ffffffffffffffff', 'nope']) {
        for (const body of [{}, { status: 'closed' }]) {
          expect(await noWrite(t, async () => json(await triage(c, id, body))), `${label} ${id}`).toEqual({ status: 404, body: { error: 'not_found' } });
          expect(await noWrite(t, async () => json(await close(c, id, body))), `${label} ${id}`).toEqual({ status: 404, body: { error: 'not_found' } });
        }
      }
    }
    // a restricted moderator loses authority at once (re-read on every request)
    const mod = await actingAs(t, MOD);
    expect((await mod.get('/api/mod/queue')).status).toBe(200);
    t.store.setAccountStatus({ personaId: MOD, status: 'restricted', reasonCode: 'simulated_risk', since: 'x' });
    expect(await noWrite(t, async () => json(await resolve(mod, b.id, { expectedVersion: 5, outcome: 'release' })))).toEqual({ status: 404, body: { error: 'not_found' } });
    expect(await noWrite(t, async () => json(await mod.get('/api/mod/queue')))).toEqual({ status: 404, body: { error: 'not_found' } });
  }, 60_000);

  it('there is no resolution or triage route under /api/ops (404), and the M03 /api/mod/cases contract is unchanged (401 / 403)', async () => {
    const t = app();
    const b = disputedA(t);
    const ops = await operatorOnly(t);
    for (const path of [`/api/ops/visits/${b.id}/resolve`, `/api/ops/visits/${b.id}/payout`, '/api/ops/resolve', '/api/ops/mod/queue', '/api/ops/incidents/in-ffffffffffffffff/triage']) {
      expect(await noWrite(t, async () => json(await ops.post(path, { bookingId: b.id, expectedVersion: 5, outcome: 'payout' }))), path).toEqual({ status: 404, body: { error: 'not_found' } });
    }
    expect(await json(await client(t.app).get('/api/mod/cases'))).toEqual({ status: 401, body: { error: 'no_persona' } });
    expect(await json(await (await actingAs(t, 'p-wang')).get('/api/mod/cases'))).toEqual({ status: 403, body: { error: 'not_moderator' } });
    expect((await (await actingAs(t, MOD)).get('/api/mod/cases')).status).toBe(200);
  });

  it('the operator flag adds nothing: an operator session acting as the moderator persona has exactly the moderator account\'s authority', async () => {
    const t = app();
    const b = disputedA(t);
    const mod = await actingAs(t, MOD); // persona switching is an operator facility in this demo
    t.store.db.prepare("DELETE FROM role_grants WHERE persona_id = ? AND role = 'moderator'").run(MOD); // grant removed (direct SQL)
    expect(await noWrite(t, async () => json(await resolve(mod, b.id, { expectedVersion: 5, outcome: 'release' })))).toEqual({ status: 404, body: { error: 'not_found' } });
  });
});

describe('V8p / V8r over HTTP: strict body (N36), refusal codes, replay and the response allowlist', () => {
  it('resolve returns exactly the moderator visit item; amounts, payees and other outcomes are 400; stale 409; replay 200; conflict 403', async () => {
    const t = app();
    const b = disputedA(t);
    const mod = await actingAs(t, MOD);
    for (const body of [{ expectedVersion: 5, outcome: 'payout', amountFen: 100 }, { expectedVersion: 5, outcome: 'payout', payee: 'p-zhou' }, { expectedVersion: 5, outcome: 'half' }, {}, 'x']) {
      const r = await noWrite(t, async () => json(await resolve(mod, b.id, body)));
      expect(r.status, JSON.stringify(body)).toBe(400);
      expect(r.body.error).toBe('invalid_field');
    }
    expect(await noWrite(t, async () => json(await resolve(mod, b.id, { expectedVersion: 4, outcome: 'payout' })))).toEqual({ status: 409, body: { error: 'stale_version' } });
    const ok = await resolve(mod, b.id, { expectedVersion: 5, outcome: 'payout' });
    expect(ok.headers.get('cache-control')).toBe('no-store');
    const item = (await ok.json()) as Record<string, unknown>;
    expect(Object.keys(item).sort()).toEqual(VISIT_ITEM_KEYS);
    expect(item).toEqual({
      booking_id: b.id,
      effective_status: 'closed:moderator_payout',
      visit_state: 'closed',
      visit_version: 6,
      review_reason: null,
      dispute: { reason_code: 'conduct_concern', status: 'resolved', resolution: 'payout' },
      blocking_incidents: { open: 0, triaged: 0 },
      settlement: 'payout',
      money: 'paid_out',
      allowed_actions: [],
      payout_blocked_by: null,
      conflict_of_interest: false,
    });
    expect(JSON.stringify(item)).not.toMatch(PRIVATE);
    // exact replay → the same item, nothing written; the other outcome → 409 visit_settled
    expect(await noWrite(t, async () => json(await resolve(mod, b.id, { expectedVersion: 5, outcome: 'payout' })))).toEqual({ status: 200, body: item });
    expect(await noWrite(t, async () => json(await resolve(mod, b.id, { expectedVersion: 5, outcome: 'release' })))).toEqual({ status: 409, body: { error: 'visit_settled' } });
    // conflict of interest (a granted party)
    const t2 = app();
    const b2 = disputedA(t2);
    t2.store.db.prepare("INSERT INTO role_grants (persona_id, role, origin, granted_at) VALUES ('p-chen', 'moderator', 'fixture_seed', '2026-11-01T00:00:00.000Z')").run();
    const chen = await actingAs(t2, 'p-chen');
    expect(await noWrite(t2, async () => json(await resolve(chen, b2.id, { expectedVersion: 5, outcome: 'payout' })))).toEqual({ status: 403, body: { error: 'conflict_of_interest' } });
  });

  it('an open blocking incident: payout 409 incident_open (the queue advertises release only); after triage the payout succeeds', async () => {
    const t = app();
    const b = disputedA(t);
    const inc = okResult(fileIncident(t.store, { actorId: 'p-chen', bookingId: b.id, input: { category: 'safety_concern', severity: 'routine' }, now: atE(b, 20) })).incidentId!;
    const mod = await actingAs(t, MOD);
    const q = (await json(await mod.get('/api/mod/queue'))).body as { visits: Record<string, unknown>[] };
    expect(q.visits).toEqual([expect.objectContaining({ booking_id: b.id, allowed_actions: ['release'], payout_blocked_by: 'incident_open', blocking_incidents: { open: 1, triaged: 0 } })]);
    expect(await noWrite(t, async () => json(await resolve(mod, b.id, { expectedVersion: 5, outcome: 'payout' })))).toEqual({ status: 409, body: { error: 'incident_open' } });
    const tr = await json(await triage(mod, inc));
    expect(tr.status).toBe(200);
    expect(Object.keys(tr.body).sort()).toEqual(INCIDENT_ITEM_KEYS);
    expect(tr.body).toMatchObject({ incident_id: inc, status: 'triaged', allowed_actions: ['close'], blocking: true, post_settlement: false, demo_notice: null });
    expect((await resolve(mod, b.id, { expectedVersion: 5, outcome: 'payout' })).status).toBe(200);
    const cl = await json(await close(mod, inc));
    expect(cl).toMatchObject({ status: 200, body: { status: 'closed', allowed_actions: [], settlement: 'payout' } });
    expect(await noWrite(t, async () => json(await close(mod, inc)))).toEqual({ status: 409, body: { error: 'invalid_transition' } });
    expect(await noWrite(t, async () => json(await triage(mod, inc, { status: 'triaged' })))).toMatchObject({ status: 400, body: { error: 'invalid_field' } });
  });
});

describe('the moderator queue (N37, allowlists, read-only)', () => {
  it('urgent incidents first, then open before triaged, then oldest; review visits listed; exact allowlists; no private data', async () => {
    const t = app();
    const a0 = confirmedA(t);
    const b0 = confirmedB(t);
    const a = disputedA(t, a0);
    const bm = await needsReviewB(t, b0);
    const file = (b: BookingRow, actorId: string, severity: string, min: number) =>
      okResult(fileIncident(t.store, { actorId, bookingId: b.id, input: { category: 'conduct_concern', severity }, now: atE(b, min) })).incidentId!;
    const r1 = file(a, 'p-chen', 'routine', 21);
    const u1 = file(a, 'p-wang', 'urgent', 22);
    const r2 = file(bm, 'p-chen', 'routine', 23);
    const u2 = file(bm, 'p-li-daughter', 'urgent', 24);
    const mod = await actingAs(t, MOD);
    expect((await triage(mod, u1)).status).toBe(200); // urgent, triaged → after the open urgent one
    const res = await noWrite(t, async () => json(await mod.get('/api/mod/queue')));
    expect(res.status).toBe(200);
    const q = res.body as { incidents: Record<string, unknown>[]; visits: Record<string, unknown>[] };
    expect(Object.keys(q).sort()).toEqual(['incidents', 'visits']);
    expect(q.incidents.map((x) => x.incident_id)).toEqual([u2, u1, r1, r2]);
    for (const x of q.incidents) {
      expect(Object.keys(x).sort()).toEqual(INCIDENT_ITEM_KEYS);
      expect(x.demo_notice).toBe(x.severity === 'urgent' ? 'demo_no_emergency_contacted' : null);
    }
    expect(q.incidents[0]).toMatchObject({ severity: 'urgent', status: 'open', reporter_role: 'requester', blocking: true, allowed_actions: ['triage'], settlement: 'none' });
    // both review visits are listed (urgent-incident visits first, then the older update)
    expect(new Set(q.visits.map((x) => x.booking_id))).toEqual(new Set([a.id, bm.id]));
    for (const x of q.visits) expect(Object.keys(x).sort()).toEqual(VISIT_ITEM_KEYS);
    expect(q.visits.find((x) => x.booking_id === bm.id)).toMatchObject({ visit_state: 'needs_review', review_reason: 'recipient_stopped', dispute: null, money: 'held' });
    expect(q.visits.find((x) => x.booking_id === a.id)).toMatchObject({ visit_state: 'disputed', visit_version: 5, dispute: { reason_code: 'conduct_concern', status: 'open', resolution: null } });
    expect(JSON.stringify(q)).not.toMatch(PRIVATE);
    // the queue changes nothing (snapshot above) and is the same on a repeat
    expect((await json(await mod.get('/api/mod/queue'))).body).toEqual(q);
  });

  it('closed incidents and settled visits leave the queue; post-settlement incidents appear, inert (post_settlement true, blocking false)', async () => {
    const t = app();
    const b = disputedA(t);
    const mod = await actingAs(t, MOD);
    expect((await resolve(mod, b.id, { expectedVersion: 5, outcome: 'release' })).status).toBe(200);
    const inc = okResult(fileIncident(t.store, { actorId: 'p-chen', bookingId: b.id, input: { category: 'other', severity: 'routine' }, now: atE(b, 60) })).incidentId!;
    const q = (await json(await mod.get('/api/mod/queue'))).body as { incidents: Record<string, unknown>[]; visits: unknown[] };
    expect(q.visits).toEqual([]);
    expect(q.incidents).toEqual([expect.objectContaining({ incident_id: inc, post_settlement: true, blocking: false, settlement: 'release', effective_status: 'closed:moderator_release' })]);
    expect((await triage(mod, inc)).status).toBe(200);
    expect((await close(mod, inc)).status).toBe(200);
    expect(((await json(await mod.get('/api/mod/queue'))).body as { incidents: unknown[] }).incidents).toEqual([]);
  });
});

describe('N39 and N40', () => {
  it('N39: OPS files an incident for an accountless recipient (it reaches the moderator queue as operator_for_recipient); for a recipient with an account → 404', async () => {
    const t = app();
    const a0 = confirmedA(t);
    const b0 = confirmedB(t);
    const a = disputedA(t, a0);
    const bm = await needsReviewB(t, b0);
    const ops = await opsContext(t);
    const r = await json(await ops.post('/api/ops/arrival-consent/incidents', { bookingId: bm.id, category: 'health_concern', severity: 'urgent' }));
    expect(r.status).toBe(200);
    expect(await noWrite(t, async () => json(await ops.post('/api/ops/arrival-consent/incidents', { bookingId: a.id, category: 'health_concern', severity: 'urgent' })))).toEqual({ status: 404, body: { error: 'not_found' } });
    const mod = await actingAs(t, MOD);
    const q = (await json(await mod.get('/api/mod/queue'))).body as { incidents: Record<string, unknown>[] };
    expect(q.incidents).toEqual([expect.objectContaining({ booking_id: bm.id, reporter_role: 'operator_for_recipient', severity: 'urgent', demo_notice: 'demo_no_emergency_contacted' })]);
  });

  it('N40: the moderator never receives D3 — meeting detail and the booking view are 404 in every state; no notice is ever addressed to the moderator', async () => {
    const t = app();
    const { bookingId } = pathA.confirmed(t);
    const b = bookingOf(t, bookingId);
    const mod = await actingAs(t, MOD);
    t.set(new Date(b.start_min * 60_000 - 30 * 60_000)); // inside the D3 window for the parties
    expect((await (await actingAs(t, 'p-chen')).get(`/api/bookings/${bookingId}/meeting-detail`)).status).toBe(200);
    expect(await noWrite(t, async () => json(await mod.get(`/api/bookings/${bookingId}/meeting-detail`)))).toEqual({ status: 404, body: { error: 'not_found' } });
    expect((await mod.get(`/api/bookings/${bookingId}`)).status).toBe(404);
    toAwaiting(t.store, b);
    okResult(disputeVisit(t.store, { actorId: 'p-wang', bookingId, input: { expectedVersion: 4, reasonCode: 'other' }, now: atE(b, 10) }));
    t.set(atE(b, 30));
    expect(await noWrite(t, async () => json(await mod.get(`/api/bookings/${bookingId}/meeting-detail`)))).toEqual({ status: 404, body: { error: 'not_found' } });
    expect((await resolve(mod, bookingId, { expectedVersion: 5, outcome: 'payout' })).status).toBe(200);
    expect(await noWrite(t, async () => json(await mod.get(`/api/bookings/${bookingId}/meeting-detail`)))).toEqual({ status: 404, body: { error: 'not_found' } });
    expect(t.store.db.prepare('SELECT count(*) AS n FROM mock_notifications WHERE account_id = ?').get(MOD)).toEqual({ n: 0 });
    // notices are structured rows only (ids, enum, time) to the eligible parties
    const rows = t.store.db.prepare("SELECT * FROM mock_notifications WHERE booking_id = ? AND type IN ('dispute_resolved', 'visit_settled') ORDER BY rowid").all(bookingId) as Record<string, unknown>[];
    expect(rows.map((r) => Object.keys(r).sort())).toEqual(Array(4).fill(['account_id', 'at', 'booking_id', 'id', 'type']));
    expect(rows.map((r) => `${r.account_id}:${r.type}`)).toEqual(['p-chen:dispute_resolved', 'p-wang:dispute_resolved', 'p-chen:visit_settled', 'p-wang:visit_settled']);
  });
});

describe('no outbound network (N34 for Batch 3)', () => {
  it('static: the Batch 3 route module has no network, process or messaging call', () => {
    const src = readFileSync(join(process.cwd(), 'src/server/routes/mod-visits.ts'), 'utf8');
    for (const re of [/\bfetch\s*\(/, /from ['"]node:(http|https|http2|net|tls|dgram|dns|child_process|worker_threads)['"]/, /\bWebSocket\b/, /\bXMLHttpRequest\b/, /\bsendSms\b|\bsendMail\b/i]) {
      expect(re.test(src), String(re)).toBe(false);
    }
  });
  it('runtime: a moderator payout, release, triage and close make no external connection', async () => {
    const before = blockedAttempts.length;
    const t = app();
    const a0 = confirmedA(t);
    const b0 = confirmedB(t);
    const a = disputedA(t, a0);
    const bm = await needsReviewB(t, b0);
    const inc = okResult(fileIncident(t.store, { actorId: 'p-chen', bookingId: bm.id, input: { category: 'other', severity: 'urgent' }, now: atE(bm, 25) })).incidentId!;
    const mod = await actingAs(t, MOD);
    expect((await resolve(mod, a.id, { expectedVersion: 5, outcome: 'payout' })).status).toBe(200);
    expect((await triage(mod, inc)).status).toBe(200);
    expect((await resolve(mod, bm.id, { expectedVersion: 4, outcome: 'release' })).status).toBe(200);
    expect((await close(mod, inc)).status).toBe(200);
    expect(blockedAttempts.slice(before)).toEqual([]);
    void stopVisit;
  });
});
