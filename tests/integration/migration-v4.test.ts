// M04 T2: fixture-v3 → fixture-v4 upgrade with a verified pre-upgrade backup, data
// preservation of edited M03 state, the v1→v2→v3→v4 chain, refusals and the scratch
// rollback rehearsal (M04_PLAN.md §7; OD-M4-2, 3, 13; AC8).
// Disposable temporary databases only; never the owner's data/demo.sqlite or any Windows install.
import { createHash } from 'node:crypto';
import { constants, copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { checksum } from '../../src/domain/checksum.ts';
import { LISTING_REF_RE } from '../../src/domain/discovery.ts';
import { FIXTURE_ORDER_REFS, fixtureV6, fixtureV10Core, V4_TABLES, v4AddedOrderRows, v4CompanionProfiles } from '../../src/domain/fixture.ts';
import { openStore, type Store } from '../../src/store/db.ts';
import { resetToFixture } from '../../src/store/reset.ts';
import { BASE_SCHEMA, foreignKeyViolations } from '../../src/store/schema.ts';
import {
  databaseFingerprint,
  type UpgradeHooks,
  upgradeFixtureV1ToV2,
  upgradeFixtureV2ToV3,
  V3_BACKUP_META,
  V4_BACKUP_META,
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
const v3Backups = () => backups().filter((f) => f.startsWith('demo-fixture-v3-'));
const sha256 = (file: string) => createHash('sha256').update(readFileSync(file)).digest('hex');
const V3_BACKUP_NAME = /^demo-fixture-v3-\d{8}T\d{6}Z-[0-9a-f]{8}\.sqlite$/;
const RUNTIME_ORDER = 'o-0011223344556677';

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
/** Rows of every table except meta, keyed by table (what the upgrade must preserve). */
const rowsOf = (file: string) =>
  withRaw(file, (db) =>
    Object.fromEntries(
      tablesOf(file)
        .filter((t) => t !== 'meta' && t !== 'sqlite_sequence')
        .map((t) => [t, db.prepare(`SELECT * FROM "${t}"`).all() as Record<string, unknown>[]]),
    ),
  );

/**
 * A genuine fixture-v3 database as an M03 install would have it (M01 → M02 step → M03 step),
 * then edited through M03-era activity: an edited bio, an edited published order with a new
 * screening, a decided moderation case, a runtime-created published order, a revoked manager
 * and extra audit events. Only the v3 step's backup history is removed, so the v4 backup is
 * the only one left to inspect.
 */
function makeEditedV3(): void {
  createM01Database(dir, { personaId: 'p-wang', bio: '升级前编辑过的简介' });
  withRaw(
    dbFile(),
    (db) => {
      db.exec(BASE_SCHEMA);
      upgradeFixtureV1ToV2(db, dir);
      upgradeFixtureV2ToV3(db, dir);
      db.prepare("UPDATE orders SET description = '编辑过的麻将需求', revision = 2 WHERE id = 'o-wang-1'").run();
      db.prepare(
        "INSERT INTO order_screenings VALUES ('os-aaaaaaaaaaaaaaaa', 'o-wang-1', 2, 'screening-rules-v1', 'pass', '[]', '2026-11-19T01:00:00.000Z')",
      ).run();
      db.prepare(
        "UPDATE moderation_cases SET status = 'decided', decision = 'approve', reason_code = 'within_scope', decided_by = 'p-moderator', decided_at = 'x' WHERE id = 'mc-wang-3'",
      ).run();
      db.prepare("UPDATE orders SET status = 'published', revision = 2 WHERE id = 'o-wang-3'").run();
      db.prepare(
        `INSERT INTO orders VALUES ('${RUNTIME_ORDER}', 'p-li-daughter', 'r-li', 'published', 2, 'reading', '运行时创建的需求', 90, 7000,
          'fixed', '2026-12-18T10:00', NULL, NULL, NULL, 'public', 'beijing', 'bj-fengtai', 'x', 'x', 'x')`,
      ).run();
      db.prepare(`INSERT INTO order_screenings VALUES ('os-bbbbbbbbbbbbbbbb', '${RUNTIME_ORDER}', 2, 'screening-rules-v1', 'pass', '[]', 'x')`).run();
      db.prepare("UPDATE account_status SET status = 'restricted' WHERE persona_id = 'p-community'").run();
      db.prepare("INSERT INTO audit_events (at, actor, operation, detail) VALUES ('x', 'p-wang', 'order_updated', '{}')").run();
    },
    false,
  );
  rmSync(backupsDir(), { recursive: true, force: true });
}

function openV4(hooks?: UpgradeHooks): Store {
  open = openStore(dir, { upgradeV4Hooks: hooks });
  return open;
}
const throwing = (msg: string) => () => {
  throw new Error(msg);
};

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'gx-mig4-'));
});
afterEach(() => {
  open?.close();
  open = undefined;
  rmSync(dir, { recursive: true, force: true });
});

