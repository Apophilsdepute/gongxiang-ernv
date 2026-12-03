// M08 Batch 1 T3 (AUTH-M08-B1; M08_PLAN.md §K IC-M8-6; N48, N88): every messaging mutation writes only the
// six M08 tables and the approved id-only audit records. Every M01–M07 table — orders, proposals, bookings,
// consents, authorizations, visits, money, incidents, notices — and the demo clock stay byte-identical,
// including with live bookings present; no message body ever reaches the audit log or the console.
// Scratch databases only.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { checksum } from '../../src/domain/checksum.ts';
import { V8_TABLES } from '../../src/domain/fixture.ts';
import { makeBookingApp, pathA, pathB, type T } from '../support/bookings-http.ts';
import { accepted, act, as, blockP, liftP, markRead, request, SEED, send } from '../support/m08.ts';

const opened: T[] = [];
afterEach(() => {
  for (const x of opened.splice(0)) x.cleanup();
  vi.restoreAllMocks();
});
function app(): T {
  const t = makeBookingApp();
  opened.push(t);
  return t;
}
/** Every table that is not an M08 table, except the append-only audit log (checked separately). */
function earlier(t: T): string {
  const names = (t.store.db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT IN ('audit_events', 'sqlite_sequence')").all() as { name: string }[])
    .map((r) => r.name)
    .filter((n) => !(V8_TABLES as readonly string[]).includes(n))
    .sort();
  return checksum(Object.fromEntries(names.map((n) => [n, t.store.db.prepare(`SELECT * FROM "${n}" ORDER BY rowid`).all().map((r) => ({ ...(r as object) }))])));
}
const audits = (t: T) => t.store.auditEvents();
const ALLOWED_OPS = new Set(['message_request_created', 'message_request_accepted', 'message_request_declined', 'message_request_reconsidered', 'account_blocked', 'account_block_lifted']);
const SECRET = '机密测试正文-请勿记录（虚构）';

describe('N88: messaging mutations never touch M01–M07 data or the demo clock', () => {
  it('request, accept, decline, reconsider, send, read, block and lift — with live bookings present', async () => {
    const t = app();
    pathA.confirmed(t);
    pathB.pending(t);
    const before = earlier(t);
    const auditBefore = audits(t).length;
    const clockBefore = t.store.db.prepare('SELECT * FROM demo_clock').get();
    const log = vi.spyOn(console, 'log');
    const err = vi.spyOn(console, 'error');
    const warn = vi.spyOn(console, 'warn');

    const zhou = await as(t, 'p-zhou');
    const wang = await as(t, 'p-wang');
    const r = await request(zhou, 'p-wang', SECRET);
    expect(r.status).toBe(201);
    const id = r.body.thread_id as string;
    // Every step is status-checked so a silent failure cannot make this test pass (B1 review finding 6).
    expect((await act(wang, id, 'decline', 1)).status).toBe(200);
    expect((await act(wang, id, 'reconsider', 2)).status).toBe(200);
    expect((await send(zhou, id, SECRET)).status).toBe(201);
    expect((await markRead(wang, id, 2)).body.last_read_seq).toBe(2);
    const chen = await as(t, 'p-chen');
    expect((await act(chen, SEED.request, 'accept', 1)).status).toBe(200);
    expect((await blockP(chen, 'p-community')).body.active).toBe(true);
    expect((await liftP(chen, 'p-community')).body.active).toBe(false);
    const { id: id2, a } = await accepted(t, 'p-li-daughter', 'p-zhou');
    expect((await send(a, id2, SECRET)).status).toBe(201);
    expect(t.store.db.prepare('SELECT last_read_seq FROM thread_reads WHERE thread_id = ? AND account_id = ?').get(id, 'p-wang')).toEqual({ last_read_seq: 2 });

    expect(earlier(t)).toBe(before);
    expect(t.store.db.prepare('SELECT * FROM demo_clock').get()).toEqual(clockBefore);
    const added = audits(t).slice(auditBefore);
    expect(added.length).toBeGreaterThan(0);
    for (const e of added) {
      expect(ALLOWED_OPS.has(e.operation) || e.operation === 'persona_switch' || e.operation === 'operator_login', e.operation).toBe(true);
      if (ALLOWED_OPS.has(e.operation)) {
        const keys = Object.keys(JSON.parse(e.detail));
        expect(keys.length).toBe(1);
        expect(['thread_id', 'block_id']).toContain(keys[0]);
      }
      expect(e.detail).not.toContain(SECRET);
    }
    // Sends and read markers write no audit row at all (OD-M8-26).
    expect(added.filter((e) => ALLOWED_OPS.has(e.operation)).map((e) => e.operation).sort()).toEqual(
      [
        'account_block_lifted',
        'account_blocked',
        'message_request_accepted',
        'message_request_accepted',
        'message_request_created',
        'message_request_created',
        'message_request_declined',
        'message_request_reconsidered',
      ].sort(),
    );
    for (const spy of [log, err, warn]) for (const call of spy.mock.calls) expect(JSON.stringify(call)).not.toContain(SECRET);
  });

  it('free text that looks like an agreement changes nothing transactional (N28 precursor)', async () => {
    const t = app();
    pathA.confirmed(t);
    const before = earlier(t);
    const { id, a, b } = await accepted(t, 'p-wang', 'p-chen');
    for (const text of ['我同意100元', '已付款', '我同意这次上门（虚构）', 'I accept the price of ¥100', 'confirm booking']) {
      expect((await send(a, id, text)).status).toBe(201);
      expect((await send(b, id, text)).status).toBe(201);
    }
    expect(earlier(t)).toBe(before);
  });
});
