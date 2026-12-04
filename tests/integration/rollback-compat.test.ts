// M02 T3: rollback compatibility (plan §9; RB-1..RB-5). Scratch databases only.
// RB-6 (real M01 code at 8bfcaf1 against scratch copies) is a one-time rehearsal,
// recorded in docs/engineering/M02_BATCH1_REPORT.md.
import { createHash } from 'node:crypto';
import { constants, copyFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { fixtureV1, fixtureV6, fixtureV10Core } from '../../src/domain/fixture.ts';
import { openStore } from '../../src/store/db.ts';
import { resetToFixture } from '../../src/store/reset.ts';
import { BASE_SCHEMA } from '../../src/store/schema.ts';
import { databaseFingerprint, upgradeFixtureV1ToV2 } from '../../src/store/upgrade.ts';
import { canonical } from '../support/canonical.ts';
import { createM01Database, m01Open, m01Reset } from '../support/m01-frozen.ts';

let dir: string;
const dbFile = () => join(dir, 'demo.sqlite');
const sha256 = (file: string) => createHash('sha256').update(readFileSync(file)).digest('hex');

function raw<T>(file: string, fn: (db: DatabaseSync) => T): T {
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    return fn(db);
  } finally {
    db.close();
  }
}
const fingerprintOf = (file: string) => raw(file, databaseFingerprint);
const personasOf = (file: string) => raw(file, (db) => db.prepare('SELECT id, bio FROM personas ORDER BY id').all());
const metaOf = (file: string, key: string) =>
  raw(file, (db) => (db.prepare('SELECT value FROM meta WHERE key = ?').get(key) as { value: string } | undefined)?.value);

/**
 * Creates a fixture-v2 database by upgrading a genuine M01 database (bio edited before upgrade).
 * OD-14: openStore now continues to fixture-v3 (OD-12), so this helper runs only the M02
 * v1→v2 step directly (the same code openStore runs first), keeping these RB tests on a
 * genuine fixture-v2 database exactly as in M02.
 */
function makeUpgradedV2(): { backupFile: string; backupSha: string } {
  createM01Database(dir, { personaId: 'p-wang', bio: '升级前编辑过的简介' });
  const db = new DatabaseSync(dbFile(), { enableForeignKeyConstraints: true });
  try {
    db.exec(BASE_SCHEMA);
    upgradeFixtureV1ToV2(db, dir);
    const meta = (k: string) => (db.prepare('SELECT value FROM meta WHERE key = ?').get(k) as { value: string }).value;
    expect(meta('fixture_version')).toBe('fixture-v2');
    return { backupFile: join(dir, meta('upgrade_backup_file')), backupSha: meta('upgrade_backup_sha256') };
  } finally {
    db.close();
  }
}

/**
 * Rehearsal of runbook procedure C (plan §9.2) on scratch copies. In real use step 4
 * overwrites the live file and needs the owner's explicit approval every time.
 */
