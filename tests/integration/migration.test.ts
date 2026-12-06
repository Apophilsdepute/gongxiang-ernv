// M02 T3: fixture-v1 → fixture-v2 upgrade with a verified pre-upgrade backup (plan §8; MIG-1..MIG-11).
// Scratch databases only (temporary directories); never the owner's data/demo.sqlite.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { checksum } from '../../src/domain/checksum.ts';
import { fixtureV2, fixtureV6, fixtureV10Core, V2_TABLES } from '../../src/domain/fixture.ts';
import { openStore, type Store } from '../../src/store/db.ts';
import { resetToFixture } from '../../src/store/reset.ts';
import { foreignKeyViolations } from '../../src/store/schema.ts';
import { databaseFingerprint, type UpgradeHooks } from '../../src/store/upgrade.ts';
import { canonical } from '../support/canonical.ts';
import { stripToFixtureV5 } from '../support/fixture-v5.ts';
import { exceptV10Additions } from '../support/m10-fixture-v9.ts';
import { createM01Database } from '../support/m01-frozen.ts';

let dir: string;
let open: Store | undefined;
const dbFile = () => join(dir, 'demo.sqlite');
const backupsDir = () => join(dir, 'backups');
const backups = () => (existsSync(backupsDir()) ? readdirSync(backupsDir()).sort() : []);
const sha256 = (file: string) => createHash('sha256').update(readFileSync(file)).digest('hex');
const BACKUP_NAME = /^demo-fixture-v1-\d{8}T\d{6}Z-[0-9a-f]{8}\.sqlite$/;
// OD-14: opening a fixture-v1 database now continues v1→v2→v3 (OD-12), which writes a second,
// fixture-v2 backup. These M02 tests keep checking the fixture-v1 step and its backup.
const v1Backups = () => backups().filter((f) => f.startsWith('demo-fixture-v1-'));

function withRaw<T>(file: string, fn: (db: DatabaseSync) => T, readOnly = true): T {
  const db = new DatabaseSync(file, { readOnly });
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
  withRaw(file, (db) =>
    (db.prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name").all() as { name: string }[]).map((r) => r.name),
  );

function upgrade(hooks?: UpgradeHooks): Store {
  open = openStore(dir, { upgradeHooks: hooks });
  return open;
}
const throwing = (msg: string) => () => {
  throw new Error(msg);
};

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'gx-mig-'));
  createM01Database(dir, { personaId: 'p-wang', bio: '升级前编辑过的简介' });
});
afterEach(() => {
  open?.close();
  open = undefined;
  rmSync(dir, { recursive: true, force: true });
});

describe('successful upgrade (MIG-8)', () => {
  it('keeps edited bios, seeds the new tables, records a verified backup and audits once', () => {
    const before = fingerprintOf(dbFile());
    const s = upgrade();

    expect(s.meta('fixture_version')).toBe('fixture-v11'); // OD-14: chain end state; // M04 baseline (OD-M4-2/OD-M4-13) // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
    expect(s.getPersona('p-wang')?.bio).toBe('升级前编辑过的简介');
    const tables = s.dumpFixtureTables();
    for (const t of V2_TABLES) expect(checksum({ [t]: exceptV10Additions(tables)[t] }), t).toBe(checksum({ [t]: fixtureV2()[t] }));
    expect(foreignKeyViolations(s.db)).toEqual([]);

    const [name] = v1Backups();
    expect(v1Backups()).toHaveLength(1);
    expect(name).toMatch(BACKUP_NAME);
    const file = join(backupsDir(), name!);
    expect(fingerprintOf(file)).toBe(before);
    expect(metaOf(file, 'fixture_version')).toBe('fixture-v1');
    expect(s.meta('upgrade_backup_file')).toBe(`backups/${name}`);
    expect(s.meta('upgrade_backup_sha256')).toBe(sha256(file));

    const audit = s.auditEvents();
    expect(audit.map((e) => e.operation)).toEqual(['fixture_upgrade', 'fixture_upgrade', 'fixture_upgrade', 'fixture_upgrade', 'fixture_upgrade', 'fixture_upgrade', 'fixture_upgrade', 'fixture_upgrade', 'fixture_upgrade', 'fixture_upgrade']); // OD-14: v1→v2, then v2→v3; // M04 baseline (OD-M4-2/OD-M4-13): then v3→v4; // M05 baseline (OD-M5-13): then v4→v5 // M06 baseline (OD-M6-12): + v5→v6 // M07 baseline (DV-5)
    expect(JSON.parse(audit[0]!.detail)).toEqual({
      from: 'fixture-v1',
      to: 'fixture-v2',
      backup_file: `backups/${name}`,
      backup_sha256: sha256(file),
    });
  });

  it('is a no-op on the next open: no new backup and no new audit event', () => {
    upgrade().close();
    open = undefined;
    const files = backups();
    const fp = fingerprintOf(dbFile());
    const s = upgrade();
    expect(backups()).toEqual(files);
    expect(s.auditEvents()).toHaveLength(10); // OD-14: the upgrade events, nothing new; // M04 baseline (OD-M4-2/OD-M4-13): three steps; // M05 baseline (OD-M5-13): four steps // M07 baseline (DV-5)
    s.close();
    open = undefined;
    expect(fingerprintOf(dbFile())).toBe(fp);
  });
});

