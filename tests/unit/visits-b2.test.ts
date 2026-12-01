// M07 Batch 2 unit tests for the additive domain helpers (AUTH-M07-B2): strict visit bodies and the
// D-2 closing-action replay rule. The Batch 1 domain tests (visits.test.ts) are unchanged.
import { describe, expect, it } from 'vitest';
import { CLOSING_ACTION_BASES, isClosingReplay, isVersion, parseVisitBody } from '../../src/domain/visits.ts';

describe('parseVisitBody (strict)', () => {
  it('accepts exactly {expectedVersion} with a non-negative safe integer', () => {
    expect(parseVisitBody({ expectedVersion: 0 })).toEqual({ ok: true, expectedVersion: 0, bookingId: null, values: {} });
    expect(parseVisitBody({ expectedVersion: 3 })).toMatchObject({ ok: true, expectedVersion: 3 });
    for (const bad of [-1, 1.5, '1', null, Number.MAX_SAFE_INTEGER + 1]) {
      expect(parseVisitBody({ expectedVersion: bad })).toEqual({ ok: false, error: 'invalid_field', field: 'expectedVersion' });
    }
    expect(isVersion(Number.NaN)).toBe(false);
  });
  it('refuses missing, extra, non-object and spoofed keys', () => {
    for (const bad of [null, [], 'x', 1, {}, { expectedVersion: 1, actor: 'p-wang' }, { expectedVersion: 1, now: 'x' }]) {
      expect(parseVisitBody(bad)).toEqual({ ok: false, error: 'invalid_field', field: 'body' });
    }
    expect(parseVisitBody({ expectedVersion: 1, blocking: 1 })).toEqual({ ok: false, error: 'invalid_field', field: 'blocking' });
    expect(parseVisitBody({ expectedVersion: 1, post_settlement: 0 })).toEqual({ ok: false, error: 'invalid_field', field: 'post_settlement' });
  });
  it('enum fields and the OPS bookingId', () => {
    const f = [{ name: 'decision', allowed: ['grant', 'refuse'] }];
    expect(parseVisitBody({ expectedVersion: 1, decision: 'grant' }, f)).toMatchObject({ ok: true, values: { decision: 'grant' } });
    expect(parseVisitBody({ expectedVersion: 1, decision: 'withdraw' }, f)).toEqual({ ok: false, error: 'invalid_field', field: 'decision' });
    expect(parseVisitBody({ expectedVersion: 1 }, f)).toEqual({ ok: false, error: 'invalid_field', field: 'body' });
    expect(parseVisitBody({ bookingId: 'bk-0123456789abcdef', expectedVersion: 1 }, [], { bookingId: true })).toMatchObject({ ok: true, bookingId: 'bk-0123456789abcdef' });
    expect(parseVisitBody({ bookingId: 'bk-x', expectedVersion: 1 }, [], { bookingId: true })).toEqual({ ok: false, error: 'invalid_field', field: 'bookingId' });
    expect(parseVisitBody({ category: 'other' }, [{ name: 'category', allowed: ['other'] }], { version: false })).toMatchObject({ ok: true, values: { category: 'other' } });
  });
});

describe('isClosingReplay (D-2)', () => {
  const closed = (reason: string, version = 5) => ({ state: 'closed' as const, version, close_reason: reason as never });
  it('only the same actor, a basis of THIS action mapping to the close reason, and the predecessor version', () => {
    const s = { basis: 'requester_confirmed' as const, decided_by: 'p-wang' };
    expect(isClosingReplay(closed('completed'), s, 4, 'confirm', 'p-wang')).toBe(true);
    expect(isClosingReplay(closed('completed'), s, 3, 'confirm', 'p-wang')).toBe(false); // not the predecessor
    expect(isClosingReplay(closed('completed'), s, 4, 'confirm', 'p-li-daughter')).toBe(false); // another actor
    expect(isClosingReplay(closed('completed'), s, 4, 'dispute', 'p-wang')).toBe(false); // another action
    expect(isClosingReplay(closed('auto_settled'), { basis: 'auto_window', decided_by: 'p-wang' }, 4, 'confirm', 'p-wang')).toBe(false); // automatic ≠ confirmation
    expect(isClosingReplay(closed('moderator_payout'), { basis: 'moderator_payout', decided_by: 'p-wang' }, 4, 'confirm', 'p-wang')).toBe(false); // moderator ≠ participant
    expect(isClosingReplay(closed('moderator_release'), { basis: 'moderator_release', decided_by: 'operator' }, 4, 'stop', 'operator')).toBe(false); // different disposition
    expect(isClosingReplay({ state: 'awaiting_review', version: 5, close_reason: null }, s, 4, 'confirm', 'p-wang')).toBe(false);
    expect(isClosingReplay(closed('completed'), null, 4, 'confirm', 'p-wang')).toBe(false);
  });
  it('a closed visit inserted by the cascade (version 1) replays from expectedVersion 0', () => {
    expect(isClosingReplay(closed('companion_no_show', 1), { basis: 'companion_no_show', decided_by: 'p-wang' }, 0, 'no_show', 'p-wang')).toBe(true);
  });
  it('never lists automatic, moderator or sweep-only bases', () => {
    const all = Object.values(CLOSING_ACTION_BASES).flat();
    for (const b of ['auto_window', 'moderator_payout', 'moderator_release', 'no_visit', 'not_checked_in', 'authority_revoked']) expect(all).not.toContain(b);
  });
});
