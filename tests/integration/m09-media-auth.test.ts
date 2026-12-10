import { createHash } from 'node:crypto';
import { catalogEntry } from '../../src/domain/media-catalog.ts';
// M09 Batch 2 (AUTH-M09-B2; M09_PLAN.md §C.2, §C.2a, §D I-4, §D.1; AT-19, P-14; N40–N59, N96–N104, N105–N114):
// simulated standing media authorization, atomic takedown, the live media route (moderator evidence included)
// and the operator-generation guard. Scratch databases only.
import { describe, expect, it } from 'vitest';
import { V9_SEED } from '../../src/domain/fixture.ts';
import { m09CoherenceProblems } from '../../src/store/schema.ts';
import { makeBookingApp, operatorOnly, revokeLi, type T } from '../support/bookings-http.ts';
import { client } from '../support/client.ts';
import { as9, bound9, g, generation, H, type M, nOf, OPS_CTX, ops9, p9, uuid } from '../support/m09.ts';

const P = V9_SEED.posts;
const A = V9_SEED.assets;
const AU = V9_SEED.auths;
const guest = (t: T) => client(t.app);
const media = (t: T, c = guest(t), asset: string, q = '') => c.get(`/api/media/${asset}${q}`);
const postOf = (t: T, id: string) => t.store.db.prepare('SELECT status, media_withdrawn_at, version FROM community_posts WHERE id = ?').get(id) as { status: string; media_withdrawn_at: string | null; version: number };
const grantBody = (o: Record<string, unknown> = {}) => ({ client_id: uuid(), recipient_id: 'r-wang', publisher_handle: H['p-community'], kinds: ['photo'], media_scope: 'all_depicting_at_grant', ...o });
const coherent = (t: T) => expect(m09CoherenceProblems(t.store.db)).toEqual([]);

describe('N40–N47: who may grant (OD-M9-18)', () => {
  it('the recipient herself grants; the pin set is written and verified in the creation transaction', async () => {
    const t = makeBookingApp();
    const wang = await as9(t, 'p-wang');
    const r = await p9(wang, '/api/media-authorizations', grantBody());
    expect(r.status).toBe(201);
    const a = r.body.authorization as { id: string; status: string; granted_via: string; label: string; asset_titles: unknown[] };
    expect(a).toMatchObject({ status: 'active', granted_via: 'recipient_self' });
    expect(a.label).toMatch(/模拟/);
    expect(nOf(t, 'SELECT count(*) AS n FROM media_authorization_assets WHERE authorization_id = ?', a.id)).toBe(
      nOf(t, 'SELECT asset_count AS n FROM media_authorizations WHERE id = ?', a.id),
    );
    expect(nOf(t, 'SELECT asset_count AS n FROM media_authorizations WHERE id = ?', a.id)).toBeGreaterThan(0);
    coherent(t);
  });

  it('exact replay 200; another key while active 409 authorization_exists; reused key with other content 409', async () => {
    const t = makeBookingApp();
    const wang = await as9(t, 'p-wang');
    const body = grantBody();
    expect((await p9(wang, '/api/media-authorizations', body)).status).toBe(201);
    expect((await p9(wang, '/api/media-authorizations', body)).status).toBe(200);
    expect((await p9(wang, '/api/media-authorizations', grantBody())).body.error).toBe('authorization_exists');
    expect((await p9(wang, '/api/media-authorizations', { ...body, publisher_handle: H['p-zhou'] })).body.error).toBe('idempotency_key_reused');
    // L2: a selected-scope replay with other assets is a different request.
    const sel = grantBody({ publisher_handle: H['p-zhou'], media_scope: 'selected', asset_ids: [A.wangPark] });
    expect((await p9(wang, '/api/media-authorizations', sel)).status).toBe(201);
    expect((await p9(wang, '/api/media-authorizations', sel)).status).toBe(200);
    expect((await p9(wang, '/api/media-authorizations', { ...sel, asset_ids: [A.wangMahjong] })).body.error).toBe('idempotency_key_reused');
  });

  it('a manager can never grant; nor a stranger; nor a grant naming a moderator as publisher; selected scope is validated', async () => {
    const t = makeBookingApp();
    const daughter = await as9(t, 'p-li-daughter');
    expect((await p9(daughter, '/api/media-authorizations', grantBody({ recipient_id: 'r-li' }))).body.error).toBe('not_recipient_self');
    const zhou = await as9(t, 'p-zhou');
    expect((await p9(zhou, '/api/media-authorizations', grantBody())).body.error).toBe('not_recipient_self');
    const wang = await as9(t, 'p-wang');
    expect((await p9(wang, '/api/media-authorizations', grantBody({ publisher_handle: H['p-moderator'] }))).body.error).toBe('publisher_not_eligible');
    expect((await p9(wang, '/api/media-authorizations', grantBody({ media_scope: 'selected', asset_ids: [A.liTea] }))).body).toMatchObject({ error: 'invalid_body', field: 'asset_ids' });
    expect((await p9(wang, '/api/media-authorizations', grantBody({ media_scope: 'selected' }))).body.error).toBe('invalid_body');
    expect(nOf(t, 'SELECT count(*) AS n FROM media_authorizations')).toBe(3);
  });

  it('N56: no booking, consent or manager authorization implies a media authorization', async () => {
    const t = makeBookingApp();
    const daughter = await as9(t, 'p-li-daughter');
    expect((await p9(daughter, '/api/community/posts', { client_id: uuid(), body: '妈妈（虚构）', media: [A.liTea] })).body.error).toBe('media_not_authorized');
  });
});

