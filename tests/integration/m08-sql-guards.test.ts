// M08 Batch 1 T2 (AUTH-M08-B1; M08_PLAN.md §E.1–§E.2; IC-M8-5; N73–N87, N115–N117): database-level
// invariants of the six fixture-v8 tables, exercised with DIRECT SQL (no store or route code), including
// the booking-thread and report tables whose runtime is not yet authorized (structure only). These guards
// are structural: they never prove live authorization (L-M8-10). Scratch databases only.
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { canonicalPair } from '../../src/domain/messaging.ts';
import { V8_MEMBER_HANDLES, V8_SEED_THREADS } from '../../src/domain/fixture.ts';
import { openStore, type Store } from '../../src/store/db.ts';
import { foreignKeyViolations, m08CoherenceProblems } from '../../src/store/schema.ts';
import { v8SchemaProblems } from '../../src/store/upgrade.ts';
import { agreedPathA, book, PLACES } from '../support/bookings.ts';

let dir: string;
let store: Store;
let db: DatabaseSync;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'gx-m08-sql-'));
  store = openStore(dir);
  db = store.db;
});
afterEach(() => {
  if (store.db.isOpen) store.close();
  rmSync(dir, { recursive: true, force: true });
});

const T0 = '2026-12-01T02:00:00.000Z';
const T1 = '2026-12-01T02:05:00.000Z';
const T2 = '2026-12-01T02:10:00.000Z';
let n = 0;
const hid = (p: string) => `${p}-${(++n).toString(16).padStart(16, '0')}`;
const run = (sql: string, ...a: (string | number | null)[]) => db.prepare(sql).run(...a);
const get = <R = Record<string, unknown>>(sql: string, ...a: (string | number | null)[]) => db.prepare(sql).get(...a) as R;
const refused = (fn: () => unknown, pattern: RegExp = /./) => expect(fn).toThrow(pattern);
function tx(fn: () => void): void {
  db.exec('BEGIN');
  try {
    fn();
    db.exec('COMMIT');
  } catch (e) {
    if (db.isTransaction) db.exec('ROLLBACK');
    throw e;
  }
}

const thread = (o: Partial<Record<'id' | 'kind' | 'lo' | 'hi' | 'req' | 'state' | 'db' | 'da' | 'bk' | 'c' | 'u' | 'rs' | 'v', string | number | null>> = {}) => {
  const p = canonicalPair('p-zhou', 'p-wang')!;
  const row = { id: hid('th'), kind: 'social', lo: p.lo, hi: p.hi, req: 'p-zhou', state: 'requested', db: null, da: null, rs: 1, bk: null, v: 1, c: T0, u: T0, ...o };
  db.prepare(
    `INSERT INTO threads (id, kind, member_lo, member_hi, requester_account_id, state, decided_by, decided_at, request_seq, booking_id, version, created_at, updated_at)
     VALUES (:id, :kind, :lo, :hi, :req, :state, :db, :da, :rs, :bk, :v, :c, :u)`,
  ).run(row as Record<string, string | number | null>);
  return row.id as string;
};
const message = (threadId: string, seq: number, sender: string, o: { body?: string; at?: string; id?: string; key?: string } = {}) =>
  run(
    'INSERT INTO messages (id, thread_id, seq, sender_account_id, body, client_msg_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    o.id ?? hid('ms'),
    threadId,
    seq,
    sender,
    o.body ?? '你好（虚构）',
    o.key ?? randomUUID(),
    o.at ?? T0,
  );
/** A new pending social request p-zhou → p-wang, inserted correctly in one transaction. */
function request(): string {
  let id = '';
  tx(() => {
    id = thread();
    message(id, 1, 'p-zhou');
  });
  return id;
}
const accept = (id: string, by = 'p-wang', v = 2) =>
  run("UPDATE threads SET state = 'accepted', decided_by = ?, decided_at = ?, version = ?, updated_at = ? WHERE id = ?", by, T1, v, T1, id);
const decline = (id: string, by = 'p-wang') =>
  run("UPDATE threads SET state = 'declined', decided_by = ?, decided_at = ?, version = 2, updated_at = ? WHERE id = ?", by, T1, T1, id);

