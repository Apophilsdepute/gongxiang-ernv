// RW-B1 (AUTH-RW-B1; ACC-RW-B1-T0 final design acceptance; RW_B1_T0.md §3.2, §7.1 "Watermark persistence", L-RW-8):
// the rowid activation watermark under every supported procedure. The pre/post-activation classification of every
// source row (posts, comments, settlements) must be identical before and after:
//   - the VACUUM INTO backup, examined in the backup file itself;
//   - restoration from that backup (the documented owner procedure: copy the backup file over demo.sqlite);
//   - each migration path into fixture-v11 (including restoring the pre-upgrade backup and upgrading again);
//   - close and reopen;
//   - reset.
// It covers rows created after activation, rows that follow a reset's deletions, and a gap left by deleted rows.
// A failure here stops RW-B1 (§3.2). Scratch databases only.
import { copyFileSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openStore, type Store } from '../../src/store/db.ts';
import { resetToFixture } from '../../src/store/reset.ts';
import { comment, post, sync } from '../support/rw.ts';
import { closedSelf } from '../support/m10.ts';
import { stripToFixtureV10 } from '../support/m11-fixture-v10.ts';

const BUDGET = 20_000; // explicit per-test budget (Windows runner; L-B2-2 unchanged)
const WANG_POST = 'po-0a1b2c3d4e5f6071';
let dir: string;
let store: Store | undefined;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'gx-rw-wm-'));
});
afterEach(() => {
  if (store?.db.isOpen) store.close();
  store = undefined;
  rmSync(dir, { recursive: true, force: true });
});
const dbFile = () => join(dir, 'demo.sqlite');
type Marks = { post_rowid_mark: number; comment_rowid_mark: number; settlement_rowid_mark: number };
const marksOf = (db: DatabaseSync) => db.prepare('SELECT post_rowid_mark, comment_rowid_mark, settlement_rowid_mark FROM rw_policy').get() as Marks;

/** id → [rowid, post-activation?] for every source row, under the given marks. */
function classify(db: DatabaseSync, m: Marks) {
  const of = (sql: string, mark: number) =>
    Object.fromEntries((db.prepare(sql).all() as { id: string; r: number }[]).map((x) => [x.id, [x.r, x.r > mark]]));
  return {
    posts: of('SELECT id, rowid AS r FROM community_posts', m.post_rowid_mark),
    comments: of('SELECT id, rowid AS r FROM post_comments', m.comment_rowid_mark),
    settlements: of('SELECT booking_id AS id, rowid AS r FROM visit_settlements', m.settlement_rowid_mark),
  };
}
function raw<T>(file: string, fn: (db: DatabaseSync) => T, readOnly = true): T {
  const db = new DatabaseSync(file, { readOnly });
  try {
    return fn(db);
  } finally {
    db.close();
  }
}
/** Deletes one row under the maintenance lock (only reset may delete source rows), leaving a rowid gap. */
function gap(s: Store, table: string, id: string, key = 'id') {
  s.db.exec('BEGIN IMMEDIATE');
  s.db.prepare("INSERT INTO maintenance_lock (id, purpose) VALUES (1, 'fixture_reset')").run();
  s.db.prepare(`DELETE FROM ${table} WHERE ${key} = ?`).run(id);
  s.db.prepare('DELETE FROM maintenance_lock').run();
  s.db.exec('COMMIT');
}
/** A fixture-v11 database with post-activation rows (posts, comments, a payout settlement) and a rowid gap. */
function populated(): Store {
  const s = openStore(dir);
  post(s.db, 'p-zhou', '2026-12-02T02:00:00.000Z');
  const doomed = comment(s.db, { post: WANG_POST, author: 'p-zhou', at: '2026-12-02T02:00:00.000Z' });
  comment(s.db, { post: WANG_POST, author: 'p-chen', at: '2026-12-02T03:00:00.000Z' });
  closedSelf(s);
  gap(s, 'post_comments', doomed); // a gap among post-activation rows
  post(s.db, 'p-wang', '2026-12-02T04:00:00.000Z'); // a row after the gap
  return s;
}
/** VACUUM INTO, exactly as the verified backup writer does (src/store/upgrade.ts). */
function vacuumInto(s: Store, target: string) {
  s.db.prepare('VACUUM INTO ?').run(target);
}

