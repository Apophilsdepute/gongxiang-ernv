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
  FIXTURE_V5_VERSION,
  FIXTURE_V6_VERSION,
  FIXTURE_V7_VERSION,
  FIXTURE_V8_VERSION,
  FIXTURE_V9_VERSION,
  FIXTURE_V10_VERSION,
  fixtureV2,
  fixtureV3,
  type OrderRefRow,
  V2_TABLES,
  V3_TABLES,
  V4_TABLES,
  V5_TABLES,
  V6_TABLES,
  V7_TABLES,
  V8_TABLES,
  V9_TABLES,
  V10_EXTENDED_TABLES,
  V10_TABLES,
  V11_TABLES,
  FIXTURE_V11_VERSION,
  v10Seeds,
  v8MessagingSeeds,
  v9CommunitySeeds,
  v4AddedOrderRows,
  v7DemoClock,
  v6MeetingPlaces,
  v4CompanionProfiles,
} from '../domain/fixture.ts';
import {
  appendAudit,
  applyV7Schema,
  applyV8Schema,
  applyV9Schema,
  applyV10Schema,
  applyV11Schema,
  m11CoherenceProblems,
  m11PolicyMarkProblems,
  V11_SCHEMA,
  BINDING_COLUMNS,
  coherenceProblems,
  deleteFixtureRows,
  m08CoherenceProblems,
  m09CoherenceProblems,
  m10CoherenceProblems,
  foreignKeyViolations,
  insertFixture,
  V2_SCHEMA,
  V3_SCHEMA,
  V4_SCHEMA,
  V5_SCHEMA,
  V6_SCHEMA,
  V7_SCHEMA,
  V7_REPLACED_TRIGGERS,
  V8_SCHEMA,
  V9_SCHEMA,
  V10_SCHEMA,
} from './schema.ts';
import { backfillBinding, LEGACY_BASIS } from '../domain/visits.ts';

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

    const present = new Set(allTables(db).map((t) => t.toLowerCase()));
    for (const t of [...V5_TABLES, 'maintenance_lock']) {
      if (present.has(t) && (db.prepare(`SELECT count(*) AS n FROM "${t}"`).get() as { n: number }).n > 0) {
        abort(`unexpected rows in leftover table ${t}`, from);
      }
    }
    const v5 = new Set<string>([...V5_TABLES, 'maintenance_lock']);
    const existing = allTables(db).filter((t) => !v5.has(t) && t !== 'meta' && t !== 'sqlite_sequence');
    const before = Object.fromEntries(existing.map((t) => [t, db.prepare(`SELECT * FROM "${t}"`).all()]));

    db.exec(V5_SCHEMA);
    hooks.afterCreateTables?.(db);
    hooks.afterSeedNewTables?.(db);
    // CREATE ... IF NOT EXISTS keeps any same-name (case-insensitive) leftover definition, so the
    // full M05 schema is verified HERE, before COMMIT: a tampered, extra or case-variant object
    // aborts the upgrade with nothing changed.
    const problems = v5SchemaProblems(db);
    if (problems.length > 0) abort(`fixture-v5 schema mismatch (${problems.join('; ')})`, from);

    if (foreignKeyViolations(db).length > 0) abort('foreign key check failed', from);
    for (const t of existing) {
      const rows = db.prepare(`SELECT * FROM "${t}"`).all();
      if (checksum({ [t]: rows }) !== checksum({ [t]: before[t]! })) abort(`existing ${t} rows changed`, from);
    }
    for (const t of [...V5_TABLES, 'maintenance_lock']) {
      if ((db.prepare(`SELECT count(*) AS n FROM "${t}"`).get() as { n: number }).n !== 0) abort(`new table ${t} is not empty`, from);
    }

    // Pinned to fixture-v5 (M06): this step's target never moves with the current baseline.
    db.prepare("UPDATE meta SET value = ? WHERE key = 'fixture_version'").run(FIXTURE_V5_VERSION);
    const setMeta = db.prepare('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)');
    setMeta.run(V5_BACKUP_META.file, backup.backupFile);
    setMeta.run(V5_BACKUP_META.sha256, backup.backupSha256);
    appendAudit(db, {
      actor: 'system',
      operation: 'fixture_upgrade',
      detail: JSON.stringify({ from, to: FIXTURE_V5_VERSION, backup_file: backup.backupFile, backup_sha256: backup.backupSha256 }),
    });
    db.exec('COMMIT');
    return backup;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

/**
 * M05 §9.1 / CR-006 review: the M05 objects must be EXACTLY those of V5_SCHEMA. Compares
 * (lower(name), sql) of every table, index and trigger on an M05 table (and every trigger whose
 * SQL mentions an M05 table) against a reference schema built in memory. Returns the problems
 * (empty = OK). Used on every open of a fixture-v5 database and inside the v4→v5 upgrade.
 */
export function v5SchemaProblems(db: DatabaseSync): string[] {
  const m05 = new Set<string>([...V5_TABLES, 'maintenance_lock']);
  const ref = new DatabaseSync(':memory:');
  try {
    ref.exec('CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)');
    const deps = db
      .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name IN ('personas', 'recipient_profiles', 'orders', 'companion_profiles')")
      .all() as { sql: string }[];
    for (const d of deps) ref.exec(d.sql);
    ref.exec(V5_SCHEMA);
    type Obj = { type: string; name: string; tbl_name: string; sql: string | null };
    const relevant = (o: Obj) =>
      m05.has(o.tbl_name.toLowerCase()) || (o.type === 'trigger' && /proposal|maintenance_lock/i.test(o.sql ?? ''));
    const expected = new Map(
      (ref.prepare('SELECT type, name, tbl_name, sql FROM sqlite_master').all() as Obj[]).filter(relevant).map((o) => [o.name.toLowerCase(), o]),
    );
    const live = (db.prepare('SELECT type, name, tbl_name, sql FROM sqlite_master').all() as Obj[]).filter(relevant);
    const problems: string[] = [];
    const seen = new Set<string>();
    for (const o of live) {
      const key = o.name.toLowerCase();
      const want = expected.get(key);
      if (!want) problems.push(`unexpected ${o.type} ${o.name}`);
      else if (want.name !== o.name || want.type !== o.type || want.sql !== o.sql) problems.push(`${o.type} ${o.name} differs`);
      seen.add(key);
    }
    for (const k of expected.keys()) if (!seen.has(k)) problems.push(`missing ${k}`);
    return problems;
  } finally {
    ref.close();
  }
}

/** meta keys recording the fixture-v5 backup taken before the v6 upgrade (earlier keys are kept). */
export const V6_BACKUP_META = { file: 'upgrade_v6_backup_file', sha256: 'upgrade_v6_backup_sha256' } as const;

/**
 * Upgrades an open fixture-v5 database to fixture-v6 in place (M06_PLAN.md §8; OD-M6-12).
 * PRESERVES every existing row. The live M05 schema must first pass the UNCHANGED
 * v5SchemaProblems check (a tampered v5 database is refused before any backup or DDL). It then
 * creates the four M06 tables with their indexes and triggers, seeds only the vetted venue
 * catalogue, and verifies the combined M05+M06 schema exactly with v6SchemaProblems. Any
 * leftover M06 row aborts. Throws, with nothing changed, on any failure; the verified fixture-v5
 * backup is kept.
 */