describe('fresh fixture-v8: seeds, schema and coherence', () => {
  it('seeds two social threads, three messages and one handle per account; everything is coherent', () => {
    expect(get<{ n: number }>('SELECT count(*) AS n FROM member_handles').n).toBe(6);
    expect(get<{ state: string }>('SELECT state FROM threads WHERE id = ?', V8_SEED_THREADS.request).state).toBe('requested');
    expect(get<{ state: string; version: number }>('SELECT state, version FROM threads WHERE id = ?', V8_SEED_THREADS.conversation)).toEqual({ state: 'accepted', version: 2 });
    expect(get<{ n: number }>('SELECT count(*) AS n FROM messages').n).toBe(3);
    for (const t of ['thread_reads', 'blocks', 'message_reports']) expect(get<{ n: number }>(`SELECT count(*) AS n FROM ${t}`).n, t).toBe(0);
    expect(v8SchemaProblems(db)).toEqual([]);
    expect(m08CoherenceProblems(db)).toEqual([]);
    expect(foreignKeyViolations(db)).toEqual([]);
    expect(Object.values(V8_MEMBER_HANDLES).every((h) => /^mb-[0-9a-f]{16}$/.test(h))).toBe(true);
  });
});

describe('N73/N74/N115: threads', () => {
  it('a valid request commits with its seq-1 message', () => {
    const id = request();
    expect(get<{ state: string }>('SELECT state FROM threads WHERE id = ?', id).state).toBe('requested');
  });
  it('N115: a social thread cannot commit without its seq-1 request message (deferred key, checked at COMMIT)', () => {
    const id = hid('th');
    refused(() => tx(() => void thread({ id })), /FOREIGN KEY constraint failed/);
    expect(get('SELECT 1 AS x FROM threads WHERE id = ?', id)).toBeUndefined();
  });
  it('inserts must start as requested, version 1, created = updated', () => {
    refused(() => tx(() => void thread({ state: 'accepted', db: 'p-wang', da: T0 })), /invalid thread/);
    refused(() => tx(() => void thread({ v: 2 })), /invalid thread/);
    refused(() => tx(() => void thread({ u: T1 })), /invalid thread/);
  });
  it('N116: illegal column combinations, NULLs and kinds are refused by NULL-safe checks', () => {
    refused(() => tx(() => void thread({ lo: 'p-zhou', hi: 'p-wang' })), /CHECK constraint failed/); // lo > hi
    refused(() => tx(() => void thread({ req: 'p-chen' })), /CHECK constraint failed/); // requester not a member
    // A NULL member or state is refused by the insert guard (it runs first) or by the CHECK: either layer.
    refused(() => tx(() => void thread({ lo: null })), /CHECK constraint failed|invalid thread/);
    refused(() => tx(() => void thread({ state: null })), /CHECK constraint failed|invalid thread/);
    refused(() => tx(() => void thread({ rs: null })), /CHECK constraint failed/);
    refused(() => tx(() => void thread({ kind: 'group' })), /CHECK constraint failed/);
    refused(() => tx(() => void thread({ kind: null })), /NOT NULL constraint failed|invalid thread/);
    refused(() => tx(() => void thread({ db: 'p-wang' })), /CHECK constraint failed/); // decided_by while requested
  });
  it('N79: malformed ids and timestamps are refused', () => {
    refused(() => tx(() => void thread({ id: 'th-XYZ' })), /CHECK constraint failed/);
    refused(() => tx(() => void thread({ id: null })), /NOT NULL constraint failed/);
    refused(() => tx(() => void thread({ c: '2026-12-01 02:00', u: '2026-12-01 02:00' })), /CHECK constraint failed/);
  });
  it('N81: an accountless persona can never be a member', () => {
    const p = canonicalPair('p-li-recipient', 'p-wang')!;
    refused(() => tx(() => void thread({ lo: p.lo, hi: p.hi, req: 'p-wang' })), /invalid thread/);
  });
  it('one social thread per pair; REPLACE is refused', () => {
    const id = request();
    refused(() => tx(() => void thread()), /UNIQUE constraint failed|invalid thread/);
    refused(() =>
      run(
        `INSERT OR REPLACE INTO threads (id, kind, member_lo, member_hi, requester_account_id, state, decided_by, decided_at, request_seq, booking_id, version, created_at, updated_at)
         VALUES (?, 'social', 'p-wang', 'p-zhou', 'p-zhou', 'requested', NULL, NULL, 1, NULL, 1, ?, ?)`,
        id,
        T0,
        T0,
      ),
    );
  });
  it('N73: only the legal transitions, by the non-requester, with version + 1 and decided_at = updated_at', () => {
    const a = request();
    refused(() => accept(a, 'p-zhou'), /CHECK constraint failed|legal request transition/); // requester cannot decide
    refused(() => accept(a, 'p-wang', 3), /legal request transition/); // version skip
    refused(() => run("UPDATE threads SET state = 'accepted', decided_by = 'p-wang', decided_at = ?, version = 2, updated_at = ? WHERE id = ?", T0, T1, a), /legal request transition/);
    accept(a);
    refused(() => run("UPDATE threads SET state = 'declined', decided_by = 'p-wang', decided_at = ?, version = 3, updated_at = ? WHERE id = ?", T2, T2, a), /legal request transition/);
    refused(() => run("UPDATE threads SET state = 'requested', decided_by = NULL, decided_at = NULL, version = 3, updated_at = ? WHERE id = ?", T2, a));
    refused(() => run("UPDATE threads SET member_hi = 'p-zhou', version = 3, updated_at = ? WHERE id = ?", T2, a));
  });
  it('declined → accepted only by the same decliner (reconsider)', () => {
    const d = request();
    decline(d);
    refused(() => run("UPDATE threads SET state = 'accepted', decided_by = 'p-zhou', decided_at = ?, version = 3, updated_at = ? WHERE id = ?", T2, T2, d));
    run("UPDATE threads SET state = 'accepted', decided_by = 'p-wang', decided_at = ?, version = 3, updated_at = ? WHERE id = ?", T2, T2, d);
  });
  it('threads are deleted only by the fixture reset', () => {
    refused(() => run('DELETE FROM threads WHERE id = ?', V8_SEED_THREADS.request), /deleted only by the fixture reset/);
  });
});

