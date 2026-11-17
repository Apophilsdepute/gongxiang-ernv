import { type Persona, PERSONAS } from './personas.ts';

export const FIXTURE_VERSION = 'fixture-v1';

// Every table restored by reset. A table added in a later milestone must be
// listed here or in the store's explicit exclusion list (enforced by a test).
export const FIXTURE_TABLES = ['personas'] as const;
export type FixtureTable = (typeof FIXTURE_TABLES)[number];

export type FixtureData = { personas: Persona[] };

/** Fresh deep copy of the baseline data, keyed by table name. */
export function fixtureV1(): FixtureData {
  return { personas: PERSONAS.map((p) => ({ ...p })) };
}