export function upgradeFixtureV5ToV6(db: DatabaseSync, dataDir: string, hooks: UpgradeHooks = {}): UpgradeResult {
  const from = FIXTURE_V5_VERSION;
  const before5 = v5SchemaProblems(db);
  if (before5.length > 0) abort(`fixture-v5 schema mismatch (${before5.join('; ')})`, from);
  const fingerprint = databaseFingerprint(db);
  const backup = writeVerifiedBackup(db, dataDir, fingerprint, hooks, from);
  hooks.beforeLock?.(db);

  db.exec('BEGIN IMMEDIATE');
  try {
    const version = (db.prepare("SELECT value FROM meta WHERE key = 'fixture_version'").get() as { value: string } | undefined)?.value;
    if (version !== from) abort('fixture version changed after the backup', from);
    if (databaseFingerprint(db) !== fingerprint) abort('database changed after the backup', from);

    const present = new Set(allTables(db).map((t) => t.toLowerCase()));
    for (const t of V6_TABLES) {
      if (present.has(t) && (db.prepare(`SELECT count(*) AS n FROM "${t}"`).get() as { n: number }).n > 0) {
        abort(`unexpected rows in leftover table ${t}`, from);
      }
    }
    const v6 = new Set<string>(V6_TABLES);
    const existing = allTables(db).filter((t) => !v6.has(t) && t !== 'meta' && t !== 'sqlite_sequence');
    const before = Object.fromEntries(existing.map((t) => [t, db.prepare(`SELECT * FROM "${t}"`).all()]));

    try {
      db.exec(V6_SCHEMA);
    } catch (err) {
      // A same-name leftover object with a different shape makes the DDL itself fail.
      abort(`fixture-v6 schema mismatch (leftover object: ${(err as Error).message})`, from);
    }
    hooks.afterCreateTables?.(db);
    const places = v6MeetingPlaces();
    insertFixture(db, { meeting_places: places });
    hooks.afterSeedNewTables?.(db);
    // CREATE ... IF NOT EXISTS keeps any same-name leftover definition, so the full M05+M06
    // schema is verified HERE, before COMMIT: a tampered, extra or case-variant object aborts.
    const problems = v6SchemaProblems(db);
    if (problems.length > 0) abort(`fixture-v6 schema mismatch (${problems.join('; ')})`, from);

    if (foreignKeyViolations(db).length > 0) abort('foreign key check failed', from);
    for (const t of existing) {
      const rows = db.prepare(`SELECT * FROM "${t}"`).all();
      if (checksum({ [t]: rows }) !== checksum({ [t]: before[t]! })) abort(`existing ${t} rows changed`, from);
    }
    for (const t of ['bookings', 'visit_consents', 'mock_ledger_entries']) {
      if ((db.prepare(`SELECT count(*) AS n FROM "${t}"`).get() as { n: number }).n !== 0) abort(`new table ${t} is not empty`, from);
    }
    const seeded = db.prepare('SELECT * FROM meeting_places ORDER BY id').all().map((r) => ({ ...(r as object) }));
    if (checksum({ meeting_places: seeded }) !== checksum({ meeting_places: [...places].sort((a, b) => a.id.localeCompare(b.id)) })) {
      abort('seeded meeting places differ from the fixture', from);
    }

    db.prepare("UPDATE meta SET value = ? WHERE key = 'fixture_version'").run(FIXTURE_V6_VERSION);
    const setMeta = db.prepare('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)');
    setMeta.run(V6_BACKUP_META.file, backup.backupFile);
    setMeta.run(V6_BACKUP_META.sha256, backup.backupSha256);
    appendAudit(db, {
      actor: 'system',
      operation: 'fixture_upgrade',
      detail: JSON.stringify({ from, to: FIXTURE_V6_VERSION, backup_file: backup.backupFile, backup_sha256: backup.backupSha256 }),
    });
    db.exec('COMMIT');
    return backup;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

/**
 * M06 §8 (Issue 6): the M05 AND M06 objects must be EXACTLY those of V5_SCHEMA + V6_SCHEMA.
 * Same closed-world algorithm as the unchanged v5SchemaProblems, with a strictly larger
 * reference and relevance set: every table, index and trigger on an M05/M06 table, plus every
 * trigger whose SQL mentions an M05/M06 table (this covers bk_freeze_order on `orders`). The V5
 * objects are therefore still compared byte-for-byte against the unchanged V5_SCHEMA text.
 * Used on every open of a fixture-v6 database and inside the v5→v6 upgrade.
 */
export function v6SchemaProblems(db: DatabaseSync): string[] {
  const owned = new Set<string>([...V5_TABLES, 'maintenance_lock', ...V6_TABLES]);
  const ref = new DatabaseSync(':memory:');
  try {
    ref.exec('CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)');
    const deps = db
      .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name IN ('personas', 'recipient_profiles', 'orders', 'companion_profiles')")
      .all() as { sql: string }[];
    for (const d of deps) ref.exec(d.sql);
    ref.exec(V5_SCHEMA);
    ref.exec(V6_SCHEMA);
    type Obj = { type: string; name: string; tbl_name: string; sql: string | null };
    const relevant = (o: Obj) =>
      owned.has(o.tbl_name.toLowerCase()) ||
      (o.type === 'trigger' && /proposal|maintenance_lock|booking|visit_consent|mock_ledger|meeting_place/i.test(o.sql ?? ''));
    const expected = new Map(
      (ref.prepare('SELECT type, name, tbl_name, sql FROM sqlite_master').all() as Obj[]).filter(relevant).map((o) => [o.name.toLowerCase(), o]),
    );
    const live = (db.prepare('SELECT type, name, tbl_name, sql FROM sqlite_master').all() as Obj[]).filter(relevant);
    const problems: string[] = [];
    const seen = new Set<string>();
    for (const o of live) {
      const key = o.name.toLowerCase();
      const want = expected.get(key);
      if (!want) problems.push(`unexpected ${o.type} ${o.name}`);
      else if (want.name !== o.name || want.type !== o.type || want.sql !== o.sql) problems.push(`${o.type} ${o.name} differs`);
      seen.add(key);
    }
    for (const k of expected.keys()) if (!seen.has(k)) problems.push(`missing ${k}`);
    return problems;
  } finally {
    ref.close();
  }
}

/** meta keys recording the fixture-v6 backup taken before the v7 upgrade (earlier keys are kept). */
export const V7_BACKUP_META = { file: 'upgrade_v7_backup_file', sha256: 'upgrade_v7_backup_sha256' } as const;

/**
 * Earlier-milestone tables whose TRIGGERS the v7 check also watches, because the M07 guards read them
 * (REL, ACTIVE, the recipient channel, the order freeze): an unexpected trigger there could silently
 * neutralise a revocation or a restriction (M07 adversarial review F2). Expected: only bk_freeze_order.
 */
const V7_WATCHED_TRIGGER_TABLES = new Set(['account_status', 'manager_authorizations', 'recipient_profiles', 'personas', 'orders', 'mock_verifications']);
/** Every table, index and trigger the closed-world v7 check owns or watches (M05 + M06 + M07). */
const V7_RELEVANT_SQL =
  /proposal|maintenance_lock|booking|visit|mock_ledger|meeting_place|settlement|payout|arrival_consent|incident|dispute|notification|late_record|demo_clock/i;

/**
 * M07 (§D.7): the M05, M06 and M07 objects must be EXACTLY those of V5_SCHEMA + V6_SCHEMA with the four
 * V7_REPLACED_TRIGGERS replaced by V7_SCHEMA. Same closed-world algorithm as v6SchemaProblems with a
 * strictly larger reference and relevance set. Used on every open of a fixture-v7 database and
 * inside the v6→v7 upgrade (before COMMIT).
 */
type SchemaObj = { type: string; name: string; tbl_name: string; sql: string | null };
/**
 * The expected v7 objects depend only on the (fixed) dependency-table DDL, so the in-memory reference
 * is built once per distinct DDL and cached: every open runs this check, and rebuilding the reference
 * each time made opens measurably slower (M07 B1 Windows CI timing).
 */
const v7ExpectedCache = new Map<string, Map<string, SchemaObj>>();
/**
 * M08 (AUTH-M08-B1): objects defined ON one of the six M08 tables are owned and checked closed-world by
 * v8SchemaProblems; the v7 check skips exactly those (their guards mention `bookings`, which would
 * otherwise read as unexpected v7 objects). Every other object keeps its unchanged v7 treatment.
 */
const M08_OWNED = new Set<string>(V8_TABLES);
/**
 * M09 (AUTH-M09-B1): objects defined ON one of the fifteen M09 tables are owned and checked closed-world by
 * v9SchemaProblems; the v7 and v8 checks skip exactly those (their guards mention maintenance_lock, bookings
 * and notifications, which would otherwise read as unexpected earlier objects). Every other object keeps its
 * unchanged v7 and v8 treatment.
 */
const M09_OWNED = new Set<string>(V9_TABLES);
/**
 * M10 (AUTH-M10-B1): objects defined ON one of the thirteen M10 tables are owned and checked closed-world by
 * v10SchemaProblems; the v7, v8 and v9 checks skip exactly those (their guards name bookings, messages and
 * community tables, which would otherwise read as unexpected earlier objects). Every other object keeps its
 * unchanged earlier treatment.
 */
const M10_OWNED = new Set<string>(V10_TABLES);
/** RW-B1 F2: rewards objects (rw_/rwg_) are owned by v11SchemaProblems; the earlier checks skip exactly those. */
const M11_OWNED = new Set<string>(V11_TABLES);
const v7Relevant = (owned: Set<string>) => (o: SchemaObj) =>
  !M08_OWNED.has(o.tbl_name.toLowerCase()) &&
  !M09_OWNED.has(o.tbl_name.toLowerCase()) &&
  !M10_OWNED.has(o.tbl_name.toLowerCase()) &&
  !M11_OWNED.has(o.tbl_name.toLowerCase()) &&
  (owned.has(o.tbl_name.toLowerCase()) ||
    (o.type === 'trigger' && (V7_RELEVANT_SQL.test(o.sql ?? '') || V7_WATCHED_TRIGGER_TABLES.has(o.tbl_name.toLowerCase()))));

export function v7SchemaProblems(db: DatabaseSync): string[] {
  const owned = new Set<string>([...V5_TABLES, 'maintenance_lock', ...V6_TABLES, ...V7_TABLES]);
  const relevant = v7Relevant(owned);
  const deps = db
    .prepare(
      "SELECT sql FROM sqlite_master WHERE type = 'table' AND name IN ('personas', 'recipient_profiles', 'orders', 'companion_profiles', 'manager_authorizations', 'account_status', 'mock_verifications') ORDER BY name",
    )
    .all() as { sql: string }[];
  const key = deps.map((d) => d.sql).join('\u0000');
  let expected = v7ExpectedCache.get(key);
  if (!expected) {
    const ref = new DatabaseSync(':memory:');
    try {
      ref.exec('CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)');
      for (const d of deps) ref.exec(d.sql);
      ref.exec(V5_SCHEMA);
      ref.exec(V6_SCHEMA);
      for (const tr of V7_REPLACED_TRIGGERS) ref.exec(`DROP TRIGGER ${tr}`);
      ref.exec(V7_SCHEMA);
      expected = new Map(
        (ref.prepare('SELECT type, name, tbl_name, sql FROM sqlite_master').all() as SchemaObj[])
          .filter(relevant)
          .map((o) => [o.name.toLowerCase(), { ...o }]),
      );
    } finally {
      ref.close();
    }
    v7ExpectedCache.set(key, expected);
  }
  const live = (db.prepare('SELECT type, name, tbl_name, sql FROM sqlite_master').all() as SchemaObj[]).filter(relevant);
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const o of live) {
    const k = o.name.toLowerCase();
    const want = expected.get(k);
    if (!want) problems.push(`unexpected ${o.type} ${o.name}`);
    else if (want.name !== o.name || want.type !== o.type || want.sql !== o.sql) problems.push(`${o.type} ${o.name} differs`);
    seen.add(k);
  }
  for (const k of expected.keys()) if (!seen.has(k)) problems.push(`missing ${k}`);
  return problems;
}

/**
 * Upgrades an open fixture-v6 database to fixture-v7 in place (M07_PLAN.md §D.7; OD-M7-19).
 * PRESERVES every existing row. The live schema must first pass the UNCHANGED v6SchemaProblems
 * check. It then replaces the four M06 triggers (DV-1), creates the M07 tables with their triggers,
 * back-fills one `m06_legacy` settlement marker per existing release and one deterministic
 * `booking_authority` binding per existing booking, seeds the demo-clock row, and verifies the exact
 * v7 schema and the M07 coherence rules. Any leftover M07 row aborts. Throws, with nothing changed,
 * on any failure; the verified fixture-v6 backup is kept.
 */
export function upgradeFixtureV6ToV7(db: DatabaseSync, dataDir: string, hooks: UpgradeHooks = {}): UpgradeResult {
  const from = FIXTURE_V6_VERSION;
  const before6 = v6SchemaProblems(db);
  if (before6.length > 0) abort(`fixture-v6 schema mismatch (${before6.join('; ')})`, from);
  const fingerprint = databaseFingerprint(db);
  const backup = writeVerifiedBackup(db, dataDir, fingerprint, hooks, from);
  hooks.beforeLock?.(db);

  db.exec('BEGIN IMMEDIATE');
  try {
    const version = (db.prepare("SELECT value FROM meta WHERE key = 'fixture_version'").get() as { value: string } | undefined)?.value;
    if (version !== from) abort('fixture version changed after the backup', from);
    if (databaseFingerprint(db) !== fingerprint) abort('database changed after the backup', from);

    const present = new Set(allTables(db).map((t) => t.toLowerCase()));
    for (const t of V7_TABLES) {
      if (present.has(t) && (db.prepare(`SELECT count(*) AS n FROM "${t}"`).get() as { n: number }).n > 0) {
        abort(`unexpected rows in leftover table ${t}`, from);
      }
    }
    const v7 = new Set<string>(V7_TABLES);
    const existing = allTables(db).filter((t) => !v7.has(t) && t !== 'meta' && t !== 'sqlite_sequence');
    const before = Object.fromEntries(existing.map((t) => [t, db.prepare(`SELECT * FROM "${t}"`).all()]));

    try {
      applyV7Schema(db);
    } catch (err) {
      abort(`fixture-v7 schema mismatch (leftover object: ${(err as Error).message})`, from);
    }
    hooks.afterCreateTables?.(db);
    // CREATE ... IF NOT EXISTS keeps a same-name leftover definition and CREATE TRIGGER does not
    // validate columns, so the exact v7 schema is verified BEFORE any back-fill statement is compiled.
    const early = v7SchemaProblems(db);
    if (early.length > 0) abort(`fixture-v7 schema mismatch (${early.join('; ')})`, from);

    // Back-fill (§C.5, §D.7): one legacy marker per release, one binding per booking.
    const at = (hooks.now?.() ?? new Date()).toISOString();
    const releases = db.prepare("SELECT booking_id, at FROM mock_ledger_entries WHERE kind = 'release' ORDER BY booking_id").all() as { booking_id: string; at: string }[];
    const insSettlement = db.prepare('INSERT INTO visit_settlements (booking_id, outcome, basis, decided_by, at) VALUES (?, ?, ?, ?, ?)');
    for (const r of releases) insSettlement.run(r.booking_id, 'release', LEGACY_BASIS, 'system', r.at);
    const bookings = db.prepare('SELECT id, recipient_id, requester_account_id, created_at FROM bookings ORDER BY id').all() as {
      id: string;
      recipient_id: string;
      requester_account_id: string;
      created_at: string;
    }[];
    const auths = db.prepare('SELECT id, recipient_id, manager_account_id, effective_at, revoked_at FROM manager_authorizations').all() as {
      id: string;
      recipient_id: string;
      manager_account_id: string;
      effective_at: string | null;
      revoked_at: string | null;
    }[];
    const selfOf = db.prepare('SELECT self_account_id FROM recipient_profiles WHERE id = ?');
    const insBinding = db.prepare(`INSERT INTO booking_authority (${BINDING_COLUMNS.join(', ')}) VALUES (?, ?, ?, ?, ?)`);
    const bindingCounts = { self: 0, manager: 0, unbound: 0 };
    for (const b of bookings) {
      const self = (selfOf.get(b.recipient_id) as { self_account_id: string | null } | undefined)?.self_account_id ?? null;
      const bind = backfillBinding(b, self, auths.map((a) => ({ ...a })));
      insBinding.run(b.id, bind.relation, bind.manager_auth_id, 'v7_backfill', at);
      bindingCounts[bind.relation] += 1;
    }
    insertFixture(db, { demo_clock: v7DemoClock() });
    hooks.afterSeedNewTables?.(db);

    const problems = v7SchemaProblems(db);
    if (problems.length > 0) abort(`fixture-v7 schema mismatch (${problems.join('; ')})`, from);
    if (foreignKeyViolations(db).length > 0) abort('foreign key check failed', from);
    for (const t of existing) {
      const rows = db.prepare(`SELECT * FROM "${t}"`).all();
      if (checksum({ [t]: rows }) !== checksum({ [t]: before[t]! })) abort(`existing ${t} rows changed`, from);
    }
    const count = (t: string) => (db.prepare(`SELECT count(*) AS n FROM "${t}"`).get() as { n: number }).n;
    for (const t of V7_TABLES) {
      const want = t === 'booking_authority' ? bookings.length : t === 'visit_settlements' ? releases.length : t === 'demo_clock' ? 1 : 0;
      if (count(t) !== want) abort(`new table ${t} has an unexpected row count`, from);
    }
    const incoherent = coherenceProblems(db);
    if (incoherent.length > 0) abort(`M07 coherence check failed (${incoherent.join('; ')})`, from);

    db.prepare("UPDATE meta SET value = ? WHERE key = 'fixture_version'").run(FIXTURE_V7_VERSION);
    const setMeta = db.prepare('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)');
    setMeta.run(V7_BACKUP_META.file, backup.backupFile);
    setMeta.run(V7_BACKUP_META.sha256, backup.backupSha256);
    appendAudit(db, {
      actor: 'system',
      operation: 'fixture_upgrade',
      at,
      detail: JSON.stringify({
        from,
        to: FIXTURE_V7_VERSION,
        backup_file: backup.backupFile,
        backup_sha256: backup.backupSha256,
        legacy_settlements: releases.length,
        bindings: bindingCounts,
      }),
    });
    db.exec('COMMIT');
    return backup;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

// ---- M08: fixture-v7 → fixture-v8 (M08_PLAN.md §E.3; AUTH-M08-B1 T2) --------------------------------

/** meta keys recording the fixture-v7 backup taken before the v8 upgrade (earlier keys are kept). */
export const V8_BACKUP_META = { file: 'upgrade_v8_backup_file', sha256: 'upgrade_v8_backup_sha256' } as const;

/**
 * Tables whose TRIGGERS the v8 check also watches because the M08 guards read them (beyond what the v7
 * check already watches): an unexpected trigger on role_grants could silently change who may close a
 * message report. Expected: none.
 */
const V8_WATCHED_TRIGGER_TABLES = new Set(['role_grants']);
/** Every trigger that reaches into an M08 table by name. */
const V8_RELEVANT_SQL = /\b(member_handles|threads|messages|thread_reads|blocks|message_reports)\b/i;
const v8ExpectedCache = new Map<string, Map<string, SchemaObj>>();
/**
 * Views are part of the closed world too (B1 adversarial review finding 3): a view over an M08 table would
 * let a trigger elsewhere read or copy message content without naming the table. The reference schema has
 * no view, so any view whose SQL names an M08 table is reported as unexpected.
 */
const v8Relevant = (o: SchemaObj) =>
  !M09_OWNED.has(o.tbl_name.toLowerCase()) &&
  !M10_OWNED.has(o.tbl_name.toLowerCase()) &&
  !M11_OWNED.has(o.tbl_name.toLowerCase()) &&
  (M08_OWNED.has(o.tbl_name.toLowerCase()) ||
    (o.type === 'view' && V8_RELEVANT_SQL.test(o.sql ?? '')) ||
    (o.type === 'trigger' && (V8_RELEVANT_SQL.test(o.sql ?? '') || V8_WATCHED_TRIGGER_TABLES.has(o.tbl_name.toLowerCase()))));

/**
 * M08 (IC-M8-5): the M08 objects must be EXACTLY those of V8_SCHEMA, closed world: every table, index and
 * trigger on an M08 table, every trigger whose SQL names an M08 table, and any trigger on role_grants.
 * Runs together with the unchanged v7 check on every open of a fixture-v8 database, and inside the
 * v7→v8 upgrade before COMMIT.
 */
export function v8SchemaProblems(db: DatabaseSync): string[] {
  const deps = db
    .prepare(
      "SELECT sql FROM sqlite_master WHERE type = 'table' AND name IN ('personas', 'recipient_profiles', 'orders', 'companion_profiles', 'manager_authorizations', 'account_status', 'mock_verifications', 'role_grants') ORDER BY name",
    )
    .all() as { sql: string }[];
  const key = deps.map((d) => d.sql).join('\u0000');
  let expected = v8ExpectedCache.get(key);
  if (!expected) {
    const ref = new DatabaseSync(':memory:');
    try {
      ref.exec('CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)');
      for (const d of deps) ref.exec(d.sql);
      ref.exec(V5_SCHEMA);
      ref.exec(V6_SCHEMA);
      for (const tr of V7_REPLACED_TRIGGERS) ref.exec(`DROP TRIGGER ${tr}`);
      ref.exec(V7_SCHEMA);
      ref.exec(V8_SCHEMA);
      expected = new Map(
        (ref.prepare('SELECT type, name, tbl_name, sql FROM sqlite_master').all() as SchemaObj[]).filter(v8Relevant).map((o) => [o.name.toLowerCase(), { ...o }]),
      );
    } finally {
      ref.close();
    }
    v8ExpectedCache.set(key, expected);
  }
  const live = (db.prepare('SELECT type, name, tbl_name, sql FROM sqlite_master').all() as SchemaObj[]).filter(v8Relevant);
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const o of live) {
    const k = o.name.toLowerCase();
    const want = expected.get(k);
    if (!want) problems.push(`unexpected ${o.type} ${o.name}`);
    else if (want.name !== o.name || want.type !== o.type || want.sql !== o.sql) problems.push(`${o.type} ${o.name} differs`);
    seen.add(k);
  }
  for (const k of expected.keys()) if (!seen.has(k)) problems.push(`missing ${k}`);
  return problems;
}

/**
 * Upgrades an open fixture-v7 database to fixture-v8 in place (M08_PLAN.md §E.3). PRESERVES every existing
 * row. The live schema must first pass the UNCHANGED v7 check. It then writes a verified fixture-v7
 * backup, creates the six M08 tables, seeds the messaging fixture through the ordinary guards, and
 * verifies the exact v7 + v8 schema, foreign keys (including the deferred request-message key), the M07
 * and M08 coherence rules and that every earlier row is unchanged. Any leftover M08 row aborts. Throws,
 * with nothing changed, on any failure; the verified fixture-v7 backup is kept.
 */
export function upgradeFixtureV7ToV8(db: DatabaseSync, dataDir: string, hooks: UpgradeHooks = {}): UpgradeResult {
  const from = FIXTURE_V7_VERSION;
  const before7 = v7SchemaProblems(db);
  if (before7.length > 0) abort(`fixture-v7 schema mismatch (${before7.join('; ')})`, from);
  const fingerprint = databaseFingerprint(db);
  const backup = writeVerifiedBackup(db, dataDir, fingerprint, hooks, from);
  hooks.beforeLock?.(db);

  db.exec('BEGIN IMMEDIATE');
  try {
    const version = (db.prepare("SELECT value FROM meta WHERE key = 'fixture_version'").get() as { value: string } | undefined)?.value;
    if (version !== from) abort('fixture version changed after the backup', from);
    if (databaseFingerprint(db) !== fingerprint) abort('database changed after the backup', from);

    const present = new Set(allTables(db).map((t) => t.toLowerCase()));
    for (const t of V8_TABLES) {
      if (present.has(t) && (db.prepare(`SELECT count(*) AS n FROM "${t}"`).get() as { n: number }).n > 0) {
        abort(`unexpected rows in leftover table ${t}`, from);
      }
    }
    const existing = allTables(db).filter((t) => !M08_OWNED.has(t) && t !== 'meta' && t !== 'sqlite_sequence');
    const before = Object.fromEntries(existing.map((t) => [t, db.prepare(`SELECT * FROM "${t}"`).all()]));

    try {
      applyV8Schema(db);
    } catch (err) {
      abort(`fixture-v8 schema mismatch (leftover object: ${(err as Error).message})`, from);
    }
    hooks.afterCreateTables?.(db);
    // CREATE ... IF NOT EXISTS keeps a same-name leftover definition, so the exact schema is verified
    // BEFORE any seed statement runs against it.
    const early = [...v7SchemaProblems(db), ...v8SchemaProblems(db)];
    if (early.length > 0) abort(`fixture-v8 schema mismatch (${early.join('; ')})`, from);

    const seeds = v8MessagingSeeds();
    insertFixture(db, seeds);
    hooks.afterSeedNewTables?.(db);

    const problems = [...v7SchemaProblems(db), ...v8SchemaProblems(db)];
    if (problems.length > 0) abort(`fixture-v8 schema mismatch (${problems.join('; ')})`, from);
    if (foreignKeyViolations(db).length > 0) abort('foreign key check failed', from);
    for (const t of existing) {
      const rows = db.prepare(`SELECT * FROM "${t}"`).all();
      if (checksum({ [t]: rows }) !== checksum({ [t]: before[t]! })) abort(`existing ${t} rows changed`, from);
    }
    const count = (t: string) => (db.prepare(`SELECT count(*) AS n FROM "${t}"`).get() as { n: number }).n;
    for (const t of V8_TABLES) {
      if (count(t) !== seeds[t].length) abort(`new table ${t} has an unexpected row count`, from);
    }
    const incoherent = [...coherenceProblems(db), ...m08CoherenceProblems(db)];
    if (incoherent.length > 0) abort(`coherence check failed (${incoherent.join('; ')})`, from);

    db.prepare("UPDATE meta SET value = ? WHERE key = 'fixture_version'").run(FIXTURE_V8_VERSION);
    const setMeta = db.prepare('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)');
    setMeta.run(V8_BACKUP_META.file, backup.backupFile);
    setMeta.run(V8_BACKUP_META.sha256, backup.backupSha256);
    appendAudit(db, {
      actor: 'system',
      operation: 'fixture_upgrade',
      at: (hooks.now?.() ?? new Date()).toISOString(),
      detail: JSON.stringify({ from, to: FIXTURE_V8_VERSION, backup_file: backup.backupFile, backup_sha256: backup.backupSha256 }),
    });
    db.exec('COMMIT');
    return backup;
  } catch (e) {
    if (db.isTransaction) db.exec('ROLLBACK');
    throw e;
  }
}

// ---- M09: fixture-v8 → fixture-v9 (M09_PLAN.md §E.3; AUTH-M09-B1 T2) --------------------------------

/** meta keys recording the fixture-v8 backup taken before the v9 upgrade (earlier keys are kept). */
export const V9_BACKUP_META = { file: 'upgrade_v9_backup_file', sha256: 'upgrade_v9_backup_sha256' } as const;

/** Every view or trigger that reaches into an M09 table by name. */
const V9_RELEVANT_SQL = new RegExp(`\\b(${V9_TABLES.join('|')})\\b`, 'i');
const v9ExpectedCache = new Map<string, Map<string, SchemaObj>>();
/**
 * Closed world for M09: every table, index and trigger defined on an M09 table, plus any view or trigger
 * elsewhere whose SQL names an M09 table (the reference has none, so such an object is unexpected).
 * Triggers on the earlier tables the M09 guards read stay watched by the unchanged v7 and v8 checks.
 */
const v9Relevant = (o: SchemaObj) =>
  !M10_OWNED.has(o.tbl_name.toLowerCase()) &&
  !M11_OWNED.has(o.tbl_name.toLowerCase()) &&
  (M09_OWNED.has(o.tbl_name.toLowerCase()) || ((o.type === 'view' || o.type === 'trigger') && V9_RELEVANT_SQL.test(o.sql ?? '')));

/**
 * M09: the M09 objects must be EXACTLY those of V9_SCHEMA (closed world). Runs after the unchanged v7 and
 * v8 checks on every open of a fixture-v9 database, and inside the v8→v9 upgrade before COMMIT.
 */
export function v9SchemaProblems(db: DatabaseSync): string[] {
  const deps = db
    .prepare(
      "SELECT sql FROM sqlite_master WHERE type = 'table' AND name IN ('personas', 'recipient_profiles', 'orders', 'companion_profiles', 'manager_authorizations', 'account_status', 'mock_verifications', 'role_grants') ORDER BY name",
    )
    .all() as { sql: string }[];
  const key = deps.map((d) => d.sql).join('\u0000');
  let expected = v9ExpectedCache.get(key);
  if (!expected) {
    const ref = new DatabaseSync(':memory:');
    try {
      ref.exec('CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)');
      for (const d of deps) ref.exec(d.sql);
      ref.exec(V5_SCHEMA);
      ref.exec(V6_SCHEMA);
      for (const tr of V7_REPLACED_TRIGGERS) ref.exec(`DROP TRIGGER ${tr}`);
      ref.exec(V7_SCHEMA);
      ref.exec(V8_SCHEMA);
      ref.exec(V9_SCHEMA);
      expected = new Map(
        (ref.prepare('SELECT type, name, tbl_name, sql FROM sqlite_master').all() as SchemaObj[]).filter(v9Relevant).map((o) => [o.name.toLowerCase(), { ...o }]),
      );
    } finally {
      ref.close();
    }
    v9ExpectedCache.set(key, expected);
  }
  const live = (db.prepare('SELECT type, name, tbl_name, sql FROM sqlite_master').all() as SchemaObj[]).filter(v9Relevant);
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const o of live) {
    const k = o.name.toLowerCase();
    const want = expected.get(k);
    if (!want) problems.push(`unexpected ${o.type} ${o.name}`);
    else if (want.name !== o.name || want.type !== o.type || want.sql !== o.sql) problems.push(`${o.type} ${o.name} differs`);
    seen.add(k);
  }
  for (const k of expected.keys()) if (!seen.has(k)) problems.push(`missing ${k}`);
  return problems;
}

/**
 * Upgrades an open fixture-v8 database to fixture-v9 in place (M09_PLAN.md §E.3). PRESERVES every existing
 * row (M01–M08, including every message). The live schema must first pass the UNCHANGED v7 and v8 checks.
 * It then writes a verified fixture-v8 backup, creates the fifteen M09 tables, seeds the community fixture
 * through the ordinary guards, and verifies the exact v7 + v8 + v9 schema, foreign keys, the M07, M08 and
 * M09 coherence rules and that every earlier row is unchanged. Any leftover M09 row aborts. Throws, with
 * nothing changed, on any failure; the verified fixture-v8 backup is kept.
 */
export function upgradeFixtureV8ToV9(db: DatabaseSync, dataDir: string, hooks: UpgradeHooks = {}): UpgradeResult {
  const from = FIXTURE_V8_VERSION;
  const before8 = [...v7SchemaProblems(db), ...v8SchemaProblems(db)];
  if (before8.length > 0) abort(`fixture-v8 schema mismatch (${before8.join('; ')})`, from);
  const fingerprint = databaseFingerprint(db);
  const backup = writeVerifiedBackup(db, dataDir, fingerprint, hooks, from);
  hooks.beforeLock?.(db);

  db.exec('BEGIN IMMEDIATE');
  try {
    const version = (db.prepare("SELECT value FROM meta WHERE key = 'fixture_version'").get() as { value: string } | undefined)?.value;
    if (version !== from) abort('fixture version changed after the backup', from);
    if (databaseFingerprint(db) !== fingerprint) abort('database changed after the backup', from);

    const present = new Set(allTables(db).map((t) => t.toLowerCase()));
    for (const t of V9_TABLES) {
      if (present.has(t) && (db.prepare(`SELECT count(*) AS n FROM "${t}"`).get() as { n: number }).n > 0) {
        abort(`unexpected rows in leftover table ${t}`, from);
      }
    }
    const existing = allTables(db).filter((t) => !M09_OWNED.has(t.toLowerCase()) && t !== 'meta' && t !== 'sqlite_sequence');
    const before = Object.fromEntries(existing.map((t) => [t, db.prepare(`SELECT * FROM "${t}"`).all()]));

    try {
      applyV9Schema(db);
    } catch (err) {
      abort(`fixture-v9 schema mismatch (leftover object: ${(err as Error).message})`, from);
    }
    hooks.afterCreateTables?.(db);
    // CREATE ... IF NOT EXISTS keeps a same-name leftover definition, so the exact schema is verified
    // BEFORE any seed statement runs against it.
    const early = [...v7SchemaProblems(db), ...v8SchemaProblems(db), ...v9SchemaProblems(db)];
    if (early.length > 0) abort(`fixture-v9 schema mismatch (${early.join('; ')})`, from);

    const seeds = v9CommunitySeeds();
    insertFixture(db, seeds);
    hooks.afterSeedNewTables?.(db);

    const problems = [...v7SchemaProblems(db), ...v8SchemaProblems(db), ...v9SchemaProblems(db)];
    if (problems.length > 0) abort(`fixture-v9 schema mismatch (${problems.join('; ')})`, from);
    if (foreignKeyViolations(db).length > 0) abort('foreign key check failed', from);
    for (const t of existing) {
      const rows = db.prepare(`SELECT * FROM "${t}"`).all();
      if (checksum({ [t]: rows }) !== checksum({ [t]: before[t]! })) abort(`existing ${t} rows changed`, from);
    }
    const count = (t: string) => (db.prepare(`SELECT count(*) AS n FROM "${t}"`).get() as { n: number }).n;
    for (const t of V9_TABLES) {
      if (count(t) !== seeds[t].length) abort(`new table ${t} has an unexpected row count`, from);
    }
    const incoherent = [...coherenceProblems(db), ...m08CoherenceProblems(db), ...m09CoherenceProblems(db)];
    if (incoherent.length > 0) abort(`coherence check failed (${incoherent.join('; ')})`, from);

    db.prepare("UPDATE meta SET value = ? WHERE key = 'fixture_version'").run(FIXTURE_V9_VERSION);
    const setMeta = db.prepare('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)');
    setMeta.run(V9_BACKUP_META.file, backup.backupFile);
    setMeta.run(V9_BACKUP_META.sha256, backup.backupSha256);
    appendAudit(db, {
      actor: 'system',
      operation: 'fixture_upgrade',
      at: (hooks.now?.() ?? new Date()).toISOString(),
      detail: JSON.stringify({ from, to: FIXTURE_V9_VERSION, backup_file: backup.backupFile, backup_sha256: backup.backupSha256 }),
    });
    db.exec('COMMIT');
    return backup;
  } catch (e) {
    if (db.isTransaction) db.exec('ROLLBACK');
    throw e;
  }
}

function allTables(db: DatabaseSync): string[] {
  return (db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[]).map((r) => r.name);
}

// ---- M10: fixture-v9 → fixture-v10 (M10_PLAN.md §E.3, §Q; AUTH-M10-B1 T2) -------------------------------

/** meta keys recording the fixture-v9 backup taken before the v10 upgrade (earlier keys are kept). */
export const V10_BACKUP_META = { file: 'upgrade_v10_backup_file', sha256: 'upgrade_v10_backup_sha256' } as const;

/** Every view or trigger that reaches into an M10 table by name. */
const V10_RELEVANT_SQL = new RegExp(`\\b(${V10_TABLES.join('|')})\\b`, 'i');
const v10ExpectedCache = new Map<string, Map<string, SchemaObj>>();
/**
 * Closed world for M10: every table, index and trigger defined on an M10 table, plus any view or trigger
 * elsewhere whose SQL names an M10 table (the reference has none, so such an object is unexpected).
 */
const v10Relevant = (o: SchemaObj) =>
  !M11_OWNED.has(o.tbl_name.toLowerCase()) && (M10_OWNED.has(o.tbl_name.toLowerCase()) || ((o.type === 'view' || o.type === 'trigger') && V10_RELEVANT_SQL.test(o.sql ?? '')));

/**
 * M10: the M10 objects must be EXACTLY those of V10_SCHEMA (closed world). Runs after the unchanged v7, v8 and
 * v9 checks on every open of a fixture-v10 database, and inside the v9→v10 upgrade before COMMIT.
 */
export function v10SchemaProblems(db: DatabaseSync): string[] {
  const deps = db
    .prepare(
      "SELECT sql FROM sqlite_master WHERE type = 'table' AND name IN ('personas', 'recipient_profiles', 'orders', 'companion_profiles', 'manager_authorizations', 'account_status', 'mock_verifications', 'role_grants') ORDER BY name",
    )
    .all() as { sql: string }[];
  const key = deps.map((d) => d.sql).join('\u0000');
  let expected = v10ExpectedCache.get(key);
  if (!expected) {
    const ref = new DatabaseSync(':memory:');
    try {
      ref.exec('CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)');
      for (const d of deps) ref.exec(d.sql);
      ref.exec(V5_SCHEMA);
      ref.exec(V6_SCHEMA);
      for (const tr of V7_REPLACED_TRIGGERS) ref.exec(`DROP TRIGGER ${tr}`);
      ref.exec(V7_SCHEMA);
      ref.exec(V8_SCHEMA);
      ref.exec(V9_SCHEMA);
      ref.exec(V10_SCHEMA);
      expected = new Map(
        (ref.prepare('SELECT type, name, tbl_name, sql FROM sqlite_master').all() as SchemaObj[]).filter(v10Relevant).map((o) => [o.name.toLowerCase(), { ...o }]),
      );
    } finally {
      ref.close();
    }
    v10ExpectedCache.set(key, expected);
  }
  const live = (db.prepare('SELECT type, name, tbl_name, sql FROM sqlite_master').all() as SchemaObj[]).filter(v10Relevant);
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const o of live) {
    const k = o.name.toLowerCase();
    const want = expected.get(k);
    if (!want) problems.push(`unexpected ${o.type} ${o.name}`);
    else if (want.name !== o.name || want.type !== o.type || want.sql !== o.sql) problems.push(`${o.type} ${o.name} differs`);
    seen.add(k);
  }
  for (const k of expected.keys()) if (!seen.has(k)) problems.push(`missing ${k}`);
  return problems;
}