describe('N74–N78, N80, N82: messages', () => {
  it('N74: one request message only; nothing more until accepted', () => {
    const a = request();
    refused(() => message(a, 2, 'p-zhou'), /invalid message/);
    refused(() => message(a, 2, 'p-wang'), /invalid message/);
  });
  it('N75: after a decline nothing can be inserted', () => {
    const d = request();
    decline(d);
    refused(() => message(d, 2, 'p-wang'), /invalid message/);
    refused(() => message(d, 2, 'p-zhou'), /invalid message/);
  });
  it('accepted: members only, contiguous seq, non-decreasing time', () => {
    const a = request();
    accept(a);
    message(a, 2, 'p-wang', { at: T1 });
    refused(() => message(a, 4, 'p-zhou', { at: T1 }), /invalid message/); // gap
    refused(() => message(a, 3, 'p-chen', { at: T1 }), /invalid message/); // non-member
    refused(() => message(a, 3, 'p-li-recipient', { at: T1 }), /invalid message/); // accountless
    refused(() => message(a, 3, 'p-zhou', { at: T0 }), /invalid message/); // earlier than the previous message
    message(a, 3, 'p-zhou', { at: T1 });
  });
  it('N80: body limits, CR and NUL are refused; client ids must be UUID v4; REPLACE is refused', () => {
    const a = request();
    accept(a);
    refused(() => message(a, 2, 'p-wang', { body: '' }), /CHECK constraint failed/);
    refused(() => message(a, 2, 'p-wang', { body: 'x'.repeat(501) }), /CHECK constraint failed/);
    refused(() => message(a, 2, 'p-wang', { body: 'a\rb' }), /CHECK constraint failed/);
    refused(() => message(a, 2, 'p-wang', { body: 'a\u0000b' }), /CHECK constraint failed/);
    refused(() => message(a, 2, 'p-wang', { key: 'not-a-uuid' }), /CHECK constraint failed/);
    refused(() => message(a, 2, 'p-wang', { key: randomUUID().toUpperCase() }), /CHECK constraint failed/);
    const key = randomUUID();
    message(a, 2, 'p-wang', { key, at: T1 });
    refused(() => message(a, 3, 'p-wang', { key, at: T1 }), /UNIQUE constraint failed|invalid message/);
    const m = get<{ id: string }>('SELECT id FROM messages WHERE thread_id = ? AND seq = 2', a).id;
    refused(() => run("INSERT OR REPLACE INTO messages VALUES (?, ?, 2, 'p-wang', 'x', ?, ?)", m, a, randomUUID(), T1));
  });
  it('N78: messages are append-only and deleted only by the fixture reset', () => {
    refused(() => run("UPDATE messages SET body = 'changed' WHERE thread_id = ?", V8_SEED_THREADS.conversation), /append-only/);
    refused(() => run('DELETE FROM messages WHERE thread_id = ?', V8_SEED_THREADS.conversation), /deleted only by the fixture reset/);
  });
});

