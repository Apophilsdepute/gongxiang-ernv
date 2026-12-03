// M09 Batch 3 (AUTH-M09-B3; M09_PLAN.md §H, §D.1; OD-M9-B3-T0 G3): the M09 client. Guest answers are applied only
// for a guest capture and only with `viewer: null`; member answers use the accepted viewer check; OPS answers need
// the OPS context and the established token; stale answers are dropped; OPS writes are refused locally without an
// established identity and discarded after a context change; the M08 request handoff is single-use and
// identity-bound; notice links are built only from well-formed closed targets.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { checkM09, checkOps, m9ErrorKey, mediaSrc, OPS_CONTEXT, opsMutate, setRequestTarget, takeRequestTarget, titleOf } from '../../src/client/community.ts';
import { dictionaries } from '../../src/client/i18n.ts';
import { __resetIdentityForTests, advance, applySync, beginSync, capture, currentViewer, identityGeneration, isCurrent } from '../../src/client/identity.ts';
import { centerCount, socialKindKey, targetHref, throughOf } from '../../src/client/notification-center.ts';
import { hrefFor, parseLocation } from '../../src/client/router.ts';
import { grantBody } from '../../src/client/screens/MediaAuth.tsx';
import { ackCodesFor } from '../../src/client/screens/ModCommunity.tsx';
import { SOCIAL_KINDS } from '../../src/domain/notification-center.ts';
import { CONTENT_REPORT_CATEGORIES, MOD_ACTIONS, REMOVE_REASONS } from '../../src/domain/community.ts';

const TOKEN_A = '0123456789abcdef.4';
const TOKEN_B = '0123456789abcdef.6';
const V = 'mb-0000000000000001';
const sync = (snapshot: string, token: string | null) => applySync(beginSync(), snapshot, token);

beforeEach(() => __resetIdentityForTests());
afterEach(() => vi.unstubAllGlobals());

describe('response checks', () => {
  it('a guest capture accepts only viewer null with its own token; a viewer appearing advances the identity', () => {
    sync('false|', TOKEN_A);
    expect(checkM09(capture(), true, { viewer: null, items: [] }, TOKEN_A)).toBe('ok');
    expect(checkM09(capture(), true, { items: [] }, TOKEN_A)).toBe('missing');
    const g = identityGeneration();
    expect(checkM09(capture(), true, { viewer: V }, TOKEN_A)).toBe('mismatch');
    expect(identityGeneration()).toBe(g + 1);
    expect(currentViewer()).toBeNull(); // a guest capture never adopts a viewer
  });

  it('a guest answer under a different token advances the identity', () => {
    sync('false|', TOKEN_A);
    const g = identityGeneration();
    expect(checkM09(capture(), true, { viewer: null }, TOKEN_B)).toBe('mismatch');
    expect(identityGeneration()).toBe(g + 1);
  });

  it('a member capture uses the accepted viewer check: viewer null is never a match; a stale capture is dropped', () => {
    sync('true|p-wang', TOKEN_A);
    expect(checkM09(capture(), false, { viewer: null }, TOKEN_A)).toBe('missing');
    expect(checkM09(capture(), false, { viewer: V }, TOKEN_A)).toBe('ok');
    expect(currentViewer()).toBe(V);
    const old = capture();
    advance();
    expect(checkM09(old, false, { viewer: V }, TOKEN_A)).toBe('stale');
    expect(checkM09(old, true, { viewer: null }, TOKEN_A)).toBe('stale');
  });

  it('OPS answers need the OPS context and the established token', () => {
    sync('true|', TOKEN_A);
    expect(checkOps(capture(), { context: OPS_CONTEXT }, TOKEN_A)).toBe('ok');
    expect(checkOps(capture(), { viewer: V }, TOKEN_A)).toBe('missing');
    expect(checkOps(capture(), { context: OPS_CONTEXT }, null)).toBe('missing');
    const g = identityGeneration();
    expect(checkOps(capture(), { context: OPS_CONTEXT }, TOKEN_B)).toBe('mismatch');
    expect(identityGeneration()).toBe(g + 1);
  });
});

