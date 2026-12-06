// M07 Batch 1 T2 (AUTH-M07-B1; M07_PLAN.md §C.5, §D.7; OD-M7-19): fixture-v6 → fixture-v7 upgrade
// with a verified pre-upgrade backup, preservation of every existing row, the deterministic
// back-fill (m06_legacy markers, self / manager / unbound bindings), rollback on injected faults,
// refusals, and the migrated M06 write paths (N92). Genuine fixture-v6 databases are produced by
// stripToFixtureV6 from scratch databases holding live M06 data. Scratch databases only.
import { createHash } from 'node:crypto';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { V7_TABLES } from '../../src/domain/fixture.ts';
import { openStore, type Store } from '../../src/store/db.ts';
import { applyManagerRevocationInTx } from '../../src/store/bookings.ts';
import { coherenceProblems, V7_OBJECTS } from '../../src/store/schema.ts';
import { databaseFingerprint, type UpgradeHooks, V7_BACKUP_META } from '../../src/store/upgrade.ts';
import { agreedPathA, agreedPathB, cancel, confirmBooking, fresh, KEY2, NOW, PLACES } from '../support/bookings.ts';
import { stripToFixtureV6 } from '../support/fixture-v6.ts';
import { exceptV10Additions } from '../support/m10-fixture-v9.ts';
import { count, incident, one, refused } from '../support/visits.ts';

let dir: string;
let open: Store | undefined;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'gx-m07-mig-'));
});
afterEach(() => {
  if (open?.db.isOpen) open.close();
  open = undefined;
  rmSync(dir, { recursive: true, force: true });
});

