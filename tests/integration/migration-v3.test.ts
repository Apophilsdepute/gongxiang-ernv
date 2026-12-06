// M03 T3: fixture-v2 → fixture-v3 upgrade with a verified pre-upgrade backup, the
// v1→v2→v3 chain, and procedure C on scratch copies (M03_PLAN.md §10; MIG3-*, RB3-2).
// Scratch databases only (temporary directories); never the owner's data/demo.sqlite.
import { createHash } from 'node:crypto';
import { constants, copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { checksum } from '../../src/domain/checksum.ts';
import { fixtureV4, fixtureV6, fixtureV10Core, V2_TABLES, V3_TABLES } from '../../src/domain/fixture.ts';
import { openStore, type Store } from '../../src/store/db.ts';
import { resetToFixture } from '../../src/store/reset.ts';
import { BASE_SCHEMA, foreignKeyViolations } from '../../src/store/schema.ts';
import { databaseFingerprint, type UpgradeHooks, upgradeFixtureV1ToV2, V3_BACKUP_META } from '../../src/store/upgrade.ts';
import { stripToFixtureV5 } from '../support/fixture-v5.ts';
import { createM01Database } from '../support/m01-frozen.ts';
import { exceptV10Additions } from '../support/m10-fixture-v9.ts';

let dir: string;
let open: Store | undefined;
const dbFile = () => join(dir, 'demo.sqlite');
const backupsDir = () => join(dir, 'backups');
const backups = () => (existsSync(backupsDir()) ? readdirSync(backupsDir()).sort() : []);
const v2Backups = () => backups().filter((f) => f.startsWith('demo-fixture-v2-'));
const sha256 = (file: string) => createHash('sha256').update(readFileSync(file)).digest('hex');
const V2_BACKUP_NAME = /^demo-fixture-v2-\d{8}T\d{6}Z-[0-9a-f]{8}\.sqlite$/;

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
/** Checksum of personas + the M02 tables (what the v3 upgrade must never change). */
const m02DataOf = (file: string, v10 = false) =>
  withRaw(file, (db) =>
    checksum(((x) => (v10 ? exceptV10Additions(x) : x))(Object.fromEntries(['personas', ...V2_TABLES].map((t) => [t, db.prepare(`SELECT * FROM ${t}`).all()])))),
  );

/**
 * A genuine fixture-v2 database as the owner's M02 install would have it: an M01 database
 * upgraded by the M02 v1→v2 step, then edited through M02-era data (bio, verification,
 * restriction, revoked manager plus a new pending request).
 */
function makeEditedV2(): void {
  createM01Database(dir, { personaId: 'p-wang', bio: '升级前编辑过的简介' });
  withRaw(
    dbFile(),
    (db) => {
      db.exec(BASE_SCHEMA);
      upgradeFixtureV1ToV2(db, dir);
      db.prepare("UPDATE mock_verifications SET result = 'pending' WHERE persona_id = 'p-zhou' AND check_type = 'orientation'").run();
      db.prepare("UPDATE account_status SET status = 'restricted' WHERE persona_id = 'p-community'").run();
      db.prepare("UPDATE manager_authorizations SET status = 'revoked', revoked_at = 'x' WHERE id = 'ma-li-1'").run();
      db.prepare(
        "INSERT INTO manager_authorizations VALUES ('ma-0011223344556677', 'r-li', 'p-moderator', 'pending', 'demo_simulation', 'x', NULL, NULL)",
      ).run();
    },
    false,
  );
  // Only the M02 step's fixture-v1 backup exists so far.
  rmSync(backupsDir(), { recursive: true, force: true });
}

function openV3(hooks?: UpgradeHooks): Store {
  open = openStore(dir, { upgradeV3Hooks: hooks });
  return open;
}
const throwing = (msg: string) => () => {
  throw new Error(msg);
};

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'gx-mig3-'));
});
afterEach(() => {
  open?.close();
  open = undefined;
  rmSync(dir, { recursive: true, force: true });
});