const EXTENDED = new Set<string>(V10_EXTENDED_TABLES);

/**
 * Upgrades an open fixture-v9 database to fixture-v10 in place (M10_PLAN.md §E.3). PRESERVES every existing
 * row (M01–M09). The live schema must first pass the UNCHANGED v7, v8 and v9 checks. It then writes a verified
 * fixture-v9 backup, creates the thirteen M10 tables, inserts exactly the second moderator's rows (OD-M10-21,
 * T0-Q3) and converts every inherited `account_status = 'restricted'` row into an `ops_simulated` ledger action
 * with origin `migration`, keeping its reason code and `since` (account_status itself is unchanged, §C.4). It
 * verifies the exact v7 + v8 + v9 + v10 schema, foreign keys, the M07–M10 coherence rules, that every earlier
 * row is unchanged and that the five extended tables differ by exactly the seeded rows. Any leftover M10 row or
 * pre-existing second-moderator row aborts. Throws, with nothing changed, on any failure; the verified
 * fixture-v9 backup is kept.
 */
export function upgradeFixtureV9ToV10(db: DatabaseSync, dataDir: string, hooks: UpgradeHooks = {}): UpgradeResult {
  const from = FIXTURE_V9_VERSION;
  const before9 = [...v7SchemaProblems(db), ...v8SchemaProblems(db), ...v9SchemaProblems(db)];
  if (before9.length > 0) abort(`fixture-v9 schema mismatch (${before9.join('; ')})`, from);
  const fingerprint = databaseFingerprint(db);
  const backup = writeVerifiedBackup(db, dataDir, fingerprint, hooks, from);
  hooks.beforeLock?.(db);

  db.exec('BEGIN IMMEDIATE');
  try {
    const version = (db.prepare("SELECT value FROM meta WHERE key = 'fixture_version'").get() as { value: string } | undefined)?.value;
    if (version !== from) abort('fixture version changed after the backup', from);
    if (databaseFingerprint(db) !== fingerprint) abort('database changed after the backup', from);

    const present = new Set(allTables(db).map((t) => t.toLowerCase()));
    for (const t of V10_TABLES) {
      if (present.has(t) && (db.prepare(`SELECT count(*) AS n FROM "${t}"`).get() as { n: number }).n > 0) {
        abort(`unexpected rows in leftover table ${t}`, from);
      }
    }
    const seeds = v10Seeds();
    for (const p of seeds.personas) {
      if (db.prepare('SELECT 1 FROM personas WHERE id = ?').get(p.id)) abort(`persona ${p.id} already exists`, from);
    }
    const existing = allTables(db).filter((t) => !M10_OWNED.has(t.toLowerCase()) && t !== 'meta' && t !== 'sqlite_sequence');
    const before = Object.fromEntries(existing.map((t) => [t, db.prepare(`SELECT * FROM "${t}"`).all()]));
    const inherited = db.prepare("SELECT persona_id, reason_code, since FROM account_status WHERE status = 'restricted' ORDER BY persona_id").all() as {
      persona_id: string;
      reason_code: string | null;
      since: string;
    }[];

    // An inherited reason code is preserved verbatim; one longer than the ledger allows is refused explicitly
    // (fixture-v9 had no limit; the accepted writer stores a short code) rather than failing on a CHECK.
    const tooLong = inherited.find((r) => r.reason_code !== null && r.reason_code.length > 200);
    if (tooLong) abort(`inherited restriction reason code of ${tooLong.persona_id} exceeds 200 characters`, from);

    try {
      applyV10Schema(db);
    } catch (err) {
      abort(`fixture-v10 schema mismatch (leftover object: ${(err as Error).message})`, from);
    }
    hooks.afterCreateTables?.(db);
    // CREATE ... IF NOT EXISTS keeps a same-name leftover definition, so the exact schema is verified
    // BEFORE any seed statement runs against it.
    const early = [...v7SchemaProblems(db), ...v8SchemaProblems(db), ...v9SchemaProblems(db), ...v10SchemaProblems(db)];
    if (early.length > 0) abort(`fixture-v10 schema mismatch (${early.join('; ')})`, from);

    insertFixture(db, seeds);
    const nowIso = (hooks.now?.() ?? new Date()).toISOString();
    const convert = db.prepare(
      `INSERT INTO enforcement_actions (id, subject_account_id, kind, origin, scope, reason_code, starts_at, ends_at, decided_by,
         booking_id, evidence_kind, evidence_id, appeal_deadline, created_at)
       VALUES (?, ?, 'ops_simulated', 'migration', 'marketplace', ?, ?, NULL, NULL, NULL, NULL, NULL, NULL, ?)`,
    );
    for (const r of inherited) convert.run(`ea-${randomBytes(8).toString('hex')}`, r.persona_id, r.reason_code, r.since, nowIso);
    hooks.afterSeedNewTables?.(db);

    const problems = [...v7SchemaProblems(db), ...v8SchemaProblems(db), ...v9SchemaProblems(db), ...v10SchemaProblems(db)];
    if (problems.length > 0) abort(`fixture-v10 schema mismatch (${problems.join('; ')})`, from);
    if (foreignKeyViolations(db).length > 0) abort('foreign key check failed', from);
    for (const t of existing) {
      const rows = db.prepare(`SELECT * FROM "${t}"`).all();
      const key = t.toLowerCase();
      const want = EXTENDED.has(key) ? [...before[t]!, ...(seeds[key as (typeof V10_EXTENDED_TABLES)[number]] as unknown as Record<string, unknown>[]).map(dbRow(key))] : before[t]!;
      if (checksum({ [t]: rows }) !== checksum({ [t]: want })) abort(`existing ${t} rows changed`, from);
    }
    const count = (t: string) => (db.prepare(`SELECT count(*) AS n FROM "${t}"`).get() as { n: number }).n;
    for (const t of V10_TABLES) {
      if (count(t) !== (t === 'enforcement_actions' ? inherited.length : 0)) abort(`new table ${t} has an unexpected row count`, from);
    }
    const incoherent = [...coherenceProblems(db), ...m08CoherenceProblems(db), ...m09CoherenceProblems(db), ...m10CoherenceProblems(db)];
    if (incoherent.length > 0) abort(`coherence check failed (${incoherent.join('; ')})`, from);

    db.prepare("UPDATE meta SET value = ? WHERE key = 'fixture_version'").run(FIXTURE_V10_VERSION);
    const setMeta = db.prepare('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)');
    setMeta.run(V10_BACKUP_META.file, backup.backupFile);
    setMeta.run(V10_BACKUP_META.sha256, backup.backupSha256);
    appendAudit(db, {
      actor: 'system',
      operation: 'fixture_upgrade',
      at: nowIso,
      detail: JSON.stringify({
        from,
        to: FIXTURE_V10_VERSION,
        backup_file: backup.backupFile,
        backup_sha256: backup.backupSha256,
        inherited_restrictions_converted: inherited.length,
      }),
    });
    db.exec('COMMIT');
    return backup;
  } catch (e) {
    if (db.isTransaction) db.exec('ROLLBACK');
    throw e;
  }
}