const dbFile = () => join(dir, 'demo.sqlite');
const backupsDir = () => join(dir, 'backups');
const backups = () => {
  try {
    return readdirSync(backupsDir()).sort();
  } catch {
    return [];
  }
};
const v6Backups = () => backups().filter((f) => f.startsWith('demo-fixture-v6-'));
const sha256 = (file: string) => createHash('sha256').update(readFileSync(file)).digest('hex');
function withRaw<T>(file: string, fn: (db: DatabaseSync) => T, readOnly = true): T {
  const db = new DatabaseSync(file, { readOnly, enableForeignKeyConstraints: true });
  try {
    return fn(db);
  } finally {
    db.close();
  }
}
const fingerprintOf = (file: string) => withRaw(file, (db) => databaseFingerprint(db));
const tablesOf = (file: string) =>
  withRaw(file, (db) => {
    const names = (db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT IN ('meta', 'sqlite_sequence')").all() as { name: string }[]).map((r) => r.name);
    return Object.fromEntries(names.map((t) => [t, db.prepare(`SELECT * FROM "${t}" ORDER BY rowid`).all().map((r) => ({ ...(r as object) }))]));
  });
const openV7 = (hooks?: UpgradeHooks) => (open = openStore(dir, { upgradeV7Hooks: hooks }));
const throwing = () => () => {
  throw new Error('injected fault');
};

/**
 * A genuine fixture-v6 database holding live M06 data: Path A (王阿姨, self) confirmed then
 * cancelled (a release exists), Path B (李奶奶, manager ma-li-1) confirmed with a held charge, and an
 * edited bio. Returns the two booking ids.
 */
function makeV6(): { cancelledA: string; confirmedB: string } {
  const s = openStore(dir);
  const a = confirmBooking(s, agreedPathA(s), PLACES.haidian);
  cancel(s, a.id, 'p-wang');
  const b = confirmBooking(s, agreedPathB(s), PLACES.homeLi, KEY2);
  s.updateBio('p-wang', 'M07 升级前编辑过的简介');
  s.close();
  stripToFixtureV6(dbFile());
  expect(withRaw(dbFile(), (db) => (db.prepare("SELECT value FROM meta WHERE key = 'fixture_version'").get() as { value: string }).value)).toBe('fixture-v6');
  return { cancelledA: a.id, confirmedB: b.id };
}

describe('successful v6→v7 upgrade preserves all M06 data', () => {
  it('keeps every row, back-fills markers and bindings, seeds the clock, records a verified fixture-v6 backup and audits once', () => {
    const ids = makeV6();
    const before = fingerprintOf(dbFile());
    const rows = tablesOf(dbFile());
    const s = openV7();
    expect(s.meta('fixture_version')).toBe('fixture-v11');
    // Preservation: every pre-existing table is row-for-row identical, except one appended audit event.
    const after = tablesOf(dbFile());
    for (const [t, r] of Object.entries(rows)) {
      if (t === 'audit_events') expect(after[t]!.slice(0, r.length), t).toEqual(r);
      else expect(exceptV10Additions(after)[t], t).toEqual(r);
    }
    expect(s.getPersona('p-wang')!.bio).toBe('M07 升级前编辑过的简介');
    // Back-fill (§C.5, §D.7): one legacy marker per existing release, one binding per booking.
    expect(s.db.prepare('SELECT booking_id, outcome, basis, decided_by FROM visit_settlements').all().map((r) => ({ ...(r as object) }))).toEqual([
      { booking_id: ids.cancelledA, outcome: 'release', basis: 'm06_legacy', decided_by: 'system' },
    ]);
    const binding = (id: string) => one(s, 'SELECT relation, manager_auth_id, source FROM booking_authority WHERE booking_id = ?', id);
    expect(binding(ids.cancelledA)).toEqual({ relation: 'self', manager_auth_id: null, source: 'v7_backfill' });
    expect(binding(ids.confirmedB)).toEqual({ relation: 'manager', manager_auth_id: 'ma-li-1', source: 'v7_backfill' });
    expect(one(s, 'SELECT * FROM demo_clock')).toEqual({ id: 1, offset_ms: 0, high_water_ms: 0 });
    for (const t of ['visits', 'arrival_consents', 'mock_payouts', 'booking_closures', 'disputes', 'incidents', 'visit_late_records', 'mock_notifications']) expect(count(s, t), t).toBe(0);
    expect(coherenceProblems(s.db)).toEqual([]);
    // Verified backup of the exact fixture-v6 database.
    const [name] = v6Backups();
    expect(backups().filter((f) => !f.startsWith('demo-fixture-v7-') && !f.startsWith('demo-fixture-v8-') && !f.startsWith('demo-fixture-v9-') && !f.startsWith('demo-fixture-v10-'))).toEqual([name]);
    const file = join(backupsDir(), name!);
    expect(fingerprintOf(file)).toBe(before);
    expect(withRaw(file, (db) => (db.prepare("SELECT value FROM meta WHERE key = 'fixture_version'").get() as { value: string }).value)).toBe('fixture-v6');
    expect(s.meta(V7_BACKUP_META.file)).toBe(`backups/${name}`);
    expect(s.meta(V7_BACKUP_META.sha256)).toBe(sha256(file));
    const events = s.auditEvents();
    expect(events).toHaveLength(rows.audit_events!.length + 5);
    expect(JSON.parse(events.at(-5)!.detail)).toEqual({
      from: 'fixture-v6',
      to: 'fixture-v7',
      backup_file: `backups/${name}`,
      backup_sha256: sha256(file),
      legacy_settlements: 1,
      bindings: { self: 1, manager: 1, unbound: 0 },
    });
  });
  it('is a no-op on the next open; a fresh database is seeded directly at fixture-v7 with every M07 object', () => {
    makeV6();
    openV7().close();
    const fp = fingerprintOf(dbFile());
    const files = backups();
    openV7().close();
    expect(fingerprintOf(dbFile())).toBe(fp);
    expect(backups()).toEqual(files);
    rmSync(dir, { recursive: true, force: true });
    const s = openV7();
    const names = new Set((s.db.prepare('SELECT name FROM sqlite_master').all() as { name: string }[]).map((r) => r.name));
    for (const x of [...V7_TABLES, ...V7_OBJECTS]) expect(names.has(x), x).toBe(true);
    expect(backups()).toEqual([]);
  });
});

describe('deterministic binding back-fill (OD-M7-19): ambiguity and gaps fail safe as unbound', () => {
  it('no authorization interval covers the booking’s creation → unbound', () => {
    const ids = makeV6();
    withRaw(dbFile(), (db) => db.prepare("UPDATE manager_authorizations SET effective_at = '2026-12-31T00:00:00.000Z' WHERE id = 'ma-li-1'").run(), false);
    const s = openV7();
    expect(one(s, 'SELECT relation, manager_auth_id FROM booking_authority WHERE booking_id = ?', ids.confirmedB)).toEqual({ relation: 'unbound', manager_auth_id: null });
    expect(JSON.parse(s.auditEvents().at(-5)!.detail).bindings).toEqual({ self: 1, manager: 0, unbound: 1 });
    // N95 (unbound): the requester of an unbound booking can file only a non-blocking history report …
    const b = fresh(s, ids.confirmedB);
    refused(s, () => incident(s, b, { role: 'requester', reporter: 'p-li-daughter', blocking: 1 }), /invalid incident/);
    refused(s, () => incident(s, b, { role: 'requester', reporter: 'p-li-daughter', blocking: 0 }), /invalid incident/);
    incident(s, b, { role: 'requester_history', reporter: 'p-li-daughter', blocking: 0 });
    expect(count(s, 'incidents', 'blocking = 1')).toBe(0);
  });
  it('two covering authorizations of the same manager → unbound (ambiguous)', () => {
    const ids = makeV6();
    withRaw(
      dbFile(),
      (db) =>
        db
          .prepare(
            "INSERT INTO manager_authorizations VALUES ('ma-li-0', 'r-li', 'p-li-daughter', 'revoked', 'demo_simulation', '2026-11-01T00:00:00.000Z', '2026-11-01T00:00:00.000Z', '2026-12-30T00:00:00.000Z')",
          )
          .run(),
      false,
    );
    const s = openV7();
    expect(one(s, 'SELECT relation FROM booking_authority WHERE booking_id = ?', ids.confirmedB)).toEqual({ relation: 'unbound' });
  });
});

describe('N92: the migrated M06 bookings keep working under the v7 guards', () => {
  it('cancelling the migrated confirmed booking writes its marker and timing row; the order stays coherent', () => {
    const ids = makeV6();
    const s = openV7();
    const r = cancel(s, ids.confirmedB, 'p-li-daughter');
    expect(r.ok).toBe(true);
    expect(fresh(s, ids.confirmedB).status).toBe('cancelled');
    expect(one(s, 'SELECT basis FROM visit_settlements WHERE booking_id = ?', ids.confirmedB)).toEqual({ basis: 'party_cancel_early' });
    expect(one(s, 'SELECT timing, emergency, by_role FROM booking_closures WHERE booking_id = ?', ids.confirmedB)).toEqual({ timing: 'early', emergency: 0, by_role: 'requester' });
    expect(coherenceProblems(s.db)).toEqual([]);
  });
  it('revoking the manager before the start releases and cancels the migrated booking with its marker', () => {
    const ids = makeV6();
    const s = openV7();
    s.transaction(() => {
      applyManagerRevocationInTx(s, { managerId: 'p-li-daughter', recipientId: 'r-li', now: NOW });
      s.setManagerAuthStatus('ma-li-1', 'revoked', NOW.toISOString());
    });
    expect(fresh(s, ids.confirmedB)).toMatchObject({ status: 'cancelled', end_reason: 'manager_authority_revoked' });
    expect(one(s, 'SELECT basis, decided_by FROM visit_settlements WHERE booking_id = ?', ids.confirmedB)).toEqual({ basis: 'authority_revoked_prestart', decided_by: 'system' });
    expect(count(s, 'booking_closures', 'booking_id = ?', ids.confirmedB)).toBe(0);
    expect(coherenceProblems(s.db)).toEqual([]);
  });
});

describe('faults and refusals leave fixture-v6 untouched', () => {
  for (const hook of ['afterCreateTables', 'afterSeedNewTables'] as const) {
    it(`fault at ${hook}: live database identical, verified backup kept, next start upgrades`, () => {
      makeV6();
      const before = fingerprintOf(dbFile());
      expect(() => openV7({ [hook]: throwing() })).toThrow(/injected fault/);
      open = undefined;
      expect(fingerprintOf(dbFile())).toBe(before);
      expect(v6Backups()).toHaveLength(1);
      expect(openV7().meta('fixture_version')).toBe('fixture-v11');
      expect(v6Backups()).toHaveLength(2);
    }, 20_000); // AUTH-M07-B1-CI-2: explicit per-test timeout (Windows runner)
  }
  it('a tampered v6 database (weakened M06 trigger) is refused by the UNCHANGED v6 check, before any backup', () => {
    makeV6();
    withRaw(dbFile(), (db) => {
      db.exec('DROP TRIGGER bk_freeze_order');
      db.exec('CREATE TRIGGER bk_freeze_order BEFORE UPDATE ON orders WHEN 0 BEGIN SELECT 1; END');
    }, false);
    const before = fingerprintOf(dbFile());
    expect(() => openV7()).toThrow(/fixture-v6 schema mismatch.*bk_freeze_order/);
    open = undefined;
    expect(fingerprintOf(dbFile())).toBe(before);
    expect(backups()).toEqual([]);
  });
  it('a leftover M07 table with rows aborts the upgrade (nothing deleted; the backup is kept)', () => {
    makeV6();
    withRaw(dbFile(), (db) => {
      db.exec('CREATE TABLE incidents (id TEXT PRIMARY KEY)');
      db.exec("INSERT INTO incidents VALUES ('x')");
    }, false);
    expect(() => openV7()).toThrow(/unexpected rows in leftover table incidents/);
    open = undefined;
    expect(v6Backups()).toHaveLength(1);
  });
  it('a leftover, empty but differently shaped M07 table aborts the upgrade', () => {
    makeV6();
    withRaw(dbFile(), (db) => db.exec('CREATE TABLE visits (booking_id TEXT PRIMARY KEY)'), false);
    const before = fingerprintOf(dbFile());
    expect(() => openV7()).toThrow(/fixture-v7 schema mismatch/);
    open = undefined;
    expect(fingerprintOf(dbFile())).toBe(before);
  });
  it('an existing release on a NOT-cancelled booking (incoherent v6 data) aborts the upgrade, unchanged', () => {
    const ids = makeV6();
    withRaw(dbFile(), (db) => {
      db.exec('DROP TRIGGER ml_insert_guard'); // tamper to plant the incoherent row, then restore the exact v6 body
      db.prepare("INSERT INTO mock_ledger_entries VALUES ('ml-00000000000000ff', ?, 'release', 9000, 'p-li-daughter', NULL, '2026-12-02T00:00:00.000Z')").run(ids.confirmedB);
    }, false);
    stripToFixtureV6(dbFile()); // re-creates the dropped v6 trigger exactly (and checks the v6 schema)
    const before = fingerprintOf(dbFile());
    expect(() => openV7()).toThrow(/invalid visit settlement/);
    open = undefined;
    expect(fingerprintOf(dbFile())).toBe(before);
  });
});
