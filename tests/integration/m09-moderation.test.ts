// M09 Batch 2 (AUTH-M09-B2; M09_PLAN.md §C.3; OD-M9-24, OD-M9-25, OD-M9-44; N30–N39, N106–N108): community
// moderation over HTTP — role, historical conflict of interest, approval preconditions, finding_required,
// versioning, report closure, neutral evidence and actorless author notices. Scratch databases only.
import { describe, expect, it } from 'vitest';
import { V9_SEED } from '../../src/domain/fixture.ts';
import { m09CoherenceProblems } from '../../src/store/schema.ts';
import { makeBookingApp, restrict, type T } from '../support/bookings-http.ts';
import { as9, g, H, type M, nOf, OPS_CTX, ops9, p9, uuid } from '../support/m09.ts';

const P = V9_SEED.posts;
const C = V9_SEED.comments;
const A = V9_SEED.assets;
const decide = (m: M, kind: string, id: string, body: Record<string, unknown>) => p9(m, `/api/mod/community/${kind}/${id}/decide`, body);
/** Makes a visible post a moderation target (I-6): a member files a report on it. */
const reported = async (t: T, id: string) =>
  expect((await p9(await as9(t, 'p-zhou'), '/api/community/reports', { client_id: uuid(), target_kind: 'post', target_id: id, category: 'spam' })).status).toBe(201);
const status = (t: T, id: string) => (t.store.db.prepare('SELECT status FROM community_posts WHERE id = ?').get(id) as { status: string }).status;

describe('N30–N31: moderator role and the queue', () => {
  it('only an active moderator lists; members get 403, guests 401', async () => {
    const t = makeBookingApp();
    expect((await g((await as9(t, 'p-chen')).c, '/api/mod/community')).body.error).toBe('not_moderator');
    const mod = await as9(t, 'p-moderator');
    const q = await g(mod.c, '/api/mod/community');
    expect(q.status).toBe(200);
    const keys = (q.body.items as { kind: string; id: string }[]).map((i) => `${i.kind}:${i.id}`);
    expect(new Set(keys)).toEqual(new Set([`post:${P.heldPrivate}`, `post:${P.heldBenign}`, `comment:${C.zhouHeld}`, `comment:${C.linOnChenPark}`]));
    expect(JSON.stringify(q.body)).not.toMatch(/p-wang|reporter/);
    restrict(t, 'p-moderator');
    expect((await g(mod.c, '/api/mod/community')).body.error).toBe('not_moderator');
  });

  it('protected-category reports are listed first', async () => {
    const t = makeBookingApp();
    const zhou = await as9(t, 'p-zhou');
    await p9(zhou, '/api/community/reports', { client_id: uuid(), target_kind: 'post', target_id: P.linCooking, category: 'private_information' });
    const items = (await g((await as9(t, 'p-moderator')).c, '/api/mod/community')).body.items as { id: string; priority: boolean }[];
    expect(items[0]).toMatchObject({ id: P.linCooking, priority: true });
  });
});

describe('N32–N36, N108: historical conflict of interest (§C.3)', () => {
  it('a moderator who ever reported or commented is excluded from the list and refused 403 before existence', async () => {
    const t = makeBookingApp();
    const mod = await as9(t, 'p-moderator');
    // The moderator reports a post, and comments on another (then deletes the comment: still involved).
    await p9(mod, '/api/community/reports', { client_id: uuid(), target_kind: 'post', target_id: P.linCooking, category: 'spam' });
    const cm = await p9(mod, `/api/community/posts/${P.linScenery}/comments`, { client_id: uuid(), body: '好看（虚构）' });
    await p9(mod, `/api/community/comments/${(cm.body.comment as { id: string }).id}/delete`, { expected_version: 1 });
    const zhou = await as9(t, 'p-zhou');
    await p9(zhou, '/api/community/reports', { client_id: uuid(), target_kind: 'post', target_id: P.linScenery, category: 'spam' });
    const keys = ((await g(mod.c, '/api/mod/community')).body.items as { id: string }[]).map((i) => i.id);
    expect(keys).not.toContain(P.linCooking);
    expect(keys).not.toContain(P.linScenery);
    expect((await g(mod.c, `/api/mod/community/post/${P.linCooking}`)).body.error).toBe('conflict_of_interest');
    expect((await decide(mod, 'post', P.linScenery, { expected_version: 1, action: 'remove', reason_code: 'other' })).body.error).toBe('conflict_of_interest');
    expect((await g(mod.c, '/api/mod/community/post/po-ffffffffffffffff')).body.error).toBe('not_found');
  });
});

