// M09 Batch 1 T2/T3 (AUTH-M09-B1; M09_PLAN.md §E.3): fixture-v8 → fixture-v9 upgrade with a verified
// pre-upgrade backup, preservation of every existing row (including live M08 messages and blocks created
// through the accepted API), seeding through the ordinary guards, rollback on injected faults, refusal of
// malformed or unsupported databases, the historical upgrade chain and fresh fixture-v9 initialization.
// Genuine fixture-v8 databases are produced by stripToFixtureV8. Scratch databases only.
import { createHash } from 'node:crypto';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { checksum } from '../../src/domain/checksum.ts';
import { V9_TABLES, V10_TABLES, V11_TABLES, v9CommunitySeeds } from '../../src/domain/fixture.ts';
import { openStore, type Store } from '../../src/store/db.ts';
import { coherenceProblems, foreignKeyViolations, m08CoherenceProblems, m09CoherenceProblems } from '../../src/store/schema.ts';
import { databaseFingerprint, type UpgradeHooks, V9_BACKUP_META, v7SchemaProblems, v8SchemaProblems, v9SchemaProblems } from '../../src/store/upgrade.ts';
import { makeBookingApp } from '../support/bookings-http.ts';
import { accepted, as, blockP, send } from '../support/m08.ts';
import { stripToFixtureV7 } from '../support/m08-fixture-v7.ts';
import { stripToFixtureV8 } from '../support/m09-fixture-v8.ts';
import { exceptV10Additions } from '../support/m10-fixture-v9.ts';

const BUDGET = 20_000; // explicit per-test budget for the new migration tests (Windows runner; L-B2-2 unchanged)

let dir: string;
let open: Store | undefined;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'gx-m09-mig-'));
});
afterEach(() => {
  if (open?.db.isOpen) open.close();
  open = undefined;
  rmSync(dir.endsWith('data') ? join(dir, '..') : dir, { recursive: true, force: true });
});

