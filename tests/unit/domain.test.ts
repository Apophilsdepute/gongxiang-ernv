import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { canEditBio, canOperate, canSwitchTo } from '../../src/domain/access.ts';
import { checksum } from '../../src/domain/checksum.ts';
import { FIXTURE_TABLES, FIXTURE_VERSION, fixtureV1, fixtureV6, fixtureV9, fixtureV10, fixtureV11 } from '../../src/domain/fixture.ts';
import { PERSONAS_BASE as PERSONAS } from '../../src/domain/personas.ts';

describe('fixture v1 personas (D5)', () => {
  it('has exactly seven personas with unique ids', () => {
    expect(PERSONAS).toHaveLength(7);
    expect(new Set(PERSONAS.map((p) => p.id)).size).toBe(7);
  });

  it('makes the accountless recipient 李奶奶 non-switchable (PR-012)', () => {
    const li = PERSONAS.find((p) => p.id === 'p-li-recipient');
    expect(li?.kind).toBe('recipient_profile');
    expect(li?.switchable).toBe(false);
    expect(PERSONAS.filter((p) => p.switchable)).toHaveLength(6);
  });

  it('contains no phone numbers, ID-card numbers or email addresses', () => {
    const text = JSON.stringify(fixtureV1());
    expect(text).not.toMatch(/1[3-9]\d{9}/); // mainland mobile number
    expect(text).not.toMatch(/\d{17}[\dXx]/); // resident ID number
    expect(text).not.toMatch(/[\w.+-]+@[\w-]+\.[\w.]+/); // email
  });

  it('labels the fixture version and lists personas as a managed table', () => {
    expect(FIXTURE_VERSION).toBe('fixture-v11'); // OD-14; // M04 baseline (OD-M4-2/OD-M4-13) // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
    expect(FIXTURE_TABLES).toContain('personas');
    expect(Object.keys(fixtureV11()).sort()).toEqual([...FIXTURE_TABLES].sort()); // M04 baseline (OD-M4-2/OD-M4-13) // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
  });

  it('returns a fresh copy so callers cannot mutate the baseline', () => {
    const a = fixtureV1();
    a.personas[0]!.bio = 'changed';
    expect(fixtureV1().personas[0]!.bio).not.toBe('changed');
  });
});

describe('checksum', () => {
  it('is stable regardless of row and key order', () => {
    const t1 = { personas: [{ id: 'a', bio: 'x' }, { id: 'b', bio: 'y' }] };
    const t2 = { personas: [{ bio: 'y', id: 'b' }, { bio: 'x', id: 'a' }] };
    expect(checksum(t1)).toBe(checksum(t2));
    expect(checksum(fixtureV1())).toBe(checksum(fixtureV1()));
  });

  it('changes when any field changes', () => {
    const base = fixtureV1();
    const edited = fixtureV1();
    edited.personas[3]!.bio = edited.personas[3]!.bio + '!';
    expect(checksum(edited)).not.toBe(checksum(base));
  });
});

describe('access rules', () => {
  const on = { demoMode: true };
  const off = { demoMode: false };

  it('allows operator actions only for a server-set operator flag in demo mode', () => {
    expect(canOperate({ operator: true }, on)).toBe(true);
    expect(canOperate({ operator: true }, off)).toBe(false);
    expect(canOperate({ operator: false }, on)).toBe(false);
    expect(canOperate(null, on)).toBe(false);
  });

  it('allows switching only to switchable personas', () => {
    expect(canSwitchTo('p-wang')).toBe(true);
    expect(canSwitchTo('p-li-recipient')).toBe(false);
    expect(canSwitchTo('p-unknown')).toBe(false);
  });

  it('allows a bio edit only by the persona the session is acting as', () => {
    expect(canEditBio({ actingPersonaId: 'p-wang' }, 'p-wang')).toBe(true);
    expect(canEditBio({ actingPersonaId: 'p-wang' }, 'p-chen')).toBe(false);
    expect(canEditBio({ actingPersonaId: null }, 'p-wang')).toBe(false);
    expect(canEditBio(null, 'p-wang')).toBe(false);
  });
});

describe('domain module independence', () => {
  it('imports nothing from hono, preact or node:sqlite', () => {
    const dir = join(import.meta.dirname, '../../src/domain');
    for (const f of readdirSync(dir)) {
      const src = readFileSync(join(dir, f), 'utf8');
      expect(src, f).not.toMatch(/from\s+['"](hono|@hono\/|preact|node:sqlite)/);
    }
  });
});