describe('N76/N84: booking threads exist structurally only (Batch 2 runtime not authorized)', () => {
  it('a booking thread needs an existing booking, no social columns, and is never updated', () => {
    const b = book(store, agreedPathA(store), PLACES.haidian);
    refused(() => tx(() => void thread({ kind: 'booking', lo: null, hi: null, req: null, state: null, rs: null, bk: 'bk-0000000000000000' })), /FOREIGN KEY|invalid thread/);
    refused(() => tx(() => void thread({ kind: 'booking', bk: b.id })), /CHECK constraint failed/); // social columns set
    const id = hid('th');
    tx(() => void thread({ id, kind: 'booking', lo: null, hi: null, req: null, state: null, rs: null, bk: b.id }));
    refused(() => run('UPDATE threads SET version = 2, updated_at = ? WHERE id = ?', T1, id), /legal request transition/);
    // Structural sender check: stored parties only (NOT live authorization — L-M8-10).
    refused(() => message(id, 1, 'p-zhou'), /invalid message/);
    message(id, 1, 'p-chen', { at: T1 });
    message(id, 2, 'p-wang', { at: T1 });
  });
});

describe('N83: thread_reads', () => {
  it('members only, within the last seq, forward only', () => {
    const c = V8_SEED_THREADS.conversation;
    refused(() => run('INSERT INTO thread_reads VALUES (?, ?, 1, ?)', c, 'p-chen', T1), /invalid read marker/);
    refused(() => run('INSERT INTO thread_reads VALUES (?, ?, 3, ?)', c, 'p-wang', T1), /invalid read marker/);
    refused(() => run('INSERT INTO thread_reads VALUES (?, ?, 0, ?)', c, 'p-li-recipient', T1), /invalid read marker|FOREIGN KEY/);
    run('INSERT INTO thread_reads VALUES (?, ?, 2, ?)', c, 'p-wang', T1);
    refused(() => run('UPDATE thread_reads SET last_read_seq = 1, updated_at = ? WHERE thread_id = ? AND account_id = ?', T2, c, 'p-wang'), /only moves forward/);
    refused(() => run('INSERT INTO thread_reads VALUES (?, ?, 2, ?)', c, 'p-wang', T2), /invalid read marker|UNIQUE/);
    refused(() => run('DELETE FROM thread_reads'), /deleted only by the fixture reset/);
  });
});

describe('N85: blocks', () => {
  it('directional, one active per direction, lifted once, history preserved', () => {
    const id = hid('bl');
    refused(() => run('INSERT INTO blocks VALUES (?, ?, ?, ?, NULL)', hid('bl'), 'p-wang', 'p-wang', T0), /CHECK constraint failed/);
    refused(() => run('INSERT INTO blocks VALUES (?, ?, ?, ?, ?)', hid('bl'), 'p-wang', 'p-zhou', T0, T1), /invalid block/);
    refused(() => run('INSERT INTO blocks VALUES (?, ?, ?, ?, NULL)', hid('bl'), 'p-wang', 'p-li-recipient', T0), /invalid block/);
    run('INSERT INTO blocks VALUES (?, ?, ?, ?, NULL)', id, 'p-wang', 'p-zhou', T0);
    run('INSERT INTO blocks VALUES (?, ?, ?, ?, NULL)', hid('bl'), 'p-zhou', 'p-wang', T0); // the other direction is independent
    refused(() => run('INSERT INTO blocks VALUES (?, ?, ?, ?, NULL)', hid('bl'), 'p-wang', 'p-zhou', T0), /UNIQUE constraint failed|invalid block/);
    refused(() => run('UPDATE blocks SET lifted_at = ? WHERE id = ?', '2026-11-01T00:00:00.000Z', id), /CHECK constraint failed|only ever lifted/);
    run('UPDATE blocks SET lifted_at = ? WHERE id = ?', T1, id);
    refused(() => run('UPDATE blocks SET lifted_at = ? WHERE id = ?', T2, id), /only ever lifted/);
    run('INSERT INTO blocks VALUES (?, ?, ?, ?, NULL)', hid('bl'), 'p-wang', 'p-zhou', T2); // a new active block after the lift
    expect(get<{ n: number }>("SELECT count(*) AS n FROM blocks WHERE blocker_account_id = 'p-wang'").n).toBe(2);
    refused(() => run('DELETE FROM blocks WHERE id = ?', id), /deleted only by the fixture reset/);
  });
});