describe('successful v3→v4 upgrade preserves all M03 data (MIG4-1)', () => {
  it('keeps every existing row exactly, adds only the approved rows, records a verified fixture-v3 backup and audits once', () => {
    makeEditedV3();
    const before = fingerprintOf(dbFile());
    const rowsBefore = rowsOf(dbFile());
    const metaBefore = withRaw(dbFile(), (db) => db.prepare('SELECT * FROM meta ORDER BY key').all());

    const s = openV4();
    expect(s.meta('fixture_version')).toBe('fixture-v11'); // M05 baseline (OD-M5-13): the chain continues v4→v5 // M06 baseline (OD-M6-12) // M07 baseline (DV-5)

    // Every pre-existing row of every pre-existing table is unchanged (orders/screenings: plus additions only).
    const added = v4AddedOrderRows();
    const after = rowsOf(dbFile());
    for (const [t, rows] of Object.entries(rowsBefore)) {
      let now = after[t]!;
      if (t === 'orders') now = now.filter((r) => !added.orders.some((o) => o.id === r.id));
      if (t === 'order_screenings') now = now.filter((r) => !added.order_screenings.some((o) => o.id === r.id));
      if (t === 'audit_events') now = now.slice(0, rows.length);
      now = exceptV10Additions({ [t]: now })[t]!;
      expect(checksum({ [t]: now }), t).toBe(checksum({ [t]: rows }));
    }
    expect(s.getPersona('p-wang')?.bio).toBe('升级前编辑过的简介');
    expect(s.getOrder('o-wang-1')).toMatchObject({ description: '编辑过的麻将需求', revision: 2 });
    expect(s.getOrder(RUNTIME_ORDER)).toMatchObject({ status: 'published', area_code: 'bj-fengtai' });
    expect(s.getCase('mc-wang-3')).toMatchObject({ status: 'decided', decision: 'approve' });
    // Earlier meta entries are kept.
    const metaAfter = new Map((s.db.prepare('SELECT * FROM meta').all() as { key: string; value: string }[]).map((r) => [r.key, r.value]));
    for (const m of metaBefore as { key: string; value: string }[]) {
      if (m.key !== 'fixture_version') expect(metaAfter.get(m.key), m.key).toBe(m.value);
    }

    // Exactly the approved additions.
    for (const o of added.orders) expect(s.getOrder(o.id)).toEqual(o);
    for (const r of added.order_screenings) expect(s.getScreening(r.id)).toEqual(r);
    expect(canonical({ c: s.listCompanionProfiles() })).toEqual(canonical({ c: v4CompanionProfiles() }));
    // One opaque ref per order: fixed for seeded ids, random for the runtime order.
    const refs = s.dumpFixtureTables().order_refs;
    expect(refs.map((r) => r.order_id).sort()).toEqual(s.dumpFixtureTables().orders.map((o) => o.id).sort());
    for (const r of refs) {
      expect(r.ref).toMatch(LISTING_REF_RE);
      if (FIXTURE_ORDER_REFS[r.order_id]) expect(r.ref, r.order_id).toBe(FIXTURE_ORDER_REFS[r.order_id]);
    }
    expect(Object.values(FIXTURE_ORDER_REFS)).not.toContain(s.getOrderRef(RUNTIME_ORDER));
    expect(foreignKeyViolations(s.db)).toEqual([]);

    // The verified fixture-v3 backup.
    expect(v3Backups()).toHaveLength(1);
    const [name] = v3Backups();
    expect(name).toMatch(V3_BACKUP_NAME);
    const file = join(backupsDir(), name!);
    expect(fingerprintOf(file)).toBe(before);
    expect(metaOf(file, 'fixture_version')).toBe('fixture-v3');
    expect(withRaw(file, (db) => db.prepare('PRAGMA integrity_check').get())).toEqual({ integrity_check: 'ok' });
    expect(s.meta(V4_BACKUP_META.file)).toBe(`backups/${name}`);
    expect(s.meta(V4_BACKUP_META.sha256)).toBe(sha256(file));
    expect(s.meta(V3_BACKUP_META.file)).toMatch(/^backups\/demo-fixture-v2-/); // the M03 record is kept

    const events = s.auditEvents();
    expect(events).toHaveLength(rowsBefore.audit_events!.length + 8); // M05 baseline (OD-M5-13): v3→v4, then v4→v5 // M07 baseline (DV-5)
    expect(events.at(-7)).toMatchObject({ actor: 'system', operation: 'fixture_upgrade' }); // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12): + v5→v6 // M07 baseline (DV-5)
    expect(JSON.parse(events.at(-8)!.detail)).toEqual({ from: 'fixture-v3', to: 'fixture-v4', backup_file: `backups/${name}`, backup_sha256: sha256(file) }); // M05 baseline (OD-M5-13) // M07 baseline (DV-5)
    expect(JSON.parse(events.at(-7)!.detail)).toMatchObject({ from: 'fixture-v4', to: 'fixture-v5' }); // M05 baseline (OD-M5-13) // M07 baseline (DV-5)
  });

  it('is a no-op on the next open: no new backup, no new audit event, unchanged', () => {
    makeEditedV3();
    openV4().close();
    open = undefined;
    const files = backups();
    const fp = fingerprintOf(dbFile());
    openV4().close();
    open = undefined;
    expect(backups()).toEqual(files);
    expect(fingerprintOf(dbFile())).toBe(fp);
  });

  it('a reset after the upgrade restores the full fixture-v4 baseline (runtime order and its ref removed)', () => {
    makeEditedV3();
    const s = openV4();
    resetToFixture(s, { actor: 'operator' });
    expect(canonical(s.dumpFixtureTables())).toEqual(canonical(fixtureV10Core())); // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12)
    expect(foreignKeyViolations(s.db)).toEqual([]);
  });
});

