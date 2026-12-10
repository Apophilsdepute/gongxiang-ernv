// M09 Batch 1 T1/T3 (AUTH-M09-B1; M09_PLAN.md §C, §F): the pure M09 domain — community text, post and
// comment transitions, the feed cursor, moderation acknowledgements, media authorization rules, the
// notification centre, and the synthetic catalogue (N110, SVG safety, manifest-swap compatibility).
import { describe, expect, it } from 'vitest';
import {
  clearsWithdrawal,
  commentTransition,
  decodeFeedCursor,
  encodeFeedCursor,
  isPubliclyReadable,
  missingAcknowledgements,
  normalizeCommentBody,
  normalizePostBody,
  postTransition,
  statusOnCreate,
} from '../../src/domain/community.ts';
import { PROTECTED_RULE_IDS } from '../../src/domain/community-screening.ts';
import { FIXTURE_TABLES, FIXTURE_VERSION, V9_TABLES, v9CommunitySeeds } from '../../src/domain/fixture.ts';
import { canonicalKinds, grantRouteAllowed, ineligibleAssets, pinnedAssets, revocationPlan, revokeRouteAllowed } from '../../src/domain/media-auth.ts';
import { catalogProblems, MEDIA_CATALOG, PHOTO_ASSET_IDS, PHOTO_ORIGINALS, replacementProblems, SVG_CATALOG } from '../../src/domain/media-catalog.ts';
import { dedupKey, excerpt, idsToRecord, pageOfS, projectable, servicesUnread, shapeOk, throughToRecord } from '../../src/domain/notification-center.ts';

describe('fixture-v9 constants', () => {
  it('fifteen M09 tables, all reset-restored (35 → 50)', () => {
    expect(FIXTURE_VERSION).toBe('fixture-v11');
    expect(V9_TABLES).toHaveLength(15);
    expect(FIXTURE_TABLES).toHaveLength(71);
    for (const t of V9_TABLES) expect(FIXTURE_TABLES).toContain(t);
    const seeds = v9CommunitySeeds();
    expect(Object.keys(seeds).sort()).toEqual([...V9_TABLES].sort());
  });
});

describe('community text (§C.1)', () => {
  it('normalizes NFC, CRLF and trims; enforces length and line limits', () => {
    expect(normalizePostBody('  é\r\nb  ')).toEqual({ ok: true, body: 'é\nb' });
    expect(normalizePostBody('字'.repeat(1000)).ok).toBe(true);
    expect(normalizePostBody('字'.repeat(1001)).ok).toBe(false);
    expect(normalizeCommentBody('字'.repeat(301)).ok).toBe(false);
    expect(normalizeCommentBody(Array(11).fill('a').join('\n')).ok).toBe(false);
    expect(normalizePostBody('   ').ok).toBe(false);
    expect(normalizePostBody(42).ok).toBe(false);
  });

  it('refuses control, format, separator, noncharacter, private-use, lone-surrogate and invisible-only text', () => {
    for (const bad of ['a\u0007', 'a​', 'a‮', 'a ', 'a﷐', 'a', 'a\ud800', 'ㅤ⠀', '‍']) {
      expect(normalizePostBody(bad).ok, JSON.stringify(bad)).toBe(false);
    }
    expect(normalizePostBody('👨‍👩').ok).toBe(true);
  });
});

