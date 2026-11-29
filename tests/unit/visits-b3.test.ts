// M07 Batch 3 (AUTH-M07-B3): pure domain rules for moderator resolution, incident triage and the queue.
import { describe, expect, it } from 'vitest';
import {
  compareIncidentItems,
  compareReviewVisits,
  incidentActions,
  incidentTransition,
  INCIDENT_STATUSES,
  isModeratorReplay,
  MODERATOR_ACTION_OF,
  MODERATOR_OUTCOMES,
  moderatorVisitActions,
  transition,
  URGENT_DEMO_NOTICE,
  VISIT_STATES,
} from '../../src/domain/visits.ts';

const booking = { start_min: 1000, end_min: 1090 };
const now = new Date(1095 * 60_000);

describe('binary moderator outcomes (N36)', () => {
  it('exactly payout and release, each mapping to its own action and basis', () => {
    expect(MODERATOR_OUTCOMES).toEqual(['payout', 'release']);
    expect(MODERATOR_ACTION_OF).toEqual({ payout: 'moderator_payout', release: 'moderator_release' });
  });
  it('the transition matrix closes only disputed / needs_review visits, with the matching basis', () => {
    for (const state of [...VISIT_STATES, 'scheduled'] as const) {
      for (const outcome of MODERATOR_OUTCOMES) {
        const tr = transition(state, MODERATOR_ACTION_OF[outcome], { now, booking });
        if (state === 'disputed' || state === 'needs_review') {
          expect(tr).toEqual({ kind: 'close', basis: `moderator_${outcome}`, closeReason: `moderator_${outcome}`, outcome });
        } else {
          expect(tr.kind).toBe('refuse');
        }
      }
    }
  });
});

describe('isModeratorReplay (AUTH-M07-B3 §7)', () => {
  const v = { state: 'closed' as const, version: 6, close_reason: 'moderator_payout' as const };
  const s = { basis: 'moderator_payout' as const, decided_by: 'p-moderator' };
  it('only the same moderator, outcome, close reason and predecessor version', () => {
    expect(isModeratorReplay(v, s, 5, 'payout', 'p-moderator')).toBe(true);
    expect(isModeratorReplay(v, s, 5, 'release', 'p-moderator')).toBe(false);
    expect(isModeratorReplay(v, s, 5, 'payout', 'p-zhou')).toBe(false);
    for (const ev of [0, 4, 6, 7]) expect(isModeratorReplay(v, s, ev, 'payout', 'p-moderator')).toBe(false);
    expect(isModeratorReplay({ ...v, state: 'needs_review' as never }, s, 5, 'payout', 'p-moderator')).toBe(false);
    expect(isModeratorReplay({ ...v, close_reason: 'completed' }, s, 5, 'payout', 'p-moderator')).toBe(false);
    expect(isModeratorReplay(v, { ...s, basis: 'requester_confirmed' }, 5, 'payout', 'p-moderator')).toBe(false);
    expect(isModeratorReplay(null, s, 5, 'payout', 'p-moderator')).toBe(false);
    expect(isModeratorReplay(v, null, 5, 'payout', 'p-moderator')).toBe(false);
  });
});

describe('moderator visit action hints', () => {
  it('payout and release in review states; release only while a blocking incident is OPEN; nothing when settled, in conflict or elsewhere', () => {
    expect(moderatorVisitActions('disputed', { settled: false, blockingOpen: false, conflict: false })).toEqual(['payout', 'release']);
    expect(moderatorVisitActions('needs_review', { settled: false, blockingOpen: true, conflict: false })).toEqual(['release']);
    expect(moderatorVisitActions('needs_review', { settled: true, blockingOpen: false, conflict: false })).toEqual([]);
    expect(moderatorVisitActions('disputed', { settled: false, blockingOpen: false, conflict: true })).toEqual([]);
    for (const state of ['scheduled', 'arrived', 'arrival_confirmed', 'in_progress', 'awaiting_review', 'closed'] as const) {
      expect(moderatorVisitActions(state, { settled: false, blockingOpen: false, conflict: false })).toEqual([]);
    }
  });
});

describe('incident lifecycle (V15): open → triaged → closed only', () => {
  it('every other combination is invalid_transition (repeat, reverse, reopen, direct open → closed)', () => {
    const table: Record<string, Record<string, string>> = {};
    for (const status of INCIDENT_STATUSES) {
      table[status] = {};
      for (const action of ['triage', 'close'] as const) {
        const r = incidentTransition(status, action);
        table[status]![action] = r.ok ? r.to : r.error;
      }
    }
    expect(table).toEqual({
      open: { triage: 'triaged', close: 'invalid_transition' },
      triaged: { triage: 'invalid_transition', close: 'closed' },
      closed: { triage: 'invalid_transition', close: 'invalid_transition' },
    });
    expect(incidentActions('open', false)).toEqual(['triage']);
    expect(incidentActions('triaged', false)).toEqual(['close']);
    expect(incidentActions('closed', false)).toEqual([]);
    expect(incidentActions('open', true)).toEqual([]);
    expect(URGENT_DEMO_NOTICE).toBe('demo_no_emergency_contacted');
  });
});

describe('queue ordering (N37)', () => {
  it('urgent before routine, open before triaged, then creation time, then id', () => {
    const items = [
      { id: 'in-0000000000000005', severity: 'routine', status: 'open', created_at: '2026-12-01T00:00:00.000Z' },
      { id: 'in-0000000000000004', severity: 'urgent', status: 'triaged', created_at: '2026-11-01T00:00:00.000Z' },
      { id: 'in-0000000000000003', severity: 'urgent', status: 'open', created_at: '2026-12-02T00:00:00.000Z' },
      { id: 'in-0000000000000002', severity: 'urgent', status: 'open', created_at: '2026-12-01T00:00:00.000Z' },
      { id: 'in-0000000000000001', severity: 'urgent', status: 'open', created_at: '2026-12-01T00:00:00.000Z' },
      { id: 'in-0000000000000006', severity: 'routine', status: 'triaged', created_at: '2026-10-01T00:00:00.000Z' },
    ] as const;
    expect([...items].sort(compareIncidentItems).map((x) => x.id.slice(-1))).toEqual(['1', '2', '3', '4', '5', '6']);
    expect([...items].reverse().sort(compareIncidentItems).map((x) => x.id.slice(-1))).toEqual(['1', '2', '3', '4', '5', '6']);
  });
  it('review visits: urgent-incident visits first, then oldest update, then booking id', () => {
    const v = [
      { booking_id: 'bk-3', urgent: false, updated_at: '2026-12-01' },
      { booking_id: 'bk-2', urgent: true, updated_at: '2026-12-05' },
      { booking_id: 'bk-1', urgent: false, updated_at: '2026-12-01' },
      { booking_id: 'bk-0', urgent: false, updated_at: '2026-11-30' },
    ];
    expect([...v].sort(compareReviewVisits).map((x) => x.booking_id)).toEqual(['bk-2', 'bk-0', 'bk-1', 'bk-3']);
  });
});
