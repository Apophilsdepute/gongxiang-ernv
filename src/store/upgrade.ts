// fixture-v1 → fixture-v2 upgrade (M02 plan §8.2–§8.3) and fixture-v2 → fixture-v3 upgrade
// (M03_PLAN.md §10.2), fixture-v3 → fixture-v4 (M04_PLAN.md §7) and fixture-v4 → fixture-v5
// (M05_PLAN.md §3.1, §9.1; OD-M5-13). All use the same
// verified-backup step; only the target differs.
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
  FIXTURE_ORDER_REFS,
  FIXTURE_V1_VERSION,
  FIXTURE_V2_VERSION,
  FIXTURE_V3_VERSION,
  FIXTURE_V4_VERSION,
  FIXTURE_VERSION,
  fixtureV2,
  fixtureV3,
  type OrderRefRow,
  V2_TABLES,
  V3_TABLES,
  V4_TABLES,
  V5_TABLES,
  v4AddedOrderRows,
  v4CompanionProfiles,
} from '../domain/fixture.ts';
import {
  appendAudit,
  deleteFixtureRows,
  foreignKeyViolations,
  insertFixture,
  V2_SCHEMA,
  V3_SCHEMA,
  V4_SCHEMA,
  V5_OBJECTS,
  V5_SCHEMA,
} from './schema.ts';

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
    // rows reference the M02 tables; clear them first (the v2→v3 and v3→v4 steps re-seed them).
    // M04: leftover M04 rows reference orders/personas, so they are cleared too (children first).
    deleteFixtureRows(db, existingTables(db, [...V4_TABLES, ...V3_TABLES]));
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
    // M04: leftover M04 rows (in a database relabelled fixture-v2) reference orders; clear first.
    deleteFixtureRows(db, [...existingTables(db, V4_TABLES), ...V3_TABLES]);
    insertFixture(db, Object.fromEntries(V3_TABLES.map((t) => [t, fixture[t]])));
    hooks.afterSeedNewTables?.(db);

    if (foreignKeyViolations(db).length > 0) abort('foreign key check failed', from);
    for (const t of V3_TABLES) {
      const rows = db.prepare(`SELECT * FROM ${t}`).all();
      if (checksum({ [t]: rows }) !== checksum({ [t]: fixture[t] })) abort(`seeded ${t} does not match ${FIXTURE_V3_VERSION}`, from);
    }

    // Pinned to fixture-v3 (M04): this step's target never moves with the current baseline.
    db.prepare("UPDATE meta SET value = ? WHERE key = 'fixture_version'").run(FIXTURE_V3_VERSION);
    const setMeta = db.prepare('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)');
    setMeta.run(V3_BACKUP_META.file, backup.backupFile);
    setMeta.run(V3_BACKUP_META.sha256, backup.backupSha256);
    appendAudit(db, {
      actor: 'system',
      operation: 'fixture_upgrade',
      detail: JSON.stringify({ from, to: FIXTURE_V3_VERSION, backup_file: backup.backupFile, backup_sha256: backup.backupSha256 }),
    });
    db.exec('COMMIT');
    return backup;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

/** meta keys recording the fixture-v3 backup taken before the v4 upgrade (earlier keys are kept). */
export const V4_BACKUP_META = { file: 'upgrade_v4_backup_file', sha256: 'upgrade_v4_backup_sha256' } as const;

/** `l-` + 16 random hex characters; never a fixture constant. */
export function newListingRef(): string {
  return `l-${randomBytes(8).toString('hex')}`;
}

/**
 * Upgrades an open fixture-v3 database to fixture-v4 in place (M04_PLAN.md §7, OD-M4-2).
 * PRESERVES every existing row, including runtime-created and edited M03 orders, screenings,
 * cases and audit events. It only:
 *  - creates the two M04 tables (order_refs, companion_profiles);
 *  - inserts exactly the three vetted published orders and their pass screenings (OD-M4-13);
 *    an id that already exists aborts the upgrade (nothing is overwritten);
 *  - gives every order one opaque ref: the fixed constant for seeded ids, a random one otherwise;
 *  - seeds the two read-only companion profiles.
 * Throws, with nothing changed, on any failure; the verified fixture-v3 backup is kept.
 */
