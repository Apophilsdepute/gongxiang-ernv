// M08 Batch 2 (AUTH-M08-B2; M08_PLAN.md §C.6 OD-M8-14, §K IC-M8-6): M08 never alters M01–M07 state.
// (1) After every M08 mutation type, every non-M08 table and the demo clock are row-identical, and the
// audit log gains only the listed id-only operations. (2) Blocks between booking parties change none of
// the accepted STOP, emergency, incident, dispute and cancel flows: each flow is run twice — with and
// without blocks in both directions — and the HTTP outcomes are identical. N88, N102–N104.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { json, pathA, pathB, type T } from '../support/bookings-http.ts';
import { at } from '../support/bookings.ts';
import { as, blockP, liftP, markRead, type MC } from '../support/m08.ts';
import { auditOps, cleanupApps, m8app, modClose, nonM08State, reportMsg, sent, threadFor } from '../support/m08-booking.ts';

afterEach(cleanupApps);

describe('N88: every M08 mutation type leaves M01–M07 state and the demo clock untouched', () => {
  it('create, send, read, block, lift, report and close: non-M08 tables identical; audit gains only id-only M08 operations', async () => {
    const t = m8app();
    const { bookingId } = pathB.confirmed(t);
    const li = await as(t, 'p-li-daughter');
    const chen = await as(t, 'p-chen');
    const mod = await as(t, 'p-moderator');
    const before = nonM08State(t.store);
    const auditBefore = auditOps(t.store).length;
    const id = await threadFor(li, bookingId);
    const m = await sent(li, id, '敏感正文不应出现在审计中（虚构）');
    expect((await markRead(chen, id, 1)).status).toBe(200);
    expect((await blockP(chen, 'p-li-daughter')).status).toBe(200);
    expect((await liftP(chen, 'p-li-daughter')).status).toBe(200);
    const r = await reportMsg(chen, id, m.id, 'safety_concern');
    expect((await modClose(mod, r.body.report_id as string, 'reviewed_noted')).status).toBe(200);
    expect(nonM08State(t.store)).toEqual(before);
    const added = t.store.auditEvents().slice(auditBefore);
    expect(added.map((e) => e.operation)).toEqual(['booking_thread_created', 'account_blocked', 'account_block_lifted', 'message_report_filed', 'message_report_closed']);
    for (const e of added) expect(e.detail).not.toContain('敏感正文');
    expect(t.store.db.prepare('SELECT count(*) AS n FROM mock_notifications').get()).toEqual({ n: (before.mock_notifications as unknown[]).length });
  });
});

/** Runs an accepted M06/M07 flow over HTTP and returns the comparable outcomes (status, effective status, visit state, error). */
type Step = (x: { t: T; bookingId: string; wang: MC; chen: MC; v: () => { expectedVersion: number }; bv: () => { expectedVersion: number } }) => Promise<Response>;
async function runFlow(blocked: boolean, flow: Step[], setup: 'confirmed' | 'pending' = 'confirmed') {
  const t = m8app();
  const { bookingId } = setup === 'confirmed' ? pathA.confirmed(t) : pathA.pending(t);
  const wang = await as(t, 'p-wang');
  const chen = await as(t, 'p-chen');
  await threadFor(wang, bookingId);
  if (blocked) {
    await blockP(wang, 'p-chen');
    await blockP(chen, 'p-wang');
  }
  const v = () => ({ expectedVersion: (t.store.db.prepare('SELECT version FROM visits WHERE booking_id = ?').get(bookingId) as { version: number } | undefined)?.version ?? 0 });
  const bv = () => ({ expectedVersion: (t.store.db.prepare('SELECT version FROM bookings WHERE id = ?').get(bookingId) as { version: number }).version });
  const out = [];
  for (const step of flow) {
    const r = await json(await step({ t, bookingId, wang, chen, v, bv }));
    out.push({ status: r.status, error: r.body.error ?? null, effective: r.body.effective_status ?? null, visit: (r.body.visit as { state?: string } | undefined)?.state ?? null });
  }
  const tables = ['incidents', 'disputes', 'visit_settlements', 'mock_ledger_entries', 'mock_payouts', 'mock_notifications', 'arrival_consents'];
  const counts = Object.fromEntries(tables.map((x) => [x, (t.store.db.prepare(`SELECT count(*) AS n FROM ${x} WHERE booking_id = ?`).get(bookingId) as { n: number }).n]));
  return { out, counts };
}
const same = async (flow: Step[], setup?: 'confirmed' | 'pending') => {
  const a = await runFlow(false, flow, setup);
  const b = await runFlow(true, flow, setup);
  expect(b).toEqual(a);
  expect(a.out.every((s) => s.status === 200), JSON.stringify(a.out)).toBe(true);
  return a;
};