describe('failure inside the v4 upgrade transaction leaves fixture-v3 untouched (MIG4-2)', () => {
  for (const hook of ['afterCreateTables', 'afterSeedNewTables'] as const) {
    it(`fault at ${hook}: live database identical, verified backup kept, next start upgrades`, () => {
      makeEditedV3();
      const before = fingerprintOf(dbFile());
      const tablesBefore = tablesOf(dbFile());
      expect(() => openV4({ [hook]: throwing('injected fault') })).toThrow(/injected fault/);
      open = undefined;
      expect(fingerprintOf(dbFile())).toBe(before);
      expect(tablesOf(dbFile())).toEqual(tablesBefore);
      expect(metaOf(dbFile(), 'fixture_version')).toBe('fixture-v3');
      expect(v3Backups()).toHaveLength(1);
      expect(fingerprintOf(join(backupsDir(), v3Backups()[0]!))).toBe(before);
      expect(openV4().meta('fixture_version')).toBe('fixture-v11'); // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
      expect(v3Backups()).toHaveLength(2);
    });
  }

  it('the in-transaction preservation guard aborts if any existing row would change', () => {
    makeEditedV3();
    const before = fingerprintOf(dbFile());
    const tamper = (db: DatabaseSync) => db.prepare("UPDATE orders SET description = '被改动' WHERE id = 'o-li-1'").run();
    expect(() => openV4({ afterSeedNewTables: tamper })).toThrow(/upgrade aborted.*existing orders rows changed/i);
    open = undefined;
    expect(fingerprintOf(dbFile())).toBe(before);
  });

  it('an existing order with an added fixture id aborts the upgrade; nothing is overwritten', () => {
    makeEditedV3();
    withRaw(
      dbFile(),
      (db) =>
        db.prepare(
          "INSERT INTO orders (id, requester_account_id, recipient_id, status, revision, category, description, city_code, created_at, updated_at) VALUES ('o-wang-4', 'p-wang', 'r-wang', 'draft', 1, 'chat', '已有', 'beijing', 'x', 'x')",
        ).run(),
      false,
    );
    const before = fingerprintOf(dbFile());
    expect(() => openV4()).toThrow(/upgrade aborted.*o-wang-4 already exists.*still fixture-v3/i);
    open = undefined;
    expect(fingerprintOf(dbFile())).toBe(before);
  });
});

