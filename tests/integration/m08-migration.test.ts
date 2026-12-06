// M08 Batch 1 T2 (AUTH-M08-B1; M08_PLAN.md §E.3; N45, N50): fixture-v7 → fixture-v8 upgrade with a verified
// pre-upgrade backup, preservation of every existing row (including live M06/M07 bookings and visits),
// seeding through the ordinary guards, rollback on injected faults, refusals, restart recovery and the
// full upgrade chain. Genuine fixture-v7 databases are produced by stripToFixtureV7. Scratch databases only.
import { createHash } from 'node:crypto';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { checksum } from '../../src/domain/checksum.ts';
import { V8_TABLES, V9_TABLES, V10_TABLES, V11_TABLES, v8MessagingSeeds } from '../../src/domain/fixture.ts';
import { openStore, type Store } from '../../src/store/db.ts';
import { coherenceProblems, foreignKeyViolations, m08CoherenceProblems } from '../../src/store/schema.ts';
import { databaseFingerprint, type UpgradeHooks, V8_BACKUP_META, v8SchemaProblems } from '../../src/store/upgrade.ts';
import { agreedPathA, agreedPathB, cancel, confirmBooking, KEY2, KEY3, PLACES } from '../support/bookings.ts';
import { stripToFixtureV6 } from '../support/fixture-v6.ts';
import { stripToFixtureV7 } from '../support/m08-fixture-v7.ts';
import { arrive, confirmedA } from '../support/visits.ts';
import { exceptV10Additions } from '../support/m10-fixture-v9.ts';

const BUDGET = 20_000; // explicit per-test budget for the new migration tests (Windows runner; L-B2-2 unchanged)