describe('successful v2→v3 upgrade (MIG3-7, MIG3-8)', () => {
  it('keeps every M02 row, seeds the four new tables, records a verified fixture-v2 backup and audits once', () => {
    makeEditedV2();
    const before = fingerprintOf(dbFile());
    const m02Before = m02DataOf(dbFile());
    const auditBefore = withRaw(dbFile(), (db) => db.prepare('SELECT count(*) AS n FROM audit_events').get()) as { n: number };

    const s = openV3();
    expect(s.meta('fixture_version')).toBe('fixture-v11'); // M04 baseline (OD-M4-2/OD-M4-13): chain end state // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
    expect(m02DataOf(dbFile(), true)).toBe(m02Before); // bios, checks, restrictions, managers all kept
    expect(s.getPersona('p-wang')?.bio).toBe('升级前编辑过的简介');
    const dump = s.dumpFixtureTables();
    for (const t of V3_TABLES) expect(checksum({ [t]: exceptV10Additions(dump)[t] }), t).toBe(checksum({ [t]: fixtureV4()[t] })); // M04 baseline (OD-M4-2/OD-M4-13): v3 rows + the three added orders
    expect(foreignKeyViolations(s.db)).toEqual([]);

    expect(v2Backups()).toHaveLength(1);
    const [name] = v2Backups();
    expect(name).toMatch(V2_BACKUP_NAME);
    const file = join(backupsDir(), name!);
    expect(fingerprintOf(file)).toBe(before);
    expect(metaOf(file, 'fixture_version')).toBe('fixture-v2');
    expect(withRaw(file, (db) => db.prepare('PRAGMA integrity_check').get())).toEqual({ integrity_check: 'ok' });
    expect(s.meta(V3_BACKUP_META.file)).toBe(`backups/${name}`);
    expect(s.meta(V3_BACKUP_META.sha256)).toBe(sha256(file));
    expect(s.meta('upgrade_backup_file')).toMatch(/^backups\/demo-fixture-v1-/); // the M02 record is kept

    const events = s.auditEvents();
    expect(events).toHaveLength(auditBefore.n + 9); // M04 baseline (OD-M4-2/OD-M4-13): v2→v3, then v3→v4; // M05 baseline (OD-M5-13): then v4→v5 // M07 baseline (DV-5)
    expect(events.at(-9)).toMatchObject({ actor: 'system', operation: 'fixture_upgrade' }); // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12): + v5→v6 // M07 baseline (DV-5)
    expect(JSON.parse(events.at(-8)!.detail)).toMatchObject({ from: 'fixture-v3', to: 'fixture-v4' }); // M04 baseline (OD-M4-2/OD-M4-13); // M05 baseline (OD-M5-13) // M07 baseline (DV-5)
    expect(JSON.parse(events.at(-7)!.detail)).toMatchObject({ from: 'fixture-v4', to: 'fixture-v5' }); // M05 baseline (OD-M5-13) // M07 baseline (DV-5)
    expect(JSON.parse(events.at(-9)!.detail)).toEqual({ // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12): + v5→v6 // M07 baseline (DV-5)
      from: 'fixture-v2',
      to: 'fixture-v3',
      backup_file: `backups/${name}`,
      backup_sha256: sha256(file),
    });
  });

  it('is a no-op on the next open: no new backup, no new audit event, unchanged', () => {
    makeEditedV2();
    openV3().close();
    open = undefined;
    const files = backups();
    const fp = fingerprintOf(dbFile());
    openV3().close();
    open = undefined;
    expect(backups()).toEqual(files);
    expect(fingerprintOf(dbFile())).toBe(fp);
  });
});

describe('failure inside the v3 upgrade transaction leaves fixture-v2 untouched (MIG3-1, MIG3-2)', () => {
  for (const hook of ['afterCreateTables', 'afterSeedNewTables'] as const) {
    it(`fault at ${hook}: live database identical, verified backup kept, next start upgrades`, () => {
      makeEditedV2();
      const before = fingerprintOf(dbFile());
      const tablesBefore = tablesOf(dbFile());
      expect(() => openV3({ [hook]: throwing('injected fault') })).toThrow(/injected fault/);
      open = undefined;
      expect(fingerprintOf(dbFile())).toBe(before);
      expect(tablesOf(dbFile())).toEqual(tablesBefore);
      expect(metaOf(dbFile(), 'fixture_version')).toBe('fixture-v2');
      expect(v2Backups()).toHaveLength(1);
      expect(fingerprintOf(join(backupsDir(), v2Backups()[0]!))).toBe(before);

      const s = openV3();
      expect(s.meta('fixture_version')).toBe('fixture-v11'); // M04 baseline (OD-M4-2/OD-M4-13): chain end state // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
      expect(v2Backups()).toHaveLength(2);
    });
  }
});

