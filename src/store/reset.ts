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
import { checksum } from '../domain/checksum.ts';
import { FIXTURE_TABLES, FIXTURE_VERSION, fixtureV6 } from '../domain/fixture.ts';
import type { Store } from './db.ts';
import { appendAudit, deleteFixtureRows, foreignKeyViolations, insertFixture } from './schema.ts';

export type ResetOptions = {
  actor: string;
  /** Test-only fault/tamper injection point, called inside the transaction. */
  afterRestore?: () => void;
};

export type ResetResult = { fixtureVersion: string; resetEpoch: number };

export function resetToFixture(store: Store, opts: ResetOptions): ResetResult {
  const { db } = store;
  const fixture = fixtureV6();
  const expected = checksum(fixture);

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
    const after = checksum(store.dumpFixtureTables());
    if (after !== expected) throw new Error('Reset aborted: checksum mismatch after restore');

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
