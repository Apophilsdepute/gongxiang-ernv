// M09 Batch 1 T2/T3 (AUTH-M09-B1; M09_PLAN.md §E.3): reset restores the fifteen community tables to the
// fixture-v9 seeds through the ordinary guards, keeps the accepted audited-checksum meaning, verifies the
// separate M09 checksum and coherence, and leaves the database unchanged on any failure. Scratch only.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { checksum } from '../../src/domain/checksum.ts';
import { V9_SEED, v9CommunitySeeds } from '../../src/domain/fixture.ts';
import { resetToFixture } from '../../src/store/reset.ts';
import { m09CoherenceProblems } from '../../src/store/schema.ts';
import { databaseFingerprint } from '../../src/store/upgrade.ts';
import { count, LATER, newComment, newPost, type Scratch, scratchStore } from '../support/m09.ts';

let s: Scratch;
beforeEach(() => {
  s = scratchStore('gx-m09-reset-');
});
afterEach(() => s.done());

const P = V9_SEED.posts;
function mutate(): void {
  const id = newPost(s.db, { author: 'p-zhou', body: '运行时帖子（虚构）' });
  newComment(s.db, { post: id, author: 'p-chen' });
  s.db.prepare("UPDATE post_likes SET active = 0, updated_at = ? WHERE post_id = ? AND account_id = 'p-chen'").run(LATER, P.wangMahjong);
  s.db.prepare("UPDATE community_posts SET status = 'deleted', version = 2, updated_at = ? WHERE id = ?").run(LATER, P.chenTea);
  s.db.prepare("UPDATE social_notifications SET read_at = ? WHERE read_at IS NULL AND recipient_account_id = 'p-chen'").run(LATER);
}

describe('reset with the M09 tables', () => {
  it('removes runtime community rows, restores the seeds, keeps the coherence rules and audits once', () => {
    mutate();
    expect(count(s.db, 'community_posts')).toBe(10);
    const audits = count(s.db, 'audit_events');
    const r = resetToFixture(s.store, { actor: 'operator' });
    expect(r.fixtureVersion).toBe('fixture-v11');
    expect(checksum(s.store.dumpM09Tables())).toBe(checksum(v9CommunitySeeds()));
    expect(m09CoherenceProblems(s.db)).toEqual([]);
    expect(count(s.db, 'audit_events')).toBe(audits + 1);
    const detail = JSON.parse((s.db.prepare("SELECT detail FROM audit_events WHERE operation = 'demo_reset' ORDER BY seq DESC").get() as { detail: string }).detail);
    expect(detail.fixture_version).toBe('fixture-v11');
    // Reset is repeatable and idempotent in content.
    const after = checksum(s.store.dumpM09Tables());
    resetToFixture(s.store, { actor: 'operator' });
    expect(checksum(s.store.dumpM09Tables())).toBe(after);
  });

  it('an M09 tamper after restore (inside the transaction) aborts the reset and changes nothing', () => {
    mutate();
    const fp = databaseFingerprint(s.db);
    expect(() =>
      resetToFixture(s.store, {
        actor: 'operator',
        afterRestore: () => {
          s.db.prepare("UPDATE post_likes SET active = 0, updated_at = ? WHERE post_id = ? AND account_id = 'p-community'").run(LATER, P.wangMahjong);
        },
      }),
    ).toThrow(/M09 checksum mismatch/);
    expect(databaseFingerprint(s.db)).toBe(fp);
  });

  it('an M09 coherence violation after restore aborts the reset and changes nothing', () => {
    const fp = databaseFingerprint(s.db);
    expect(() =>
      resetToFixture(s.store, {
        actor: 'operator',
        afterRestore: () => {
          s.db.prepare("INSERT INTO meta (key, value) VALUES ('m09_catalogue_seed', 'seeding')").run();
        },
      }),
    ).toThrow(/M09 coherence check failed/);
    expect(databaseFingerprint(s.db)).toBe(fp);
  });
});