describe('backup failures stop the upgrade before the live database is touched (MIG3-3…MIG3-5)', () => {
  it('MIG3-3: VACUUM INTO fails → no final backup, own partial removed, live unchanged', () => {
    makeEditedV2();
    const before = fingerprintOf(dbFile());
    const writeBackup = (_db: DatabaseSync, target: string) => {
      writeFileSync(target, 'half-written');
      throw new Error('disk full (injected)');
    };
    expect(() => openV3({ writeBackup })).toThrow(/upgrade aborted.*disk full.*still fixture-v2/i);
    open = undefined;
    expect(backups()).toEqual([]);
    expect(fingerprintOf(dbFile())).toBe(before);
  });

  it('MIG3-4: backup content differs from the live database → abort, no final-named backup', () => {
    makeEditedV2();
    const before = fingerprintOf(dbFile());
    const writeBackup = (db: DatabaseSync, target: string) => {
      db.prepare('VACUUM INTO ?').run(target);
      withRaw(target, (b) => b.prepare("UPDATE personas SET bio = 'tampered' WHERE id = 'p-chen'").run(), false);
    };
    expect(() => openV3({ writeBackup })).toThrow(/upgrade aborted.*fingerprint/i);
    open = undefined;
    expect(backups()).toEqual([]);
    expect(fingerprintOf(dbFile())).toBe(before);
  });

  it('MIG3-5: the target backup name already exists → abort; the existing file is byte-identical', () => {
    makeEditedV2();
    mkdirSync(backupsDir(), { recursive: true });
    const existing = join(backupsDir(), 'demo-fixture-v2-20261119T100000Z-abcdef01.sqlite');
    writeFileSync(existing, 'an existing snapshot');
    const sha = sha256(existing);
    const before = fingerprintOf(dbFile());
    const now = () => new Date('2026-11-19T10:00:00Z');
    expect(() => openV3({ now, backupSuffix: () => 'abcdef01' })).toThrow(/upgrade aborted.*exists/i);
    open = undefined;
    expect(sha256(existing)).toBe(sha);
    expect(backups()).toEqual(['demo-fixture-v2-20261119T100000Z-abcdef01.sqlite']);
    expect(fingerprintOf(dbFile())).toBe(before);
  });
});

describe('a write between snapshot and upgrade lock is detected (MIG3-6)', () => {
  it('aborts; no upgrade changes; the external write remains; the backup still matches the pre-write state', () => {
    makeEditedV2();
    const before = fingerprintOf(dbFile());
    const write = (db: DatabaseSync) => db.prepare("UPDATE personas SET bio = '锁前写入' WHERE id = 'p-chen'").run();
    expect(() => openV3({ beforeLock: write })).toThrow(/upgrade aborted.*changed/i);
    open = undefined;
    expect(metaOf(dbFile(), 'fixture_version')).toBe('fixture-v2');
    expect(tablesOf(dbFile()).filter((t) => (V3_TABLES as readonly string[]).includes(t))).toEqual([]);
    expect(fingerprintOf(dbFile())).not.toBe(before);
    expect(fingerprintOf(join(backupsDir(), v2Backups()[0]!))).toBe(before);
  });
});

describe('the v1→v2→v3 chain (OD-12, MIG3-9)', () => {
  it('writes two distinct verified backups (v1 and v2) and two audit events; keeps the edited bio', () => {
    createM01Database(dir, { personaId: 'p-wang', bio: '升级前编辑过的简介' });
    const s = openV3();
    expect(s.meta('fixture_version')).toBe('fixture-v11'); // M04 baseline (OD-M4-2/OD-M4-13): chain end state // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
    expect(s.getPersona('p-wang')?.bio).toBe('升级前编辑过的简介');
    const v1 = backups().filter((f) => f.startsWith('demo-fixture-v1-'));
    expect(v1).toHaveLength(1);
    expect(v2Backups()).toHaveLength(1);
    expect(metaOf(join(backupsDir(), v1[0]!), 'fixture_version')).toBe('fixture-v1');
    expect(metaOf(join(backupsDir(), v2Backups()[0]!), 'fixture_version')).toBe('fixture-v2');
    expect(s.meta('upgrade_backup_file')).toBe(`backups/${v1[0]}`);
    expect(s.meta(V3_BACKUP_META.file)).toBe(`backups/${v2Backups()[0]}`);
    expect(s.auditEvents().map((e) => JSON.parse(e.detail).to)).toEqual(['fixture-v2', 'fixture-v3', 'fixture-v4', 'fixture-v5', 'fixture-v6', 'fixture-v7', 'fixture-v8', 'fixture-v9', 'fixture-v10', 'fixture-v11']); // M04 baseline (OD-M4-2/OD-M4-13); // M05 baseline (OD-M5-13) // M07 baseline (DV-5)
    expect(foreignKeyViolations(s.db)).toEqual([]);
  });

  it('a fault in the v2→v3 step after a successful v1→v2 step leaves a consistent fixture-v2 database', () => {
    createM01Database(dir, { personaId: 'p-wang', bio: 'x' });
    expect(() => openV3({ afterSeedNewTables: throwing('injected fault') })).toThrow(/injected fault/);
    open = undefined;
    expect(metaOf(dbFile(), 'fixture_version')).toBe('fixture-v2');
    expect(withRaw(dbFile(), (db) => foreignKeyViolations(db))).toEqual([]);
    expect(openV3().meta('fixture_version')).toBe('fixture-v11'); // M04 baseline (OD-M4-2/OD-M4-13): chain end state // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
  });
});