describe('N48–N52, N105: revocation and atomic takedown', () => {
  it('the recipient revokes: the post is withdrawn atomically with a takedown, status unchanged, author notified; media stops', async () => {
    const t = makeBookingApp();
    expect((await media(t, guest(t), A.wangPark, `?post=${P.chenPark}`)).status).toBe(200);
    const wang = await as9(t, 'p-wang');
    const r = await p9(wang, `/api/media-authorizations/${AU.wangToChen}/revoke`, { expected_version: 1 });
    expect(r.status).toBe(200);
    expect(r.body.withdrawn_post_count).toBe(1);
    expect(postOf(t, P.chenPark)).toMatchObject({ status: 'visible', version: 2 });
    expect(postOf(t, P.chenPark).media_withdrawn_at).not.toBeNull();
    expect(nOf(t, 'SELECT count(*) AS n FROM media_takedowns WHERE post_id = ?', P.chenPark)).toBe(1);
    expect(nOf(t, "SELECT count(*) AS n FROM social_notifications WHERE kind = 'post_media_withdrawn' AND post_id = ?", P.chenPark)).toBe(1);
    expect((await media(t, guest(t), A.wangPark, `?post=${P.chenPark}`)).status).toBe(404);
    expect((await g(guest(t), `/api/community/posts/${P.chenPark}`)).status).toBe(404);
    const chen = await as9(t, 'p-chen');
    expect((await media(t, chen.c, A.wangPark, '?compose=1')).status).toBe(404);
    // Repeat → 200 unchanged; stale version on a fresh record → 409.
    expect((await p9(wang, `/api/media-authorizations/${AU.wangToChen}/revoke`, { expected_version: 1 })).status).toBe(200);
    coherent(t);
  });

  it('N105: revocation never changes a removed or held status; a held post is withdrawn and notified, a removed one is not notified', async () => {
    const t = makeBookingApp();
    const chen = await as9(t, 'p-chen');
    const held = await p9(chen, '/api/community/posts', { client_id: uuid(), body: '加我微信（虚构）', media: [A.liGarden] });
    const heldId = (held.body.post as { id: string }).id;
    const ops = await ops9(t);
    const r = await json9(ops.post(`/api/ops/media-authorizations/${AU.liToChen}/revoke`, { expected_version: 1, ...OPS_CTX }));
    expect(r.status).toBe(200);
    expect(r.body.withdrawn_post_count).toBe(2);
    expect(postOf(t, heldId).status).toBe('held_review');
    expect(postOf(t, P.chenTea).status).toBe('visible');
    expect(nOf(t, "SELECT count(*) AS n FROM social_notifications WHERE kind = 'post_media_withdrawn' AND recipient_account_id = 'p-chen'")).toBe(2);
    coherent(t);
  });

  it('N125: a re-grant never clears the overlay; an edit removing every withdrawn asset clears it (and is re-screened)', async () => {
    const t = makeBookingApp();
    const wang = await as9(t, 'p-wang');
    await p9(wang, `/api/media-authorizations/${AU.wangToChen}/revoke`, { expected_version: 1 });
    expect((await p9(wang, '/api/media-authorizations', grantBody({ publisher_handle: H['p-chen'] }))).status).toBe(201);
    expect(postOf(t, P.chenPark).media_withdrawn_at).not.toBeNull();
    expect((await g(guest(t), `/api/community/posts/${P.chenPark}`)).status).toBe(404);
    const chen = await as9(t, 'p-chen');
    const keep = await p9(chen, `/api/community/posts/${P.chenPark}/edit`, { expected_version: 2, body: '散步（虚构）', media: [A.wangPark] });
    expect(keep.status).toBe(200);
    expect(postOf(t, P.chenPark).media_withdrawn_at).not.toBeNull(); // the withdrawn asset is still attached
    const clear = await p9(chen, `/api/community/posts/${P.chenPark}/edit`, { expected_version: 3, body: '散步（虚构）', media: [A.lake] });
    expect(clear.status).toBe(200);
    expect(postOf(t, P.chenPark)).toMatchObject({ status: 'visible', media_withdrawn_at: null });
    expect((await g(guest(t), `/api/community/posts/${P.chenPark}`)).status).toBe(200);
    coherent(t);
  });

  it('OD-M9-19: a manager withdraws only while CURRENTLY active; afterwards 403 not_authorized_for_recipient', async () => {
    const t = makeBookingApp();
    const daughter = await as9(t, 'p-li-daughter');
    // First revoke the M02 manager authorization through the real route, then try.
    await revokeLi(t);
    const late = await p9(daughter, `/api/media-authorizations/${AU.liToChen}/revoke`, { expected_version: 1 });
    expect(late.body.error).toBe('not_authorized_for_recipient');
    expect(postOf(t, P.chenTea).media_withdrawn_at).toBeNull();

    const t2 = makeBookingApp();
    const d2 = await as9(t2, 'p-li-daughter');
    const r = await p9(d2, `/api/media-authorizations/${AU.liToChen}/revoke`, { expected_version: 1 });
    expect(r.status).toBe(200);
    expect((r.body.authorization as { revoked_via: string }).revoked_via).toBe('manager_withdrawal');
    expect((await p9(d2, '/api/media-authorizations', grantBody({ recipient_id: 'r-li', publisher_handle: H['p-chen'] }))).body.error).toBe('not_recipient_self');
  });

  it('a publisher cannot revoke someone else\'s grant; a stranger gets a neutral 404', async () => {
    const t = makeBookingApp();
    const chen = await as9(t, 'p-chen');
    expect((await p9(chen, `/api/media-authorizations/${AU.wangToChen}/revoke`, { expected_version: 1 })).body.error).toBe('not_authorized_for_recipient');
    const zhou = await as9(t, 'p-zhou');
    expect((await p9(zhou, `/api/media-authorizations/${AU.wangToChen}/revoke`, { expected_version: 1 })).body.error).toBe('not_found');
  });

  it('GET lists the recipient\'s records for self and active managers; publishers see grants to them without grantor or recipient id', async () => {
    const t = makeBookingApp();
    const wang = (await g((await as9(t, 'p-wang')).c, '/api/media-authorizations')).body;
    expect((wang.for_my_recipients as { id: string }[]).map((a) => a.id).sort()).toEqual([AU.wangToChen, AU.wangToLinRevoked].sort());
    const chen = (await g((await as9(t, 'p-chen')).c, '/api/media-authorizations')).body;
    expect((chen.granted_to_me as Record<string, unknown>[]).length).toBe(2);
    for (const a of chen.granted_to_me as Record<string, unknown>[]) {
      expect(a).not.toHaveProperty('recipient_id');
      expect(a).not.toHaveProperty('revoked_via');
      expect(a).not.toHaveProperty('grantor_account_id');
    }
  });
});

