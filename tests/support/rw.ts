// RW-B1 test support (AUTH-RW-B1, new): scratch fixture-v11 stores, source-row builders through the ordinary guards,
// and small rewards helpers. Scratch databases only; never the owner's data or any Windows installation.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { COMMUNITY_SCREENING_VERSION } from '../../src/domain/community-screening.ts';
import { openStore, type Store } from '../../src/store/db.ts';
import { syncAccount, reconcileAll, type JournalRow } from '../../src/store/rewards.ts';
import { newPost, tx, uuid } from './m09.ts';

export { newPost } from './m09.ts';

export type Scratch = { dir: string; store: Store; db: DatabaseSync; done: () => void };
/** A scratch fixture-v11 store; `done` closes the CURRENT store (a test may reopen it; Windows cannot delete an open file). */
export function scratchStore(prefix = 'gx-rw-'): Scratch {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  const store = openStore(dir);
  const s: Scratch = {
    dir,
    store,
    db: store.db,
    done() {
      if (s.store.db.isOpen) s.store.close();
      rmSync(dir, { recursive: true, force: true });
    },
  };
  return s;
}

/** Inserts a visible version-1 comment at a given time through the guards. Returns its id. */
let n = 0;
export function comment(db: DatabaseSync, o: { post: string; author: string; body?: string; at: string; status?: string }): string {
  const id = `co-${(0x7000000 + ++n).toString(16).padStart(16, '0')}`;
  tx(db, () =>
    db
      .prepare(
        `INSERT INTO post_comments (id, post_id, parent_id, author_account_id, body, status, version, outcome, rule_ids, rules_version, client_id, created_at, updated_at)
         VALUES (?, ?, NULL, ?, ?, ?, 1, 'pass', '[]', ?, ?, ?, ?)`,
      )
      .run(id, o.post, o.author, o.body ?? '很有意义的一条评论', o.status ?? 'visible', COMMUNITY_SCREENING_VERSION, uuid(), o.at, o.at),
  );
  return id;
}
let m = 0;
/** A visible post with distinct, long enough text (unless given) at `at`. */
export const post = (db: DatabaseSync, author: string, at: string, body?: string) => newPost(db, { author, at, body: body ?? `社区活动分享第${++m}篇，欢迎大家参加` });

export const always = () => true;
export const sync = (store: Store, account: string, now = new Date('2026-12-01T04:00:00.000Z')) => {
  const r = syncAccount(store, { account, now, revalidate: always });
  if (!r.ok) throw new Error(`sync refused: ${JSON.stringify(r)}`);
  return r;
};
export const reconcile = (store: Store, now = new Date('2026-12-01T04:00:00.000Z')) => {
  const r = reconcileAll(store, { now, revalidate: always });
  if (!r.ok) throw new Error(`reconcile refused: ${JSON.stringify(r)}`);
  return r;
};
export const journal = (store: Store, account?: string) =>
  (account === undefined
    ? store.db.prepare('SELECT * FROM rw_journal ORDER BY seq').all()
    : store.db.prepare('SELECT * FROM rw_journal WHERE account_id = ? ORDER BY seq').all(account)) as JournalRow[];
export const kinds = (store: Store, account: string) => journal(store, account).map((j) => `${j.source_kind}:${j.points}`);
export const pointsOf = (store: Store, account: string) => journal(store, account).reduce((s, j) => s + j.points, 0);
/** Earns `points` for an account directly through the journal guards (a test shortcut for the balance only). */
export function credit(store: Store, account: string, points: number, key = `test:${account}:${++m}`): void {
  const seq = (store.db.prepare('SELECT coalesce(max(seq), 0) + 1 AS s FROM rw_journal').get() as { s: number }).s;
  store.db
    .prepare(
      `INSERT INTO rw_journal (seq, id, account_id, entry_type, source_kind, source_ref, effect_key, points, growth, policy_version, source_at, created_at)
       VALUES (?, ?, ?, 'earn', 'milestone', ?, ?, ?, ?, 1, '2026-12-01T00:00:00.000Z', '2026-12-01T00:00:00.000Z')`,
    )
    .run(seq, `rj-${(0x5000000 + seq).toString(16).padStart(16, '0')}`, account, key, key, points, points);
}