describe('failure inside the upgrade transaction leaves fixture-v1 untouched (MIG-1, MIG-2)', () => {
  for (const hook of ['afterCreateTables', 'afterSeedNewTables'] as const) {
    it(`fault at ${hook}: live database identical, verified backup kept, next start upgrades`, () => {
      const before = fingerprintOf(dbFile());
      const tablesBefore = tablesOf(dbFile());

      expect(() => upgrade({ [hook]: throwing('injected fault') })).toThrow(/injected fault/);
      open = undefined;

      expect(fingerprintOf(dbFile())).toBe(before);
      expect(tablesOf(dbFile())).toEqual(tablesBefore);
      expect(metaOf(dbFile(), 'fixture_version')).toBe('fixture-v1');
      expect(backups()).toHaveLength(1);
      expect(fingerprintOf(join(backupsDir(), backups()[0]!))).toBe(before);

      const s = upgrade();
      expect(s.meta('fixture_version')).toBe('fixture-v11'); // OD-14: chain end state; // M04 baseline (OD-M4-2/OD-M4-13) // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
      expect(s.getPersona('p-wang')?.bio).toBe('升级前编辑过的简介');
      expect(v1Backups()).toHaveLength(2);
    });
  }
});

describe('backup failures stop the upgrade before the live database is touched (MIG-3, MIG-4, MIG-5)', () => {
  it('MIG-3: VACUUM INTO fails → no final backup, partial removed, live unchanged', () => {
    const before = fingerprintOf(dbFile());
    const writeBackup = (_db: DatabaseSync, target: string) => {
      writeFileSync(target, 'half-written');
      throw new Error('disk full (injected)');
    };
    expect(() => upgrade({ writeBackup })).toThrow(/upgrade aborted.*disk full/i);
    open = undefined;
    expect(backups()).toEqual([]);
    expect(fingerprintOf(dbFile())).toBe(before);
    expect(metaOf(dbFile(), 'fixture_version')).toBe('fixture-v1');
  });

  it('MIG-4a: backup content differs from the live database → abort, no final-named backup', () => {
    const before = fingerprintOf(dbFile());
    const writeBackup = (db: DatabaseSync, target: string) => {
      db.prepare('VACUUM INTO ?').run(target);
      withRaw(target, (b) => b.prepare("UPDATE personas SET bio = 'tampered' WHERE id = 'p-chen'").run(), false);
    };
    expect(() => upgrade({ writeBackup })).toThrow(/upgrade aborted.*fingerprint/i);
    open = undefined;
    expect(backups()).toEqual([]);
    expect(fingerprintOf(dbFile())).toBe(before);
  });

  it('MIG-4b: backup is not a readable SQLite database → abort, no final-named backup', () => {
    const before = fingerprintOf(dbFile());
    const writeBackup = (_db: DatabaseSync, target: string) => writeFileSync(target, Buffer.alloc(4096, 7));
    expect(() => upgrade({ writeBackup })).toThrow(/upgrade aborted/i);
    open = undefined;
    expect(backups()).toEqual([]);
    expect(fingerprintOf(dbFile())).toBe(before);
  });

  it('MIG-5: target name already exists → abort, existing file byte-identical', () => {
    const before = fingerprintOf(dbFile());
    const now = () => new Date('2026-11-18T10:00:00Z');
    const backupSuffix = () => 'abcdef01';
    mkdirSync(backupsDir(), { recursive: true });
    const existing = join(backupsDir(), 'demo-fixture-v1-20261118T100000Z-abcdef01.sqlite');
    writeFileSync(existing, 'someone else’s file');
    const existingSha = sha256(existing);

    expect(() => upgrade({ now, backupSuffix })).toThrow(/upgrade aborted.*exists/i);
    open = undefined;
    expect(sha256(existing)).toBe(existingSha);
    expect(backups()).toEqual(['demo-fixture-v1-20261118T100000Z-abcdef01.sqlite']);
    expect(fingerprintOf(dbFile())).toBe(before);
  });

  it('MIG-5b: a leftover .partial with the same name → abort, leftover untouched', () => {
    const now = () => new Date('2026-11-18T10:00:00Z');
    const backupSuffix = () => 'abcdef01';
    mkdirSync(backupsDir(), { recursive: true });
    const partial = join(backupsDir(), 'demo-fixture-v1-20261118T100000Z-abcdef01.sqlite.partial');
    writeFileSync(partial, 'leftover');
    expect(() => upgrade({ now, backupSuffix })).toThrow(/upgrade aborted.*exists/i);
    open = undefined;
    expect(readFileSync(partial, 'utf8')).toBe('leftover');
  });
});