describe('OPS writes (operator-generation guard)', () => {
  function stub(handler: (body: Record<string, unknown>, headers: Record<string, string>) => { status: number; body: unknown; generation?: string }) {
    const calls: { body: Record<string, unknown>; headers: Record<string, string> }[] = [];
    vi.stubGlobal('fetch', async (_url: string, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
      const headers = (init?.headers ?? {}) as Record<string, string>;
      calls.push({ body, headers });
      const r = handler(body, headers);
      return new Response(JSON.stringify(r.body), { status: r.status, headers: r.generation ? { 'x-session-generation': r.generation } : {} });
    });
    return calls;
  }

  it('refused locally without an established identity; sent with the token and expected_context, never expected_viewer', async () => {
    const calls = stub(() => ({ status: 201, body: { context: OPS_CONTEXT, authorization: {} }, generation: TOKEN_A }));
    expect(await opsMutate('/api/ops/media-authorizations', { client_id: 'x' })).toEqual({ kind: 'unavailable' });
    expect(calls).toHaveLength(0);
    sync('true|', TOKEN_A);
    const r = await opsMutate('/api/ops/media-authorizations', { client_id: 'x' });
    expect(r).toMatchObject({ kind: 'done', status: 201 });
    expect(calls[0]!.headers['x-expected-generation']).toBe(TOKEN_A);
    expect(calls[0]!.body).toEqual({ client_id: 'x', expected_context: OPS_CONTEXT });
  });

  it('operator_context_changed, context_requires_no_persona or 401 advance the identity and discard the result', async () => {
    for (const [status, error] of [
      [409, 'operator_context_changed'],
      [409, 'context_requires_no_persona'],
      [401, 'login_required'],
    ] as const) {
      __resetIdentityForTests();
      sync('true|', TOKEN_A);
      stub(() => ({ status, body: { error, context: OPS_CONTEXT } }));
      const g = identityGeneration();
      expect(await opsMutate('/api/ops/media-authorizations/pa-1/revoke', { expected_version: 1 })).toEqual({ kind: 'stale' });
      expect(identityGeneration()).toBe(g + 1);
    }
  });

  it('a result that arrives after an identity change is discarded', async () => {
    sync('true|', TOKEN_A);
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    vi.stubGlobal('fetch', async () => {
      await gate;
      return new Response(JSON.stringify({ context: OPS_CONTEXT }), { status: 200, headers: { 'x-session-generation': TOKEN_A } });
    });
    const pending = opsMutate('/api/ops/media-authorizations/pa-1/revoke', { expected_version: 1 });
    advance();
    release();
    expect(await pending).toEqual({ kind: 'stale' });
  });
});

describe('G3: the M08 request handoff', () => {
  const H1 = 'mb-3a7d1c9e5b0f2486';
  it('single use, for the identity that set it; malformed handles are ignored', () => {
    sync('true|p-community', TOKEN_A);
    setRequestTarget(H1);
    expect(takeRequestTarget()).toBe(H1);
    expect(takeRequestTarget()).toBeNull();
    setRequestTarget('p-wang');
    expect(takeRequestTarget()).toBeNull();
    setRequestTarget(`${H1}x`);
    expect(takeRequestTarget()).toBeNull();
  });

  it('never survives an identity change (switch, logout or reset)', () => {
    sync('true|p-community', TOKEN_A);
    setRequestTarget(H1);
    advance();
    expect(takeRequestTarget()).toBeNull();
  });
});

