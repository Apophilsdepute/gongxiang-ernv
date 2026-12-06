// RW-B1 (AUTH-RW-B1; RW_B1_T0.md §3, §7.1): fixture-v10 → fixture-v11 upgrade on a database with live data. It checks:
//   - a verified pre-upgrade backup, kept;
//   - every earlier row preserved;
//   - exactly one rw_policy row with the live max-rowid marks and an informational effective_at;
//   - the rewards tables otherwise empty;
//   - rows existing at migration never earn, later rows do;
//   - byte-identical rollback on injected faults, with the next start upgrading;
//   - refusal of leftover rewards tables;
//   - the F2 predicates: the earlier schema checks skip exactly the rewards objects.
// Genuine fixture-v10 databases are produced by stripToFixtureV10. Scratch databases only.
import { createHash } from 'node:crypto';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { checksum } from '../../src/domain/checksum.ts';
import { V11_TABLES } from '../../src/domain/fixture.ts';
import { openStore, type Store } from '../../src/store/db.ts';
import { m11CoherenceProblems, m11PolicyMarkProblems } from '../../src/store/schema.ts';
import {
  databaseFingerprint,
  type UpgradeHooks,
  V11_BACKUP_META,
  v7SchemaProblems,
  v8SchemaProblems,
  v9SchemaProblems,
  v10SchemaProblems,
  v11SchemaProblems,
} from '../../src/store/upgrade.ts';
import { closedSelf } from '../support/m10.ts';
import { stripToFixtureV10 } from '../support/m11-fixture-v10.ts';
import { comment, kinds, post, sync } from '../support/rw.ts';

const BUDGET = 20_000; // explicit per-test budget (Windows runner; L-B2-2 unchanged)
const WANG_POST = 'po-0a1b2c3d4e5f6071';

