// M06 T2: fixture-v5 → fixture-v6 upgrade with a verified pre-upgrade backup, preservation of
// M05-era state, faults, and the V5/V6 tamper-detection guarantees (M06_PLAN.md §5, §8; Issue 6;
// OD-M6-12). Disposable temporary databases only; never the owner's data or any Windows install.
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { checksum } from '../../src/domain/checksum.ts';
import { fixtureV6, fixtureV10Core, V6_TABLES, v6MeetingPlaces } from '../../src/domain/fixture.ts';
import { openStore, type Store } from '../../src/store/db.ts';
import { foreignKeyViolations, V6_OBJECTS } from '../../src/store/schema.ts';
import { databaseFingerprint, type UpgradeHooks, V6_BACKUP_META } from '../../src/store/upgrade.ts';
import { agreedPathA, agreedPathB } from '../support/bookings.ts';
import { stripToFixtureV5 } from '../support/fixture-v5.ts';

let dir: string;
let open: Store | undefined;
const dbFile = () => join(dir, 'demo.sqlite');
const backupsDir = () => join(dir, 'backups');
const backups = () => (existsSync(backupsDir()) ? readdirSync(backupsDir()).sort() : []);
const v5Backups = () => backups().filter((f) => f.startsWith('demo-fixture-v5-'));
const sha256 = (file: string) => createHash('sha256').update(readFileSync(file)).digest('hex');
function withRaw<T>(file: string, fn: (db: DatabaseSync) => T, readOnly = true): T {
  const db = new DatabaseSync(file, { readOnly, enableForeignKeyConstraints: true });
  try {
    return fn(db);
  } finally {
    db.close();
  }
}
const fingerprintOf = (file: string) => withRaw(file, databaseFingerprint);
const metaOf = (file: string, key: string) =>
  withRaw(file, (db) => (db.prepare('SELECT value FROM meta WHERE key = ?').get(key) as { value: string } | undefined)?.value);
const rowsOf = (file: string, table: string) => withRaw(file, (db) => db.prepare(`SELECT * FROM "${table}"`).all());
const openV6 = (hooks?: UpgradeHooks) => (open = openStore(dir, { upgradeV6Hooks: hooks }));
const throwing = () => () => {
  throw new Error('injected fault');
};

/** A genuine fixture-v5 database with M05-era activity: two agreed proposals and an edited bio. */
function makeEditedV5(): void {
  const s = openStore(dir);
  agreedPathB(s);
  agreedPathA(s);
  s.updateBio('p-wang', '升级前编辑过的简介');
  s.close();
  stripToFixtureV5(dbFile());
  rmSync(backupsDir(), { recursive: true, force: true });
  expect(metaOf(dbFile(), 'fixture_version')).toBe('fixture-v5');
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'gx-mig6-'));
});
afterEach(() => {
  open?.close();
  open = undefined;
  rmSync(dir, { recursive: true, force: true });
});

describe('successful v5→v6 upgrade preserves all M05 data', () => {
  it('keeps every row, seeds only the venue catalogue, records a verified fixture-v5 backup and audits once', () => {
    makeEditedV5();
    const before = fingerprintOf(dbFile());
    const proposals = rowsOf(dbFile(), 'proposals');
    const audits = rowsOf(dbFile(), 'audit_events');
    const s = openV6();
    expect(s.meta('fixture_version')).toBe('fixture-v11'); // M07 baseline (DV-5)
    expect(rowsOf(dbFile(), 'proposals')).toEqual(proposals);
    expect(s.getPersona('p-wang')!.bio).toBe('升级前编辑过的简介');
    expect(checksum({ m: s.dumpFixtureTables().meeting_places })).toBe(checksum({ m: v6MeetingPlaces() }));
    for (const t of ['bookings', 'visit_consents', 'mock_ledger_entries']) expect(rowsOf(dbFile(), t), t).toEqual([]);
    expect(foreignKeyViolations(s.db)).toEqual([]);
    const [name] = v5Backups();
    expect(backups().filter((f) => !f.startsWith('demo-fixture-v6-') && !f.startsWith('demo-fixture-v7-') && !f.startsWith('demo-fixture-v8-') && !f.startsWith('demo-fixture-v9-') && !f.startsWith('demo-fixture-v10-'))).toEqual([name]); // M07 baseline (DV-5)
    const file = join(backupsDir(), name!);
    expect(fingerprintOf(file)).toBe(before);
    expect(metaOf(file, 'fixture_version')).toBe('fixture-v5');
    expect(s.meta(V6_BACKUP_META.file)).toBe(`backups/${name}`);
    expect(s.meta(V6_BACKUP_META.sha256)).toBe(sha256(file));
    const events = s.auditEvents();
    expect(events).toHaveLength(audits.length + 6); // M07 baseline (DV-5)
    expect(JSON.parse(events.at(-6)!.detail)).toEqual({ from: 'fixture-v5', to: 'fixture-v6', backup_file: `backups/${name}`, backup_sha256: sha256(file) }); // M07 baseline (DV-5)
  });

  it('is a no-op on the next open; a fresh database is seeded directly at fixture-v6 with every M06 object', () => {
    makeEditedV5();
    openV6().close();
    open = undefined;
    const fp = fingerprintOf(dbFile());
    const files = backups();
    openV6().close();
    open = undefined;
    expect(fingerprintOf(dbFile())).toBe(fp);
    expect(backups()).toEqual(files);
    rmSync(dir, { recursive: true, force: true });
    const s = openV6();
    const names = new Set((s.db.prepare('SELECT name FROM sqlite_master').all() as { name: string }[]).map((r) => r.name));
    for (const n of [...V6_TABLES, ...V6_OBJECTS]) expect(names.has(n), n).toBe(true);
    expect(checksum(s.dumpFixtureTables())).toBe(checksum(fixtureV10Core()));
  });
});