describe('backup failures stop the upgrade before the live database is touched (MIG4-3)', () => {
  it('VACUUM INTO fails → no final backup, own partial removed, live unchanged', () => {
    makeEditedV3();
    const before = fingerprintOf(dbFile());
    const writeBackup = (_db: DatabaseSync, target: string) => {
      writeFileSync(target, 'half-written');
      throw new Error('disk full (injected)');
    };
    expect(() => openV4({ writeBackup })).toThrow(/upgrade aborted.*disk full.*still fixture-v3/i);
    open = undefined;
    expect(backups()).toEqual([]);
    expect(fingerprintOf(dbFile())).toBe(before);
  });

  it('backup content differs from the live database → abort, no final-named backup', () => {
    makeEditedV3();
    const before = fingerprintOf(dbFile());
    const writeBackup = (db: DatabaseSync, target: string) => {
      db.prepare('VACUUM INTO ?').run(target);
      withRaw(target, (b) => b.prepare("UPDATE orders SET description = 'tampered' WHERE id = 'o-li-1'").run(), false);
    };
    expect(() => openV4({ writeBackup })).toThrow(/upgrade aborted.*fingerprint/i);
    open = undefined;
    expect(backups()).toEqual([]);
    expect(fingerprintOf(dbFile())).toBe(before);
  });

  it('the target backup name already exists → abort; the existing file is byte-identical', () => {
    makeEditedV3();
    mkdirSync(backupsDir(), { recursive: true });
    const existing = join(backupsDir(), 'demo-fixture-v3-20261119T100000Z-abcdef01.sqlite');
    writeFileSync(existing, 'an existing snapshot');
    const sha = sha256(existing);
    const before = fingerprintOf(dbFile());
    expect(() => openV4({ now: () => new Date('2026-11-19T10:00:00Z'), backupSuffix: () => 'abcdef01' })).toThrow(/upgrade aborted.*exists/i);
    open = undefined;
    expect(sha256(existing)).toBe(sha);
    expect(backups()).toEqual(['demo-fixture-v3-20261119T100000Z-abcdef01.sqlite']);
    expect(fingerprintOf(dbFile())).toBe(before);
  });

  it('a write between snapshot and upgrade lock is detected; the backup still matches the pre-write state', () => {
    makeEditedV3();
    const before = fingerprintOf(dbFile());
    const write = (db: DatabaseSync) => db.prepare("UPDATE personas SET bio = '锁前写入' WHERE id = 'p-chen'").run();
    expect(() => openV4({ beforeLock: write })).toThrow(/upgrade aborted.*changed/i);
    open = undefined;
    expect(metaOf(dbFile(), 'fixture_version')).toBe('fixture-v3');
    expect(tablesOf(dbFile()).filter((t) => (V4_TABLES as readonly string[]).includes(t))).toEqual([]);
    expect(fingerprintOf(join(backupsDir(), v3Backups()[0]!))).toBe(before);
  });
});

describe('the v1→v2→v3→v4 chain (MIG4-4)', () => {
  it('writes three distinct verified backups (v1, v2, v3) and three audit events; keeps the edited bio', () => {
    createM01Database(dir, { personaId: 'p-wang', bio: '升级前编辑过的简介' });
    const s = openV4();
    expect(s.meta('fixture_version')).toBe('fixture-v11'); // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
    expect(s.getPersona('p-wang')?.bio).toBe('升级前编辑过的简介');
    for (const v of ['v1', 'v2', 'v3']) {
      const files = backups().filter((f) => f.startsWith(`demo-fixture-${v}-`));
      expect(files, v).toHaveLength(1);
      expect(metaOf(join(backupsDir(), files[0]!), 'fixture_version')).toBe(`fixture-${v}`);
    }
    expect(s.auditEvents().map((e) => JSON.parse(e.detail).to)).toEqual(['fixture-v2', 'fixture-v3', 'fixture-v4', 'fixture-v5', 'fixture-v6', 'fixture-v7', 'fixture-v8', 'fixture-v9', 'fixture-v10', 'fixture-v11']); // M05 baseline (OD-M5-13) // M07 baseline (DV-5)
    const dump = s.dumpFixtureTables();
    expect(canonical({ ...dump, personas: [] })).toEqual(canonical({ ...fixtureV10Core(), personas: [] })); // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12)
    expect(foreignKeyViolations(s.db)).toEqual([]);
  });

  it('a fault in the v3→v4 step after successful earlier steps leaves a consistent fixture-v3 database', () => {
    createM01Database(dir, { personaId: 'p-wang', bio: 'x' });
    expect(() => openV4({ afterSeedNewTables: throwing('injected fault') })).toThrow(/injected fault/);
    open = undefined;
    expect(metaOf(dbFile(), 'fixture_version')).toBe('fixture-v3');
    expect(withRaw(dbFile(), (db) => foreignKeyViolations(db))).toEqual([]);
    expect(openV4().meta('fixture_version')).toBe('fixture-v11'); // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
  });

  it('a fixture-v4 database relabelled fixture-v2 (leftover M04 rows) re-upgrades consistently', () => {
    openV4().close();
    open = undefined;
    stripToFixtureV5(dbFile()); // M06 baseline (OD-M6-12): a genuine fixture-v5 database, as M05 seeded it
    withRaw(dbFile(), (db) => db.prepare("UPDATE meta SET value = 'fixture-v2' WHERE key = 'fixture_version'").run(), false);
    const s = openV4();
    expect(s.meta('fixture_version')).toBe('fixture-v11'); // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
    expect(canonical(s.dumpFixtureTables())).toEqual(canonical(fixtureV10Core())); // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12)
    expect(foreignKeyViolations(s.db)).toEqual([]);
  });
});