describe('N84: message_reports (structure only)', () => {
  const seedMsg = () => get<{ id: string }>('SELECT id FROM messages WHERE thread_id = ? AND seq = 1', V8_SEED_THREADS.conversation).id; // sent by p-community
  it('the reporter is a stored member, never the sender; inserts start open', () => {
    const m = seedMsg();
    refused(() => run("INSERT INTO message_reports VALUES (?, ?, 'p-community', 'spam', 'open', NULL, NULL, ?, NULL)", hid('mr'), m, T1), /invalid message report/);
    refused(() => run("INSERT INTO message_reports VALUES (?, ?, 'p-chen', 'spam', 'open', NULL, NULL, ?, NULL)", hid('mr'), m, T1), /invalid message report/);
    refused(() => run("INSERT INTO message_reports VALUES (?, ?, 'p-wang', 'spam', 'closed', 'reviewed_no_action', 'p-moderator', ?, ?)", hid('mr'), m, T1, T1), /invalid message report|CHECK/);
    refused(() => run("INSERT INTO message_reports VALUES (?, ?, 'p-wang', 'rude', 'open', NULL, NULL, ?, NULL)", hid('mr'), m, T1), /CHECK constraint failed/);
    refused(() => run("INSERT INTO message_reports VALUES (?, ?, 'p-wang', NULL, 'open', NULL, NULL, ?, NULL)", hid('mr'), m, T1), /NOT NULL/);
  });
  it('closed once, only by a moderator who is neither reporter nor sender', () => {
    const m = seedMsg();
    const id = hid('mr');
    run("INSERT INTO message_reports VALUES (?, ?, 'p-wang', 'spam', 'open', NULL, NULL, ?, NULL)", id, m, T1);
    refused(() => run("INSERT INTO message_reports VALUES (?, ?, 'p-wang', 'other', 'open', NULL, NULL, ?, NULL)", hid('mr'), m, T1), /UNIQUE|invalid/);
    refused(() => run("UPDATE message_reports SET status = 'closed', outcome = 'reviewed_noted', closed_by = 'p-chen', closed_at = ? WHERE id = ?", T2, id), /closed once/);
    refused(() => run("UPDATE message_reports SET status = 'closed', outcome = NULL, closed_by = 'p-moderator', closed_at = ? WHERE id = ?", T2, id), /CHECK constraint failed|closed once/);
    run("UPDATE message_reports SET status = 'closed', outcome = 'reviewed_noted', closed_by = 'p-moderator', closed_at = ? WHERE id = ?", T2, id);
    refused(() => run("UPDATE message_reports SET status = 'open', outcome = NULL, closed_by = NULL, closed_at = NULL WHERE id = ?", id));
    refused(() => run('DELETE FROM message_reports'), /deleted only by the fixture reset/);
  });
});

describe('N86: member_handles', () => {
  it('one immutable handle per account; never for an accountless persona', () => {
    refused(() => run("UPDATE member_handles SET handle = 'mb-0000000000000000' WHERE account_id = 'p-wang'"), /immutable/);
    refused(() => run("INSERT INTO member_handles VALUES ('p-li-recipient', 'mb-00000000000000ab')"), /invalid member handle/);
    refused(() => run("INSERT INTO member_handles VALUES ('p-wang', 'mb-00000000000000ac')"), /invalid member handle|UNIQUE/);
    refused(() => run('DELETE FROM member_handles'), /deleted only by the fixture reset/);
  });
});

