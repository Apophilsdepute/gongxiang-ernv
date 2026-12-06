// M05 T2: fixture-v4 → fixture-v5 upgrade with a verified pre-upgrade backup, preservation of
// edited M04-era state, the v1→…→v5 chain, refusals, leftover-table handling and the scratch
// rollback rehearsal (M05_PLAN.md §3.1, §6, §9.1; OD-M5-13).
// Disposable temporary databases only; never the owner's data/demo.sqlite or any Windows install.
import { createHash } from 'node:crypto';
import { constants, copyFileSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FIXTURE_ORDER_REFS, FIXTURE_VERSION, fixtureV6, fixtureV10Core, V5_TABLES } from '../../src/domain/fixture.ts';
import { openStore, type Store } from '../../src/store/db.ts';
import { createFromOrder } from '../../src/store/proposals.ts';
import { resetToFixture } from '../../src/store/reset.ts';
import { BASE_SCHEMA, foreignKeyViolations, V5_OBJECTS } from '../../src/store/schema.ts';
import {
  databaseFingerprint,
  type UpgradeHooks,
  upgradeFixtureV1ToV2,
  upgradeFixtureV2ToV3,
  upgradeFixtureV3ToV4,
  V4_BACKUP_META,
  V5_BACKUP_META,
} from '../../src/store/upgrade.ts';
import { canonical } from '../support/canonical.ts';
import { stripToFixtureV5 } from '../support/fixture-v5.ts';
import { createM01Database } from '../support/m01-frozen.ts';
import { exceptV10Additions } from '../support/m10-fixture-v9.ts';

let dir: string;
let open: Store | undefined;
const dbFile = () => join(dir, 'demo.sqlite');
const backupsDir = () => join(dir, 'backups');
const backups = () => (existsSync(backupsDir()) ? readdirSync(backupsDir()).sort() : []);
const v4Backups = () => backups().filter((f) => f.startsWith('demo-fixture-v4-'));
const sha256 = (file: string) => createHash('sha256').update(readFileSync(file)).digest('hex');
const V4_BACKUP_NAME = /^demo-fixture-v4-\d{8}T\d{6}Z-[0-9a-f]{8}\.sqlite$/;
const M05_TABLES = [...V5_TABLES, 'maintenance_lock'];
const RUNTIME_ORDER = 'o-00aa11bb22cc33dd';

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
const tablesOf = (file: string) =>
  withRaw(file, (db) => (db.prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name").all() as { name: string }[]).map((r) => r.name));
const rowsOf = (file: string) =>
  withRaw(file, (db) =>
    Object.fromEntries(
      tablesOf(file)
        .filter((t) => t !== 'meta' && t !== 'sqlite_sequence')
        .map((t) => [t, db.prepare(`SELECT * FROM "${t}"`).all() as Record<string, unknown>[]]),
    ),
  );

/**
 * A genuine fixture-v4 database as an M04 install would have it (M01 → v2 → v3 → v4 steps),
 * then edited through M04-era activity: an edited bio, an edited order, a runtime-created
 * published order with its opaque ref, a restricted account and an extra audit event. The
 * earlier steps' backups are removed so only the v5 step's backup is left to inspect.
 */
function makeEditedV4(): void {
  createM01Database(dir, { personaId: 'p-wang', bio: '升级前编辑过的简介' });
  withRaw(
    dbFile(),
    (db) => {
      db.exec(BASE_SCHEMA);
      upgradeFixtureV1ToV2(db, dir);
      upgradeFixtureV2ToV3(db, dir);
      upgradeFixtureV3ToV4(db, dir);
      db.prepare("UPDATE orders SET description = '编辑过的麻将需求', revision = 2 WHERE id = 'o-wang-1'").run();
      db.prepare(
        `INSERT INTO orders VALUES ('${RUNTIME_ORDER}', 'p-li-daughter', 'r-li', 'published', 2, 'reading', '运行时创建的需求', 90, 7000,
          'fixed', '2026-12-18T10:00', NULL, NULL, NULL, 'public', 'beijing', 'bj-fengtai', 'x', 'x', 'x')`,
      ).run();
      db.prepare(`INSERT INTO order_refs VALUES ('${RUNTIME_ORDER}', 'l-00aa11bb22cc33dd')`).run();
      db.prepare("UPDATE account_status SET status = 'restricted' WHERE persona_id = 'p-community'").run();
      db.prepare("INSERT INTO audit_events (at, actor, operation, detail) VALUES ('x', 'p-wang', 'order_updated', '{}')").run();
      expect(db.prepare("SELECT value FROM meta WHERE key = 'fixture_version'").get()).toEqual({ value: 'fixture-v4' });
    },
    false,
  );
  rmSync(backupsDir(), { recursive: true, force: true });
}

function openV5(hooks?: UpgradeHooks): Store {
  open = openStore(dir, { upgradeV5Hooks: hooks });
  return open;
}
const throwing = (msg: string) => () => {
  throw new Error(msg);
};

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'gx-mig5-'));
});
afterEach(() => {
  open?.close();
  open = undefined;
  rmSync(dir, { recursive: true, force: true });
});