describe('post and comment transitions (§C.1, OD-M9-3, OD-M9-20)', () => {
  it('create status follows screening; prohibited never creates', () => {
    expect(statusOnCreate('pass')).toBe('visible');
    expect(statusOnCreate('hold_review')).toBe('held_review');
    expect(statusOnCreate('hold_prohibited')).toBeNull();
  });

  it('a held post stays held after an author edit; removed and deleted are not author-editable', () => {
    expect(postTransition('held_review', 'author_edit', 'pass')).toEqual({ ok: true, to: 'held_review' });
    expect(postTransition('visible', 'author_edit', 'hold_review')).toEqual({ ok: true, to: 'held_review' });
    expect(postTransition('visible', 'author_edit', 'pass')).toEqual({ ok: true, to: 'visible' });
    expect(postTransition('visible', 'author_edit', 'hold_prohibited').ok).toBe(false);
    expect(postTransition('removed', 'author_edit', 'pass').ok).toBe(false);
    expect(postTransition('deleted', 'author_delete').ok).toBe(false);
    expect(postTransition('removed', 'author_delete')).toEqual({ ok: true, to: 'deleted' });
  });

  it('moderator transitions', () => {
    expect(postTransition('held_review', 'mod_approve')).toEqual({ ok: true, to: 'visible' });
    expect(postTransition('visible', 'mod_approve').ok).toBe(false);
    expect(postTransition('held_review', 'mod_remove')).toEqual({ ok: true, to: 'removed' });
    expect(postTransition('removed', 'mod_restore')).toEqual({ ok: true, to: 'visible' });
    expect(postTransition('visible', 'mod_restore').ok).toBe(false);
    expect(postTransition('visible', 'mod_keep')).toEqual({ ok: true, to: 'visible' });
    expect(commentTransition('deleted', 'mod_restore').ok).toBe(false);
    expect(commentTransition('held_review', 'author_delete')).toEqual({ ok: true, to: 'deleted' });
  });

  it('readability needs visible and no withdrawal; the overlay clears only when every withdrawn asset is gone', () => {
    expect(isPubliclyReadable({ status: 'visible', media_withdrawn_at: null })).toBe(true);
    expect(isPubliclyReadable({ status: 'visible', media_withdrawn_at: '2026-11-21T09:00:00.000Z' })).toBe(false);
    expect(isPubliclyReadable({ status: 'held_review', media_withdrawn_at: null })).toBe(false);
    expect(clearsWithdrawal(['ma-1'], new Set(['ma-2']))).toBe(true);
    expect(clearsWithdrawal(['ma-1', 'ma-2'], new Set(['ma-2']))).toBe(false);
  });
});

describe('feed cursor (N16–N19)', () => {
  it('round-trips and refuses tampered, non-canonical or malformed cursors', () => {
    const c = { published_at: '2026-11-20T01:00:00.000Z', id: 'po-0a1b2c3d4e5f6071' };
    const enc = encodeFeedCursor(c);
    expect(decodeFeedCursor(enc)).toEqual(c);
    for (const bad of ['', 'not base64!', `${enc}=`, encodeFeedCursor({ published_at: '2026-11-20', id: c.id }), encodeFeedCursor({ published_at: c.published_at, id: 'po-XYZ' })]) {
      expect(decodeFeedCursor(bad)).toBeNull();
    }
    expect(decodeFeedCursor(Buffer.from(JSON.stringify([c.published_at, c.id, 1])).toString('base64url'))).toBeNull();
    expect(decodeFeedCursor(Buffer.from(JSON.stringify({ a: 1 })).toString('base64url'))).toBeNull();
    // Review L6: an impossible date is refused even though Date.parse accepts it.
    expect(decodeFeedCursor(encodeFeedCursor({ published_at: '2026-02-30T00:00:00.000Z', id: c.id }))).toBeNull();
  });
});

describe('moderation acknowledgements (§C.3, OD-M9-44)', () => {
  it('protected rules and report categories need a false-positive finding and one acknowledgement each', () => {
    const base = { protectedRuleIds: PROTECTED_RULE_IDS, reportCategories: [] as string[] };
    expect(missingAcknowledgements({ ...base, ruleIds: [], finding: null, ackCodes: [] })).toEqual([]);
    expect(missingAcknowledgements({ ...base, ruleIds: ['R-PRIVATE-PHONE'], finding: null, ackCodes: ['R-PRIVATE-PHONE'] })).toEqual(['R-PRIVATE-PHONE']);
    expect(missingAcknowledgements({ ...base, ruleIds: ['R-PRIVATE-PHONE', 'R-HARASS'], finding: 'false_positive', ackCodes: ['R-HARASS'] })).toEqual(['R-PRIVATE-PHONE']);
    expect(
      missingAcknowledgements({ ...base, ruleIds: [], reportCategories: ['spam', 'unauthorized_media'], finding: 'false_positive', ackCodes: [] }),
    ).toEqual(['unauthorized_media']);
  });
});

