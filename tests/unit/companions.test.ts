// M04 T1: read-only companion profiles — validation, visibility, filters and alias-only
// projections (M04_PLAN.md §5, §7, §8; OD-M4-7, 8, 11, 12; approved refinement a; AC5, AC6).
import { describe, expect, it } from 'vitest';
import {
  canBrowseCompanions,
  canViewPublicProfile,
  type CompanionProfileRow,
  isProfileOwner,
  isProfilePublic,
  matchesCompanionFilter,
  OWN_PROFILE_KEYS,
  ownProfileView,
  PROFILE_ACTIVITIES,
  PROFILE_KEYS,
  parseCompanionFilter,
  parseProfileRow,
  profileView,
} from '../../src/domain/companions.ts';
import type { Actor, ManagerAuth, RecipientRef } from '../../src/domain/recipients.ts';

const req = { phone: 'passed', identity: 'passed' } as const;
const comp = { ...req, student: 'passed', orientation: 'passed' } as const;
const wang: Actor = { id: 'p-wang', age: 73, status: 'active', checks: { ...req } };
const liD: Actor = { id: 'p-li-daughter', age: 45, status: 'active', checks: { ...req } };
const chen: Actor = { id: 'p-chen', age: 21, status: 'active', checks: { ...comp } };
const lin: Actor = { id: 'p-community', age: 30, status: 'active', checks: {} };
const zhao: Actor = { id: 'p-moderator', age: 38, status: 'active', checks: { ...req } };
const RECIPIENTS: RecipientRef[] = [
  { id: 'r-wang', self_account_id: 'p-wang' },
  { id: 'r-li', self_account_id: null },
];
const AUTHS: ManagerAuth[] = [{ id: 'ma-li-1', recipient_id: 'r-li', manager_account_id: 'p-li-daughter', status: 'active' }];
const REVOKED: ManagerAuth[] = [{ ...AUTHS[0]!, status: 'revoked' }];

const ROW: CompanionProfileRow = {
  id: 'cp-7e2b9c4f1a08d653',
  persona_id: 'p-chen',
  public_alias: '晨光同学',
  headline: '喜欢陪长辈聊天，也擅长教智能手机的基本用法。',
  activities: '["smartphone","chat","reading"]',
  rate_fen: 6000,
  rate_unit: 'per_hour',
  availability: '["weekday_afternoon"]',
  service_areas: '["bj-haidian","bj-xicheng"]',
  listing_status: 'listed',
  updated_at: '2026-11-17T00:00:00.000Z',
};
const parsed = () => {
  const r = parseProfileRow(ROW, '小陈');
  if (!r.ok) throw new Error('fixture row invalid');
  return r.profile;
};

describe('profile row validation (fixture integrity, fail-closed reads)', () => {
  it('accepts a vetted row and parses its JSON arrays', () => {
    expect(parseProfileRow(ROW, '小陈')).toMatchObject({ ok: true, profile: { activities: ['smartphone', 'chat', 'reading'], service_areas: ['bj-haidian', 'bj-xicheng'] } });
  });
  it('the public alias must differ from, and neither contain nor be contained in, the underlying persona name', () => {
    for (const public_alias of ['小陈', '小陈同学', '陈', ' 晨光同学', '']) {
      expect(parseProfileRow({ ...ROW, public_alias }, '小陈'), public_alias).toMatchObject({ ok: false, field: 'public_alias' });
    }
  });
  it('alias and headline must be contact-free; the headline may not name the underlying persona', () => {
    expect(parseProfileRow({ ...ROW, public_alias: '微信号abcdef' }, '小陈')).toMatchObject({ ok: false, field: 'public_alias' });
    expect(parseProfileRow({ ...ROW, headline: '电话 13800138000' }, '小陈')).toMatchObject({ ok: false, field: 'headline' });
    expect(parseProfileRow({ ...ROW, headline: '我是小陈，欢迎预约' }, '小陈')).toMatchObject({ ok: false, field: 'headline' });
    expect(parseProfileRow({ ...ROW, headline: 'x'.repeat(81) }, '小陈')).toMatchObject({ ok: false, field: 'headline' });
  });
  it('OD-M4-11: errand and any non-pass category are refused as activities', () => {
    expect(PROFILE_ACTIVITIES).not.toContain('errand');
    for (const activities of ['["errand"]', '["chat","errand"]', '["medical_care"]', '[]', '["chat","chat"]', 'not json', '{"a":1}']) {
      expect(parseProfileRow({ ...ROW, activities }, '小陈'), activities).toMatchObject({ ok: false, field: 'activities' });
    }
  });
  it('OD-M4-12: whole-yuan rate between ¥20 and ¥200 per hour only', () => {
    for (const rate_fen of [1900, 20100, 6050, 0, -100, 6000.5]) {
      expect(parseProfileRow({ ...ROW, rate_fen }, '小陈'), String(rate_fen)).toMatchObject({ ok: false, field: 'rate_fen' });
    }
    for (const rate_fen of [2000, 20000]) expect(parseProfileRow({ ...ROW, rate_fen }, '小陈').ok).toBe(true);
    expect(parseProfileRow({ ...ROW, rate_unit: 'per_visit' as never }, '小陈')).toMatchObject({ ok: false, field: 'rate_unit' });
  });
  it('availability, service areas, listing status and id must come from the catalogs', () => {
    expect(parseProfileRow({ ...ROW, availability: '["night"]' }, '小陈')).toMatchObject({ ok: false, field: 'availability' });
    expect(parseProfileRow({ ...ROW, service_areas: '["sh-pudong"]' }, '小陈')).toMatchObject({ ok: false, field: 'service_areas' });
    expect(parseProfileRow({ ...ROW, listing_status: 'hidden' as never }, '小陈')).toMatchObject({ ok: false, field: 'listing_status' });
    expect(parseProfileRow({ ...ROW, id: 'cp-chen' }, '小陈')).toMatchObject({ ok: false, field: 'id' });
  });
});