describe('finalization never overwrites and cleanup only removes this attempt\'s file (MIG-5c..e)', () => {
  const now = () => new Date('2026-11-18T10:00:00Z');
  const backupSuffix = () => 'abcdef01';
  const FINAL = 'demo-fixture-v1-20261118T100000Z-abcdef01.sqlite';

  it('MIG-5c: a destination created after the existence check is not overwritten; upgrade aborts', () => {
    const before = fingerprintOf(dbFile());
    mkdirSync(backupsDir(), { recursive: true });
    const other = join(backupsDir(), 'demo-fixture-v1-20261101T080000Z-00000000.sqlite');
    writeFileSync(other, 'another backup');
    const otherSha = sha256(other);

    // Simulates another writer creating the destination just before finalization.
    const beforeFinalize = (finalPath: string) => writeFileSync(finalPath, 'created concurrently');
    expect(() => upgrade({ now, backupSuffix, beforeFinalize })).toThrow(/upgrade aborted.*exists/i);
    open = undefined;

    expect(readFileSync(join(backupsDir(), FINAL), 'utf8')).toBe('created concurrently');
    expect(sha256(other)).toBe(otherSha);
    expect(backups()).toEqual([FINAL, 'demo-fixture-v1-20261101T080000Z-00000000.sqlite'].sort());
    expect(fingerprintOf(dbFile())).toBe(before);
    expect(metaOf(dbFile(), 'fixture_version')).toBe('fixture-v1');
  });

  it('MIG-5d: a failed attempt removes only its own .partial and leaves other backups untouched', () => {
    mkdirSync(backupsDir(), { recursive: true });
    const other = join(backupsDir(), 'demo-fixture-v1-20261101T080000Z-00000000.sqlite');
    writeFileSync(other, 'another backup');
    const otherSha = sha256(other);
    const writeBackup = (_db: DatabaseSync, target: string) => {
      writeFileSync(target, 'half-written');
      throw new Error('disk full (injected)');
    };
    expect(() => upgrade({ now, backupSuffix, writeBackup })).toThrow(/upgrade aborted/i);
    open = undefined;
    expect(backups()).toEqual(['demo-fixture-v1-20261101T080000Z-00000000.sqlite']);
    expect(sha256(other)).toBe(otherSha);
  });

  it('MIG-5e: if the .partial was replaced by a different file, cleanup leaves that file alone', () => {
    const writeBackup = (_db: DatabaseSync, target: string) => {
      renameSync(target, `${target}.moved-aside`); // our file still exists elsewhere…
      writeFileSync(target, 'not ours'); // …so a genuinely different file now sits at the path
      throw new Error('injected');
    };
    expect(() => upgrade({ now, backupSuffix, writeBackup })).toThrow(/upgrade aborted/i);
    open = undefined;
    expect(readFileSync(join(backupsDir(), `${FINAL}.partial`), 'utf8')).toBe('not ours');
  });
});

describe('older backups are never reused (MIG-6)', () => {
  it('creates a new distinct backup and records it, leaving the old file untouched', () => {
    mkdirSync(backupsDir(), { recursive: true });
    const old = join(backupsDir(), 'demo-fixture-v1-20261101T080000Z-00000000.sqlite');
    writeFileSync(old, 'an older snapshot');
    const oldSha = sha256(old);

    const s = upgrade();
    const fresh = v1Backups().filter((f) => f !== 'demo-fixture-v1-20261101T080000Z-00000000.sqlite');
    expect(fresh).toHaveLength(1);
    expect(sha256(old)).toBe(oldSha);
    expect(s.meta('upgrade_backup_file')).toBe(`backups/${fresh[0]}`);
    expect(s.meta('upgrade_backup_sha256')).toBe(sha256(join(backupsDir(), fresh[0]!)));
  });
});