describe('successful v4→v5 upgrade preserves all M04 data (MIG5-1)', () => {
  it('keeps every row exactly, adds only empty M05 tables, records a verified fixture-v4 backup and audits once', () => {
    makeEditedV4();
    const before = fingerprintOf(dbFile());
    const rowsBefore = rowsOf(dbFile());
    const s = openV5();
    expect(s.meta('fixture_version')).toBe(FIXTURE_VERSION); // M06: the chain continues v5→v6

    const rowsAfter = rowsOf(dbFile());
    for (const [t, rows] of Object.entries(rowsBefore)) {
      if (t === 'audit_events') continue;
      expect(exceptV10Additions(rowsAfter)[t], t).toEqual(rows);
    }
    for (const t of M05_TABLES) expect(rowsAfter[t], t).toEqual([]);
    expect(s.getPersona('p-wang')?.bio).toBe('升级前编辑过的简介');
    expect(foreignKeyViolations(s.db)).toEqual([]);

    const [name] = v4Backups();
    expect(name).toMatch(V4_BACKUP_NAME);
    expect(backups().filter((f) => !f.startsWith('demo-fixture-v5-') && !f.startsWith('demo-fixture-v6-') && !f.startsWith('demo-fixture-v7-') && !f.startsWith('demo-fixture-v8-') && !f.startsWith('demo-fixture-v9-') && !f.startsWith('demo-fixture-v10-'))).toEqual([name]); // M06: + the v5→v6 step's backup // M07 baseline (DV-5)
    const file = join(backupsDir(), name!);
    expect(fingerprintOf(file)).toBe(before);
    expect(metaOf(file, 'fixture_version')).toBe('fixture-v4');
    expect(withRaw(file, (db) => db.prepare('PRAGMA integrity_check').get())).toEqual({ integrity_check: 'ok' });
    expect(s.meta(V5_BACKUP_META.file)).toBe(`backups/${name}`);
    expect(s.meta(V5_BACKUP_META.sha256)).toBe(sha256(file));
    expect(s.meta(V4_BACKUP_META.file)).toMatch(/^backups\/demo-fixture-v3-/); // the M04 record is kept

    const events = s.auditEvents();
    expect(events).toHaveLength(rowsBefore.audit_events!.length + 7); // M06: + the v5→v6 upgrade event // M07 baseline (DV-5)
    expect(events.at(-7)).toMatchObject({ actor: 'system', operation: 'fixture_upgrade' }); // M07 baseline (DV-5)
    expect(JSON.parse(events.at(-7)!.detail)).toEqual({ from: 'fixture-v4', to: 'fixture-v5', backup_file: `backups/${name}`, backup_sha256: sha256(file) }); // M07 baseline (DV-5)
  });

  it('is a no-op on the next open: no new backup, no new audit event, unchanged', () => {
    makeEditedV4();
    openV5().close();
    open = undefined;
    const files = backups();
    const fp = fingerprintOf(dbFile());
    openV5().close();
    open = undefined;
    expect(backups()).toEqual(files);
    expect(fingerprintOf(dbFile())).toBe(fp);
  });

  it('after the upgrade the negotiation engine works on preserved data, and reset restores fixture-v5', () => {
    makeEditedV4();
    const s = openV5();
    const r = createFromOrder(s, {
      actorId: 'p-chen',
      ref: FIXTURE_ORDER_REFS['o-li-1']!,
      input: { startLocal: '2026-12-21T14:30', durationMin: 90, priceFen: 6000 },
      now: new Date('2026-12-01T02:00:00Z'),
    });
    expect(r.ok).toBe(true);
    resetToFixture(s, { actor: 'operator' });
    expect(canonical(s.dumpFixtureTables())).toEqual(canonical(fixtureV10Core()));
    expect(foreignKeyViolations(s.db)).toEqual([]);
  });
});

