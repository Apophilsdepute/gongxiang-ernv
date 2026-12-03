// M09 Batch 1 T3 (AUTH-M09-B1, new test support): scratch fixture-v9 stores and small raw-SQL builders for
// the structural-guard tests. Every write goes through the ordinary guards (no bypass). Scratch only.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { COMMUNITY_SCREENING_VERSION } from '../../src/domain/community-screening.ts';
import { openStore, type Store } from '../../src/store/db.ts';

export type Scratch = { dir: string; store: Store; db: DatabaseSync; done: () => void };

export function scratchStore(prefix = 'gx-m09-'): Scratch {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  const store = openStore(dir);
  return {
    dir,
    store,
    db: store.db,
    done() {
      if (store.db.isOpen) store.close();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

let n = 0;
/** A fresh lowercase hex16 suffix (deterministic within one run). */
export const hex16 = () => (++n).toString(16).padStart(16, '0');
export const uuid = () => `00000000-0000-4000-8000-${(++n).toString(16).padStart(12, '0')}`;
export const NOW = '2026-11-25T10:00:00.000Z';
export const LATER = '2026-11-25T11:00:00.000Z';

/** Runs fn in one transaction (the post → revision key is deferred to COMMIT). */
export function tx<T>(db: DatabaseSync, fn: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const r = fn();
    db.exec('COMMIT');
    return r;
  } catch (e) {
    if (db.isTransaction) db.exec('ROLLBACK');
    throw e;
  }
}

/** Inserts a version-1 post with revision 1 (and optional media) through the guards. Returns its id. */
export function newPost(
  db: DatabaseSync,
  o: { author: string; body?: string; outcome?: 'pass' | 'hold_review'; ruleIds?: string[]; media?: string[]; id?: string; at?: string },
): string {
  const id = o.id ?? `po-${hex16()}`;
  const outcome = o.outcome ?? 'pass';
  const at = o.at ?? NOW;
  tx(db, () => {
    db.prepare(
      'INSERT INTO community_posts (id, author_account_id, status, media_withdrawn_at, version, current_rev, client_id, created_at, published_at, updated_at) VALUES (?, ?, ?, NULL, 1, 1, ?, ?, ?, ?)',
    ).run(id, o.author, outcome === 'pass' ? 'visible' : 'held_review', uuid(), at, at, at);
    db.prepare('INSERT INTO post_revisions (post_id, rev, body, outcome, rule_ids, rules_version, media_count, created_at) VALUES (?, 1, ?, ?, ?, ?, ?, ?)').run(
      id,
      o.body ?? '测试帖子（虚构）',
      outcome,
      JSON.stringify(o.ruleIds ?? (outcome === 'pass' ? [] : ['R-HARASS'])),
      COMMUNITY_SCREENING_VERSION,
      (o.media ?? []).length,
      at,
    );
    (o.media ?? []).forEach((a, i) => db.prepare('INSERT INTO post_media (post_id, rev, position, asset_id) VALUES (?, 1, ?, ?)').run(id, i, a));
  });
  return id;
}

/** Inserts a version-1 comment through the guards. Returns its id. */
export function newComment(db: DatabaseSync, o: { post: string; author: string; parent?: string | null; body?: string; id?: string }): string {
  const id = o.id ?? `co-${hex16()}`;
  db.prepare(
    `INSERT INTO post_comments (id, post_id, parent_id, author_account_id, body, status, version, outcome, rule_ids, rules_version, client_id, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'visible', 1, 'pass', '[]', ?, ?, ?, ?)`,
  ).run(id, o.post, o.parent ?? null, o.author, o.body ?? '测试评论（虚构）', COMMUNITY_SCREENING_VERSION, uuid(), NOW, NOW);
  return id;
}

export const count = (db: DatabaseSync, table: string) => (db.prepare(`SELECT count(*) AS n FROM ${table}`).get() as { n: number }).n;