/** A seeded fixture row in its stored SQLite form (personas store `switchable` as 0/1). */
const dbRow = (table: string) => (r: Record<string, unknown>): Record<string, unknown> =>
  table === 'personas' ? { ...r, switchable: r.switchable ? 1 : 0 } : r;

// ---- RW-B1: fixture-v10 → fixture-v11 (AUTH-RW-B1) ------------------------------------------------
export const V11_BACKUP_META = { file: 'upgrade_v11_backup_file', sha256: 'upgrade_v11_backup_sha256' } as const;
const V11_RELEVANT_SQL = new RegExp(`\\b(${V11_TABLES.join('|')})\\b`, 'i');
const v11Relevant = (o: SchemaObj) =>
  M11_OWNED.has(o.tbl_name.toLowerCase()) || ((o.type === 'view' || o.type === 'trigger') && V11_RELEVANT_SQL.test(o.sql ?? ''));
const v11ExpectedCache = new Map<string, Map<string, SchemaObj>>();
export function v11SchemaProblems(db: DatabaseSync): string[] {
  const deps = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name IN ('personas', 'maintenance_lock') ORDER BY name").all() as { sql: string }[];
  const key = deps.map((d) => d.sql).join('\u0000');
  let expected = v11ExpectedCache.get(key);
  if (!expected) {
    const ref = new DatabaseSync(':memory:');
    try {
      for (const d of deps) ref.exec(d.sql);
      ref.exec(V11_SCHEMA);
      expected = new Map((ref.prepare('SELECT type, name, tbl_name, sql FROM sqlite_master').all() as SchemaObj[]).filter(v11Relevant).map((o) => [o.name.toLowerCase(), { ...o }]));
    } finally {
      ref.close();
    }
    v11ExpectedCache.set(key, expected);
  }
  const live = (db.prepare('SELECT type, name, tbl_name, sql FROM sqlite_master').all() as SchemaObj[]).filter(v11Relevant);
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const o of live) {
    const k = o.name.toLowerCase();
    const want = expected.get(k);
    if (!want) problems.push(`unexpected ${o.type} ${o.name}`);
    else if (want.name !== o.name || want.type !== o.type || want.sql !== o.sql) problems.push(`${o.type} ${o.name} differs`);
    seen.add(k);
  }
  for (const k of expected.keys()) if (!seen.has(k)) problems.push(`missing ${k}`);
  return problems;
}