describe('failure inside the v5 upgrade transaction leaves fixture-v4 untouched (MIG5-2)', () => {
  for (const hook of ['afterCreateTables', 'afterSeedNewTables'] as const) {
    it(`fault at ${hook}: live database identical, verified backup kept, next start upgrades`, () => {
      makeEditedV4();
      const before = fingerprintOf(dbFile());
      const tablesBefore = tablesOf(dbFile());
      expect(() => openV5({ [hook]: throwing('injected fault') })).toThrow(/injected fault/);
      open = undefined;
      expect(fingerprintOf(dbFile())).toBe(before);
      expect(tablesOf(dbFile())).toEqual(tablesBefore);
      expect(metaOf(dbFile(), 'fixture_version')).toBe('fixture-v4');
      expect(v4Backups()).toHaveLength(1);
      expect(fingerprintOf(join(backupsDir(), v4Backups()[0]!))).toBe(before);
      expect(openV5().meta('fixture_version')).toBe(FIXTURE_VERSION);
      expect(v4Backups()).toHaveLength(2);
    });
  }
  it('a database changed between backup and upgrade is refused unchanged', () => {
    makeEditedV4();
    expect(() =>
      openV5({ beforeLock: (db) => db.prepare("UPDATE personas SET bio = 'changed' WHERE id = 'p-wang'").run() }),
    ).toThrow(/changed after the backup/);
    open = undefined;
    expect(metaOf(dbFile(), 'fixture_version')).toBe('fixture-v4');
  });
});