describe('who may browse profiles (OD-M4-7)', () => {
  it('a verified requester with an actable recipient may; companions/moderators without a recipient and basic members may not', () => {
    expect(canBrowseCompanions(wang, RECIPIENTS, AUTHS)).toBe(true);
    expect(canBrowseCompanions(liD, RECIPIENTS, AUTHS)).toBe(true);
    for (const a of [chen, lin, zhao]) expect(canBrowseCompanions(a, RECIPIENTS, AUTHS), a.id).toBe(false);
  });
  it('a revoked manager with no other recipient, or a restricted requester, loses access', () => {
    expect(canBrowseCompanions(liD, RECIPIENTS, REVOKED)).toBe(false);
    expect(canBrowseCompanions({ ...wang, status: 'restricted' }, RECIPIENTS, AUTHS)).toBe(false);
  });
});

describe('profile visibility (listed AND owner currently companion-eligible)', () => {
  it('a listed profile of an eligible companion is public', () => {
    expect(isProfilePublic(parsed(), chen)).toBe(true);
    expect(canViewPublicProfile(wang, parsed(), chen, RECIPIENTS, AUTHS)).toBe(true);
  });
  it('paused, ineligible, restricted or missing owner → not public', () => {
    expect(isProfilePublic({ listing_status: 'paused' }, chen)).toBe(false);
    expect(isProfilePublic(parsed(), { ...chen, checks: { ...comp, orientation: 'pending' } })).toBe(false);
    expect(isProfilePublic(parsed(), { ...chen, status: 'restricted' })).toBe(false);
    expect(isProfilePublic(parsed(), undefined)).toBe(false);
    expect(canViewPublicProfile(wang, parsed(), { ...chen, status: 'restricted' }, RECIPIENTS, AUTHS)).toBe(false);
  });
  it('a non-browser cannot view even a public profile; the owner is recognised separately', () => {
    expect(canViewPublicProfile(lin, parsed(), chen, RECIPIENTS, AUTHS)).toBe(false);
    expect(canViewPublicProfile(chen, parsed(), chen, RECIPIENTS, AUTHS)).toBe(false);
    expect(isProfileOwner(chen, parsed())).toBe(true);
    expect(isProfileOwner(wang, parsed())).toBe(false);
  });
});

describe('alias-only projections (approved refinement a, AC5, AC6)', () => {
  // VI-4 owner decision (unified public identity): the public name is the owner's community display name.
  it('public view has exactly the approved keys and shows the public display name, never the persona id', () => {
    const v = profileView(parsed(), chen);
    expect(Object.keys(v).sort()).toEqual([...PROFILE_KEYS].sort());
    expect(v).toMatchObject({ profile_id: 'cp-7e2b9c4f1a08d653', display_name: '小陈', price_kind: 'companion_reference', eligibility: 'simulated_verified' });
    const text = JSON.stringify(v);
    for (const leak of ['晨光同学', 'p-chen', 'persona_id', 'age', 'status', 'evidence', 'updated_at']) expect(text, leak).not.toContain(leak);
  });
  it('the owner view adds only listing status and derived visibility (read-only; no revision or edit data)', () => {
    const own = ownProfileView(parsed(), chen);
    expect(Object.keys(own).sort()).toEqual([...OWN_PROFILE_KEYS].sort());
    expect(own).toMatchObject({ listing_status: 'listed', visible_to_requesters: true });
    expect(ownProfileView(parsed(), { ...chen, status: 'restricted' })).toMatchObject({ visible_to_requesters: false, eligibility: 'not_currently_eligible' });
    expect(own.display_name).toBe('小陈');
    expect(JSON.stringify(own)).not.toContain('p-chen');
  });
});

describe('profile filters (activity, area)', () => {
  it('accepts approved keys and catalog values; refuses forged, repeated or errand values', () => {
    expect(parseCompanionFilter([['activity', 'chat'], ['area', 'bj-haidian']])).toEqual({ ok: true, filter: { activity: 'chat', area: 'bj-haidian' } });
    for (const [k, v] of [['activity', 'errand'], ['area', 'nowhere'], ['rate', '1'], ['persona', 'p-chen'], ['include_paused', 'true']] as const) {
      expect(parseCompanionFilter([[k, v]]), k).toMatchObject({ ok: false, error: 'invalid_filter', field: k });
    }
    expect(parseCompanionFilter([['area', 'bj-haidian'], ['area', 'bj-xicheng']])).toMatchObject({ ok: false, field: 'area' });
  });
  it('matches by activity and service area', () => {
    expect(matchesCompanionFilter(parsed(), {})).toBe(true);
    expect(matchesCompanionFilter(parsed(), { activity: 'smartphone', area: 'bj-xicheng' })).toBe(true);
    expect(matchesCompanionFilter(parsed(), { activity: 'mahjong' })).toBe(false);
    expect(matchesCompanionFilter(parsed(), { area: 'bj-fengtai' })).toBe(false);
  });
});