/** Q8: effective time on upgrade = max(latest pre-existing source timestamp, demo-clock now). */
function v11UpgradeEffectiveAt(db: DatabaseSync, wallMs: number): string {
  const c = db.prepare('SELECT offset_ms, high_water_ms FROM demo_clock WHERE id = 1').get() as { offset_ms: number; high_water_ms: number } | undefined;
  const demo = new Date(c ? Math.max(wallMs + Number(c.offset_ms), Number(c.high_water_ms)) : wallMs).toISOString();
  const src = (db.prepare(`SELECT max(t) AS t FROM (SELECT max(published_at) AS t FROM community_posts UNION ALL SELECT max(created_at) FROM post_comments
    UNION ALL SELECT max(at) FROM visit_settlements)`).get() as { t: string | null }).t;
  return src && src > demo ? src : demo;
}

export function upgradeFixtureV10ToV11(db: DatabaseSync, dataDir: string, hooks: UpgradeHooks = {}): UpgradeResult {
  const from = FIXTURE_V10_VERSION;
  const before10 = [...v7SchemaProblems(db), ...v8SchemaProblems(db), ...v9SchemaProblems(db), ...v10SchemaProblems(db)];
  if (before10.length > 0) abort(`fixture-v10 schema mismatch (${before10.join('; ')})`, from);
  const fingerprint = databaseFingerprint(db);
  const backup = writeVerifiedBackup(db, dataDir, fingerprint, hooks, from);
  hooks.beforeLock?.(db);
  db.exec('BEGIN IMMEDIATE');
  try {
    const version = (db.prepare("SELECT value FROM meta WHERE key = 'fixture_version'").get() as { value: string } | undefined)?.value;
    if (version !== from) abort('fixture version changed after the backup', from);
    if (databaseFingerprint(db) !== fingerprint) abort('database changed after the backup', from);
    const present = new Set(allTables(db).map((t) => t.toLowerCase()));
    for (const t of V11_TABLES) {
      if (present.has(t) && (db.prepare(`SELECT count(*) AS n FROM "${t}"`).get() as { n: number }).n > 0) abort(`unexpected rows in leftover table ${t}`, from);
    }
    const existing = allTables(db).filter((t) => !M11_OWNED.has(t.toLowerCase()) && t !== 'meta' && t !== 'sqlite_sequence');
    const before = Object.fromEntries(existing.map((t) => [t, db.prepare(`SELECT * FROM "${t}"`).all()]));
    try {
      applyV11Schema(db);
    } catch (err) {
      abort(`fixture-v11 schema mismatch (leftover object: ${(err as Error).message})`, from);
    }
    hooks.afterCreateTables?.(db);
    const early = [...v7SchemaProblems(db), ...v8SchemaProblems(db), ...v9SchemaProblems(db), ...v10SchemaProblems(db), ...v11SchemaProblems(db)];
    if (early.length > 0) abort(`fixture-v11 schema mismatch (${early.join('; ')})`, from);
    const nowDate = hooks.now?.() ?? new Date();
    const nowIso = nowDate.toISOString();
    const effectiveAt = v11UpgradeEffectiveAt(db, nowDate.getTime());
    // §3.2: the activation marks are the live maximum rowids at migration; every row inserted later has a larger rowid.
    const mark = (t: string) => (db.prepare(`SELECT coalesce(max(rowid), 0) AS m FROM "${t}"`).get() as { m: number }).m;
    db.prepare('INSERT INTO rw_policy (version, effective_at, post_rowid_mark, comment_rowid_mark, settlement_rowid_mark, created_at) VALUES (1, ?, ?, ?, ?, ?)')
      .run(effectiveAt, mark('community_posts'), mark('post_comments'), mark('visit_settlements'), effectiveAt);
    hooks.afterSeedNewTables?.(db);
    const problems = [...v7SchemaProblems(db), ...v8SchemaProblems(db), ...v9SchemaProblems(db), ...v10SchemaProblems(db), ...v11SchemaProblems(db)];
    if (problems.length > 0) abort(`fixture-v11 schema mismatch (${problems.join('; ')})`, from);
    if (foreignKeyViolations(db).length > 0) abort('foreign key check failed', from);
    for (const t of existing) {
      if (checksum({ [t]: db.prepare(`SELECT * FROM "${t}"`).all() }) !== checksum({ [t]: before[t]! })) abort(`existing ${t} rows changed`, from);
    }
    const count = (t: string) => (db.prepare(`SELECT count(*) AS n FROM "${t}"`).get() as { n: number }).n;
    for (const t of V11_TABLES) if (count(t) !== (t === 'rw_policy' ? 1 : 0)) abort(`new table ${t} has an unexpected row count`, from);
    const incoherent = [...coherenceProblems(db), ...m08CoherenceProblems(db), ...m09CoherenceProblems(db), ...m10CoherenceProblems(db), ...m11CoherenceProblems(db), ...m11PolicyMarkProblems(db)];
    if (incoherent.length > 0) abort(`coherence check failed (${incoherent.join('; ')})`, from);
    db.prepare("UPDATE meta SET value = ? WHERE key = 'fixture_version'").run(FIXTURE_V11_VERSION);
    const setMeta = db.prepare('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)');
    setMeta.run(V11_BACKUP_META.file, backup.backupFile);
    setMeta.run(V11_BACKUP_META.sha256, backup.backupSha256);
    appendAudit(db, { actor: 'system', operation: 'fixture_upgrade', at: nowIso,
      detail: JSON.stringify({ from, to: FIXTURE_V11_VERSION, backup_file: backup.backupFile, backup_sha256: backup.backupSha256, rewards_effective_at: effectiveAt }) });
    db.exec('COMMIT');
    return backup;
  } catch (e) {
    if (db.isTransaction) db.exec('ROLLBACK');
    throw e;
  }
}