function procedureC(backupFile: string, expectedSha: string): { preRollbackCopy: string } {
  // 2. Non-destructive copy of the current live file; never overwrite an existing copy.
  const preRollbackCopy = join(dir, 'backups', 'demo-fixture-v2-pre-rollback-20261118T120000Z-0badc0de.sqlite');
  copyFileSync(dbFile(), preRollbackCopy, constants.COPYFILE_EXCL);
  // 3. Re-verify the chosen backup.
  raw(backupFile, (db) => {
    expect(db.prepare('PRAGMA integrity_check').get()).toEqual({ integrity_check: 'ok' });
    expect((db.prepare("SELECT value FROM meta WHERE key='environment'").get() as { value: string }).value).toBe('isolated-demo');
    expect((db.prepare("SELECT value FROM meta WHERE key='fixture_version'").get() as { value: string }).value).toBe('fixture-v1');
  });
  expect(sha256(backupFile)).toBe(expectedSha);
  // 4. (Owner-approved in real use) restore the backup over the live file.
  copyFileSync(backupFile, dbFile());
  return { preRollbackCopy };
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'gx-rb-'));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('M01 code on a fixture-v2 database', () => {
  it('RB-2: M01 open changes nothing; M01 bio edits still work', () => {
    makeUpgradedV2();
    const before = fingerprintOf(dbFile());
    const db = m01Open(dir);
    db.close();
    expect(fingerprintOf(dbFile())).toBe(before);

    const again = m01Open(dir);
    again.prepare("UPDATE personas SET bio = 'M01 edit' WHERE id = 'p-chen'").run();
    again.close();
    expect(personasOf(dbFile())).toContainEqual({ id: 'p-chen', bio: 'M01 edit' });
  });

  it('RB-1: M01 reset is refused by the foreign keys and changes nothing (unsupported, §9.1)', () => {
    makeUpgradedV2();
    const before = fingerprintOf(dbFile());
    const db = m01Open(dir);
    try {
      expect(() => m01Reset(db)).toThrow(/FOREIGN KEY constraint failed/);
      expect(db.isTransaction).toBe(false);
    } finally {
      db.close();
    }
    expect(fingerprintOf(dbFile())).toBe(before);
    expect(metaOf(dbFile(), 'fixture_version')).toBe('fixture-v2');
  });

  it('RB-3: current code (M03) reopens the database after the failed M01 reset and works normally', () => {
    makeUpgradedV2();
    const db = m01Open(dir);
    expect(() => m01Reset(db)).toThrow();
    db.close();

    const s = openStore(dir);
    try {
      expect(s.meta('fixture_version')).toBe('fixture-v10'); // OD-14: reopening now upgrades v2→v3; // M04 baseline (OD-M4-2/OD-M4-13): →v4 // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
      expect(s.getAccountState('p-chen')?.checks.orientation).toBe('passed');
      resetToFixture(s, { actor: 'operator' });
      expect(canonical(s.dumpFixtureTables())).toEqual(canonical(fixtureV10Core())); // M04 baseline (OD-M4-2/OD-M4-13) // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12)
    } finally {
      s.close();
    }
  });
});

describe('procedure C: restore the pre-upgrade fixture-v1 backup (scratch rehearsal)', () => {
  it('RB-4a: restores the edited fixture-v1 backup exactly, keeping a copy of the v2 file', () => {
    const { backupFile, backupSha } = makeUpgradedV2();
    const v2Fingerprint = fingerprintOf(dbFile());
    const backupPersonas = personasOf(backupFile);

    const { preRollbackCopy } = procedureC(backupFile, backupSha);

    expect(fingerprintOf(preRollbackCopy)).toBe(v2Fingerprint);
    expect(sha256(dbFile())).toBe(backupSha);
    expect(metaOf(dbFile(), 'fixture_version')).toBe('fixture-v1');
    expect(personasOf(dbFile())).toEqual(backupPersonas);
    expect(personasOf(dbFile())).toContainEqual({ id: 'p-wang', bio: '升级前编辑过的简介' });
    expect(() => procedureC(backupFile, backupSha)).toThrow(/EEXIST/);
  });

  it('RB-4b: M01 reset on the restored database then returns to the ORIGINAL fixture-v1 baseline', () => {
    const { backupFile, backupSha } = makeUpgradedV2();
    procedureC(backupFile, backupSha);
    const epochBefore = Number(metaOf(dbFile(), 'reset_epoch'));
    const resetsBefore = raw(dbFile(), (db) => db.prepare("SELECT count(*) AS n FROM audit_events WHERE operation='demo_reset'").get()) as { n: number };

    const db = m01Open(dir);
    m01Reset(db);
    db.close();

    const baseline = fixtureV1().personas.map((p) => ({ id: p.id, bio: p.bio })).sort((a, b) => a.id.localeCompare(b.id));
    expect(personasOf(dbFile())).toEqual(baseline);
    expect(personasOf(dbFile())).not.toContainEqual({ id: 'p-wang', bio: '升级前编辑过的简介' });
    expect(Number(metaOf(dbFile(), 'reset_epoch'))).toBe(epochBefore + 1);
    const resetsAfter = raw(dbFile(), (d) => d.prepare("SELECT count(*) AS n FROM audit_events WHERE operation='demo_reset'").get()) as { n: number };
    expect(resetsAfter.n).toBe(resetsBefore.n + 1);
  });
});