describe('N87/N117: closed world and coherence at open', () => {
  const file = () => join(dir, 'demo.sqlite');
  const tamper = (...sqls: string[]) => {
    store.close();
    const raw = new DatabaseSync(file(), { enableForeignKeyConstraints: true });
    try {
      for (const s of sqls) raw.exec(s);
    } finally {
      raw.close();
    }
  };
  for (const [label, sqls, pattern] of [
    ['an extra trigger on threads', ['CREATE TRIGGER sneaky AFTER UPDATE ON threads BEGIN SELECT 1; END'], /fixture-v8 schema mismatch.*unexpected trigger sneaky/],
    ['the message guard dropped', ['DROP TRIGGER msg_insert_guard'], /fixture-v8 database is missing msg_insert_guard/],
    ['the transition guard weakened', ['DROP TRIGGER th_update_guard', 'CREATE TRIGGER th_update_guard BEFORE UPDATE ON threads WHEN 0 BEGIN SELECT 1; END'], /fixture-v8 schema mismatch.*th_update_guard differs/],
    ['an extra index on messages', ['CREATE INDEX msg_extra ON messages (sender_account_id)'], /fixture-v8 schema mismatch.*unexpected index msg_extra/],
    ['a trigger on role_grants (read by the report guard)', ['CREATE TRIGGER sticky AFTER INSERT ON role_grants BEGIN SELECT 1; END'], /fixture-v8 schema mismatch.*unexpected trigger sticky/],
    ['a trigger elsewhere that writes into messages', ["CREATE TRIGGER reach AFTER UPDATE ON personas BEGIN DELETE FROM messages; END"], /fixture-v8 schema mismatch.*unexpected trigger reach/],
  ] as const) {
    it(`N87: ${label} makes open refuse`, () => {
      tamper(...sqls);
      expect(() => (store = openStore(dir))).toThrow(pattern);
      store = openStore(mkdtempSync(join(tmpdir(), 'gx-m08-sql-x-')));
    });
  }
  it('N117: a social thread committed without its request message (foreign keys off) is refused at open', () => {
    tamper(
      'PRAGMA foreign_keys = OFF',
      `INSERT INTO threads VALUES ('th-00000000000000f1', 'social', 'p-wang', 'p-zhou', 'p-zhou', 'requested', NULL, NULL, 1, NULL, 1, '${T0}', '${T0}')`,
    );
    expect(() => (store = openStore(dir))).toThrow(/M08 coherence check failed.*social_thread_without_request_message:th-00000000000000f1/);
    store = openStore(mkdtempSync(join(tmpdir(), 'gx-m08-sql-x-')));
  });
  it('a row that bypassed a CHECK (PRAGMA ignore_check_constraints) makes the next open refuse', () => {
    tamper('PRAGMA ignore_check_constraints = ON', `INSERT INTO blocks VALUES ('bl-00000000000000f2', 'p-wang', 'p-wang', '${T0}', NULL)`);
    expect(() => (store = openStore(dir))).toThrow(/integrity check failed/);
    store = openStore(mkdtempSync(join(tmpdir(), 'gx-m08-sql-x-')));
  });
});