describe('refusals (MIG4-5)', () => {
  it('an unknown fixture version is refused with no backup and no change', () => {
    makeEditedV3();
    withRaw(dbFile(), (db) => db.prepare("UPDATE meta SET value = 'fixture-v99' WHERE key = 'fixture_version'").run(), false); // M05 baseline (OD-M5-13): fixture-v5 is now known
    const before = fingerprintOf(dbFile());
    expect(() => openV4()).toThrow(/unknown fixture version/i);
    open = undefined;
    expect(backups()).toEqual([]);
    expect(fingerprintOf(dbFile())).toBe(before);
  });

  it('a fixture-v4 database missing an M04 table or trigger is refused and never silently re-seeded', () => {
    openV4().close();
    open = undefined;
    for (const sql of ['DROP TRIGGER companion_profiles_read_only', 'DROP TRIGGER order_refs_immutable', 'DROP TABLE companion_profiles']) {
      withRaw(dbFile(), (db) => db.exec(sql), false);
      const before = fingerprintOf(dbFile());
      expect(() => openV4(), sql).toThrow(/fixture-v4 database is missing/);
      open = undefined;
      expect(fingerprintOf(dbFile())).toBe(before);
    }
  });
});

describe('RB4: procedure C — restore the verified fixture-v3 backup (scratch rehearsal only)', () => {
  it('restores the pre-upgrade fixture-v3 file exactly, keeping a copy of the v4 file; never overwrites a copy', () => {
    makeEditedV3();
    const rowsBefore = rowsOf(dbFile());
    const s = openV4();
    const backupFile = join(dir, s.meta(V4_BACKUP_META.file)!);
    const expectedSha = s.meta(V4_BACKUP_META.sha256)!;
    s.close();
    open = undefined;
    const v4Fingerprint = fingerprintOf(dbFile());

    // 1. (server stopped) 2. Non-destructive copy of the live v4 file; never overwrite.
    const preRollback = join(backupsDir(), 'demo-fixture-v4-pre-rollback-20261119T120000Z-0badc0de.sqlite');
    copyFileSync(dbFile(), preRollback, constants.COPYFILE_EXCL);
    expect(() => copyFileSync(dbFile(), preRollback, constants.COPYFILE_EXCL)).toThrow(/EEXIST/);
    // 3. Re-verify the chosen backup.
    expect(withRaw(backupFile, (db) => db.prepare('PRAGMA integrity_check').get())).toEqual({ integrity_check: 'ok' });
    expect(metaOf(backupFile, 'environment')).toBe('isolated-demo');
    expect(metaOf(backupFile, 'fixture_version')).toBe('fixture-v3');
    expect(sha256(backupFile)).toBe(expectedSha);
    // 4. (Owner-approved in real use; scratch copies here) restore over the live file.
    copyFileSync(backupFile, dbFile());

    expect(fingerprintOf(preRollback)).toBe(v4Fingerprint);
    expect(sha256(dbFile())).toBe(expectedSha);
    expect(metaOf(dbFile(), 'fixture_version')).toBe('fixture-v3');
    expect(rowsOf(dbFile())).toEqual(rowsBefore); // every M03-era edit is back exactly
    expect(tablesOf(dbFile()).filter((t) => (V4_TABLES as readonly string[]).includes(t))).toEqual([]);
  });
});