let dir: string;
let open: Store | undefined;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'gx-rw-mig-'));
});
afterEach(() => {
  if (open?.db.isOpen) open.close();
  open = undefined;
  rmSync(dir, { recursive: true, force: true });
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
const earlier = (db: DatabaseSync) =>
  Object.fromEntries(
    (db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name <> 'meta' AND name <> 'audit_events' ORDER BY name").all() as { name: string }[])
      .filter(({ name }) => !V11_TABLES.includes(name as never))
      .map(({ name }) => [name, checksum({ [name]: db.prepare(`SELECT * FROM "${name}"`).all() })]),
  );

/** A genuine fixture-v10 database with live data (posts, comments, a payout settlement) written after the seeds. */
function liveV10(): { postId: string; commentId: string } {
  const s = openStore(dir);
  const postId = post(s.db, 'p-zhou', '2026-12-02T02:00:00.000Z');
  const commentId = comment(s.db, { post: WANG_POST, author: 'p-zhou', at: '2026-12-02T03:00:00.000Z' });
  closedSelf(s);
  s.close();
  for (const f of backups()) rmSync(join(dir, 'backups', f));
  stripToFixtureV10(dbFile());
  expect(versionOf(dbFile())).toBe('fixture-v10');
  return { postId, commentId };
}

describe('fixture-v10 → fixture-v11 upgrade (RW-B1)', () => {
  it(
    'upgrades live data: verified backup, earlier rows unchanged, live marks, no earning for pre-existing rows',
    () => {
      const { postId } = liveV10();
      const fpBefore = fingerprintOf(dbFile());
      const before = withRaw(dbFile(), earlier);
      open = openStore(dir, { upgradeV11Hooks: { now: () => new Date('2026-12-05T00:00:00.000Z') } });
      expect(open.meta('fixture_version')).toBe('fixture-v11');
      expect(earlier(open.db)).toEqual(before);

      const policy = open.db.prepare('SELECT * FROM rw_policy').all() as Record<string, unknown>[];
      expect(policy).toHaveLength(1);
      const max = (t: string) => (open!.db.prepare(`SELECT max(rowid) AS m FROM "${t}"`).get() as { m: number }).m;
      expect(policy[0]).toMatchObject({ version: 1, post_rowid_mark: max('community_posts'), comment_rowid_mark: max('post_comments'), settlement_rowid_mark: max('visit_settlements') });
      expect(policy[0]!.settlement_rowid_mark).toBe(1);
      for (const t of V11_TABLES) if (t !== 'rw_policy') expect((open.db.prepare(`SELECT count(*) AS n FROM "${t}"`).get() as { n: number }).n, t).toBe(0);

      const files = backups();
      expect(files).toHaveLength(1);
      expect(files[0]).toMatch(/^demo-fixture-v10-/);
      const backupFile = join(dir, 'backups', files[0]!);
      expect(open.meta(V11_BACKUP_META.file)).toBe(`backups/${files[0]}`);
      expect(open.meta(V11_BACKUP_META.sha256)).toBe(sha256(backupFile));
      expect(fingerprintOf(backupFile)).toBe(fpBefore);
      const audit = (open.db.prepare("SELECT detail FROM audit_events WHERE operation = 'fixture_upgrade'").all() as { detail: string }[]).map((a) => JSON.parse(a.detail));
      expect(audit.filter((a) => a.to === 'fixture-v11')).toEqual([
        { from: 'fixture-v10', to: 'fixture-v11', backup_file: `backups/${files[0]}`, backup_sha256: sha256(backupFile), rewards_effective_at: policy[0]!.effective_at },
      ]);
      expect([...v7SchemaProblems(open.db), ...v8SchemaProblems(open.db), ...v9SchemaProblems(open.db), ...v10SchemaProblems(open.db), ...v11SchemaProblems(open.db)]).toEqual([]);
      expect([...m11CoherenceProblems(open.db), ...m11PolicyMarkProblems(open.db)]).toEqual([]);

      // Pre-existing rows never earn, including the completed payout settlement (no retroactive award).
      sync(open, 'p-zhou');
      sync(open, 'p-wang');
      expect(open.db.prepare('SELECT count(*) AS n FROM rw_journal WHERE source_ref = ?').get(postId)).toEqual({ n: 0 });
      expect(kinds(open, 'p-wang').filter((k) => k.startsWith('first_settled') || k.startsWith('settled'))).toEqual([]);
      // A later row earns.
      const later = post(open.db, 'p-zhou', '2026-12-05T02:00:00.000Z');
      sync(open, 'p-zhou');
      expect(open.db.prepare('SELECT count(*) AS n FROM rw_journal WHERE source_ref = ?').get(later)).toEqual({ n: 1 });

      // The next open is a no-op: no new backup, no new upgrade audit, the marks unchanged.
      open.close();
      open = openStore(dir);
      expect(backups()).toHaveLength(1);
      expect((open.db.prepare("SELECT count(*) AS n FROM audit_events WHERE operation = 'fixture_upgrade'").get() as { n: number }).n).toBe(audit.length);
      expect(open.db.prepare('SELECT post_rowid_mark FROM rw_policy').get()).toEqual({ post_rowid_mark: policy[0]!.post_rowid_mark });
    },
    BUDGET,
  );

  for (const at of ['beforeLock', 'afterCreateTables', 'afterSeedNewTables'] as const) {
    it(
      `a fault at ${at} leaves the fixture-v10 database byte-identical, keeps the verified backup, and the next start upgrades`,
      () => {
        liveV10();
        const fp = fingerprintOf(dbFile());
        const bytes = sha256(dbFile());
        const hooks: UpgradeHooks = {
          [at]: () => {
            throw new Error(`injected ${at}`);
          },
        };
        expect(() => openStore(dir, { upgradeV11Hooks: hooks })).toThrow(`injected ${at}`);
        expect(fingerprintOf(dbFile())).toBe(fp);
        expect(sha256(dbFile())).toBe(bytes);
        expect(versionOf(dbFile())).toBe('fixture-v10');
        expect(backups()).toHaveLength(1);
        open = openStore(dir);
        expect(open.meta('fixture_version')).toBe('fixture-v11');
        expect(m11PolicyMarkProblems(open.db)).toEqual([]);
      },
      BUDGET,
    );
  }

  it(
    'refuses a fixture-v10 database with a leftover rewards table (with rows, or empty) and changes nothing',
    () => {
      liveV10();
      withRaw(dbFile(), (db) => db.exec('CREATE TABLE rw_journal (x INTEGER)'), false);
      const fp = fingerprintOf(dbFile());
      expect(() => openStore(dir)).toThrow(/fixture-v11 schema mismatch|leftover/);
      expect(fingerprintOf(dbFile())).toBe(fp);
      withRaw(dbFile(), (db) => db.exec('INSERT INTO rw_journal VALUES (1)'), false);
      const fp2 = fingerprintOf(dbFile());
      expect(() => openStore(dir)).toThrow(/unexpected rows in leftover table rw_journal/);
      expect(fingerprintOf(dbFile())).toBe(fp2);
      expect(versionOf(dbFile())).toBe('fixture-v10');
    },
    BUDGET,
  );

  it(
    'F2: the earlier closed-world checks skip exactly the rewards objects; an rw_-named object on an earlier table is still reported',
    () => {
      open = openStore(dir);
      expect([...v7SchemaProblems(open.db), ...v8SchemaProblems(open.db), ...v9SchemaProblems(open.db), ...v10SchemaProblems(open.db)]).toEqual([]);
      expect(v11SchemaProblems(open.db)).toEqual([]);
      // The skip is by owning table, not by name: an rw_-named trigger on an earlier table is still reported.
      open.db.exec("CREATE TRIGGER rw_sneak BEFORE UPDATE ON bookings BEGIN SELECT 1; END");
      expect([...v7SchemaProblems(open.db), ...v8SchemaProblems(open.db), ...v9SchemaProblems(open.db), ...v10SchemaProblems(open.db)].join('; ')).toMatch(/rw_sneak/);
      open.db.exec('DROP TRIGGER rw_sneak');
      // An extra object on a rewards table is reported by the v11 check.
      open.db.exec('CREATE TRIGGER rw_extra AFTER INSERT ON rw_journal BEGIN SELECT 1; END');
      expect(v11SchemaProblems(open.db).join('; ')).toMatch(/rw_extra/);
    },
    BUDGET,
  );
});