describe('B1 code review findings 1 and 2: REPLACE through any unique key; decided fields both-or-none', () => {
  it('finding 1: INSERT OR REPLACE can never delete a row through a secondary unique key', () => {
    const c = V8_SEED_THREADS.conversation;
    const seq2 = get<{ client_msg_id: string; sender_account_id: string }>('SELECT client_msg_id, sender_account_id FROM messages WHERE thread_id = ? AND seq = 2', c);
    // messages: (sender, client_msg_id) and (thread, seq)
    refused(() => run('INSERT OR REPLACE INTO messages VALUES (?, ?, 3, ?, ?, ?, ?)', hid('ms'), c, seq2.sender_account_id, 'replaced', seq2.client_msg_id, T1), /invalid message/);
    refused(() => run("INSERT OR REPLACE INTO messages VALUES (?, ?, 2, 'p-wang', 'replaced', ?, ?)", hid('ms'), c, randomUUID(), T1), /invalid message/);
    expect(get<{ n: number }>('SELECT count(*) AS n FROM messages WHERE thread_id = ?', c).n).toBe(2);
    // blocks: an active row for the same direction
    run('INSERT INTO blocks VALUES (?, ?, ?, ?, NULL)', hid('bl'), 'p-wang', 'p-zhou', T0);
    refused(() => run('INSERT OR REPLACE INTO blocks VALUES (?, ?, ?, ?, NULL)', hid('bl'), 'p-wang', 'p-zhou', T1), /invalid block/);
    expect(get<{ n: number }>('SELECT count(*) AS n FROM blocks').n).toBe(1);
    // message_reports: (message, reporter)
    const m = get<{ id: string }>('SELECT id FROM messages WHERE thread_id = ? AND seq = 1', c).id;
    run("INSERT INTO message_reports VALUES (?, ?, 'p-wang', 'spam', 'open', NULL, NULL, ?, NULL)", hid('mr'), m, T1);
    refused(() => run("INSERT OR REPLACE INTO message_reports VALUES (?, ?, 'p-wang', 'other', 'open', NULL, NULL, ?, NULL)", hid('mr'), m, T1), /invalid message report/);
    // threads: the social pair and the booking id
    const p = canonicalPair('p-community', 'p-wang')!;
    refused(
      () =>
        tx(() => {
          run(
            "INSERT OR REPLACE INTO threads VALUES (?, 'social', ?, ?, 'p-wang', 'requested', NULL, NULL, 1, NULL, 1, ?, ?)",
            'th-00000000000000c1',
            p.lo,
            p.hi,
            T1,
            T1,
          );
        }),
      /invalid thread/,
    );
    expect(get<{ state: string }>('SELECT state FROM threads WHERE id = ?', c).state).toBe('accepted');
    const b = book(store, agreedPathA(store), PLACES.haidian);
    tx(() => void thread({ id: 'th-00000000000000c2', kind: 'booking', lo: null, hi: null, req: null, state: null, rs: null, bk: b.id }));
    refused(() => tx(() => void thread({ id: 'th-00000000000000c3', kind: 'booking', lo: null, hi: null, req: null, state: null, rs: null, bk: b.id })), /invalid thread|UNIQUE/);
  });

  it('finding 2: a decided thread needs both decided_by and decided_at; an open report carries no outcome', () => {
    const a = request();
    refused(() => run("UPDATE threads SET state = 'accepted', decided_by = NULL, decided_at = ?, version = 2, updated_at = ? WHERE id = ?", T1, T1, a), /CHECK constraint failed|legal request transition/);
    refused(() => run("UPDATE threads SET state = 'declined', decided_by = 'p-wang', decided_at = NULL, version = 2, updated_at = ? WHERE id = ?", T1, a), /CHECK constraint failed|legal request transition/);
    const m = get<{ id: string }>('SELECT id FROM messages WHERE thread_id = ? AND seq = 1', V8_SEED_THREADS.conversation).id;
    refused(() => run("INSERT INTO message_reports VALUES (?, ?, 'p-wang', 'spam', 'open', 'reviewed_noted', NULL, ?, NULL)", hid('mr'), m, T1), /CHECK constraint failed/);
    refused(() => run("INSERT INTO message_reports VALUES (?, ?, 'p-wang', 'spam', 'open', NULL, 'p-moderator', ?, NULL)", hid('mr'), m, T1), /CHECK constraint failed/);
  });
});

describe('B1 adversarial review finding 3: views are part of the closed world', () => {
  it('a view over messages (used by a trigger elsewhere to copy bodies into the audit log) makes open refuse', () => {
    store.close();
    const raw = new DatabaseSync(join(dir, 'demo.sqlite'), { enableForeignKeyConstraints: true });
    try {
      raw.exec('CREATE VIEW vv AS SELECT body FROM messages');
      raw.exec("CREATE TRIGGER zz AFTER INSERT ON audit_events WHEN NEW.operation <> 'leak' BEGIN INSERT INTO audit_events(at, actor, operation, detail) SELECT NEW.at, NEW.actor, 'leak', group_concat(body, '|') FROM vv; END");
    } finally {
      raw.close();
    }
    expect(() => (store = openStore(dir))).toThrow(/fixture-v8 schema mismatch.*unexpected view vv/);
    store = openStore(mkdtempSync(join(tmpdir(), 'gx-m08-sql-x-')));
  });
});