export function upgradeFixtureV3ToV4(db: DatabaseSync, dataDir: string, hooks: UpgradeHooks = {}): UpgradeResult {
  const from = FIXTURE_V3_VERSION;
  const fingerprint = databaseFingerprint(db);
  const backup = writeVerifiedBackup(db, dataDir, fingerprint, hooks, from);
  hooks.beforeLock?.(db);

  db.exec('BEGIN IMMEDIATE');
  try {
    const version = (db.prepare("SELECT value FROM meta WHERE key = 'fixture_version'").get() as { value: string } | undefined)?.value;
    if (version !== from) abort('fixture version changed after the backup', from);
    if (databaseFingerprint(db) !== fingerprint) abort('database changed after the backup', from);

    // Snapshot of every pre-existing table (rows only) to prove preservation below.
    const v4 = new Set<string>(V4_TABLES);
    const existing = allTables(db).filter((t) => !v4.has(t) && t !== 'meta' && t !== 'sqlite_sequence');
    const before = Object.fromEntries(existing.map((t) => [t, db.prepare(`SELECT * FROM "${t}"`).all()]));

    db.exec(V4_SCHEMA);
    hooks.afterCreateTables?.(db);

    // A database still labelled fixture-v3 may carry leftover (empty or stale) M04 tables.
    deleteFixtureRows(db, V4_TABLES);
    const added = v4AddedOrderRows();
    for (const o of added.orders) {
      if (db.prepare('SELECT 1 FROM orders WHERE id = ?').get(o.id)) abort(`order ${o.id} already exists`, from);
    }
    insertFixture(db, added);
    const orderIds = (db.prepare('SELECT id FROM orders ORDER BY id').all() as { id: string }[]).map((r) => r.id);
    const refs: OrderRefRow[] = orderIds.map((id) => ({ order_id: id, ref: FIXTURE_ORDER_REFS[id] ?? newListingRef() }));
    insertFixture(db, { order_refs: refs, companion_profiles: v4CompanionProfiles() });
    hooks.afterSeedNewTables?.(db);

    if (foreignKeyViolations(db).length > 0) abort('foreign key check failed', from);
    // Preservation: every pre-existing row is unchanged; only the listed rows were added.
    const addedOrderIds = new Set(added.orders.map((o) => o.id));
    const addedScreeningIds = new Set(added.order_screenings.map((r) => r.id));
    for (const t of existing) {
      let rows = db.prepare(`SELECT * FROM "${t}"`).all() as Record<string, unknown>[];
      if (t === 'orders') rows = rows.filter((r) => !addedOrderIds.has(r.id as string));
      if (t === 'order_screenings') rows = rows.filter((r) => !addedScreeningIds.has(r.id as string));
      if (checksum({ [t]: rows }) !== checksum({ [t]: before[t]! })) abort(`existing ${t} rows changed`, from);
    }
    const count = (sql: string) => (db.prepare(sql).get() as { n: number }).n;
    if (count('SELECT count(*) AS n FROM orders') !== count('SELECT count(*) AS n FROM order_refs')) abort('order refs incomplete', from);
    if (checksum({ c: db.prepare('SELECT * FROM companion_profiles').all() }) !== checksum({ c: v4CompanionProfiles() })) {
      abort(`seeded companion_profiles do not match ${FIXTURE_V4_VERSION}`, from);
    }

    db.prepare("UPDATE meta SET value = ? WHERE key = 'fixture_version'").run(FIXTURE_V4_VERSION);
    const setMeta = db.prepare('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)');
    setMeta.run(V4_BACKUP_META.file, backup.backupFile);
    setMeta.run(V4_BACKUP_META.sha256, backup.backupSha256);
    appendAudit(db, {
      actor: 'system',
      operation: 'fixture_upgrade',
      detail: JSON.stringify({ from, to: FIXTURE_V4_VERSION, backup_file: backup.backupFile, backup_sha256: backup.backupSha256 }),
    });
    db.exec('COMMIT');
    return backup;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

/** meta keys recording the fixture-v4 backup taken before the v5 upgrade (earlier keys are kept). */
export const V5_BACKUP_META = { file: 'upgrade_v5_backup_file', sha256: 'upgrade_v5_backup_sha256' } as const;

/**
 * Upgrades an open fixture-v4 database to fixture-v5 in place (M05_PLAN.md §3.1, §9.1;
 * OD-M5-13). PRESERVES every existing row. It only creates the three EMPTY negotiation
 * tables, the (empty) maintenance_lock table and their indexes/triggers; no row is added or
 * changed. Leftover M05 tables in a database labelled below fixture-v5 are tolerated only
 * when they hold no rows (a database relabelled after a restore); any leftover negotiation
 * row or lock row aborts the upgrade (fail closed; nothing is deleted).
 * Throws, with nothing changed, on any failure; the verified fixture-v4 backup is kept.
 */
export function upgradeFixtureV4ToV5(db: DatabaseSync, dataDir: string, hooks: UpgradeHooks = {}): UpgradeResult {
  const from = FIXTURE_V4_VERSION;
  const fingerprint = databaseFingerprint(db);
  const backup = writeVerifiedBackup(db, dataDir, fingerprint, hooks, from);
  hooks.beforeLock?.(db);

  db.exec('BEGIN IMMEDIATE');
  try {
    const version = (db.prepare("SELECT value FROM meta WHERE key = 'fixture_version'").get() as { value: string } | undefined)?.value;
    if (version !== from) abort('fixture version changed after the backup', from);
    if (databaseFingerprint(db) !== fingerprint) abort('database changed after the backup', from);

    const present = new Set(allTables(db));
    for (const t of [...V5_TABLES, 'maintenance_lock']) {
      if (present.has(t) && (db.prepare(`SELECT count(*) AS n FROM "${t}"`).get() as { n: number }).n > 0) {
        abort(`unexpected rows in leftover table ${t}`, from);
      }
    }
    // Leftover M05 objects must match V5_SCHEMA exactly (CREATE IF NOT EXISTS would otherwise keep
    // a tampered definition with the same name). Compare against a scratch in-memory schema.
    const ref = new DatabaseSync(':memory:');
    try {
      ref.exec("CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)");
      const deps = db
        .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name IN ('personas', 'recipient_profiles', 'orders', 'companion_profiles')")
        .all() as { sql: string }[];
      for (const d of deps) ref.exec(d.sql);
      ref.exec(V5_SCHEMA);
      const expected = new Map((ref.prepare('SELECT name, sql FROM sqlite_master WHERE sql IS NOT NULL').all() as { name: string; sql: string }[]).map((o) => [o.name, o.sql]));
      const live = db.prepare('SELECT name, sql FROM sqlite_master WHERE sql IS NOT NULL').all() as { name: string; sql: string }[];
      for (const o of live) {
        const want = expected.get(o.name);
        const isM05 = (V5_TABLES as readonly string[]).includes(o.name) || o.name === 'maintenance_lock' || V5_OBJECTS.includes(o.name as (typeof V5_OBJECTS)[number]);
        if (isM05 && want !== o.sql) abort(`leftover M05 object ${o.name} differs from the fixture-v5 schema`, from);
      }
    } finally {
      ref.close();
    }
    const v5 = new Set<string>([...V5_TABLES, 'maintenance_lock']);
    const existing = allTables(db).filter((t) => !v5.has(t) && t !== 'meta' && t !== 'sqlite_sequence');
    const before = Object.fromEntries(existing.map((t) => [t, db.prepare(`SELECT * FROM "${t}"`).all()]));

    db.exec(V5_SCHEMA);
    hooks.afterCreateTables?.(db);
    hooks.afterSeedNewTables?.(db);

    if (foreignKeyViolations(db).length > 0) abort('foreign key check failed', from);
    for (const t of existing) {
      const rows = db.prepare(`SELECT * FROM "${t}"`).all();
      if (checksum({ [t]: rows }) !== checksum({ [t]: before[t]! })) abort(`existing ${t} rows changed`, from);
    }
    for (const t of [...V5_TABLES, 'maintenance_lock']) {
      if ((db.prepare(`SELECT count(*) AS n FROM "${t}"`).get() as { n: number }).n !== 0) abort(`new table ${t} is not empty`, from);
    }

    db.prepare("UPDATE meta SET value = ? WHERE key = 'fixture_version'").run(FIXTURE_VERSION);
    const setMeta = db.prepare('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)');
    setMeta.run(V5_BACKUP_META.file, backup.backupFile);
    setMeta.run(V5_BACKUP_META.sha256, backup.backupSha256);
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

function allTables(db: DatabaseSync): string[] {
  return (db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[]).map((r) => r.name);
}