const visitStart: Step[] = [
  async ({ t, bookingId, chen, v }) => (t.set(at('2026-12-19T09:50')), chen.c.post(`/api/bookings/${bookingId}/visit/arrive`, v())),
  async ({ bookingId, wang, v }) => wang.c.post(`/api/bookings/${bookingId}/visit/arrival-decision`, { ...v(), decision: 'grant' }),
  async ({ t, bookingId, chen, v }) => (t.set(at('2026-12-19T10:05')), chen.c.post(`/api/bookings/${bookingId}/visit/check-in`, v())),
];

describe('N102–N104: blocks never change booking, consent, visit, money, dispute, incident or notice flows', () => {
  it('STOP and an urgent incident behave identically with and without blocks', async () => {
    const r = await same([
      ...visitStart,
      async ({ bookingId, chen }) => chen.c.post(`/api/bookings/${bookingId}/visit/incidents`, { category: 'safety_concern', severity: 'urgent' }),
      async ({ bookingId, wang, v }) => wang.c.post(`/api/bookings/${bookingId}/visit/stop`, v()),
    ]);
    expect(r.counts.incidents).toBe(1);
  });

  it('the emergency route behaves identically with and without blocks', async () => {
    await same([...visitStart, async ({ t, bookingId, wang, v }) => (t.set(at('2026-12-19T10:30')), wang.c.post(`/api/bookings/${bookingId}/visit/emergency`, v()))]);
  });

  it('check-out and dispute behave identically with and without blocks', async () => {
    const r = await same([
      ...visitStart,
      async ({ t, bookingId, chen, v }) => (t.set(at('2026-12-19T11:59')), chen.c.post(`/api/bookings/${bookingId}/visit/check-out`, v())),
      async ({ bookingId, wang, v }) => wang.c.post(`/api/bookings/${bookingId}/visit/dispute`, { ...v(), reasonCode: 'conduct_concern' }),
    ]);
    expect(r.counts.disputes).toBe(1);
  });

  it('a pre-visit cancellation behaves identically with and without blocks', async () => {
    await same([async ({ bookingId, wang, bv }) => wang.c.post(`/api/bookings/${bookingId}/cancel`, bv())]);
  });

  it('venue acceptance on a pending booking behaves identically with and without blocks', async () => {
    await same([async ({ bookingId, chen, bv }) => chen.c.post(`/api/bookings/${bookingId}/venue`, { ...bv(), decision: 'accept' })], 'pending');
  });
});

describe('N45: no external effects from the Batch 2 code', () => {
  const FILES = ['src/server/routes/mod-messages.ts', 'src/store/messaging.ts', 'src/server/routes/messages.ts', 'src/domain/messaging.ts'];
  const FORBIDDEN = [
    /\bfetch\s*\(/,
    /from ['"]node:(http|https|http2|net|tls|dgram|dns|child_process|worker_threads)['"]/,
    /\bXMLHttpRequest\b|\bWebSocket\b|\bEventSource\b|\bsendBeacon\b/,
    /\bconsole\.(log|info|warn|error|debug)\s*\(/,
    /mock_notifications/,
  ];
  for (const f of FILES) {
    it(`${f} has no network, logging or notification path`, () => {
      const src = readFileSync(join(process.cwd(), f), 'utf8');
      for (const re of FORBIDDEN) expect(re.test(src), `${f} ${re}`).toBe(false);
    });
  }
});