describe('media authorization (§C.2, OD-M9-18…21, OD-M9-41)', () => {
  it('canonical kinds', () => {
    expect(canonicalKinds(['video', 'photo'])).toBe('["photo","video"]');
    expect(canonicalKinds(['photo'])).toBe('["photo"]');
    for (const bad of [[], ['photo', 'photo'], ['audio'], 'photo', null]) expect(canonicalKinds(bad)).toBeNull();
  });

  it('grant: the recipient herself, or the OPS simulation for an accountless recipient; never a manager', () => {
    expect(grantRouteAllowed({ via: 'recipient_self', recipientSelfAccount: 'p-wang', caller: 'p-wang' })).toBe(true);
    expect(grantRouteAllowed({ via: 'recipient_self', recipientSelfAccount: 'p-wang', caller: 'p-li-daughter' })).toBe(false);
    expect(grantRouteAllowed({ via: 'recipient_self', recipientSelfAccount: null, caller: 'p-li-daughter' })).toBe(false);
    expect(grantRouteAllowed({ via: 'ops_simulated_recipient', recipientSelfAccount: null, caller: null })).toBe(true);
    expect(grantRouteAllowed({ via: 'ops_simulated_recipient', recipientSelfAccount: 'p-wang', caller: null })).toBe(false);
  });

  it('revoke: a manager only while currently active; protective only', () => {
    expect(revokeRouteAllowed({ via: 'manager_withdrawal', recipientSelfAccount: null, caller: 'p-li-daughter', callerIsActiveManager: true })).toBe(true);
    expect(revokeRouteAllowed({ via: 'manager_withdrawal', recipientSelfAccount: null, caller: 'p-li-daughter', callerIsActiveManager: false })).toBe(false);
    expect(revokeRouteAllowed({ via: 'recipient_self', recipientSelfAccount: 'p-wang', caller: 'p-wang', callerIsActiveManager: false })).toBe(true);
    expect(revokeRouteAllowed({ via: 'ops_simulated_recipient', recipientSelfAccount: 'p-wang', caller: null, callerIsActiveManager: false })).toBe(false);
  });

  it('scope is pinned at grant time; selected ids must depict the recipient', () => {
    expect(pinnedAssets('all_depicting_at_grant', ['b', 'a'], undefined)).toEqual(['a', 'b']);
    expect(pinnedAssets('all_depicting_at_grant', [], undefined)).toBeNull();
    expect(pinnedAssets('all_depicting_at_grant', ['a'], ['a'])).toBeNull();
    expect(pinnedAssets('selected', ['a', 'b'], ['b'])).toEqual(['b']);
    expect(pinnedAssets('selected', ['a'], ['c'])).toBeNull();
    expect(pinnedAssets('selected', ['a'], ['a', 'a'])).toBeNull();
  });

  it('eligibility needs every depicted recipient covered by kind and pinned asset; revocation withdraws, never changes status', () => {
    const assets = [
      { id: 'x', kind: 'photo' as const, subjects: ['r1', 'r2'] },
      { id: 'y', kind: 'video' as const, subjects: ['r1'] },
      { id: 'z', kind: 'photo' as const, subjects: [] },
    ];
    const auths = [
      { recipient_id: 'r1', kinds: ['photo' as const], assets: new Set(['x', 'y']) },
      { recipient_id: 'r2', kinds: ['photo' as const], assets: new Set(['x']) },
    ];
    expect(ineligibleAssets(assets, auths)).toEqual(['y']);
    expect(ineligibleAssets(assets, auths.slice(0, 1))).toEqual(['x', 'y']);
    const plan = revocationPlan(new Set(['x']), [
      { id: 'p1', status: 'visible', media: ['x'] },
      { id: 'p2', status: 'removed', media: ['x'] },
      { id: 'p3', status: 'deleted', media: ['x'] },
      { id: 'p4', status: 'held_review', media: ['x', 'z'] },
      { id: 'p5', status: 'visible', media: ['z'] },
    ]);
    expect(plan).toEqual({ withdraw: ['p1', 'p2', 'p4'], notify: ['p1', 'p4'] });
  });
});