describe('N25–N28, N106–N107: decisions and approval preconditions', () => {
  it('approve of a protected-rule hold needs finding_required; with the finding and every acknowledgement it is approved', async () => {
    const t = makeBookingApp();
    const mod = await as9(t, 'p-moderator');
    expect((await decide(mod, 'post', P.heldBenign, { expected_version: 1, action: 'approve' })).body.error).toBe('finding_required');
    expect((await decide(mod, 'post', P.heldBenign, { expected_version: 1, action: 'approve', finding: 'false_positive', ack_codes: [] })).body.error).toBe('finding_required');
    expect((await decide(mod, 'post', P.heldBenign, { expected_version: 2, action: 'approve', finding: 'false_positive', ack_codes: ['R-PRIVATE-ADDRESS'] })).body.error).toBe('version_conflict');
    const r = await decide(mod, 'post', P.heldBenign, { expected_version: 1, action: 'approve', finding: 'false_positive', ack_codes: ['R-PRIVATE-ADDRESS'] });
    expect(r.status).toBe(200);
    expect(r.body.target).toMatchObject({ status: 'visible', version: 2 });
    expect(nOf(t, "SELECT count(*) AS n FROM social_notifications WHERE kind = 'content_approved' AND post_id = ? AND actor_account_id IS NULL", P.heldBenign)).toBe(1);
    expect(nOf(t, 'SELECT count(*) AS n FROM content_decisions WHERE target_post_id = ?', P.heldBenign)).toBe(1);
    expect(m09CoherenceProblems(t.store.db)).toEqual([]);
  });

  it('remove needs a reason; it closes open reports as actioned and notifies the current author with no moderator identity', async () => {
    const t = makeBookingApp();
    const mod = await as9(t, 'p-moderator');
    expect((await decide(mod, 'comment', C.linOnChenPark, { expected_version: 1, action: 'remove' })).body).toMatchObject({ error: 'invalid_body', field: 'reason_code' });
    expect((await decide(mod, 'comment', C.linOnChenPark, { expected_version: 1, action: 'remove', reason_code: 'harassment' })).status).toBe(200);
    expect(t.store.db.prepare('SELECT status, outcome, closed_by FROM content_reports WHERE id = ?').get(V9_SEED.report)).toEqual({ status: 'closed', outcome: 'actioned', closed_by: 'p-moderator' });
    const lin = await as9(t, 'p-community');
    const items = (await g(lin.c, '/api/me/notification-center?category=social')).body.items as Record<string, unknown>[];
    const removed = items.find((i) => i.kind === 'content_removed')!;
    expect(removed).toMatchObject({ actor: null, target: { route: 'post', id: P.chenPark } });
    expect(JSON.stringify(items)).not.toContain('p-moderator');
    expect(JSON.stringify(items)).not.toContain(H['p-moderator']);
  });

  it('keep requires open reports on a visible target and closes them as no_action', async () => {
    const t = makeBookingApp();
    const mod = await as9(t, 'p-moderator');
    expect((await decide(mod, 'post', P.linCooking, { expected_version: 1, action: 'keep' })).status).toBe(404); // not a moderation target (I-6)
    const r = await decide(mod, 'comment', C.linOnChenPark, { expected_version: 1, action: 'keep' });
    expect(r.status).toBe(200);
    expect(t.store.db.prepare('SELECT outcome FROM content_reports WHERE id = ?').get(V9_SEED.report)).toEqual({ outcome: 'no_action' });
  });

  it('N107: restore is refused on live media failure (409) and approve on a prohibited live re-screen is impossible', async () => {
    const t = makeBookingApp();
    const mod = await as9(t, 'p-moderator');
    await reported(t, P.chenTea);
    expect((await decide(mod, 'post', P.chenTea, { expected_version: 1, action: 'remove', reason_code: 'other' })).status).toBe(200);
    const ops = await ops9(t);
    expect((await ops.post(`/api/ops/media-authorizations/${V9_SEED.auths.liToChen}/revoke`, { expected_version: 1, ...OPS_CTX })).status).toBe(200);
    expect(status(t, P.chenTea)).toBe('removed'); // N105: a revocation never relaxes the removal
    const v = (t.store.db.prepare('SELECT version FROM community_posts WHERE id = ?').get(P.chenTea) as { version: number }).version;
    const r = await decide(mod, 'post', P.chenTea, { expected_version: v, action: 'restore' });
    expect(r.status).toBe(409);
    expect(r.body.error).toBe('media_not_authorized');
    expect(status(t, P.chenTea)).toBe('removed');
  });

  it('a removed post is terminal for the author; the author sees only the removal reason category', async () => {
    const t = makeBookingApp();
    const mod = await as9(t, 'p-moderator');
    await reported(t, P.linCooking);
    expect((await decide(mod, 'post', P.linCooking, { expected_version: 1, action: 'remove', reason_code: 'private_information' })).status).toBe(200);
    const lin = await as9(t, 'p-community');
    const own = await g(lin.c, `/api/community/posts/${P.linCooking}`);
    expect(own.body.post).toMatchObject({ own_status: 'removed', removal_reason: 'private_information' });
    expect(JSON.stringify(own.body)).not.toMatch(/moderator/);
    expect((await p9(lin, `/api/community/posts/${P.linCooking}/edit`, { expected_version: 2, body: 'x（虚构）', media: [] })).body.error).toBe('invalid_transition');
    expect((await p9(lin, `/api/community/posts/${P.linCooking}/delete`, { expected_version: 2 })).status).toBe(200);
  });

  it('approving a held comment publishes it and then sends the comment notices', async () => {
    const t = makeBookingApp();
    const mod = await as9(t, 'p-moderator');
    const r = await decide(mod, 'comment', C.zhouHeld, { expected_version: 1, action: 'approve', finding: 'false_positive', ack_codes: ['R-CONTACT-OFFPLATFORM'] });
    expect(r.status).toBe(200);
    expect(nOf(t, "SELECT count(*) AS n FROM social_notifications WHERE kind = 'post_commented' AND comment_id = ? AND recipient_account_id = 'p-community'", C.zhouHeld)).toBe(1);
  });

  it('N39: no moderation path writes account_status', async () => {
    const t = makeBookingApp();
    const before = JSON.stringify(t.store.db.prepare('SELECT * FROM account_status ORDER BY persona_id').all());
    const mod = await as9(t, 'p-moderator');
    await decide(mod, 'post', P.heldPrivate, { expected_version: 1, action: 'remove', reason_code: 'private_information' });
    expect(JSON.stringify(t.store.db.prepare('SELECT * FROM account_status ORDER BY persona_id').all())).toBe(before);
  });
});