describe('N53–N55: the media route (§C.2a, I-4)', () => {
  it('headers: manifest MIME, nosniff, Vary, media CSP; the bytes are the inline SVG with no script', async () => {
    const t = makeBookingApp();
    // VI-4 (owner-authorized media-format change): an approved photograph is served by the same route, after the
    // same live authorization, as its pinned server-only WebP bytes.
    const p = await media(t, guest(t), A.wangPark, `?post=${P.chenPark}`);
    expect(p.status).toBe(200);
    expect(p.headers.get('content-type')).toBe('image/webp');
    expect(p.headers.get('x-content-type-options')).toBe('nosniff');
    expect(p.headers.get('vary')).toMatch(/Cookie/);
    expect(p.headers.get('cache-control')).toMatch(/no-store/);
    const bytes = Buffer.from(await p.arrayBuffer());
    const pin = catalogEntry(A.wangPark)!.variant.source as { sha256: string; bytes: number };
    expect(bytes.subarray(0, 4).toString('latin1') + bytes.subarray(8, 12).toString('latin1')).toBe('RIFFWEBP');
    expect({ n: bytes.length, h: createHash('sha256').update(bytes).digest('hex') }).toEqual({ n: pin.bytes, h: pin.sha256 });
    // An asset without an approved photograph keeps its inline SVG. (AUTH-DEMO-FINAL-POLISH: the cooking item now has
    // an owner-approved photograph, so a still-SVG, non-identifiable catalogue item stands in for it here.)
    const r = await media(t, guest(t), 'ma-708192a3b4c5d6e7');
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toBe('image/svg+xml');
    expect(r.headers.get('x-content-type-options')).toBe('nosniff');
    expect(r.headers.get('vary')).toMatch(/Cookie/);
    expect(r.headers.get('cache-control')).toMatch(/no-store/);
    const body = await r.text();
    expect(body.startsWith('<svg')).toBe(true);
    expect(body).not.toMatch(/<script|\son\w+=|href|https?:\/\/(?!www\.w3\.org\/2000\/svg")/i);
  });

  it('identifiable assets need a readable post, eligibility or a moderator target; every refusal is the same 404', async () => {
    const t = makeBookingApp();
    const c = guest(t);
    const neutral = await (await media(t, c, 'ma-ffffffffffffffff')).json();
    for (const q of ['', '?compose=1', `?post=${P.wangMahjong}`, `?post=${P.linWithdrawn}`, '?post=x', '?mod=post:x', '?a=1', `?post=${P.chenPark}&compose=1`]) {
      const r = await media(t, c, A.wangPark, q);
      expect(r.status, q).toBe(404);
      expect(await r.json()).toEqual(neutral);
    }
    expect((await media(t, c, A.wangMahjong, `?post=${P.linWithdrawn}`)).status).toBe(404);
    const lin = await as9(t, 'p-community');
    expect((await media(t, lin.c, A.wangMahjong, `?post=${P.linWithdrawn}`)).status).toBe(404); // the author's withdrawn media too
    // A non-identifiable catalogue asset is always servable.
    expect((await media(t, c, A.lake)).status).toBe(200);
  });

  it('final clarification 4: moderator evidence media is live — refused once the authorization is revoked', async () => {
    const t = makeBookingApp();
    const chen = await as9(t, 'p-chen');
    const held = await p9(chen, '/api/community/posts', { client_id: uuid(), body: '电话 13812345678（虚构）', media: [A.liTea] });
    const id = (held.body.post as { id: string }).id;
    const mod = await as9(t, 'p-moderator');
    expect((await media(t, mod.c, A.liTea, `?mod=post:${id}`)).status).toBe(200);
    expect((await media(t, chen.c, A.liTea, `?mod=post:${id}`)).status).toBe(404); // not a moderator
    const ops = await ops9(t);
    expect((await ops.post(`/api/ops/media-authorizations/${AU.liToChen}/revoke`, { expected_version: 1, ...OPS_CTX })).status).toBe(200);
    expect((await media(t, mod.c, A.liTea, `?mod=post:${id}`)).status).toBe(404);
  });
});

describe('N96–N104: the operator-generation guard (§D.1)', () => {
  it('non-operator 403; operator with a persona 409; missing header 400; stale header 409; expected_viewer 400; missing context 400', async () => {
    const t = makeBookingApp();
    const body = { ...grantBody({ recipient_id: 'r-li', publisher_handle: H['p-zhou'] }), ...OPS_CTX };
    const nobody = bound9(guest(t));
    expect((await nobody.post('/api/ops/media-authorizations', body)).status).toBe(403);
    const persona = await as9(t, 'p-wang');
    const r409 = await persona.c.post('/api/ops/media-authorizations', body);
    expect(r409.status).toBe(409);
    expect(await r409.json()).toEqual({ error: 'context_requires_no_persona', context: 'ops_recipient_simulation' });
    const op = await operatorOnly(t);
    expect((await op.post('/api/ops/media-authorizations', body)).status).toBe(400);
    const gen = await generation(op);
    await resetVia(op);
    const stale = await op.post('/api/ops/media-authorizations', body, { headers: { 'x-expected-generation': gen } });
    expect(stale.status).toBe(409);
    expect(((await stale.json()) as { error: string }).error).toBe('operator_context_changed');
    const ops = await ops9(t);
    expect((await json9(ops.post('/api/ops/media-authorizations', { ...body, expected_viewer: H['p-wang'] }))).body.field).toBe('expected_viewer');
    const { expected_context: _, ...noCtx } = body;
    expect((await json9(ops.post('/api/ops/media-authorizations', noCtx))).body.field).toBe('expected_context');
    expect(nOf(t, 'SELECT count(*) AS n FROM media_authorizations')).toBe(3);
  });

  it('a recipient with an account is refused (409); an accountless grant succeeds, replays and carries `context`, never `viewer`', async () => {
    const t = makeBookingApp();
    const ops = await ops9(t);
    expect((await json9(ops.post('/api/ops/media-authorizations', { ...grantBody(), ...OPS_CTX }))).body.error).toBe('recipient_has_account');
    const body = { ...grantBody({ recipient_id: 'r-li', publisher_handle: H['p-zhou'] }), ...OPS_CTX };
    const a = await json9(ops.post('/api/ops/media-authorizations', body));
    expect(a.status).toBe(201);
    expect(a.body.context).toBe('ops_recipient_simulation');
    expect(a.body).not.toHaveProperty('viewer');
    expect((a.body.authorization as { granted_via: string }).granted_via).toBe('ops_simulated_recipient');
    expect((await json9(ops.post('/api/ops/media-authorizations', body))).status).toBe(200);
    const list = await g(ops, '/api/ops/media-authorizations');
    expect((list.body.recipients as { id: string }[]).map((r) => r.id)).toEqual(['r-li']);
    coherent(t);
  });

  it('a reset invalidates a pending OPS operation and clears nothing it should not', async () => {
    const t = makeBookingApp();
    const op = await operatorOnly(t);
    const gen = await generation(op);
    await resetVia(op);
    const r = await op.post(`/api/ops/media-authorizations/${AU.liToChen}/revoke`, { expected_version: 1, ...OPS_CTX }, { headers: { 'x-expected-generation': gen } });
    expect(r.status).toBe(409);
    expect(((await r.json()) as { error: string }).error).toBe('operator_context_changed');
    expect(t.store.db.prepare('SELECT status FROM media_authorizations WHERE id = ?').get(AU.liToChen)).toEqual({ status: 'active' });
  });
});

async function resetVia(op: Awaited<ReturnType<typeof operatorOnly>>) {
  const token = ((await (await op.post('/api/ops/reset-intent', {})).json()) as { token: string }).token;
  expect((await op.post('/api/ops/reset', { token, confirmText: '重置' })).status).toBe(200);
}
async function json9(p: Promise<Response>) {
  const r = await p;
  return { status: r.status, body: (await r.json()) as Record<string, unknown> };
}
void ({} as M);