describe('the v1→…→v5 chain (MIG5-3)', () => {
  it('writes four distinct verified backups (v1–v4) and four audit events; keeps the edited bio', () => {
    createM01Database(dir, { personaId: 'p-wang', bio: '升级前编辑过的简介' });
    const s = openV5();
    expect(s.meta('fixture_version')).toBe(FIXTURE_VERSION);
    expect(s.getPersona('p-wang')?.bio).toBe('升级前编辑过的简介');
    for (const v of ['v1', 'v2', 'v3', 'v4']) {
      const files = backups().filter((f) => f.startsWith(`demo-fixture-${v}-`));
      expect(files, v).toHaveLength(1);
      expect(metaOf(join(backupsDir(), files[0]!), 'fixture_version')).toBe(`fixture-${v}`);
    }
    expect(s.auditEvents().map((e) => JSON.parse(e.detail).to)).toEqual(['fixture-v2', 'fixture-v3', 'fixture-v4', 'fixture-v5', 'fixture-v6', 'fixture-v7', 'fixture-v8', 'fixture-v9', 'fixture-v10', 'fixture-v11']); // M07 baseline (DV-5)
    expect(canonical({ ...s.dumpFixtureTables(), personas: [] })).toEqual(canonical({ ...fixtureV10Core(), personas: [] }));
    expect(foreignKeyViolations(s.db)).toEqual([]);
  });

  it('a fault in the v4→v5 step after successful earlier steps leaves a consistent fixture-v4 database', () => {
    createM01Database(dir, { personaId: 'p-wang', bio: 'x' });
    expect(() => openV5({ afterSeedNewTables: throwing('injected fault') })).toThrow(/injected fault/);
    open = undefined;
    expect(metaOf(dbFile(), 'fixture_version')).toBe('fixture-v4');
    expect(withRaw(dbFile(), (db) => foreignKeyViolations(db))).toEqual([]);
    expect(tablesOf(dbFile()).filter((t) => M05_TABLES.includes(t))).toEqual([]);
    expect(openV5().meta('fixture_version')).toBe(FIXTURE_VERSION);
  });

  it('a fresh database is seeded directly at fixture-v5 with every M05 object', () => {
    const s = openV5();
    expect(s.meta('fixture_version')).toBe(FIXTURE_VERSION); // M06: fresh databases start at fixture-v6
    const names = new Set((s.db.prepare("SELECT name FROM sqlite_master").all() as { name: string }[]).map((r) => r.name));
    for (const n of [...V5_TABLES, ...V5_OBJECTS]) expect(names.has(n), n).toBe(true);
    expect(backups()).toEqual([]);
  });
});

describe('refusals and leftovers (MIG5-4)', () => {
  it('an unknown fixture version is refused with no backup and no change', () => {
    makeEditedV4();
    withRaw(dbFile(), (db) => db.prepare("UPDATE meta SET value = 'fixture-v99' WHERE key = 'fixture_version'").run(), false);
    const before = fingerprintOf(dbFile());
    expect(() => openV5()).toThrow(/unknown fixture version/i);
    open = undefined;
    expect(backups()).toEqual([]);
    expect(fingerprintOf(dbFile())).toBe(before);
  });

  it('a fixture-v5 database missing an M05 table, index or trigger is refused and never silently re-created', () => {
    for (const sql of ['DROP TRIGGER acceptance_insert_guard', 'DROP INDEX one_reservation_per_order', 'DROP TABLE maintenance_lock']) {
      openV5().close();
      open = undefined;
      withRaw(dbFile(), (db) => db.exec(sql), false);
      const before = fingerprintOf(dbFile());
      expect(() => openV5(), sql).toThrow(/fixture-v5 database is missing/);
      open = undefined;
      expect(fingerprintOf(dbFile())).toBe(before);
      rmSync(dbFile());
    }
  });

  it('a fixture-v5 database relabelled fixture-v4 with EMPTY M05 tables re-upgrades consistently', () => {
    openV5().close();
    open = undefined;
    stripToFixtureV5(dbFile()); // M06: a genuine fixture-v5 database, as M05 seeded it
    withRaw(dbFile(), (db) => db.prepare("UPDATE meta SET value = 'fixture-v4' WHERE key = 'fixture_version'").run(), false);
    const s = openV5();
    expect(s.meta('fixture_version')).toBe(FIXTURE_VERSION);
    expect(canonical(s.dumpFixtureTables())).toEqual(canonical(fixtureV10Core()));
  });

  it('a tampered leftover M05 object (same name, weaker definition) aborts the upgrade unchanged', () => {
    openV5().close();
    open = undefined;
    withRaw(
      dbFile(),
      (db) => {
        db.exec('DROP TRIGGER proposal_delete_guard');
        db.exec('CREATE TRIGGER proposal_delete_guard BEFORE DELETE ON proposals WHEN 0 BEGIN SELECT 1; END');
        db.prepare("UPDATE meta SET value = 'fixture-v4' WHERE key = 'fixture_version'").run();
      },
      false,
    );
    const before = fingerprintOf(dbFile());
    expect(() => openV5()).toThrow(/fixture-v5 schema mismatch.*proposal_delete_guard differs/);
    open = undefined;
    expect(fingerprintOf(dbFile())).toBe(before);
  });

  it('a case-variant leftover object aborts the upgrade before COMMIT (still fixture-v4, unchanged)', () => {
    openV5().close();
    open = undefined;
    withRaw(
      dbFile(),
      (db) => {
        db.exec('DROP TRIGGER proposal_delete_guard');
        db.exec('CREATE TRIGGER PROPOSAL_DELETE_GUARD BEFORE DELETE ON proposals WHEN 0 BEGIN SELECT 1; END');
        db.prepare("UPDATE meta SET value = 'fixture-v4' WHERE key = 'fixture_version'").run();
      },
      false,
    );
    const before = fingerprintOf(dbFile());
    expect(() => openV5()).toThrow(/fixture-v5 schema mismatch/);
    open = undefined;
    expect(fingerprintOf(dbFile())).toBe(before);
    expect(metaOf(dbFile(), 'fixture_version')).toBe('fixture-v4');
  });

  it('leftover negotiation rows in a database labelled fixture-v4 abort the upgrade (nothing deleted)', () => {
    const s = openV5();
    const r = createFromOrder(s, {
      actorId: 'p-chen',
      ref: FIXTURE_ORDER_REFS['o-li-1']!,
      input: { startLocal: '2026-12-21T14:30', durationMin: 90, priceFen: 6000 },
      now: new Date('2026-12-01T02:00:00Z'),
    });
    expect(r.ok).toBe(true);
    s.close();
    open = undefined;
    withRaw(dbFile(), (db) => db.prepare("UPDATE meta SET value = 'fixture-v4' WHERE key = 'fixture_version'").run(), false);
    const before = fingerprintOf(dbFile());
    expect(() => openV5()).toThrow(/unexpected rows in leftover table proposals/);
    open = undefined;
    expect(fingerprintOf(dbFile())).toBe(before);
  });
});