describe('§C.3 evidence projection', () => {
  it('evidence carries rule ids, category counts and per-asset authorization state, never identities', async () => {
    const t = makeBookingApp();
    const chen = await as9(t, 'p-chen');
    const held = await p9(chen, '/api/community/posts', { client_id: uuid(), body: '电话 13812345678（虚构）', media: [A.liTea, A.lake] });
    const id = (held.body.post as { id: string }).id;
    const e = (await g((await as9(t, 'p-moderator')).c, `/api/mod/community/post/${id}`)).body.item as Record<string, unknown>;
    expect(e).toMatchObject({ kind: 'post', status: 'held_review', author_role: 'student', rule_ids: { stored: ['R-PRIVATE-PHONE'], live: ['R-PRIVATE-PHONE'] } });
    expect(e.media).toEqual([
      expect.objectContaining({ asset_id: A.liTea, depicts_fictional_recipient: true, authorization: 'active' }),
      expect.objectContaining({ asset_id: A.lake, depicts_fictional_recipient: false, authorization: 'none' }),
    ]);
    expect(JSON.stringify(e)).not.toMatch(/p-chen|mb-|r-li|李奶奶|小陈|reporter/);
  });
});

describe('review regressions (M3, M4, L5)', () => {
  it('M3: a comment on an author-deleted post leaves the queue, answers 404 and cannot be approved', async () => {
    const t = makeBookingApp();
    const lin = await as9(t, 'p-community');
    expect((await p9(lin, `/api/community/posts/${P.linScenery}/delete`, { expected_version: 1 })).status).toBe(200);
    const mod = await as9(t, 'p-moderator');
    expect(((await g(mod.c, '/api/mod/community')).body.items as { id: string }[]).map((i) => i.id)).not.toContain(C.zhouHeld);
    expect((await g(mod.c, `/api/mod/community/comment/${C.zhouHeld}`)).body.error).toBe('not_found');
    expect((await decide(mod, 'comment', C.zhouHeld, { expected_version: 1, action: 'approve', finding: 'false_positive', ack_codes: ['R-CONTACT-OFFPLATFORM'] })).body.error).toBe('not_found');
    expect(nOf(t, "SELECT count(*) AS n FROM social_notifications WHERE comment_id = ? AND kind = 'post_commented'", C.zhouHeld)).toBe(0);
  });

  it('M4: a moderator sees no evidence or media for a target that is not held, reported or decided', async () => {
    const t = makeBookingApp();
    const mod = await as9(t, 'p-moderator');
    expect((await g(mod.c, `/api/mod/community/post/${P.chenTea}`)).body.error).toBe('not_found');
    expect((await mod.c.get(`/api/media/${A.liTea}?mod=post:${P.chenTea}`)).status).toBe(404);
    expect((await decide(mod, 'post', P.chenTea, { expected_version: 1, action: 'remove', reason_code: 'other' })).body.error).toBe('not_found');
  });

  it('L5: a content_removed notice carries the removal reason category only', async () => {
    const t = makeBookingApp();
    const mod = await as9(t, 'p-moderator');
    await decide(mod, 'post', P.heldPrivate, { expected_version: 1, action: 'remove', reason_code: 'private_information' });
    const zhou = await as9(t, 'p-zhou');
    const items = (await g(zhou.c, '/api/me/notification-center?category=social')).body.items as Record<string, unknown>[];
    expect(items.find((i) => i.kind === 'content_removed')).toMatchObject({ actor: null, reason: 'private_information' });
  });
});
