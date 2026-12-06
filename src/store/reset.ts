// Atomic restore of the current fixture (PR-044; reset contract in Data Permissions v1 §8.1).
// All-or-nothing: any error inside the transaction leaves the database unchanged.
// Rows are deleted children-first and re-inserted parents-first (M02 plan §4.3).
// Clearing sessions and reset tokens is the server's job after this returns (T6).
// M05 (M05_PLAN.md §9.1): the negotiation tables are append-only outside a reset. Their delete
// guards allow deletion only while the transaction-scoped maintenance_lock row exists; it is
// inserted and removed inside THIS transaction, so any failure rolls it back with everything
// else. UPDATE protection is never relaxed. Only this file takes the lock.
// M06: the four booking tables follow the same rule (children deleted first; the venue
// catalogue is re-seeded; bookings, consents and ledger entries are restored empty).
// M07 (fixture-v7): the eleven visit-lifecycle tables are restored empty except the single demo-clock
// row (offset 0, high-water 0: reset is the only operation that moves demo time backwards, by design,
// because every time-stamped domain row is deleted and re-seeded). The M07 coherence rules must hold.
// M08 (fixture-v8): the six messaging tables are restored to the seeded handles and the two seeded social
// threads, re-inserted THROUGH the ordinary structural guards (schema.ts insertMessagingRows). Their
// checksum is verified separately (the audited checksums keep their accepted meaning) and the M08
// coherence rules must hold.
// M09 (fixture-v9): the fifteen community tables are restored to the seeded catalogue, authorizations,
// posts, comments, likes, follows, report, takedown and notices, re-inserted THROUGH the ordinary
// structural guards (schema.ts insertCommunityRows, under this transaction's lock). Their checksum is
// verified separately and the M09 coherence rules must hold.
// M10 (fixture-v10): the thirteen M10 tables are restored EMPTY (OD-M10-22); the second moderator's seeded
// rows (§Q.7) belong to the fixture-v6 set and the M08 handles. Their checksum is verified separately and
// the M10 coherence rules must hold.
import { checksum } from '../domain/checksum.ts';
import { FIXTURE_TABLES, FIXTURE_VERSION, fixtureV11, V7_TABLES, V8_TABLES, V9_TABLES, V10_TABLES, V11_TABLES } from '../domain/fixture.ts';
import type { Store } from './db.ts';
import {
  appendAudit,
  coherenceProblems,
  deleteFixtureRows,
  foreignKeyViolations,
  insertFixture,
  m08CoherenceProblems,
  m09CoherenceProblems,
  m10CoherenceProblems,
  m11CoherenceProblems,
  m11PolicyMarkProblems,
} from './schema.ts';

export type ResetOptions = {
  actor: string;
  /** Test-only fault/tamper injection point, called inside the transaction. */
  afterRestore?: () => void;
};

export type ResetResult = { fixtureVersion: string; resetEpoch: number };

export function resetToFixture(store: Store, opts: ResetOptions): ResetResult {
  const { db } = store;
  const fixture = fixtureV11();
  // The audited checksums keep their accepted meaning (the fixture-v6 table set of dumpFixtureTables);
  // the eleven M07 tables (AUTH-M07-B1), the six M08 tables (AUTH-M08-B1) and the fifteen M09 tables
  // (AUTH-M09-B1) and the thirteen M10 tables (AUTH-M10-B1) are verified separately.
  const m07Keys = new Set<string>(V7_TABLES);
  const m08Keys = new Set<string>(V8_TABLES);
  const m09Keys = new Set<string>(V9_TABLES);
  const m10Keys = new Set<string>(V10_TABLES);
  const m11Keys = new Set<string>(V11_TABLES);
  const pick = (f: (k: string) => boolean) => Object.fromEntries(Object.entries(fixture).filter(([k]) => f(k)));
  const expected = checksum(pick((k) => !m07Keys.has(k) && !m08Keys.has(k) && !m09Keys.has(k) && !m10Keys.has(k) && !m11Keys.has(k)));
  const expectedM07 = checksum(pick((k) => m07Keys.has(k)));
  const expectedM08 = checksum(pick((k) => m08Keys.has(k)));
  const expectedM09 = checksum(pick((k) => m09Keys.has(k)));
  const expectedM10 = checksum(pick((k) => m10Keys.has(k)));
  const expectedM11 = checksum(pick((k) => m11Keys.has(k)));

  db.exec('BEGIN IMMEDIATE');
  try {
    if (store.meta('environment') !== 'isolated-demo') {
      throw new Error('Reset refused: database is not marked isolated-demo');
    }
    const before = checksum(store.dumpFixtureTables());

    db.prepare("INSERT INTO maintenance_lock (id, purpose) VALUES (1, 'fixture_reset')").run();
    deleteFixtureRows(db, FIXTURE_TABLES);
    insertFixture(db, fixture);
    db.prepare('DELETE FROM maintenance_lock').run();
    if ((db.prepare('SELECT count(*) AS n FROM maintenance_lock').get() as { n: number }).n !== 0) {
      throw new Error('Reset aborted: maintenance lock still held');
    }
    opts.afterRestore?.();

    if (foreignKeyViolations(db).length > 0) throw new Error('Reset aborted: foreign key check failed');
    if (coherenceProblems(db).length > 0) throw new Error('Reset aborted: M07 coherence check failed');
    const after = checksum(store.dumpFixtureTables());
    if (after !== expected) throw new Error('Reset aborted: checksum mismatch after restore');
    if (checksum(store.dumpM07Tables()) !== expectedM07) throw new Error('Reset aborted: M07 checksum mismatch after restore');
    if (m08CoherenceProblems(db).length > 0) throw new Error('Reset aborted: M08 coherence check failed');
    if (checksum(store.dumpM08Tables()) !== expectedM08) throw new Error('Reset aborted: M08 checksum mismatch after restore');
    if (m09CoherenceProblems(db).length > 0) throw new Error('Reset aborted: M09 coherence check failed');
    if (checksum(store.dumpM09Tables()) !== expectedM09) throw new Error('Reset aborted: M09 checksum mismatch after restore');
    if (m10CoherenceProblems(db).length > 0) throw new Error('Reset aborted: M10 coherence check failed');
    if (checksum(store.dumpM10Tables()) !== expectedM10) throw new Error('Reset aborted: M10 checksum mismatch after restore');
    if (m11CoherenceProblems(db).length > 0 || m11PolicyMarkProblems(db).length > 0) throw new Error('Reset aborted: rewards coherence check failed');
    if (checksum(store.dumpM11Tables()) !== expectedM11) throw new Error('Reset aborted: rewards checksum mismatch after restore');

    const resetEpoch = Number(store.meta('reset_epoch') ?? '0') + 1;
    db.prepare("UPDATE meta SET value = ? WHERE key = 'reset_epoch'").run(String(resetEpoch));
    db.prepare("UPDATE meta SET value = ? WHERE key = 'fixture_version'").run(FIXTURE_VERSION);
    appendAudit(db, {
      actor: opts.actor,
      operation: 'demo_reset',
      detail: JSON.stringify({
        fixture_version: FIXTURE_VERSION,
        checksum_before: before,
        checksum_after: after,
        reset_epoch: resetEpoch,
      }),
    });

    db.exec('COMMIT');
    return { fixtureVersion: FIXTURE_VERSION, resetEpoch };
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}