describe('a write between snapshot and upgrade lock is detected (MIG-7)', () => {
  const variants: [string, (db: DatabaseSync) => void][] = [
    ['reset_epoch change', (db) => db.prepare("UPDATE meta SET value = '5' WHERE key = 'reset_epoch'").run()],
    ['bio edit', (db) => db.prepare("UPDATE personas SET bio = '锁前写入' WHERE id = 'p-chen'").run()],
  ];
  for (const [label, write] of variants) {
    it(`${label}: upgrade aborts; no upgrade changes; the external write remains; backup kept`, () => {
      const before = fingerprintOf(dbFile());
      expect(() => upgrade({ beforeLock: write })).toThrow(/upgrade aborted.*changed/i);
      open = undefined;

      // No upgrade changes were applied…
      expect(metaOf(dbFile(), 'fixture_version')).toBe('fixture-v1');
      expect(tablesOf(dbFile()).filter((t) => (V2_TABLES as string[]).includes(t))).toEqual([]);
      expect(withRaw(dbFile(), (db) => db.prepare("SELECT count(*) AS n FROM audit_events WHERE operation = 'fixture_upgrade'").get())).toEqual({ n: 0 });
      // …but the injected external write was not part of the upgrade, so it remains.
      expect(fingerprintOf(dbFile())).not.toBe(before);
      // The kept backup still matches the state before the external write.
      expect(backups()).toHaveLength(1);
      expect(fingerprintOf(join(backupsDir(), backups()[0]!))).toBe(before);
    });
  }
});

describe('refusals and edge cases (MIG-9, MIG-10, MIG-11)', () => {
  it('MIG-9: unknown fixture version → refuse to start, no backup, unchanged', () => {
    withRaw(dbFile(), (db) => db.prepare("UPDATE meta SET value = 'fixture-v99' WHERE key = 'fixture_version'").run(), false);
    const before = fingerprintOf(dbFile());
    expect(() => upgrade()).toThrow(/fixture version/i);
    open = undefined;
    expect(existsSync(backupsDir())).toBe(false);
    expect(fingerprintOf(dbFile())).toBe(before);
  });

  it('MIG-10: leftover M02 tables in a database marked fixture-v1 are replaced with fixture rows', () => {
    upgrade().close();
    open = undefined;
    stripToFixtureV5(dbFile()); // M06 baseline (OD-M6-12): a genuine fixture-v5 database, as M05 seeded it
    withRaw(
      dbFile(),
      (db) => {
        db.prepare("UPDATE manager_authorizations SET status = 'revoked'").run();
        db.prepare("UPDATE mock_verifications SET result = 'failed' WHERE persona_id = 'p-chen'").run();
        db.prepare("UPDATE meta SET value = 'fixture-v1' WHERE key = 'fixture_version'").run();
      },
      false,
    );
    const s = upgrade();
    expect(s.meta('fixture_version')).toBe('fixture-v11'); // OD-14: chain end state; // M04 baseline (OD-M4-2/OD-M4-13) // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
    const tables = s.dumpFixtureTables();
    for (const t of V2_TABLES) expect(checksum({ [t]: exceptV10Additions(tables)[t] }), t).toBe(checksum({ [t]: fixtureV2()[t] }));
    expect(foreignKeyViolations(s.db)).toEqual([]);
  });

  it('MIG-11: foreign keys are consistent after fresh seed, after upgrade and after reset', () => {
    const fresh = mkdtempSync(join(tmpdir(), 'gx-mig11-'));
    try {
      const f = openStore(fresh);
      expect(foreignKeyViolations(f.db)).toEqual([]);
      f.close();
    } finally {
      rmSync(fresh, { recursive: true, force: true });
    }
    const s = upgrade();
    expect(foreignKeyViolations(s.db)).toEqual([]);
    resetToFixture(s, { actor: 'operator' });
    expect(foreignKeyViolations(s.db)).toEqual([]);
    expect(canonical(s.dumpFixtureTables())).toEqual(canonical(fixtureV10Core())); // OD-14: current baseline; // M04 baseline (OD-M4-2/OD-M4-13) // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12)
  });
});