const dbFile = () => join(dir, 'demo.sqlite');
const backups = () => {
  try {
    return readdirSync(join(dir, 'backups')).sort();
  } catch {
    return [];
  }
};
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
/** Every non-M09 table except meta and the append-only audit log, as stored. */
const earlierTables = (file: string, v10 = false) =>
  withRaw(file, (db) => {
    const names = (db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT IN ('meta', 'sqlite_sequence', 'audit_events')").all() as { name: string }[])
      .map((r) => r.name)
      .filter((n) => !([...V9_TABLES, ...V10_TABLES, ...V11_TABLES] as readonly string[]).includes(n));
    return Object.fromEntries(names.map((n) => [n, checksum({ [n]: (v10 ? exceptV10Additions({ [n]: db.prepare(`SELECT * FROM "${n}"`).all() })[n] : db.prepare(`SELECT * FROM "${n}"`).all()) as never })]));
  });

/** A genuine fixture-v8 database holding live M08 rows (an accepted conversation, a message and a block). */
async function liveV8(): Promise<{ messages: number; blocks: number }> {
  const t = makeBookingApp();
  // The app's data directory replaces the scratch directory for this test (removed in afterEach).
  rmSync(dir, { recursive: true, force: true });
  dir = t.config.dataDir;
  try {
    const { id, a } = await accepted(t, 'p-zhou', 'p-chen');
    expect((await send(a, id, '周六见（虚构）')).status).toBe(201);
    expect((await blockP(await as(t, 'p-li-daughter'), 'p-wang')).status).toBe(200);
    const c = (tbl: string) => (t.store.db.prepare(`SELECT count(*) AS n FROM ${tbl}`).get() as { n: number }).n;
    return { messages: c('messages'), blocks: c('blocks') };
  } finally {
    t.store.close();
  }
}

describe('fixture-v8 → fixture-v9 upgrade', () => {
  it(
    'preserves every earlier row (live M08 messages and blocks included), seeds the community through the guards, records a verified backup and audits once',
    async () => {
      const live = await liveV8();
      expect(live.messages).toBeGreaterThan(3);
      stripToFixtureV8(dbFile());
      expect(versionOf(dbFile())).toBe('fixture-v8');
      const before = earlierTables(dbFile());
      const fpBefore = fingerprintOf(dbFile());

      open = openStore(dir);
      expect(open.meta('fixture_version')).toBe('fixture-v11');
      expect(earlierTables(dbFile(), true)).toEqual(before);
      const c = (tbl: string) => (open!.db.prepare(`SELECT count(*) AS n FROM ${tbl}`).get() as { n: number }).n;
      expect(c('messages')).toBe(live.messages);
      expect(c('blocks')).toBe(live.blocks);
      const seeds = v9CommunitySeeds();
      for (const t of V9_TABLES) expect(c(t), t).toBe(seeds[t].length);
      expect(checksum(open.dumpM09Tables())).toBe(checksum(seeds));

      const files = backups().filter((f) => !f.startsWith('demo-fixture-v10-'));
      expect(files).toHaveLength(2);
      expect(files[0]).toMatch(/^demo-fixture-v8-/);
      const backupFile = join(dir, 'backups', files[0]!);
      expect(open.meta(V9_BACKUP_META.file)).toBe(`backups/${files[0]}`);
      expect(open.meta(V9_BACKUP_META.sha256)).toBe(sha256(backupFile));
      // The backup is the exact pre-upgrade database and still passes the unchanged v7 + v8 checks.
      expect(fingerprintOf(backupFile)).toBe(fpBefore);
      withRaw(backupFile, (b) => expect([...v7SchemaProblems(b), ...v8SchemaProblems(b)]).toEqual([]));

      const audits = open.db.prepare("SELECT detail FROM audit_events WHERE operation = 'fixture_upgrade' ORDER BY seq").all() as { detail: string }[];
      const last = JSON.parse(audits.at(-3)!.detail);
      expect(last).toMatchObject({ from: 'fixture-v8', to: 'fixture-v9', backup_file: `backups/${files[0]}` });
      expect(audits.filter((a) => JSON.parse(a.detail).to === 'fixture-v9')).toHaveLength(1);
      expect([...v7SchemaProblems(open.db), ...v8SchemaProblems(open.db), ...v9SchemaProblems(open.db)]).toEqual([]);
      expect([...foreignKeyViolations(open.db), ...coherenceProblems(open.db), ...m08CoherenceProblems(open.db), ...m09CoherenceProblems(open.db)]).toEqual([]);

      // The next open is a no-op: no new backup, no new audit event.
      open.close();
      open = openStore(dir);
      expect(backups()).toHaveLength(3);
      expect((open.db.prepare("SELECT count(*) AS n FROM audit_events WHERE operation = 'fixture_upgrade'").get() as { n: number }).n).toBe(audits.length);
    },
    BUDGET,
  );

  for (const at of ['beforeLock', 'afterCreateTables', 'afterSeedNewTables'] as const) {
    it(
      `a fault at ${at} leaves the fixture-v8 database identical, keeps the verified backup, and the next start upgrades`,
      () => {
        openStore(dir).close();
        stripToFixtureV8(dbFile());
        const fp = fingerprintOf(dbFile());
        const hooks: UpgradeHooks = {
          [at]: () => {
            throw new Error(`injected ${at}`);
          },
        };
        expect(() => openStore(dir, { upgradeV9Hooks: hooks })).toThrow(`injected ${at}`);
        expect(fingerprintOf(dbFile())).toBe(fp);
        expect(versionOf(dbFile())).toBe('fixture-v8');
        expect(backups()).toHaveLength(1);
        open = openStore(dir);
        expect(open.meta('fixture_version')).toBe('fixture-v11');
      },
      BUDGET,
    );
  }

  it(
    'a leftover M09 table with rows, or a differently shaped one, aborts the upgrade unchanged',
    () => {
      openStore(dir).close();
      stripToFixtureV8(dbFile());
      withRaw(dbFile(), (db) => db.exec("CREATE TABLE member_follows (follower_id TEXT, followee_id TEXT); INSERT INTO member_follows VALUES ('a', 'b')"), false);
      const fp = fingerprintOf(dbFile());
      expect(() => openStore(dir)).toThrow(/still fixture-v8/);
      expect(fingerprintOf(dbFile())).toBe(fp);
      withRaw(dbFile(), (db) => db.exec('DELETE FROM member_follows'), false);
      expect(() => openStore(dir)).toThrow(/fixture-v9 schema mismatch.*still fixture-v8/);
      expect(versionOf(dbFile())).toBe('fixture-v8');
    },
    BUDGET,
  );

  it(
    'a tampered fixture-v8 database is refused by the UNCHANGED v8 check, before any backup',
    () => {
      openStore(dir).close();
      stripToFixtureV8(dbFile());
      withRaw(dbFile(), (db) => db.exec('CREATE TRIGGER sneaky AFTER INSERT ON messages BEGIN SELECT 1; END'), false);
      const fp = fingerprintOf(dbFile());
      expect(() => openStore(dir)).toThrow(/fixture-v8 schema mismatch \(unexpected trigger sneaky\)/);
      expect(fingerprintOf(dbFile())).toBe(fp);
      expect(backups()).toEqual([]);
    },
    BUDGET,
  );

  it(
    'the historical chain fixture-v7 → v8 → v9 writes one verified backup per step',
    () => {
      openStore(dir).close();
      stripToFixtureV7(dbFile());
      expect(versionOf(dbFile())).toBe('fixture-v7');
      open = openStore(dir);
      expect(open.meta('fixture_version')).toBe('fixture-v11');
      const files = backups();
      expect(files.filter((f) => f.startsWith('demo-fixture-v7-'))).toHaveLength(1);
      expect(files.filter((f) => f.startsWith('demo-fixture-v8-'))).toHaveLength(1);
      const tos = (open.db.prepare("SELECT detail FROM audit_events WHERE operation = 'fixture_upgrade' ORDER BY seq").all() as { detail: string }[]).map(
        (a) => JSON.parse(a.detail).to,
      );
      expect(tos).toEqual(['fixture-v8', 'fixture-v9', 'fixture-v10', 'fixture-v11']);
    },
    BUDGET,
  );
});

describe('fresh fixture-v9 and refusals', () => {
  it('a fresh database is seeded directly at fixture-v9 with no backup and passes every check', () => {
    open = openStore(dir);
    expect(open.meta('fixture_version')).toBe('fixture-v11');
    expect(backups()).toEqual([]);
    expect(checksum(open.dumpM09Tables())).toBe(checksum(v9CommunitySeeds()));
    expect([...v7SchemaProblems(open.db), ...v8SchemaProblems(open.db), ...v9SchemaProblems(open.db), ...m09CoherenceProblems(open.db)]).toEqual([]);
  });

  const tamper: [string, string, RegExp][] = [
    ['an unexpected trigger on an M09 table', 'CREATE TRIGGER sneaky AFTER INSERT ON post_likes BEGIN SELECT 1; END', /fixture-v9 schema mismatch \(unexpected trigger sneaky\)/],
    ['a view naming an M09 table', 'CREATE VIEW peek AS SELECT body FROM post_revisions', /fixture-v9 schema mismatch \(unexpected view peek\)/],
    ['a trigger elsewhere reaching into an M09 table', "CREATE TRIGGER copy AFTER INSERT ON audit_events BEGIN DELETE FROM post_likes WHERE 0; END", /fixture-v9 schema mismatch \(unexpected trigger copy\)/],
    ['a dropped M09 guard', 'DROP TRIGGER pm_insert_guard', /fixture-v9 database is missing pm_insert_guard/],
    ['a weakened M08 trigger', 'DROP TRIGGER IF EXISTS msg_no_update', /fixture-v8 (schema mismatch|database is missing)/],
    ['incoherent M09 data (catalogue seed marker committed)', "INSERT INTO meta (key, value) VALUES ('m09_catalogue_seed', 'seeding')", /M09 coherence check failed \(catalogue_seed_marker_left/],
  ];
  for (const [what, sql, err] of tamper) {
    it(`refuses a fixture-v9 database with ${what}, unchanged`, () => {
      openStore(dir).close();
      withRaw(dbFile(), (db) => db.exec(sql), false);
      const fp = fingerprintOf(dbFile());
      expect(() => openStore(dir)).toThrow(err);
      expect(fingerprintOf(dbFile())).toBe(fp);
    });
  }

  it('an unknown or future fixture version is refused with no backup and no change', () => {
    openStore(dir).close();
    for (const v of ['fixture-v12', 'fixture-v99', 'fixture-v9 ']) {
      withRaw(dbFile(), (db) => db.prepare("UPDATE meta SET value = ? WHERE key = 'fixture_version'").run(v), false);
      const fp = fingerprintOf(dbFile());
      expect(() => openStore(dir)).toThrow(/unknown fixture version/);
      expect(fingerprintOf(dbFile())).toBe(fp);
    }
    expect(backups()).toEqual([]);
  });

  it('a fixture-v8-labelled database that already holds the M09 tables is refused by the v8 open path, unchanged', () => {
    openStore(dir).close();
    withRaw(dbFile(), (db) => db.prepare("UPDATE meta SET value = 'fixture-v8' WHERE key = 'fixture_version'").run(), false);
    const fp = fingerprintOf(dbFile());
    expect(() => openStore(dir)).toThrow(/still fixture-v8/);
    expect(fingerprintOf(dbFile())).toBe(fp);
  });
});
