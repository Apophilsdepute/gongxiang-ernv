// M02 T3: frozen fixture-v1 and the fixture-v2 baseline (plan §4.4).
import { describe, expect, it } from 'vitest';
import { checksum } from '../../src/domain/checksum.ts';
import {
  FIXTURE_TIME,
  FIXTURE_V1_VERSION,
  FIXTURE_V2_VERSION,
  fixtureV1,
  fixtureV2,
  V2_TABLES,
} from '../../src/domain/fixture.ts';
import { PERSONAS_BASE as PERSONAS } from '../../src/domain/personas.ts';
import { canReadRecipient } from '../../src/domain/recipients.ts';
import { type AccountState, capabilitiesOf } from '../../src/domain/verification.ts';

/** Checksum of the M01 fixture-v1 baseline as shipped at 8bfcaf1. Must never change. */
const M01_FIXTURE_V1_CHECKSUM = '59ad0f3fe273acc4ffa559d701d9273dcae2e7e5ed29ad347760f14d288c2da2';

const accountIds = PERSONAS.filter((p) => p.kind === 'account').map((p) => p.id);

function stateOf(id: string): AccountState & { id: string } {
  const f = fixtureV2();
  const persona = f.personas.find((p) => p.id === id)!;
  const status = f.account_status.find((s) => s.persona_id === id)!.status;
  const checks = Object.fromEntries(
    f.mock_verifications.filter((v) => v.persona_id === id).map((v) => [v.check_type, v.result]),
  );
  return { id, age: persona.age, status, checks };
}

describe('fixture-v1 (frozen)', () => {
  it('is byte-for-byte the M01 baseline', () => {
    expect(FIXTURE_V1_VERSION).toBe('fixture-v1');
    expect(Object.keys(fixtureV1())).toEqual(['personas']);
    expect(checksum(fixtureV1())).toBe(M01_FIXTURE_V1_CHECKSUM);
  });
});

describe('fixture-v2', () => {
  it('is fixture-v2 and covers exactly personas plus the M02 tables (OD-14: no longer the current version)', () => {
    expect(FIXTURE_V2_VERSION).toBe('fixture-v2');
    expect(Object.keys(fixtureV2())).toEqual(['personas', ...V2_TABLES]);
    expect(V2_TABLES).toEqual(['account_status', 'mock_verifications', 'recipient_profiles', 'manager_authorizations']);
  });

  it('keeps the seven fixture-v1 personas unchanged (approved decision Q3)', () => {
    expect(fixtureV2().personas).toEqual(fixtureV1().personas);
  });

  it('derives the approved capabilities for every account (§4.4)', () => {
    const caps = Object.fromEntries(accountIds.map((id) => [id, capabilitiesOf(stateOf(id))]));
    expect(caps).toEqual({
      'p-wang': { social: true, requester: true, companion: false },
      'p-li-daughter': { social: true, requester: true, companion: false },
      'p-chen': { social: true, requester: true, companion: true },
      'p-zhou': { social: true, requester: true, companion: true },
      'p-community': { social: true, requester: false, companion: false },
      'p-moderator': { social: true, requester: true, companion: false },
    });
  });

  it('gives every account (and only accounts) an active status row', () => {
    const f = fixtureV2();
    expect(f.account_status.map((s) => s.persona_id).sort()).toEqual([...accountIds].sort());
    expect(f.account_status.every((s) => s.status === 'active')).toBe(true);
  });

  it('references only login-capable accounts where an account is required', () => {
    const f = fixtureV2();
    const isAccount = (id: string) => accountIds.includes(id);
    for (const v of f.mock_verifications) expect(isAccount(v.persona_id), v.persona_id).toBe(true);
    for (const a of f.manager_authorizations) expect(isAccount(a.manager_account_id), a.id).toBe(true);
    for (const r of f.recipient_profiles) {
      if (r.self_account_id !== null) expect(isAccount(r.self_account_id), r.id).toBe(true);
      expect(PERSONAS.some((p) => p.id === r.persona_id), r.id).toBe(true);
    }
  });

  it('models 李奶奶 as an accountless recipient with 李女士 as the one seeded active manager', () => {
    const f = fixtureV2();
    expect(f.recipient_profiles).toEqual([
      { id: 'r-li', persona_id: 'p-li-recipient', self_account_id: null, approx_area: '北京' },
      { id: 'r-wang', persona_id: 'p-wang', self_account_id: 'p-wang', approx_area: '北京 · 海淀' },
    ]);
    expect(f.manager_authorizations).toEqual([
      {
        id: 'ma-li-1',
        recipient_id: 'r-li',
        manager_account_id: 'p-li-daughter',
        status: 'active',
        origin: 'fixture_seed',
        created_at: FIXTURE_TIME,
        effective_at: FIXTURE_TIME,
        revoked_at: null,
      },
    ]);
    expect(f.mock_verifications.some((v) => v.persona_id === 'p-li-recipient')).toBe(false);
  });

  it('lets 李女士 read r-li but not r-wang in the baseline (P-04 at fixture level)', () => {
    const f = fixtureV2();
    const [rLi, rWang] = f.recipient_profiles;
    expect(canReadRecipient(stateOf('p-li-daughter'), rLi!, f.manager_authorizations)).toBe(true);
    expect(canReadRecipient(stateOf('p-li-daughter'), rWang!, f.manager_authorizations)).toBe(false);
  });

  it('uses fixed timestamps and opaque evidence references', () => {
    const f = fixtureV2();
    const times = [
      ...f.account_status.map((s) => s.since),
      ...f.mock_verifications.map((v) => v.decided_at),
      ...f.manager_authorizations.flatMap((a) => [a.created_at, a.effective_at]),
    ];
    expect(new Set(times)).toEqual(new Set([FIXTURE_TIME]));
    for (const v of f.mock_verifications) expect(v.evidence_ref_mock).toMatch(/^mock-ev-[a-z-]+$/);
    expect(checksum(fixtureV2())).toBe(checksum(fixtureV2()));
  });

  it('contains no phone numbers, ID-card numbers or email addresses', () => {
    const text = JSON.stringify(fixtureV2());
    expect(text).not.toMatch(/1[3-9]\d{9}/);
    expect(text).not.toMatch(/\d{17}[\dXx]/);
    expect(text).not.toMatch(/[\w.+-]+@[\w-]+\.[\w.]+/);
  });

  it('returns a fresh copy so callers cannot mutate the baseline', () => {
    const a = fixtureV2();
    a.manager_authorizations[0]!.status = 'revoked';
    a.mock_verifications[0]!.result = 'failed';
    expect(fixtureV2().manager_authorizations[0]!.status).toBe('active');
    expect(fixtureV2().mock_verifications[0]!.result).toBe('passed');
  });
});