describe('faults and refusals leave fixture-v5 untouched', () => {
  for (const hook of ['afterCreateTables', 'afterSeedNewTables'] as const) {
    it(`fault at ${hook}: live database identical, verified backup kept, next start upgrades`, () => {
      makeEditedV5();
      const before = fingerprintOf(dbFile());
      expect(() => openV6({ [hook]: throwing() })).toThrow(/injected fault/);
      open = undefined;
      expect(fingerprintOf(dbFile())).toBe(before);
      expect(v5Backups()).toHaveLength(1);
      expect(openV6().meta('fixture_version')).toBe('fixture-v11'); // M07 baseline (DV-5)
    });
  }

  it('a tampered v5 database (weakened V5 trigger) is refused by the UNCHANGED v5 check, before any backup', () => {
    makeEditedV5();
    withRaw(dbFile(), (db) => {
      db.exec('DROP TRIGGER proposal_delete_guard');
      db.exec('CREATE TRIGGER proposal_delete_guard BEFORE DELETE ON proposals WHEN 0 BEGIN SELECT 1; END');
    }, false);
    const before = fingerprintOf(dbFile());
    expect(() => openV6()).toThrow(/fixture-v5 schema mismatch.*proposal_delete_guard differs/);
    open = undefined;
    expect(fingerprintOf(dbFile())).toBe(before);
    expect(backups()).toEqual([]);
  });

  it('a v5 database carrying a stray V6 trigger is refused by the unchanged v5 check', () => {
    makeEditedV5();
    withRaw(dbFile(), (db) => db.exec("CREATE TRIGGER bk_sneaky AFTER UPDATE ON proposals BEGIN SELECT 1; END"), false);
    expect(() => openV6()).toThrow(/fixture-v5 schema mismatch.*bk_sneaky/);
  });

  it('a leftover, empty but tampered bookings table aborts the upgrade; the backup is kept', () => {
    makeEditedV5();
    withRaw(dbFile(), (db) => db.exec('CREATE TABLE bookings (id TEXT PRIMARY KEY)'), false);
    const before = fingerprintOf(dbFile());
    expect(() => openV6()).toThrow(/fixture-v6 schema mismatch/);
    open = undefined;
    expect(fingerprintOf(dbFile())).toBe(before);
    expect(v5Backups()).toHaveLength(1);
  });

  it('leftover venue rows abort the upgrade (nothing deleted)', () => {
    makeEditedV5();
    withRaw(dbFile(), (db) => {
      db.exec('CREATE TABLE meeting_places (id TEXT PRIMARY KEY)');
      db.exec("INSERT INTO meeting_places VALUES ('x')");
    }, false);
    expect(() => openV6()).toThrow(/unexpected rows in leftover table meeting_places/);
  });
});

describe('fixture-v6 integrity: V5 compared byte-for-byte, V6 closed world', () => {
  const tamper = (sqls: string[]) => {
    openV6().close();
    open = undefined;
    withRaw(dbFile(), (db) => sqls.forEach((s) => db.exec(s)), false);
    const before = fingerprintOf(dbFile());
    return before;
  };
  for (const [label, sqls, pattern] of [
    ['an altered V5 trigger', ['DROP TRIGGER proposal_delete_guard', 'CREATE TRIGGER proposal_delete_guard BEFORE DELETE ON proposals WHEN 0 BEGIN SELECT 1; END'], /fixture-v8 schema mismatch.*proposal_delete_guard differs/], // M07 baseline (DV-5)
    ['an extra trigger on proposals', ['CREATE TRIGGER sneaky AFTER UPDATE ON proposals BEGIN SELECT 1; END'], /unexpected trigger sneaky/],
    ['the V6 freeze trigger dropped', ['DROP TRIGGER bk_freeze_proposal'], /missing bk_freeze_proposal/],
    ['the order freeze trigger weakened', ['DROP TRIGGER bk_freeze_order', "CREATE TRIGGER bk_freeze_order BEFORE UPDATE ON orders WHEN 0 BEGIN SELECT 1; END"], /fixture-v8 schema mismatch.*bk_freeze_order/], // M07 baseline (DV-5)
    ['an extra index on bookings', ['CREATE INDEX extra_idx ON bookings (status)'], /unexpected index extra_idx/],
    ['a case-variant V6 name', ['DROP TRIGGER bk_update_guard', 'CREATE TRIGGER BK_UPDATE_GUARD BEFORE UPDATE ON bookings WHEN 0 BEGIN SELECT 1; END'], /fixture-v8 (schema mismatch|database is missing bk_update_guard)/], // M07 baseline (DV-5)
  ] as const) {
    it(`${label} makes open refuse, unchanged`, () => {
      const before = tamper([...sqls]);
      expect(() => openV6()).toThrow(pattern);
      open = undefined;
      expect(fingerprintOf(dbFile())).toBe(before);
    });
  }
});
