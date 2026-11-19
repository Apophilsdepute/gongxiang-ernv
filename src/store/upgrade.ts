// fixture-v1 → fixture-v2 upgrade (M02 plan §8.2–§8.3) and fixture-v2 → fixture-v3 upgrade
// (M03_PLAN.md §10.2). Both use the same verified-backup step; only the target differs.
// 1. A NEW, uniquely named backup is written with VACUUM INTO (which SQLite forbids
//    inside a transaction), verified against the live database, then finalized.
// 2. One BEGIN IMMEDIATE transaction re-checks that nothing changed since the snapshot,
//    creates and seeds only the M02 tables (personas untouched, so edited bios stay),
//    verifies foreign keys and checksums, records the backup and audits once.
// Any failure leaves the live database exactly as it was. Nothing is ever reset,
// overwritten or deleted, except this attempt's own unfinished ".partial" file.
import { createHash, randomBytes } from 'node:crypto';
import { closeSync, existsSync, fstatSync, linkSync, mkdirSync, openSync, readFileSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { checksum } from '../domain/checksum.ts';
import {
  FIXTURE_V1_VERSION,
  FIXTURE_V2_VERSION,
  FIXTURE_VERSION,
  fixtureV2,
  fixtureV3,
  V2_TABLES,
  V3_TABLES,
} from '../domain/fixture.ts';
import { appendAudit, deleteFixtureRows, foreignKeyViolations, insertFixture, V2_SCHEMA, V3_SCHEMA } from './schema.ts';

/** Test-only fault/tamper injection points. Never set in production. */
export type UpgradeHooks = {
  now?: () => Date;
  backupSuffix?: () => string;
  writeBackup?: (db: DatabaseSync, target: string) => void;
  beforeFinalize?: (finalPath: string) => void;
  beforeLock?: (db: DatabaseSync) => void;
  afterCreateTables?: (db: DatabaseSync) => void;
  afterSeedNewTables?: (db: DatabaseSync) => void;
};

export type UpgradeResult = { backupFile: string; backupSha256: string };

export const BACKUP_DIR_NAME = 'backups';

/**
 * SHA-256 over every schema object (type, name, table, SQL; not page numbers, which
 * VACUUM changes) and every row of every table, in canonical order. Covers meta
 * (environment, fixture_version, reset_epoch), personas, audit_events and leftovers.
 */
export function databaseFingerprint(db: DatabaseSync): string {
  const schema = db
    .prepare('SELECT type, name, tbl_name, sql FROM sqlite_master')
    .all() as { type: string; name: string }[];
  const tables: Record<string, Record<string, unknown>[]> = { '~schema': schema };
  for (const { name } of schema.filter((o) => o.type === 'table')) {
    tables[name] = db.prepare(`SELECT * FROM "${name.replaceAll('"', '""')}"`).all() as Record<string, unknown>[];
  }
  return checksum(tables);
}

function stamp(d: Date): string {
  return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

const sha256File = (file: string) => createHash('sha256').update(readFileSync(file)).digest('hex');

function abort(reason: string, from: string = FIXTURE_V1_VERSION): never {
  throw new Error(`Fixture upgrade aborted: ${reason}. The database is unchanged (still ${from}).`);
}

function verifyBackup(file: string, expectedFingerprint: string, from: string): void {
  let b: DatabaseSync;
  try {
    b = new DatabaseSync(file, { readOnly: true });
  } catch (e) {
    abort(`backup cannot be opened (${(e as Error).message})`, from);
  }
  try {
    let integrity: unknown;
    let env: unknown;
    let version: unknown;
    let fingerprint: string;
    try {
      integrity = (b.prepare('PRAGMA integrity_check').get() as { integrity_check: string }).integrity_check;
      const meta = (k: string) => (b.prepare('SELECT value FROM meta WHERE key = ?').get(k) as { value: string } | undefined)?.value;
      env = meta('environment');
      version = meta('fixture_version');
      fingerprint = databaseFingerprint(b);
    } catch (e) {
      abort(`backup is not a readable demo database (${(e as Error).message})`, from);
    }
    if (integrity !== 'ok') abort('backup integrity check failed', from);
    if (env !== 'isolated-demo' || version !== from) abort(`backup is not an isolated-demo ${from} database`, from);
    if (fingerprint !== expectedFingerprint) abort('backup fingerprint does not match the live database', from);
  } finally {
    b.close();
  }
}

/** Step 1 (§8.2): write, verify and finalize a new backup. Returns its path relative to dataDir. */
function writeVerifiedBackup(
  db: DatabaseSync,
  dataDir: string,
  fingerprint: string,
  hooks: UpgradeHooks,
  from: string = FIXTURE_V1_VERSION,
): UpgradeResult {
  const dir = join(dataDir, BACKUP_DIR_NAME);
  mkdirSync(dir, { recursive: true });
  const suffix = hooks.backupSuffix?.() ?? randomBytes(4).toString('hex');
  const name = `demo-${from}-${stamp(hooks.now?.() ?? new Date())}-${suffix}.sqlite`;
  const final = join(dir, name);
  const partial = `${final}.partial`;
  const exists = () => abort(`backup target already exists: ${BACKUP_DIR_NAME}/${name}`, from);
  if (existsSync(final)) exists();

  // Create the .partial exclusively ('wx' fails if anything is there), so this attempt
  // owns it. VACUUM INTO accepts an existing empty file. Remember the file's identity
  // so cleanup can never remove a file that this attempt did not create.
  let owned: { dev: bigint; ino: bigint };
  try {
    const fd = openSync(partial, 'wx');
    try {
      const st = fstatSync(fd, { bigint: true });
      owned = { dev: st.dev, ino: st.ino };
    } finally {
      closeSync(fd);
    }
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'EEXIST') exists();
    abort(`backup file could not be created (${(e as Error).message})`, from);
  }
  const removeOwnPartial = () => {
    try {
      const st = statSync(partial, { bigint: true });
      if (st.dev === owned.dev && st.ino === owned.ino) rmSync(partial);
    } catch {
      // Already gone or unreadable: nothing of ours to remove.
    }
  };

  try {
    try {
      (hooks.writeBackup ?? ((d, target) => d.prepare('VACUUM INTO ?').run(target)))(db, partial);
    } catch (e) {
      abort(`backup could not be written (${(e as Error).message})`, from);
    }
    verifyBackup(partial, fingerprint, from);
    hooks.beforeFinalize?.(final);
    // A hard link is created atomically and fails with EEXIST if the destination exists,
    // so an existing backup can never be overwritten (unlike rename). If the file system
    // cannot create the link, fail closed: no upgrade happens.
    try {
      linkSync(partial, final);
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'EEXIST') exists();
      abort(`backup could not be finalized without risk of overwriting (${(e as Error).message})`, from);
    }
  } finally {
    removeOwnPartial();
  }
  return { backupFile: `${BACKUP_DIR_NAME}/${name}`, backupSha256: sha256File(final) };
}