let dir: string;
let open: Store | undefined;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'gx-m08-mig-'));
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
const v7Backups = () => backups().filter((f) => f.startsWith('demo-fixture-v7-'));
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
const versionOf = (file: string) => withRaw(file, (db) => (db.prepare("SELECT value FROM meta WHERE key = 'fixture_version'").get() as { value: string }).value);
/** Every non-M08 table (except meta and the append-only audit log), as stored. */
const earlierTables = (file: string) =>
  withRaw(file, (db) => {
    const names = (db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT IN ('meta', 'sqlite_sequence', 'audit_events')").all() as { name: string }[])
      .map((r) => r.name)
      .filter((n) => ![...V8_TABLES, ...V9_TABLES, ...V10_TABLES, ...V11_TABLES].includes(n as never));
    return Object.fromEntries(names.map((t) => [t, db.prepare(`SELECT * FROM "${t}" ORDER BY rowid`).all().map((r) => ({ ...(r as object) }))]));
  });
const openV8 = (hooks?: UpgradeHooks) => (open = openStore(dir, { upgradeV8Hooks: hooks }));
const throwing = () => () => {
  throw new Error('injected fault');
};

/**
 * A genuine fixture-v7 database holding live data: Path A (王阿姨) confirmed then cancelled, Path B
 * (李奶奶 via 李女士) confirmed, a second Path A booking with a started visit, and an edited bio.
 */
function makeV7(): void {
  const s = openStore(dir);
  const a = confirmBooking(s, agreedPathA(s), PLACES.haidian, KEY3);
  cancel(s, a.id, 'p-wang');
  confirmBooking(s, agreedPathB(s), PLACES.homeLi, KEY2);
  arrive(s, confirmedA(s));
  s.updateBio('p-chen', 'M08 升级前编辑过的简介');
  s.close();
  stripToFixtureV7(dbFile());
  expect(versionOf(dbFile())).toBe('fixture-v7');
}

describe('fixture-v7 → fixture-v8 upgrade', () => {
  it('keeps every earlier row, seeds the messaging fixture, records a verified fixture-v7 backup and audits once', () => {
    makeV7();
    const before = fingerprintOf(dbFile());
    const earlier = earlierTables(dbFile());
    const auditBefore = withRaw(dbFile(), (db) => (db.prepare('SELECT count(*) AS n FROM audit_events').get() as { n: number }).n);
    const s = openV8();
    expect(s.meta('fixture_version')).toBe('fixture-v11');
    // Every earlier row is unchanged, including the live bookings, visit and edited bio.
    expect(exceptV10Additions(earlierTables(dbFile()))).toEqual(earlier);
    // The M08 tables hold exactly the seeds.
    expect(checksum(exceptV10Additions(s.dumpM08Tables()))).toBe(checksum(v8MessagingSeeds()));
    expect(v8SchemaProblems(s.db)).toEqual([]);
    expect(coherenceProblems(s.db)).toEqual([]);
    expect(m08CoherenceProblems(s.db)).toEqual([]);
    expect(foreignKeyViolations(s.db)).toEqual([]);
    // Verified backup of the exact fixture-v7 database.
    expect(v7Backups()).toHaveLength(1);
    const file = join(backupsDir(), v7Backups()[0]!);
    expect(fingerprintOf(file)).toBe(before);
    expect(versionOf(file)).toBe('fixture-v7');
    expect(s.meta(V8_BACKUP_META.file)).toBe(`backups/${v7Backups()[0]}`);
    expect(s.meta(V8_BACKUP_META.sha256)).toBe(sha256(file));
    // Exactly one new audit event, ids and hashes only.
    const events = s.auditEvents();
    expect(events).toHaveLength(auditBefore + 4);
    expect(events.at(-4)!.operation).toBe('fixture_upgrade');
    expect(JSON.parse(events.at(-4)!.detail)).toEqual({ from: 'fixture-v7', to: 'fixture-v8', backup_file: `backups/${v7Backups()[0]}`, backup_sha256: sha256(file) });
  }, BUDGET);

  it('is a no-op on the next open: no new backup, no new audit event, unchanged', () => {
    makeV7();
    openV8().close();
    open = undefined;
    const files = backups();
    const fp = fingerprintOf(dbFile());
    const s = openV8();
    expect(backups()).toEqual(files);
    expect(fingerprintOf(dbFile())).toBe(fp);
    expect(s.meta('fixture_version')).toBe('fixture-v11');
  }, BUDGET);

  it('a fresh database is seeded directly at fixture-v8 with no backup', () => {
    const s = openV8();
    expect(s.meta('fixture_version')).toBe('fixture-v11');
    expect(backups()).toEqual([]);
    expect(checksum(exceptV10Additions(s.dumpM08Tables()))).toBe(checksum(v8MessagingSeeds()));
    expect(m08CoherenceProblems(s.db)).toEqual([]);
  });

  it('a genuine fixture-v6 database upgrades through v7 to v8 with one verified backup per step', () => {
    const s = openStore(dir);
    confirmBooking(s, agreedPathA(s), PLACES.haidian);
    s.close();
    stripToFixtureV6(dbFile());
    const t = openV8();
    expect(t.meta('fixture_version')).toBe('fixture-v11');
    // AUTH-M08-B1-ADAPT-2 complement to m07-migration:105: the EXACT backup inventory of a v6 → v8 chain is
    // one fixture-v6 backup and one fixture-v7 backup, nothing else; the new v7 backup and its v7 → v8 audit
    // event are verified completely (version, recorded file and SHA-256, exact audit detail and order).
    const all = backups();
    expect(all).toHaveLength(5);
    expect(all.map((f) => f.split('-').slice(0, 3).join('-'))).toEqual(['demo-fixture-v10', 'demo-fixture-v6', 'demo-fixture-v7', 'demo-fixture-v8', 'demo-fixture-v9']);
    const v7file = join(backupsDir(), v7Backups()[0]!);
    expect(versionOf(v7file)).toBe('fixture-v7');
    expect(t.meta(V8_BACKUP_META.file)).toBe(`backups/${v7Backups()[0]}`);
    expect(t.meta(V8_BACKUP_META.sha256)).toBe(sha256(v7file));
    const ups = t.auditEvents().filter((e) => e.operation === 'fixture_upgrade');
    expect(ups.map((e) => JSON.parse(e.detail).to)).toEqual(['fixture-v7', 'fixture-v8', 'fixture-v9', 'fixture-v10', 'fixture-v11']);
    expect(t.auditEvents().at(-1)!.operation).toBe('fixture_upgrade');
    expect(JSON.parse(ups.at(-4)!.detail)).toEqual({ from: 'fixture-v7', to: 'fixture-v8', backup_file: `backups/${v7Backups()[0]}`, backup_sha256: sha256(v7file) });
    expect(m08CoherenceProblems(t.db)).toEqual([]);
  }, BUDGET);
});

describe('faults and refusals leave fixture-v7 untouched (rollback and restart recovery)', () => {
  for (const hook of ['afterCreateTables', 'afterSeedNewTables'] as const) {
    it(`fault at ${hook}: live database identical, verified backup kept, the next start upgrades`, () => {
      makeV7();
      const before = fingerprintOf(dbFile());
      expect(() => openV8({ [hook]: throwing() })).toThrow(/injected fault/);
      open = undefined;
      expect(fingerprintOf(dbFile())).toBe(before);
      expect(versionOf(dbFile())).toBe('fixture-v7');
      expect(v7Backups()).toHaveLength(1);
      expect(openV8().meta('fixture_version')).toBe('fixture-v11');
      expect(v7Backups()).toHaveLength(2);
    }, BUDGET);
  }

  it('a backup that cannot be written aborts with no final backup and no change', () => {
    makeV7();
    const before = fingerprintOf(dbFile());
    expect(() =>
      openV8({
        writeBackup: () => {
          throw new Error('disk full');
        },
      }),
    ).toThrow(/backup could not be written/);
    open = undefined;
    expect(fingerprintOf(dbFile())).toBe(before);
    expect(v7Backups()).toEqual([]);
  }, BUDGET);

  it('a write between the backup and the upgrade lock is detected; nothing changes', () => {
    makeV7();
    expect(() =>
      openV8({
        beforeLock: (db) => db.prepare("UPDATE personas SET bio = 'changed after backup' WHERE id = 'p-zhou'").run(),
      }),
    ).toThrow(/database changed after the backup/);
    open = undefined;
    expect(versionOf(dbFile())).toBe('fixture-v7');
  }, BUDGET);

  it('a leftover M08 table with rows aborts the upgrade (nothing deleted; the backup is kept)', () => {
    makeV7();
    withRaw(dbFile(), (db) => {
      db.exec('CREATE TABLE threads (id TEXT PRIMARY KEY)');
      db.exec("INSERT INTO threads VALUES ('x')");
    }, false);
    expect(() => openV8()).toThrow(/unexpected rows in leftover table threads/);
    open = undefined;
    expect(versionOf(dbFile())).toBe('fixture-v7');
    expect(v7Backups()).toHaveLength(1);
  }, BUDGET);

  it('a leftover, empty but differently shaped M08 table aborts the upgrade unchanged', () => {
    makeV7();
    withRaw(dbFile(), (db) => db.exec('CREATE TABLE messages (id TEXT PRIMARY KEY)'), false);
    const before = fingerprintOf(dbFile());
    expect(() => openV8()).toThrow(/fixture-v8 schema mismatch/);
    open = undefined;
    expect(fingerprintOf(dbFile())).toBe(before);
  }, BUDGET);

  it('a tampered fixture-v7 database is refused by the UNCHANGED v7 check, before any backup', () => {
    makeV7();
    withRaw(dbFile(), (db) => db.exec('CREATE TRIGGER sneaky AFTER UPDATE ON visits BEGIN SELECT 1; END'), false);
    const before = fingerprintOf(dbFile());
    expect(() => openV8()).toThrow(/fixture-v7 schema mismatch.*unexpected trigger sneaky/);
    open = undefined;
    expect(fingerprintOf(dbFile())).toBe(before);
    expect(v7Backups()).toEqual([]);
  }, BUDGET);

  it('an incoherent fixture-v7 database is refused before any backup (OD-M7-26 unchanged)', () => {
    makeV7();
    // Remove one binding with the guard briefly dropped and then re-created byte-identically, so the schema
    // still passes the closed-world check and only the coherence rule is violated.
    withRaw(dbFile(), (db) => {
      const guard = (db.prepare("SELECT sql FROM sqlite_master WHERE name = 'ba_delete_guard'").get() as { sql: string }).sql;
      db.exec('PRAGMA foreign_keys = OFF');
      db.exec('DROP TRIGGER ba_delete_guard');
      db.exec('DELETE FROM booking_authority WHERE rowid = (SELECT min(rowid) FROM booking_authority)');
      db.exec(guard);
    }, false);
    expect(() => openV8()).toThrow(/M07 coherence check failed.*booking_without_binding/);
    open = undefined;
    expect(v7Backups()).toEqual([]);
  }, BUDGET);
});