describe('RB5: procedure C — restore the verified fixture-v4 backup (scratch rehearsal only)', () => {
  it('restores the pre-upgrade fixture-v4 file exactly, keeping a copy of the v5 file; never overwrites a copy', () => {
    makeEditedV4();
    const rowsBefore = rowsOf(dbFile());
    const s = openV5();
    const backupFile = join(dir, s.meta(V5_BACKUP_META.file)!);
    const expectedSha = s.meta(V5_BACKUP_META.sha256)!;
    s.close();
    open = undefined;
    const v5Fingerprint = fingerprintOf(dbFile());

    const preRollback = join(backupsDir(), 'demo-fixture-v5-pre-rollback-20261120T120000Z-0badc0de.sqlite');
    copyFileSync(dbFile(), preRollback, constants.COPYFILE_EXCL);
    expect(() => copyFileSync(dbFile(), preRollback, constants.COPYFILE_EXCL)).toThrow(/EEXIST/);
    expect(withRaw(backupFile, (db) => db.prepare('PRAGMA integrity_check').get())).toEqual({ integrity_check: 'ok' });
    expect(metaOf(backupFile, 'environment')).toBe('isolated-demo');
    expect(metaOf(backupFile, 'fixture_version')).toBe('fixture-v4');
    expect(sha256(backupFile)).toBe(expectedSha);
    copyFileSync(backupFile, dbFile());

    expect(fingerprintOf(preRollback)).toBe(v5Fingerprint);
    expect(sha256(dbFile())).toBe(expectedSha);
    expect(metaOf(dbFile(), 'fixture_version')).toBe('fixture-v4');
    expect(rowsOf(dbFile())).toEqual(rowsBefore);
    expect(tablesOf(dbFile()).filter((t) => M05_TABLES.includes(t))).toEqual([]);
  });
});