/** Upgrades an open fixture-v1 database in place. Throws, with nothing changed, on any failure. */
export function upgradeFixtureV1ToV2(db: DatabaseSync, dataDir: string, hooks: UpgradeHooks = {}): UpgradeResult {
  const fingerprint = databaseFingerprint(db);
  const backup = writeVerifiedBackup(db, dataDir, fingerprint, hooks);
  hooks.beforeLock?.(db);

  db.exec('BEGIN IMMEDIATE');
  try {
    const version = (db.prepare("SELECT value FROM meta WHERE key = 'fixture_version'").get() as { value: string } | undefined)?.value;
    if (version !== FIXTURE_V1_VERSION) abort('fixture version changed after the backup');
    if (databaseFingerprint(db) !== fingerprint) abort('database changed after the backup');

    db.exec(V2_SCHEMA);
    hooks.afterCreateTables?.(db);

    const fixture = fixtureV2();
    // A database still labelled fixture-v1 can carry leftover later-version tables whose
    // rows reference the M02 tables; clear them first (the v2→v3 step re-seeds them).
    deleteFixtureRows(db, existingTables(db, V3_TABLES));
    deleteFixtureRows(db, V2_TABLES);
    insertFixture(db, Object.fromEntries(V2_TABLES.map((t) => [t, fixture[t]])));
    hooks.afterSeedNewTables?.(db);

    if (foreignKeyViolations(db).length > 0) abort('foreign key check failed');
    for (const t of V2_TABLES) {
      const rows = db.prepare(`SELECT * FROM ${t}`).all();
      if (checksum({ [t]: rows }) !== checksum({ [t]: fixture[t] })) abort(`seeded ${t} does not match ${FIXTURE_V2_VERSION}`);
    }

    db.prepare("UPDATE meta SET value = ? WHERE key = 'fixture_version'").run(FIXTURE_V2_VERSION);
    const setMeta = db.prepare('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)');
    setMeta.run('upgrade_backup_file', backup.backupFile);
    setMeta.run('upgrade_backup_sha256', backup.backupSha256);
    appendAudit(db, {
      actor: 'system',
      operation: 'fixture_upgrade',
      detail: JSON.stringify({
        from: FIXTURE_V1_VERSION,
        to: FIXTURE_V2_VERSION,
        backup_file: backup.backupFile,
        backup_sha256: backup.backupSha256,
      }),
    });
    db.exec('COMMIT');
    return backup;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

/** The subset of `tables` that exist in the database. */
function existingTables<T extends string>(db: DatabaseSync, tables: readonly T[]): T[] {
  const names = new Set(
    (db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[]).map((r) => r.name),
  );
  return tables.filter((t) => names.has(t));
}

/** meta keys recording the fixture-v2 backup taken before the v3 upgrade (v1 keys are kept). */
export const V3_BACKUP_META = { file: 'upgrade_v3_backup_file', sha256: 'upgrade_v3_backup_sha256' } as const;

/**
 * Upgrades an open fixture-v2 database to fixture-v3 in place (M03_PLAN.md §10.2).
 * Every existing M02 row (bios, verification edits, restrictions, manager changes) is kept;
 * only the four M03 tables are created and seeded. Throws, with nothing changed, on any
 * failure; the verified backup is kept.
 */
export function upgradeFixtureV2ToV3(db: DatabaseSync, dataDir: string, hooks: UpgradeHooks = {}): UpgradeResult {
  const from = FIXTURE_V2_VERSION;
  const fingerprint = databaseFingerprint(db);
  const backup = writeVerifiedBackup(db, dataDir, fingerprint, hooks, from);
  hooks.beforeLock?.(db);

  db.exec('BEGIN IMMEDIATE');
  try {
    const version = (db.prepare("SELECT value FROM meta WHERE key = 'fixture_version'").get() as { value: string } | undefined)?.value;
    if (version !== from) abort('fixture version changed after the backup', from);
    if (databaseFingerprint(db) !== fingerprint) abort('database changed after the backup', from);

    db.exec(V3_SCHEMA);
    hooks.afterCreateTables?.(db);

    const fixture = fixtureV3();
    deleteFixtureRows(db, V3_TABLES);
    insertFixture(db, Object.fromEntries(V3_TABLES.map((t) => [t, fixture[t]])));
    hooks.afterSeedNewTables?.(db);

    if (foreignKeyViolations(db).length > 0) abort('foreign key check failed', from);
    for (const t of V3_TABLES) {
      const rows = db.prepare(`SELECT * FROM ${t}`).all();
      if (checksum({ [t]: rows }) !== checksum({ [t]: fixture[t] })) abort(`seeded ${t} does not match ${FIXTURE_VERSION}`, from);
    }

    db.prepare("UPDATE meta SET value = ? WHERE key = 'fixture_version'").run(FIXTURE_VERSION);
    const setMeta = db.prepare('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)');
    setMeta.run(V3_BACKUP_META.file, backup.backupFile);
    setMeta.run(V3_BACKUP_META.sha256, backup.backupSha256);
    appendAudit(db, {
      actor: 'system',
      operation: 'fixture_upgrade',
      detail: JSON.stringify({ from, to: FIXTURE_VERSION, backup_file: backup.backupFile, backup_sha256: backup.backupSha256 }),
    });
    db.exec('COMMIT');
    return backup;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}