describe('notification centre (§F)', () => {
  it('kind shapes', () => {
    expect(shapeOk({ kind: 'post_liked', actor_account_id: 'p-chen', post_id: 'po', comment_id: null })).toBe(true);
    expect(shapeOk({ kind: 'post_liked', actor_account_id: null, post_id: 'po', comment_id: null })).toBe(false);
    expect(shapeOk({ kind: 'new_follower', actor_account_id: 'p-chen', post_id: 'po', comment_id: null })).toBe(false);
    expect(shapeOk({ kind: 'content_held', actor_account_id: null, post_id: null, comment_id: 'co' })).toBe(true);
    expect(shapeOk({ kind: 'content_held', actor_account_id: null, post_id: 'po', comment_id: 'co' })).toBe(false);
    expect(shapeOk({ kind: 'post_commented', actor_account_id: 'a', post_id: 'po', comment_id: 'co' })).toBe(true);
  });

  it('dedup keys, excerpt and live projection', () => {
    expect(dedupKey.like('po-1', 'p-chen')).toBe('like:po-1:p-chen');
    expect(dedupKey.held('po-1', 3)).toBe('held:po-1:3');
    expect(excerpt('字'.repeat(50))).toHaveLength(40);
    expect(projectable({ hasTarget: true, targetReadableOrOwn: false, hasActor: false, actorVisible: true })).toBe(false);
    expect(projectable({ hasTarget: false, targetReadableOrOwn: false, hasActor: true, actorVisible: false })).toBe(false);
    expect(projectable({ hasTarget: true, targetReadableOrOwn: true, hasActor: true, actorVisible: true })).toBe(true);
  });

  it('services pagination, unread and mark-read stay within S (§F.2a)', () => {
    const S = Array.from({ length: 45 }, (_, i) => ({ id: `n${i}`, at: `2026-11-20T00:00:${String(59 - i).padStart(2, '0')}.000Z` }));
    const p1 = pageOfS(S, null);
    expect(p1.items).toHaveLength(20);
    const p2 = pageOfS(S, p1.next);
    expect(p2.items[0]!.id).toBe('n20');
    const p3 = pageOfS(S, p2.next);
    expect(p3.items).toHaveLength(5);
    expect(p3.next).toBeNull();
    expect(pageOfS(S, { id: 'zzz', at: 'x' }).items[0]!.id).toBe('n0');
    expect(idsToRecord(S, ['n1', 'n1', 'outside', 'n2'], new Set(['n2']))).toEqual(['n1']);
    expect(throughToRecord(S, S[43]!.at, new Set())).toEqual(['n43', 'n44']);
    expect(servicesUnread(S, new Set(['n0', 'n1']))).toBe(43);
  });
});

