// M09 Batch 1 T3 (AUTH-M09-B1; M09_PLAN.md §E.1, N114–N126): the fixture-v9 structural guards. Every
// statement runs on a scratch fixture-v9 database through the ordinary connection (no bypass): catalogue
// immutability, publication eligibility (N126), authorization rules, legal post/comment transitions,
// the two-key report and decision targets (N114), notification kind shapes (N120), notice reads, deletion
// only under the reset lock, and the parent/child delete order. Scratch databases only.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { V9_SEED, V9_TABLES } from '../../src/domain/fixture.ts';
import { MEDIA_CATALOG } from '../../src/domain/media-catalog.ts';
import { CATALOGUE_SEED_META_KEY, deleteFixtureRows, m09CoherenceProblems } from '../../src/store/schema.ts';
import { COMMUNITY_SCREENING_VERSION } from '../../src/domain/community-screening.ts';
import { count, hex16, LATER, newComment, newPost, NOW, type Scratch, scratchStore, tx, uuid } from '../support/m09.ts';

let s: Scratch;
beforeEach(() => {
  s = scratchStore();
});
afterEach(() => s.done());

const A = V9_SEED.assets;
const P = V9_SEED.posts;
const run = (sql: string, ...args: (string | number | null)[]) => s.db.prepare(sql).run(...args);
const authRow = (o: Partial<Record<string, string | number | null>> = {}) => {
  const r: Record<string, string | number | null> = {
    id: `pa-${hex16()}`,
    recipient_id: 'r-wang',
    publisher_account_id: 'p-zhou',
    kinds: '["photo"]',
    visibility_scope: 'community_demo',
    media_scope: 'selected',
    asset_count: 1,
    status: 'active',
    granted_via: 'recipient_self',
    grantor_account_id: 'p-wang',
    client_id: uuid(),
    revoked_via: null,
    revoked_by_account_id: null,
    granted_at: NOW,
    revoked_at: null,
    version: 1,
    mock_evidence: '模拟授权 · 非真实同意书',
    ...o,
  };
  const cols = Object.keys(r);
  run(`INSERT INTO media_authorizations (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, ...cols.map((c) => r[c]!));
  return r.id as string;
};

describe('catalogue (§C.2a)', () => {
  it('media assets and subjects are inserted only by seed, migration or reset, and are immutable', () => {
    expect(() => run("INSERT INTO media_assets (id, kind, depicts_identifiable) VALUES ('ma-ffffffffffffffff', 'photo', 0)")).toThrow(/catalogue data/);
    expect(() => run("INSERT INTO media_asset_subjects (asset_id, recipient_id) VALUES (?, 'r-li')", A.lake)).toThrow(/invalid media asset subject/);
    expect(() => run('UPDATE media_assets SET depicts_identifiable = 0 WHERE id = ?', A.wangPark)).toThrow(/immutable/);
    expect(() => run('DELETE FROM media_asset_subjects WHERE asset_id = ?', A.wangPark)).toThrow(/only by the fixture reset/);
    expect(count(s.db, 'media_assets')).toBe(MEDIA_CATALOG.length);
  });

  it('the catalogue seed marker is never committed, and a committed marker is an M09 coherence violation', () => {
    expect(s.db.prepare('SELECT count(*) AS n FROM meta WHERE key = ?').get(CATALOGUE_SEED_META_KEY)).toEqual({ n: 0 });
    run('INSERT INTO meta (key, value) VALUES (?, ?)', CATALOGUE_SEED_META_KEY, 'seeding');
    expect(m09CoherenceProblems(s.db)).toContain(`catalogue_seed_marker_left:${CATALOGUE_SEED_META_KEY}`);
  });
});

describe('media authorization (§C.2, OD-M9-18/19/41)', () => {
  it('recipient_self needs a grantor; OPS simulation needs none; one active authorization per pair', () => {
    expect(() => authRow({ grantor_account_id: null })).toThrow();
    expect(() => authRow({ granted_via: 'ops_simulated_recipient' })).toThrow();
    // r-li has no self account: recipient_self is refused; r-wang has one: the OPS simulation is refused.
    expect(() => authRow({ recipient_id: 'r-li', grantor_account_id: 'p-li-daughter' })).toThrow(/invalid media authorization/);
    expect(() =>
      authRow({
        granted_via: 'ops_simulated_recipient',
        grantor_account_id: null,
      }),
    ).toThrow(/invalid media authorization/);
    // A family manager can never be the grantor.
    expect(() => authRow({ grantor_account_id: 'p-li-daughter' })).toThrow(/invalid media authorization/);
    authRow();
    expect(() => authRow()).toThrow(); // second active authorization for (r-wang, p-zhou)
  });

  it('pinned assets must depict the recipient; revocation happens once, by an allowed party', () => {
    const id = authRow();
    expect(() => run('INSERT INTO media_authorization_assets (authorization_id, asset_id) VALUES (?, ?)', id, A.liTea)).toThrow(/depicting its recipient/);
    expect(() => run('INSERT INTO media_authorization_assets (authorization_id, asset_id) VALUES (?, ?)', id, A.lake)).toThrow(/depicting its recipient/);
    run('INSERT INTO media_authorization_assets (authorization_id, asset_id) VALUES (?, ?)', id, A.wangPark);
    // A manager withdrawal for r-wang by someone who is not her active manager is refused.
    expect(() =>
      run(
        "UPDATE media_authorizations SET status = 'revoked', revoked_via = 'manager_withdrawal', revoked_by_account_id = 'p-chen', revoked_at = ?, version = 2 WHERE id = ?",
        LATER,
        id,
      ),
    ).toThrow(/revoked, once, by an allowed party/);
    run(
      "UPDATE media_authorizations SET status = 'revoked', revoked_via = 'recipient_self', revoked_by_account_id = 'p-wang', revoked_at = ?, version = 2 WHERE id = ?",
      LATER,
      id,
    );
    expect(() =>
      run(
        "UPDATE media_authorizations SET status = 'active', revoked_via = NULL, revoked_by_account_id = NULL, revoked_at = NULL, version = 1 WHERE id = ?",
        id,
      ),
    ).toThrow();
    expect(() => run('INSERT INTO media_authorization_assets (authorization_id, asset_id) VALUES (?, ?)', id, A.wangMahjong)).toThrow();
  });

  it('N126: an identifiable asset is attached only under an active authorization for that author', () => {
    // p-zhou holds no authorization for r-wang.
    expect(() => newPost(s.db, { author: 'p-zhou', media: [A.wangPark] })).toThrow(/media not authorized/);
    expect(count(s.db, 'community_posts')).toBe(9); // the failed post rolled back with its media
    // p-chen holds the seeded r-wang authorization for exactly A.wangPark (not A.wangMahjong).
    expect(() => newPost(s.db, { author: 'p-chen', media: [A.wangMahjong] })).toThrow(/media not authorized/);
    newPost(s.db, { author: 'p-chen', media: [A.wangPark, A.lake] });
    // Revoked: the revoked r-wang → p-community authorization no longer allows A.wangMahjong.
    expect(() => newPost(s.db, { author: 'p-community', media: [A.wangMahjong] })).toThrow(/media not authorized/);
    // Assets depicting no one always pass.
    newPost(s.db, { author: 'p-zhou', media: [A.cooking] });
  });

  it('review M1 (OD-M9-41): the pin set is fixed at grant — no later widening, no pin of an unauthorized kind', () => {
    const pin = (auth: string, asset: string) => run('INSERT INTO media_authorization_assets (authorization_id, asset_id) VALUES (?, ?)', auth, asset);
    // The seeded selected r-wang → p-chen authorization declared one asset and pinned it: nothing can be added.
    expect(() => pin(V9_SEED.auths.wangToChen, A.wangMahjong)).toThrow(/declared assets/);
    expect(() => newPost(s.db, { author: 'p-chen', media: [A.wangMahjong] })).toThrow(/media not authorized/);
    // The declared count cannot be raised afterwards.
    expect(() => run('UPDATE media_authorizations SET asset_count = 2 WHERE id = ?', V9_SEED.auths.wangToChen)).toThrow(/only ever revoked/);
    // A photo-only authorization never pins a video asset.
    const id = authRow({ asset_count: 2 });
    const video = MEDIA_CATALOG.find((e) => e.kind === 'video' && e.subjects.includes('r-wang'))!.id;
    expect(() => pin(id, video)).toThrow(/authorized kind/);
    // An under-filled declaration is an M09 coherence violation.
    pin(id, A.wangPark);
    expect(m09CoherenceProblems(s.db)).toContain(`authorization_pin_count_mismatch:${id}`);
  });

  it('review M2 (N125): media cannot be appended to a published revision or to a deleted post', () => {
    // Revision 1 of a published post declared its media; nothing can be appended later, even a public asset.
    expect(() => run('INSERT INTO post_media (post_id, rev, position, asset_id) VALUES (?, 1, 1, ?)', P.chenPark, A.lake)).toThrow(/media not authorized/);
    expect(() => run('INSERT INTO post_media (post_id, rev, position, asset_id) VALUES (?, 1, 0, ?)', P.wangMahjong, A.lake)).toThrow(/media not authorized/);
    expect(() => run('INSERT INTO post_media (post_id, rev, position, asset_id) VALUES (?, 1, 0, ?)', P.zhouDeleted, A.lake)).toThrow(/media not authorized/);
    // A revision declaring no media (the edit that clears a withdrawal) can never receive the withdrawn asset.
    expect(() =>
      tx(s.db, () => {
        run(
          "INSERT INTO post_revisions (post_id, rev, body, outcome, rule_ids, rules_version, media_count, created_at) VALUES (?, 2, '去掉照片（虚构）', 'pass', '[]', ?, 0, ?)",
          P.linWithdrawn,
          COMMUNITY_SCREENING_VERSION,
          LATER,
        );
        run('INSERT INTO post_media (post_id, rev, position, asset_id) VALUES (?, 2, 0, ?)', P.linWithdrawn, A.wangMahjong);
      }),
    ).toThrow(/media not authorized/);
    expect(m09CoherenceProblems(s.db)).toEqual([]);
  });
});

describe('posts and comments (§C.1)', () => {
  it('a post changes only by a legal transition; deleted is terminal; removal needs a decision', () => {
    const id = newPost(s.db, { author: 'p-zhou' });
    expect(() => run("UPDATE community_posts SET status = 'removed', version = 2, updated_at = ? WHERE id = ?", LATER, id)).toThrow(/legal transition/);
    expect(() => run("UPDATE community_posts SET author_account_id = 'p-chen' WHERE id = ?", id)).toThrow(/legal transition/);
    expect(() => run('UPDATE community_posts SET media_withdrawn_at = ?, version = 2, updated_at = ? WHERE id = ?', LATER, LATER, id)).toThrow(
      /legal transition/,
    );
    run("UPDATE community_posts SET status = 'deleted', version = 2, updated_at = ? WHERE id = ?", LATER, id);
    expect(() => run("UPDATE community_posts SET status = 'visible', version = 3, updated_at = ? WHERE id = ?", LATER, id)).toThrow(/legal transition/);
  });

  it('a held post is not released by the author; withdrawal never changes the status', () => {
    expect(() => run("UPDATE community_posts SET status = 'visible', version = 2, updated_at = ? WHERE id = ?", LATER, P.heldPrivate)).toThrow(
      /legal transition/,
    );
    const w = s.db.prepare('SELECT status, media_withdrawn_at FROM community_posts WHERE id = ?').get(P.linWithdrawn) as {
      status: string;
      media_withdrawn_at: string;
    };
    expect(w.status).toBe('visible');
    expect(w.media_withdrawn_at).not.toBeNull();
  });

  it('revisions are append-only; a prohibited outcome is never stored', () => {
    expect(() => run("UPDATE post_revisions SET body = 'x' WHERE post_id = ?", P.wangMahjong)).toThrow(/append-only/);
    expect(() =>
      newPost(s.db, {
        author: 'p-zhou',
        outcome: 'hold_prohibited' as never,
        ruleIds: ['R-ESCORT-MEDICAL'],
      }),
    ).toThrow(/invalid post revision|CHECK constraint failed/);
    expect(() =>
      newPost(s.db, {
        author: 'p-zhou',
        outcome: 'pass',
        ruleIds: ['R-HARASS'],
      }),
    ).toThrow();
  });

  it('comments: one reply level on the same post; versioned transitions only', () => {
    const top = newComment(s.db, { post: P.wangMahjong, author: 'p-zhou' });
    const reply = newComment(s.db, {
      post: P.wangMahjong,
      author: 'p-chen',
      parent: top,
    });
    expect(() =>
      newComment(s.db, {
        post: P.wangMahjong,
        author: 'p-wang',
        parent: reply,
      }),
    ).toThrow(/invalid comment/);
    expect(() => newComment(s.db, { post: P.chenPark, author: 'p-wang', parent: top })).toThrow(/invalid comment/);
    expect(() => newComment(s.db, { post: P.zhouDeleted, author: 'p-wang' })).toThrow(/invalid comment/);
    // Review L7: no reply to a held, removed or deleted parent comment.
    expect(() => newComment(s.db, { post: P.linScenery, author: 'p-chen', parent: V9_SEED.comments.zhouHeld })).toThrow(/invalid comment/);
    expect(() => run("UPDATE post_comments SET body = 'edited' WHERE id = ?", top)).toThrow(/legal versioned transition/);
    run("UPDATE post_comments SET status = 'deleted', version = 2, updated_at = ? WHERE id = ?", LATER, top);
  });

  it('likes and follows only flip; no self-follow', () => {
    expect(() => run("INSERT INTO member_follows (follower_id, followee_id, active, updated_at) VALUES ('p-zhou', 'p-zhou', 1, ?)", NOW)).toThrow();
    expect(() => run("UPDATE post_likes SET account_id = 'p-zhou' WHERE post_id = ? AND account_id = 'p-chen'", P.wangMahjong)).toThrow(/only flips/);
    run("UPDATE post_likes SET active = 0, updated_at = ? WHERE post_id = ? AND account_id = 'p-chen'", LATER, P.wangMahjong);
    expect(() => run("INSERT INTO post_likes (post_id, account_id, active, updated_at) VALUES (?, 'p-zhou', 1, ?)", P.heldPrivate, NOW)).toThrow(
      /invalid like/,
    );
  });
});

describe('reports, decisions and notifications (N114, N120)', () => {
  const report = (post: string | null, comment: string | null, reporter = 'p-zhou') =>
    run(
      "INSERT INTO content_reports (id, target_post_id, target_comment_id, reporter_account_id, category, status, client_id, created_at, closed_at, closed_by, outcome) VALUES (?, ?, ?, ?, 'spam', 'open', ?, ?, NULL, NULL, NULL)",
      `cr-${hex16()}`,
      post,
      comment,
      reporter,
      uuid(),
      NOW,
    );

  it('N114: a report targets exactly one post or one comment; one open report per reporter and target', () => {
    expect(() => report(null, null)).toThrow();
    expect(() => report(P.wangMahjong, V9_SEED.comments.chenOnWang)).toThrow();
    report(P.wangMahjong, null);
    expect(() => report(P.wangMahjong, null)).toThrow();
    expect(() => report(P.wangMahjong, null, 'p-wang')).toThrow(/invalid content report/); // own content
    expect(() =>
      run("UPDATE content_reports SET status = 'closed', closed_at = ?, closed_by = 'p-moderator', outcome = 'no_action' WHERE id = ?", LATER, V9_SEED.report),
    ).toThrow(/closed once, with a decision/);
  });

  it('decisions are append-only, bind one target and need a reason to remove', () => {
    const d = (action: string, reason: string | null, post: string | null = P.heldPrivate, comment: string | null = null) =>
      run(
        "INSERT INTO content_decisions (id, target_post_id, target_comment_id, target_version, moderator_account_id, action, reason_code, finding, ack_codes, created_at) VALUES (?, ?, ?, 1, 'p-moderator', ?, ?, NULL, '[]', ?)",
        `cd-${hex16()}`,
        post,
        comment,
        action,
        reason,
        LATER,
      );
    expect(() => d('remove', null)).toThrow();
    expect(() => d('remove', 'private_information', P.heldPrivate, V9_SEED.comments.zhouHeld)).toThrow();
    expect(() => d('remove', 'private_information', P.heldPrivate, null)).not.toThrow();
    expect(() => run("UPDATE content_decisions SET reason_code = 'other'")).toThrow(/append-only/);
  });

  it('N120: notification shapes per kind; never to the actor; only marked read, once', () => {
    const notice = (kind: string, actor: string | null, post: string | null, comment: string | null, key: string, recipient = 'p-wang') =>
      run(
        'INSERT INTO social_notifications (id, recipient_account_id, kind, actor_account_id, post_id, comment_id, dedup_key, created_at, read_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL)',
        `sn-${hex16()}`,
        recipient,
        kind,
        actor,
        post,
        comment,
        key,
        LATER,
      );
    expect(() => notice('post_liked', null, P.wangMahjong, null, `like:${P.wangMahjong}:p-zhou`)).toThrow(
      /invalid social notification|CHECK constraint failed/,
    );
    expect(() => notice('post_liked', 'p-wang', P.wangMahjong, null, `like:${P.wangMahjong}:p-wang`)).toThrow(
      /invalid social notification|CHECK constraint failed/,
    );
    expect(() => notice('new_follower', 'p-zhou', P.wangMahjong, null, 'follow:p-zhou:p-wang')).toThrow(/invalid social notification|CHECK constraint failed/);
    expect(() => notice('content_held', 'p-zhou', P.wangMahjong, null, `held:${P.wangMahjong}:1`)).toThrow(
      /invalid social notification|CHECK constraint failed/,
    );
    expect(() => notice('post_liked', 'p-chen', P.wangMahjong, null, `like:${P.wangMahjong}:p-chen`)).toThrow(); // duplicate dedup key
    const id = s.db.prepare('SELECT id FROM social_notifications WHERE read_at IS NULL LIMIT 1').get() as { id: string };
    run('UPDATE social_notifications SET read_at = ? WHERE id = ?', LATER, id.id);
    expect(() => run('UPDATE social_notifications SET read_at = ? WHERE id = ?', '2026-11-26T00:00:00.000Z', id.id)).toThrow(/marked read, once/);
  });

  it('notice reads: own account only, insert-once', () => {
    const n = s.db.prepare('SELECT id, account_id FROM mock_notifications LIMIT 1').get() as { id: string; account_id: string } | undefined;
    if (!n) {
      // fixture-v9 seeds no M07 notices: the guard is exercised against a missing notification.
      expect(() => run("INSERT INTO notice_reads (notification_id, account_id, read_at) VALUES ('nt-0000000000000000', 'p-wang', ?)", NOW)).toThrow();
      return;
    }
    const other = n.account_id === 'p-wang' ? 'p-chen' : 'p-wang';
    expect(() => run('INSERT INTO notice_reads (notification_id, account_id, read_at) VALUES (?, ?, ?)', n.id, other, NOW)).toThrow(/own account/);
    run('INSERT INTO notice_reads (notification_id, account_id, read_at) VALUES (?, ?, ?)', n.id, n.account_id, NOW);
    expect(() => run('INSERT INTO notice_reads (notification_id, account_id, read_at) VALUES (?, ?, ?)', n.id, n.account_id, LATER)).toThrow();
  });
});

describe('deletion and order', () => {
  it('no M09 row is deleted outside the reset lock', () => {
    for (const t of V9_TABLES) {
      if (count(s.db, t) === 0) continue;
      expect(() => run(`DELETE FROM ${t}`), t).toThrow(/only by the fixture reset|insert-once/);
    }
  });

  it('under the reset lock, the delete order removes every M09 row children-first without a key violation', () => {
    expect(() =>
      tx(s.db, () => {
        run("INSERT INTO maintenance_lock (id, purpose) VALUES (1, 'fixture_reset')");
        deleteFixtureRows(s.db, [...V9_TABLES]);
        for (const t of V9_TABLES) expect(count(s.db, t), t).toBe(0);
        expect(s.db.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
        throw new Error('rollback');
      }),
    ).toThrow('rollback');
    expect(count(s.db, 'community_posts')).toBe(9);
  });
});