describe('watermark persistence (mandatory; §3.2)', () => {
  it(
    'VACUUM INTO backup: the backup file classifies every source row exactly as the live database',
    () => {
      store = populated();
      const live = classify(store.db, marksOf(store.db));
      expect(Object.values(live.posts).filter(([, post]) => post)).toHaveLength(2);
      expect(Object.values(live.settlements)).toEqual([[1, true]]);
      const backup = join(dir, 'backup.sqlite');
      vacuumInto(store, backup);
      raw(backup, (db) => {
        expect(marksOf(db)).toEqual(marksOf(store!.db));
        expect(classify(db, marksOf(db))).toEqual(live);
      });
    },
    BUDGET,
  );

  it(
    'restoration from that backup, close and reopen: identical classification; later rows are still eligible',
    () => {
      store = populated();
      const live = classify(store.db, marksOf(store.db));
      const backup = join(dir, 'backup.sqlite');
      vacuumInto(store, backup);
      store.close();
      store = openStore(dir);
      expect(classify(store.db, marksOf(store.db))).toEqual(live); // reopen
      store.close();
      for (const f of readdirSync(dir).filter((f) => f.startsWith('demo.sqlite-'))) rmSync(join(dir, f));
      copyFileSync(backup, dbFile()); // the owner restoration procedure (file copy while stopped)
      store = openStore(dir);
      expect(classify(store.db, marksOf(store.db))).toEqual(live);
      const fresh = post(store.db, 'p-zhou', '2026-12-03T02:00:00.000Z');
      expect(classify(store.db, marksOf(store.db)).posts[fresh]![1]).toBe(true);
      sync(store, 'p-zhou');
      expect(store.db.prepare("SELECT count(*) AS n FROM rw_journal WHERE source_ref = ?").get(fresh)).toEqual({ n: 1 });
    },
    BUDGET,
  );

  it(
    'reset: the seeds are reinserted first, so every row created after a reset is past the mark; VACUUM INTO and reopen preserve it',
    () => {
      store = populated();
      resetToFixture(store, { actor: 'operator' });
      expect(marksOf(store.db)).toEqual({ post_rowid_mark: 9, comment_rowid_mark: 5, settlement_rowid_mark: 0 });
      const after = classify(store.db, marksOf(store.db));
      expect(Object.values(after.posts).every(([, x]) => !x)).toBe(true); // every seeded row is pre-activation
      expect(Object.values(after.comments).every(([, x]) => !x)).toBe(true);
      const p = post(store.db, 'p-zhou', '2026-11-20T16:00:00.000Z'); // host clock before the seed watermark
      const c = comment(store.db, { post: WANG_POST, author: 'p-zhou', at: '2026-11-20T16:00:00.000Z' });
      const b = closedSelf(store);
      const now = classify(store.db, marksOf(store.db));
      expect([now.posts[p]![1], now.comments[c]![1], now.settlements[b.id]![1]]).toEqual([true, true, true]);
      // and the classification survives VACUUM INTO and reopen after a reset as well
      const backup = join(dir, 'after-reset.sqlite');
      vacuumInto(store, backup);
      raw(backup, (db) => expect(classify(db, marksOf(db))).toEqual(now));
      store.close();
      store = openStore(dir);
      expect(classify(store.db, marksOf(store.db))).toEqual(now);
    },
    BUDGET,
  );

  it(
    'a gap left by a deleted seeded row is preserved by VACUUM INTO and reopen',
    () => {
      store = openStore(dir);
      // A seeded comment that no other row references (found from the foreign keys, not hard-coded).
      const refs = (store.db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[]).flatMap(({ name }) =>
        (store!.db.prepare(`PRAGMA foreign_key_list("${name}")`).all() as { table: string; from: string }[]).filter((f) => f.table === 'post_comments').map((f) => ({ name, from: f.from })),
      );
      const leaf = (store.db.prepare('SELECT id FROM post_comments ORDER BY rowid').all() as { id: string }[])
        .map((r) => r.id)
        .find((id) => refs.every((f) => store!.db.prepare(`SELECT 1 FROM "${f.name}" WHERE "${f.from}" = ?`).get(id) === undefined));
      expect(leaf).toBeDefined();
      gap(store, 'post_comments', leaf!);
      const c = comment(store.db, { post: WANG_POST, author: 'p-zhou', at: '2026-12-02T02:00:00.000Z' });
      const live = classify(store.db, marksOf(store.db));
      expect(live.comments[c]).toEqual([6, true]);
      expect(Object.keys(live.comments)).toHaveLength(5);
      const backup = join(dir, 'gap.sqlite');
      vacuumInto(store, backup);
      raw(backup, (db) => expect(classify(db, marksOf(db))).toEqual(live));
      store.close();
      store = openStore(dir);
      expect(classify(store.db, marksOf(store.db))).toEqual(live);
    },
    BUDGET,
  );

  it(
    'migration v10 → v11: rows existing at migration never earn, later rows do; restoring the pre-upgrade backup and upgrading again gives the same marks',
    () => {
      store = populated();
      store.close();
      store = undefined;
      stripToFixtureV10(dbFile());
      const v10Rows = raw(dbFile(), (db) => classify(db, { post_rowid_mark: Infinity, comment_rowid_mark: Infinity, settlement_rowid_mark: Infinity }));
      store = openStore(dir, { upgradeV11Hooks: { now: () => new Date('2026-12-05T00:00:00.000Z') } });
      const m = marksOf(store.db);
      const at = classify(store.db, m);
      for (const k of ['posts', 'comments', 'settlements'] as const) {
        expect(Object.keys(at[k]).sort()).toEqual(Object.keys(v10Rows[k]).sort());
        expect(Object.values(at[k]).every(([, x]) => !x)).toBe(true);
      }
      expect(m).toEqual({ post_rowid_mark: 11, comment_rowid_mark: 7, settlement_rowid_mark: 1 });
      // effective_at = max(latest pre-existing source timestamp, demo-clock now); informational only (§3.2).
      const latest = (store.db.prepare(`SELECT max(t) AS t FROM (SELECT max(published_at) AS t FROM community_posts
        UNION ALL SELECT max(created_at) FROM post_comments UNION ALL SELECT max(at) FROM visit_settlements)`).get() as { t: string }).t;
      const eff = (store.db.prepare('SELECT effective_at FROM rw_policy').get() as { effective_at: string }).effective_at;
      expect(eff >= latest && eff >= '2026-12-05T00:00:00.000Z').toBe(true);
      const audit = store.db.prepare("SELECT detail FROM audit_events WHERE operation = 'fixture_upgrade' ORDER BY rowid DESC LIMIT 1").get() as { detail: string };
      expect(JSON.parse(audit.detail).rewards_effective_at).toBe(eff);
      const backupName = (store.db.prepare("SELECT value FROM meta WHERE key = 'upgrade_v11_backup_file'").get() as { value: string }).value;
      expect(backupName).toMatch(/^backups\/demo-fixture-v10-/);
      const backupPath = join(dir, backupName); // recorded relative to the data directory
      // The pre-upgrade VACUUM INTO backup holds the same rowids.
      raw(backupPath, (db) => expect(classify(db, m)).toEqual(at));
      // Rows after migration earn.
      const p = post(store.db, 'p-community', '2026-11-01T00:00:00.000Z'); // even with a timestamp before effective_at
      expect(classify(store.db, m).posts[p]![1]).toBe(true);
      // Restore the pre-upgrade backup (stopped; file copy) and upgrade again: the same marks.
      store.close();
      for (const f of readdirSync(dir).filter((f) => f.startsWith('demo.sqlite-'))) rmSync(join(dir, f));
      copyFileSync(backupPath, dbFile());
      store = openStore(dir, { upgradeV11Hooks: { now: () => new Date('2026-12-06T00:00:00.000Z') } });
      expect(marksOf(store.db)).toEqual(m);
      expect(classify(store.db, m)).toEqual(at);
    },
    BUDGET,
  );
});