describe('synthetic catalogue (N110, §C.2a)', () => {
  it('is consistent, fictional-labelled and free of external references or active markup', () => {
    expect(catalogProblems(MEDIA_CATALOG)).toEqual([]);
    // Final release authorization: 10 SVG ids plus the cooking-class photograph under its own new id.
    expect(MEDIA_CATALOG).toHaveLength(11);
    // VI-4 (owner-authorized media-format change): the SVG catalogue stays the reference and fallback; the served
    // catalogue swaps approved photographs in under the same ids, each a compatible replacement (clarification 3).
    expect(catalogProblems(SVG_CATALOG)).toEqual([]);
    for (const e of SVG_CATALOG) {
      const src = e.variant.source;
      if (!('inline_svg' in src)) throw new Error(e.id);
      expect(src.inline_svg).not.toMatch(/<script|\son\w+=|href|<image|<foreignObject|@import|url\(/i);
      expect(e.variant.licence_class).toBe('synthetic_original');
    }
    expect(PHOTO_ASSET_IDS).toHaveLength(7); // AUTH-DEMO-FINAL-POLISH: + the cooking-class photograph
    for (const e of MEDIA_CATALOG) {
      const svg = SVG_CATALOG.find((x) => x.id === e.id)!;
      if (PHOTO_ORIGINALS.includes(e)) {
        // A photo original is a fresh asset, never a swap: no SVG shares its id.
        expect(svg).toBeUndefined();
        expect(e.variant).toMatchObject({ mime: 'image/webp', licence_class: 'approved_asset_bank' });
        expect(e.variant.depiction_note).toMatch(/AI-generated fictional people/);
        continue;
      }
      if (PHOTO_ASSET_IDS.includes(e.id)) {
        expect(e.variant).toMatchObject({ mime: 'image/webp', licence_class: 'approved_asset_bank' });
        expect(replacementProblems(svg, e)).toEqual([]);
      } else {
        expect(e).toBe(svg);
      }
    }
  });

  it('refuses the cooking-class photograph as a swap under the old cooking id (final clarification 3)', () => {
    const oldCooking = SVG_CATALOG.find((x) => x.id === 'ma-6f708192a3b4c5d6')!;
    const served = MEDIA_CATALOG.find((x) => x.id === 'ma-6f708192a3b4c5d6')!;
    expect(served).toBe(oldCooking); // the old id keeps its SVG
    const photoUnderOldId = { ...PHOTO_ORIGINALS[0]!, id: oldCooking.id };
    expect(replacementProblems(oldCooking, photoUnderOldId).join()).toMatch(/depiction changed/);
  });

  it('detects unsafe or inconsistent entries', () => {
    const base = SVG_CATALOG[0]!;
    const inline = (base.variant.source as { inline_svg: string }).inline_svg;
    const evil = { ...base, variant: { ...base.variant, source: { inline_svg: inline.replace('</svg>', '<script>alert(1)</script></svg>') } } };
    expect(catalogProblems([evil]).join()).toMatch(/forbidden markup/);
    const ext = { ...base, variant: { ...base.variant, source: { inline_svg: inline.replace('</svg>', '<a xlink:href="https://x.example/">x</a></svg>') } } };
    expect(catalogProblems([ext]).join()).toMatch(/external reference|forbidden markup/);
    expect(catalogProblems([base, base]).join()).toMatch(/duplicate id/);
    expect(catalogProblems([{ ...base, subjects: [] }]).join()).toMatch(/identifiability and subjects disagree/);
    // VI-4: a raster must be a pinned approved-bank webp with a safe file name.
    const photo = MEDIA_CATALOG.find((e) => PHOTO_ASSET_IDS.includes(e.id))!;
    const raster = photo.variant.source as { file: string; sha256: string; bytes: number };
    expect(catalogProblems([{ ...photo, variant: { ...photo.variant, source: { ...raster, file: '../x.webp' } } }]).join()).toMatch(/malformed raster/);
    expect(catalogProblems([{ ...photo, variant: { ...photo.variant, licence_class: 'synthetic_original' } }]).join()).toMatch(/approved-bank webp/);
    expect(catalogProblems([{ ...photo, variant: { ...photo.variant, source: { ...raster, bytes: 3 * 1024 * 1024 } } }]).join()).toMatch(/size out of range/);
  });

  it('a manifest swap keeping id, kind, subjects and depiction is compatible; a changed depiction is not', () => {
    const cur = MEDIA_CATALOG.find((e) => e.depicts_identifiable === 1)!;
    const swap = { ...cur, variant: { ...cur.variant, mime: 'image/webp' as const, licence_class: 'approved_asset_bank' as const, provenance_ref: 'approval-record-1' } };
    expect(replacementProblems(cur, swap)).toEqual([]);
    expect(replacementProblems(cur, { ...swap, subjects: [] })).toContain('depicted recipients changed');
    expect(replacementProblems(cur, { ...swap, variant: { ...swap.variant, depiction_note: 'other scene' } }).join()).toMatch(/depiction changed/);
  });
});