describe('refusals (MIG3-10)', () => {
  it('an unknown fixture version is refused with no backup and no change', () => {
    makeEditedV2();
    withRaw(dbFile(), (db) => db.prepare("UPDATE meta SET value = 'fixture-v99' WHERE key = 'fixture_version'").run(), false); // M04 baseline: fixture-v4 is now known
    const before = fingerprintOf(dbFile());
    expect(() => openV3()).toThrow(/unknown fixture version/i);
    open = undefined;
    expect(backups()).toEqual([]);
    expect(fingerprintOf(dbFile())).toBe(before);
  });

  it('a fixture-v3 database missing an M03 table or trigger is refused and never silently re-seeded', () => {
    makeEditedV2();
    openV3().close();
    open = undefined;
    for (const sql of ['DROP TRIGGER case_identity_immutable', 'DROP TABLE moderation_cases']) {
      withRaw(dbFile(), (db) => db.exec(sql), false);
      const before = fingerprintOf(dbFile());
      expect(() => openV3()).toThrow(/missing/);
      open = undefined;
      expect(fingerprintOf(dbFile())).toBe(before);
    }
  });

  it('a non-demo database is refused', () => {
    withRaw(dbFile(), (db) => db.exec("CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT); INSERT INTO meta VALUES ('environment', 'production')"), false);
    expect(() => openV3()).toThrow(/not an isolated-demo/);
    open = undefined;
  });
});

describe('foreign keys after every path (MIG3-11)', () => {
  it('fresh seed, upgrade and reset all leave foreign_key_check empty', () => {
    const fresh = mkdtempSync(join(tmpdir(), 'gx-mig3f-'));
    try {
      const f = openStore(fresh);
      expect(foreignKeyViolations(f.db)).toEqual([]);
      f.close();
    } finally {
      rmSync(fresh, { recursive: true, force: true });
    }
    makeEditedV2();
    const s = openV3();
    expect(foreignKeyViolations(s.db)).toEqual([]);
    resetToFixture(s, { actor: 'operator' });
    expect(foreignKeyViolations(s.db)).toEqual([]);
    expect(checksum(s.dumpFixtureTables())).toBe(checksum(fixtureV10Core())); // M04 baseline (OD-M4-2/OD-M4-13) // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12)
  });
});

describe('RB3-2: procedure C — restore the verified fixture-v2 backup (scratch rehearsal only)', () => {
  it('restores the pre-upgrade fixture-v2 file exactly, keeping a copy of the v3 file; never overwrites a copy', () => {
    makeEditedV2();
    const m02Before = m02DataOf(dbFile());
    const s = openV3();
    const backupFile = join(dir, s.meta(V3_BACKUP_META.file)!);
    const expectedSha = s.meta(V3_BACKUP_META.sha256)!;
    s.close();
    open = undefined;
    const v3Fingerprint = fingerprintOf(dbFile());

    // 1. (server stopped) 2. Non-destructive copy of the live v3 file; never overwrite.
    const preRollback = join(backupsDir(), 'demo-fixture-v3-pre-rollback-20261119T120000Z-0badc0de.sqlite');
    copyFileSync(dbFile(), preRollback, constants.COPYFILE_EXCL);
    expect(() => copyFileSync(dbFile(), preRollback, constants.COPYFILE_EXCL)).toThrow(/EEXIST/);
    // 3. Re-verify the chosen backup.
    expect(withRaw(backupFile, (db) => db.prepare('PRAGMA integrity_check').get())).toEqual({ integrity_check: 'ok' });
    expect(metaOf(backupFile, 'environment')).toBe('isolated-demo');
    expect(metaOf(backupFile, 'fixture_version')).toBe('fixture-v2');
    expect(sha256(backupFile)).toBe(expectedSha);
    // 4. (Owner-approved in real use, on scratch copies here) restore over the live file.
    copyFileSync(backupFile, dbFile());

    expect(fingerprintOf(preRollback)).toBe(v3Fingerprint);
    expect(sha256(dbFile())).toBe(expectedSha);
    expect(metaOf(dbFile(), 'fixture_version')).toBe('fixture-v2');
    expect(m02DataOf(dbFile())).toBe(m02Before); // M02 edits are back exactly
    expect(tablesOf(dbFile()).filter((t) => (V3_TABLES as readonly string[]).includes(t))).toEqual([]);
  });
});
