// M09 Batch 2 (AUTH-M09-B2; M09_PLAN.md §E.5; N57–N59): genuine concurrency. Every racer is a worker thread
// with its own connection, released together from a barrier; BEGIN IMMEDIATE serializes them and media
// authorization, visibility and versions are re-read inside each transaction. Scratch databases only.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Worker } from 'node:worker_threads';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { V8_MEMBER_HANDLES, V9_SEED } from '../../src/domain/fixture.ts';
import { openStore, type Store } from '../../src/store/db.ts';
import { foreignKeyViolations, m09CoherenceProblems } from '../../src/store/schema.ts';
import { NOW } from '../support/bookings.ts';

const RACE_TIMEOUT = 60_000; // explicit per-test budget for worker races (as in the accepted M07/M08 suites)
const P = V9_SEED.posts;
const A = V9_SEED.assets;
const AU = V9_SEED.auths;
let dir: string;
let store: Store;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'gx-m09-race-'));
  store = openStore(dir);
  store.close();
});
afterEach(() => {
  if (store.db.isOpen) store.close();
  rmSync(dir, { recursive: true, force: true });
});

type R = { ok: boolean; error?: string; replay?: boolean; refused?: string; post?: { id: string }; withdrawn?: number; authorization?: { id: string } };
const WORKER = new URL('../support/m09-race-worker.ts', import.meta.url);
async function race(jobs: Record<string, unknown>[]): Promise<R[]> {
  const barrier = new SharedArrayBuffer(8);
  const flag = new Int32Array(barrier);
  const workers = jobs.map((j) => new Worker(WORKER, { workerData: { nowMs: NOW.getTime(), args: {}, ...j, dataDir: dir, barrier } }));
  const results = workers.map((w) => new Promise<R>((res, rej) => (w.once('message', res), w.once('error', rej))));
  const deadline = Date.now() + 20_000;
  while (Atomics.load(flag, 1) < jobs.length && Date.now() < deadline) await new Promise((r) => setTimeout(r, 5));
  Atomics.store(flag, 0, 1);
  Atomics.notify(flag, 0);
  const out = await Promise.all(results);
  await Promise.all(workers.map((w) => w.terminate()));
  return out;
}
const reopen = () => (store = openStore(dir));
const coherent = () => {
  expect(m09CoherenceProblems(store.db)).toEqual([]);
  expect(foreignKeyViolations(store.db)).toEqual([]);
};
const k = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

describe('N57–N59: media races', () => {
  it('publish vs revoke: either the post is refused, or it committed first and was withdrawn; never served revoked media', async () => {
    const rs = await race([
      { op: 'create', actorId: 'p-chen', args: { clientId: k(1), body: '新照片（虚构）', media: [A.wangPark] } },
      { op: 'revoke', actorId: 'p-wang', args: { id: AU.wangToChen, version: 1 } },
    ]);
    reopen();
    const [pub, rev] = rs as [R, R];
    expect(rev.ok).toBe(true);
    if (pub.ok) {
      const row = store.db.prepare('SELECT media_withdrawn_at FROM community_posts WHERE id = ?').get(pub.post!.id) as { media_withdrawn_at: string | null };
      expect(row.media_withdrawn_at).not.toBeNull();
      expect(rev.withdrawn).toBe(2);
    } else {
      expect(pub.error).toBe('media_not_authorized');
      expect(rev.withdrawn).toBe(1);
    }
    coherent();
  }, RACE_TIMEOUT);

  it('two grants for the same pair with different keys: exactly one active authorization', async () => {
    const v = (n: number) => ({ clientId: k(n), recipientId: 'r-wang', publisherHandle: V8_MEMBER_HANDLES['p-zhou']!, kinds: '["photo"]', scope: 'all_depicting_at_grant', assetIds: undefined });
    const rs = await race([
      { op: 'grant', actorId: 'p-wang', args: { v: v(2) } },
      { op: 'grant', actorId: 'p-wang', args: { v: v(3) } },
    ]);
    reopen();
    expect(rs.filter((r) => r.ok)).toHaveLength(1);
    expect(rs.find((r) => !r.ok)!.error).toBe('authorization_exists');
    expect(store.db.prepare("SELECT count(*) AS n FROM media_authorizations WHERE recipient_id = 'r-wang' AND publisher_account_id = 'p-zhou' AND status = 'active'").get()).toEqual({ n: 1 });
    coherent();
  }, RACE_TIMEOUT);

  it('six identical creates with one key: one post, the others replay', async () => {
    const rs = await race(Array.from({ length: 6 }, () => ({ op: 'create', actorId: 'p-zhou', args: { clientId: k(4), body: '同一条（虚构）', media: [] } })));
    reopen();
    expect(rs.every((r) => r.ok)).toBe(true);
    expect(rs.filter((r) => !r.replay)).toHaveLength(1);
    expect(store.db.prepare("SELECT count(*) AS n FROM community_posts WHERE author_account_id = 'p-zhou' AND client_id = ?").get(k(4))).toEqual({ n: 1 });
    coherent();
  }, RACE_TIMEOUT);
});

describe('version races', () => {
  it('edit vs moderator decision on the same held post: exactly one wins; the other gets version_conflict', async () => {
    const rs = await race([
      { op: 'edit', actorId: 'p-li-daughter', args: { id: P.heldBenign, version: 1, body: '书法交流（虚构）', media: [] } },
      { op: 'decide', actorId: 'p-moderator', args: { id: P.heldBenign, version: 1, action: 'remove', reason: 'other' } },
    ]);
    reopen();
    expect(rs.filter((r) => r.ok)).toHaveLength(1);
    expect(rs.find((r) => !r.ok)!.error).toBe('version_conflict');
    coherent();
  }, RACE_TIMEOUT);

  it('like vs delete: the like is refused after the delete, or recorded before it; the deleted post has no visible notice target', async () => {
    const rs = await race([
      { op: 'like', actorId: 'p-zhou', args: { id: P.linCooking } },
      { op: 'delete', actorId: 'p-community', args: { id: P.linCooking, version: 1 } },
    ]);
    reopen();
    expect(rs[1]!.ok).toBe(true);
    if (!rs[0]!.ok) expect(rs[0]!.error).toBe('post_not_found');
    expect(store.db.prepare('SELECT status FROM community_posts WHERE id = ?').get(P.linCooking)).toEqual({ status: 'deleted' });
    coherent();
  }, RACE_TIMEOUT);
});