describe('helpers', () => {
  it('notice links are built only from closed, well-formed targets', () => {
    expect(targetHref({ route: 'post', id: 'po-0a1b2c3d4e5f6071' })).toBe('#/post/po-0a1b2c3d4e5f6071');
    expect(targetHref({ route: 'member', handle: 'mb-3a7d1c9e5b0f2486' })).toBe('#/member/mb-3a7d1c9e5b0f2486');
    expect(targetHref({ route: 'booking', id: 'bk-0123456789abcdef' })).toBe('#/booking/bk-0123456789abcdef');
    expect(targetHref({ route: 'post', id: '../ops' })).toBeNull();
    expect(targetHref({ route: 'member', handle: 'javascript:x' })).toBeNull();
    expect(targetHref({ route: 'evil', id: 'x' } as never)).toBeNull();
    expect(targetHref(null)).toBeNull();
  });

  it('mark-all-read uses the newest server time shown; counts add social and services only', () => {
    expect(throughOf([{ at: '2026-11-21T01:00:00.000Z' }, { at: '2026-11-23T01:00:00.000Z' }, { at: 'bad' }])).toBe('2026-11-23T01:00:00.000Z');
    expect(throughOf([])).toBeNull();
    expect(centerCount({ viewer: V, social_unread: 2, services_unread: 3, messaging: { unread_total: 9, requests_incoming: 9 }, rewards_unread: 0 })).toBe(5);
    expect(centerCount(null)).toBe(0);
  });

  it('a selected-scope grant sends only server-listed asset ids; an all-scope grant sends none', () => {
    const listed = [{ asset_id: 'ma-1a2b3c4d5e6f7081', kind: 'photo' as const, title: { zh: 'a', en: 'a' } }];
    const d = { publisher: 'mb-3a7d1c9e5b0f2486', kinds: ['video', 'photo'] as ('photo' | 'video')[], assets: ['ma-1a2b3c4d5e6f7081', 'ma-ffffffffffffffff'] };
    expect(grantBody('r-wang', { ...d, scope: 'selected' }, listed, 'c1')).toEqual({
      client_id: 'c1',
      recipient_id: 'r-wang',
      publisher_handle: 'mb-3a7d1c9e5b0f2486',
      kinds: ['photo', 'video'],
      media_scope: 'selected',
      asset_ids: ['ma-1a2b3c4d5e6f7081'],
    });
    expect(grantBody('r-wang', { ...d, scope: 'all_depicting_at_grant' }, listed, 'c1')).not.toHaveProperty('asset_ids');
  });

  it('the false-positive acknowledgement covers exactly the protected rules and report categories present', () => {
    expect(ackCodesFor({ rule_ids: { stored: ['R-PRIVATE-ADDRESS'], live: ['R-PRIVATE-ADDRESS', 'R-PRIVATE-PHONE'] }, report_categories: { other: 1, private_information: 2 } }).sort()).toEqual(
      ['R-PRIVATE-ADDRESS', 'R-PRIVATE-PHONE', 'private_information'].sort(),
    );
    expect(ackCodesFor({ rule_ids: { stored: [], live: [] }, report_categories: { spam: 1 } })).toEqual([]);
  });

  it('media URLs are same-origin, for well-formed asset ids only, with one authorization context', () => {
    expect(mediaSrc('ma-1a2b3c4d5e6f7081', { post: 'po-0a1b2c3d4e5f6071' })).toBe('/api/media/ma-1a2b3c4d5e6f7081?post=po-0a1b2c3d4e5f6071');
    expect(mediaSrc('ma-1a2b3c4d5e6f7081', { compose: true })).toBe('/api/media/ma-1a2b3c4d5e6f7081?compose=1');
    expect(mediaSrc('ma-1a2b3c4d5e6f7081', { mod: 'post:po-0a1b2c3d4e5f6071' })).toBe('/api/media/ma-1a2b3c4d5e6f7081?mod=post%3Apo-0a1b2c3d4e5f6071');
    expect(mediaSrc('https://example.com/x', { compose: true })).toBe('');
    expect(titleOf({ zh: '湖', en: 'Lake' }, 'en')).toBe('Lake');
    expect(titleOf(null, 'zh-CN')).toBe('');
  });

  it('routes: the new M09 routes parse and build; malformed ids stay empty', () => {
    expect(parseLocation('#/post/po-0a1b2c3d4e5f6071')).toEqual({ route: 'post', param: 'po-0a1b2c3d4e5f6071' });
    expect(parseLocation('#/post/po-0a1b2c3d4e5f6071/edit')).toEqual({ route: 'post-edit', param: 'po-0a1b2c3d4e5f6071' });
    expect(parseLocation('#/member/mb-3a7d1c9e5b0f2486')).toEqual({ route: 'member', param: 'mb-3a7d1c9e5b0f2486' });
    expect(parseLocation('#/member/<x>')).toEqual({ route: 'member', param: '' });
    for (const r of ['compose', 'me-posts', 'media-auth', 'ops-media', 'mod-community', 'notifications']) expect(parseLocation(`#/${r}`).route).toBe(r);
    expect(hrefFor('post-edit', 'po-0a1b2c3d4e5f6071')).toBe('#/post/po-0a1b2c3d4e5f6071/edit');
  });

  it('every closed catalogue value has bilingual copy; unknown codes fall back to neutral copy', () => {
    const keys = [
      ...SOCIAL_KINDS.map((k) => socialKindKey(k)),
      ...CONTENT_REPORT_CATEGORIES.map((c) => `m9.cat.${c}`),
      ...REMOVE_REASONS.map((r) => `m9.reason.${r}`),
      ...MOD_ACTIONS.map((a) => `m9.mod.action.${a}`),
    ];
    for (const k of keys) for (const d of Object.values(dictionaries)) expect(Object.hasOwn(d, k), k).toBe(true);
    expect(socialKindKey('points')).toBe('m9.n.other');
    expect(m9ErrorKey(409, 'unknown_code')).toBe('m9.err.generic');
    expect(m9ErrorKey(0, 'x')).toBe('error.offline');
    expect(m9ErrorKey(403, 'conflict_of_interest')).toBe('m9.err.conflict');
  });

  it('isCurrent is unchanged by M09 reads (sanity)', () => {
    sync('true|p-wang', TOKEN_A);
    const c = capture();
    checkM09(c, false, { viewer: V }, TOKEN_A);
    expect(isCurrent(c)).toBe(true);
  });
});
