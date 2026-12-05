// M10 Batch 2 (AUTH-M10-B2; plan §C.4, §C.5, §Q.5): authoritative restriction recomputation and reason precedence,
// no future-dated runtime restrictions, emergency attribution and non-stacking, report qualification, suspension
// evidence, historical moderator conflicts, lifts and the own enforcement view. Scratch databases only.
import { afterEach, describe, expect, it } from 'vitest';
import { closedSelf, incidentBy, n, row, rows, scratchStore, type Scratch, statusOf, uuid4 } from '../support/m10.ts';
import { fileContentReport } from '../../src/store/community.ts';
import { V9_SEED } from '../../src/domain/fixture.ts';
import { confirmedManaged, confirmedSelf, atS, toAwaiting } from '../support/visits-http.ts';
import {
  decideReviewItem,
  liftAction,
  modEnforcementItem,
  modEnforcementQueue,
  ownEnforcement,
  parseDecideBody,
  recomputeOnRead,
} from '../../src/store/enforcement.ts';

let s: Scratch;
afterEach(() => s?.cleanup());
const DAY = 86_400_000;
const actionsOf = (sc: Scratch, id: string) => rows<Record<string, string | null>>(sc.store, 'SELECT * FROM enforcement_actions WHERE subject_account_id = ? ORDER BY created_at, id', id);
const itemsOf = (sc: Scratch, id: string) => rows<Record<string, string | number | null>>(sc.store, 'SELECT * FROM enforcement_reviews WHERE subject_account_id = ? ORDER BY created_at, id', id);
const decide = (sc: Scratch, mod: string, itemId: string, body: Record<string, unknown>, now: Date) =>
  decideReviewItem(sc.store, { mod, itemId, parse: () => parseDecideBody(body), now });

describe('emergency attribution (§Q.5)', () => {
  it('an urgent blocking safety incident filed by the client restricts the companion only, never the reporter', () => {
    s = scratchStore();
    const b = confirmedSelf(s.store);
    toAwaiting(s.store, b);
    incidentBy(s.store, 'p-wang', b, 'safety_concern', 'urgent', atS(b, 100));
    const acts = actionsOf(s, 'p-chen');
    expect(acts).toHaveLength(1);
    expect(acts[0]).toMatchObject({ kind: 'temporary_risk', origin: 'emergency_trigger', booking_id: b.id, reason_code: 'emergency_incident' });
    expect(statusOf(s.store, 'p-chen').status).toBe('restricted');
    expect(actionsOf(s, 'p-wang')).toHaveLength(0);
    expect(statusOf(s.store, 'p-wang').status).toBe('active');
  });

  it('an incident filed by the companion, a routine one, or another category never restricts anyone automatically', () => {
    s = scratchStore();
    const b = confirmedSelf(s.store);
    toAwaiting(s.store, b);
    incidentBy(s.store, 'p-chen', b, 'safety_concern', 'urgent', atS(b, 100));
    incidentBy(s.store, 'p-wang', b, 'safety_concern', 'routine', atS(b, 101));
    incidentBy(s.store, 'p-wang', b, 'health_concern', 'urgent', atS(b, 102));
    expect(n(s.store, 'enforcement_actions')).toBe(0);
    expect(statusOf(s.store, 'p-chen').status).toBe('active');
    expect(statusOf(s.store, 'p-wang').status).toBe('active');
    // Each incident produced a human review item, never a restriction.
    expect(n(s.store, 'enforcement_reviews', "trigger = 'incident_review'")).toBe(3);
  });

  it('a second emergency on the same booking links (priority up) and never stacks or extends', () => {
    s = scratchStore();
    const b = confirmedSelf(s.store);
    toAwaiting(s.store, b);
    incidentBy(s.store, 'p-wang', b, 'safety_concern', 'urgent', atS(b, 100));
    const first = actionsOf(s, 'p-chen')[0]!;
    incidentBy(s.store, 'p-wang', b, 'conduct_concern', 'urgent', atS(b, 110));
    const after = actionsOf(s, 'p-chen');
    expect(after).toHaveLength(1);
    expect(after[0]).toEqual(first);
  });

  it('an emergency on another booking while one is active links instead of stacking (one active automated action)', () => {
    s = scratchStore();
    const a = confirmedSelf(s.store);
    const b = confirmedManaged(s.store);
    toAwaiting(s.store, a);
    toAwaiting(s.store, b);
    incidentBy(s.store, 'p-wang', a, 'safety_concern', 'urgent', atS(a, 100));
    incidentBy(s.store, 'p-li-daughter', b, 'safety_concern', 'urgent', atS(b, 100));
    const acts = actionsOf(s, 'p-chen');
    expect(acts).toHaveLength(1);
    const emergencyItems = itemsOf(s, 'p-chen').filter((i) => i.trigger === 'emergency');
    expect(emergencyItems).toHaveLength(1);
  });
});

describe('recomputation and reason precedence (§C.4)', () => {
  it('a suspension outranks a temporary restriction; lifting one never lifts the other', () => {
    s = scratchStore();
    const b = confirmedSelf(s.store);
    toAwaiting(s.store, b);
    const inc = incidentBy(s.store, 'p-wang', b, 'safety_concern', 'urgent', atS(b, 100));
    s.store.db.prepare("UPDATE incidents SET status = 'triaged' WHERE id = ?").run(inc);
    const item = itemsOf(s, 'p-chen').find((i) => i.trigger === 'emergency')!;
    const r = decide(s, 'p-moderator', String(item.id), { expected_version: item.version, decision: 'confirm_suspension', reason_code: 'safety', evidence_kind: 'incident', evidence_id: inc, duration_days: 30 }, atS(b, 200));
    expect(r.ok).toBe(true);
    expect(statusOf(s.store, 'p-chen')).toMatchObject({ status: 'restricted', reason_code: 'safety' });
    const temp = actionsOf(s, 'p-chen').find((a) => a.kind === 'temporary_risk')!;
    // The temporary action stays active; lifting it leaves the suspension in force.
    const l = liftAction(s.store, { mod: 'p-moderator-2', actionId: String(temp.id), parse: () => ({ ok: true }), now: atS(b, 300) });
    expect(l).toMatchObject({ ok: true, status: 'restricted' });
    expect(statusOf(s.store, 'p-chen').reason_code).toBe('safety');
  });

  it('an expired temporary action restores access at recomputation; repeated reads write nothing', () => {
    s = scratchStore();
    const b = confirmedSelf(s.store);
    toAwaiting(s.store, b);
    incidentBy(s.store, 'p-wang', b, 'safety_concern', 'urgent', atS(b, 100));
    const a = actionsOf(s, 'p-chen')[0]!;
    const end = Date.parse(String(a.ends_at));
    recomputeOnRead(s.store, 'p-chen', end - 1);
    expect(statusOf(s.store, 'p-chen').status).toBe('restricted');
    recomputeOnRead(s.store, 'p-chen', end + 1);
    expect(statusOf(s.store, 'p-chen').status).toBe('active');
    expect(n(s.store, 'account_notices', "recipient_account_id = 'p-chen' AND kind = 'restriction_expired'")).toBe(1);
    const audits = n(s.store, 'audit_events');
    recomputeOnRead(s.store, 'p-chen', end + 2);
    recomputeOnRead(s.store, 'p-chen', end + 3);
    expect(n(s.store, 'audit_events')).toBe(audits);
    expect(n(s.store, 'account_notices', "kind = 'restriction_expired'")).toBe(1);
  });

  it('a raw restriction with no ledger entry is never turned into access by recomputation (fail-closed)', () => {
    s = scratchStore();
    s.store.db.prepare("UPDATE account_status SET status = 'restricted', reason_code = 'simulated_risk' WHERE persona_id = 'p-zhou'").run();
    recomputeOnRead(s.store, 'p-zhou', Date.parse('2027-06-01T00:00:00Z'));
    expect(statusOf(s.store, 'p-zhou').status).toBe('restricted');
  });

  it('no runtime action is future-dated: starts_at never exceeds the high-water time at imposition', () => {
    s = scratchStore();
    const b = confirmedSelf(s.store);
    toAwaiting(s.store, b);
    incidentBy(s.store, 'p-wang', b, 'safety_concern', 'urgent', atS(b, 100));
    const hw = Date.parse(String(row<{ value: string }>(s.store, "SELECT value FROM meta WHERE key = 'demo_high_water'")?.value ?? new Date(0).toISOString()));
    for (const a of rows<{ starts_at: string; created_at: string }>(s.store, 'SELECT starts_at, created_at FROM enforcement_actions')) {
      expect(a.starts_at).toBe(a.created_at);
      if (!Number.isNaN(hw)) expect(Date.parse(a.starts_at)).toBeLessThanOrEqual(Math.max(hw, Date.parse(a.created_at)));
    }
  });
});

describe('suspension evidence (§Q.5)', () => {
  it('a suspension needs a substantiated item: an open incident, a missing id or another subject is refused', () => {
    s = scratchStore();
    const b = confirmedSelf(s.store);
    toAwaiting(s.store, b);
    const inc = incidentBy(s.store, 'p-wang', b, 'safety_concern', 'routine', atS(b, 100));
    const item = itemsOf(s, 'p-chen')[0]!;
    const body = { expected_version: item.version, decision: 'confirm_suspension', reason_code: 'safety', evidence_kind: 'incident', evidence_id: inc };
    expect(decide(s, 'p-moderator', String(item.id), body, atS(b, 200))).toMatchObject({ ok: false, error: 'evidence_required' }); // still open
    expect(decide(s, 'p-moderator', String(item.id), { ...body, evidence_id: 'in-0000000000000000' }, atS(b, 200))).toMatchObject({ ok: false, error: 'evidence_required' });
    expect(decide(s, 'p-moderator', String(item.id), { ...body, evidence_kind: undefined }, atS(b, 200))).toMatchObject({ ok: false, error: 'invalid_body' });
    expect(n(s.store, 'enforcement_actions')).toBe(0);
    s.store.db.prepare("UPDATE incidents SET status = 'triaged' WHERE id = ?").run(inc);
    expect(decide(s, 'p-moderator', String(item.id), body, atS(b, 200))).toMatchObject({ ok: true });
    expect(actionsOf(s, 'p-chen')[0]).toMatchObject({ kind: 'suspension', decided_by: 'p-moderator', evidence_kind: 'incident', evidence_id: inc, ends_at: null });
  });

  it('a no-further-action decision carries no evidence and imposes nothing', () => {
    s = scratchStore();
    const b = confirmedSelf(s.store);
    toAwaiting(s.store, b);
    incidentBy(s.store, 'p-wang', b, 'conduct_concern', 'routine', atS(b, 100));
    const item = itemsOf(s, 'p-chen')[0]!;
    expect(decide(s, 'p-moderator', String(item.id), { expected_version: item.version, decision: 'no_further_action', reason_code: 'safety' }, atS(b, 200))).toMatchObject({ ok: false, error: 'invalid_body' });
    expect(decide(s, 'p-moderator', String(item.id), { expected_version: item.version, decision: 'no_further_action' }, atS(b, 200))).toMatchObject({ ok: true, actionId: null });
    expect(decide(s, 'p-moderator', String(item.id), { expected_version: Number(item.version) + 1, decision: 'no_further_action' }, atS(b, 201))).toMatchObject({ ok: false, error: 'invalid_transition' });
    expect(n(s.store, 'enforcement_actions')).toBe(0);
  });
});

describe('historical moderator conflicts (I-17)', () => {
  it('a moderator who was a booking party or a reporter about the subject neither sees nor decides the item', () => {
    s = scratchStore();
    const b = confirmedSelf(s.store);
    toAwaiting(s.store, b);
    incidentBy(s.store, 'p-wang', b, 'conduct_concern', 'routine', atS(b, 100));
    const item = itemsOf(s, 'p-chen')[0]!;
    // p-moderator becomes a historical reporter about 小陈 through the real M09 report path.
    const rep = fileContentReport({ store: s.store, caller: 'p-moderator', now: atS(b, 150) } as never, { clientId: uuid4(), kind: 'post', id: V9_SEED.posts.chenPark, category: 'harassment' }, true);
    expect(rep.ok).toBe(true);
    expect(modEnforcementQueue(s.store, 'p-moderator', atS(b, 200))!.map((i) => i.id)).not.toContain(item.id);
    expect(modEnforcementItem(s.store, 'p-moderator', String(item.id), atS(b, 200))).toBe('conflict');
    expect(decide(s, 'p-moderator', String(item.id), { expected_version: item.version, decision: 'no_further_action' }, atS(b, 200))).toMatchObject({ ok: false, error: 'conflict_of_interest' });
    expect(modEnforcementQueue(s.store, 'p-moderator-2', atS(b, 200))!.map((i) => i.id)).toContain(item.id);
  });

  it('a non-moderator gets not_moderator; the queue view carries no reporter identity', () => {
    s = scratchStore();
    const b = confirmedSelf(s.store);
    toAwaiting(s.store, b);
    incidentBy(s.store, 'p-wang', b, 'conduct_concern', 'routine', atS(b, 100));
    expect(modEnforcementQueue(s.store, 'p-zhou', atS(b, 200))).toBeNull();
    expect(modEnforcementItem(s.store, 'p-zhou', 'er-0000000000000000', atS(b, 200))).toBe('not_moderator');
    const q = modEnforcementQueue(s.store, 'p-moderator', atS(b, 200))!;
    expect(JSON.stringify(q)).not.toMatch(/p-wang|reporter_account|王阿姨/);
  });
});

describe('own enforcement view (§C.4)', () => {
  it('lists own actions in category terms without reporters, signals or the deciding moderator', () => {
    s = scratchStore();
    const b = confirmedSelf(s.store);
    toAwaiting(s.store, b);
    incidentBy(s.store, 'p-wang', b, 'safety_concern', 'urgent', atS(b, 100));
    const v = ownEnforcement(s.store, 'p-chen', atS(b, 200));
    expect(v.status).toBe('restricted');
    expect(v.actions).toHaveLength(1);
    expect(v.actions[0]).toMatchObject({ kind: 'temporary_risk', active: true, appealable: true, lifted: null, appeal: null });
    expect(JSON.stringify(v)).not.toMatch(/p-wang|p-moderator|reporter|signal|booking/);
    expect(ownEnforcement(s.store, 'p-wang', atS(b, 200)).actions).toEqual([]);
  });

  it('the appeal deadline is imposition + 14 days', () => {
    s = scratchStore();
    const b = confirmedSelf(s.store);
    toAwaiting(s.store, b);
    incidentBy(s.store, 'p-wang', b, 'safety_concern', 'urgent', atS(b, 100));
    const a = actionsOf(s, 'p-chen')[0]!;
    expect(Date.parse(String(a.appeal_deadline)) - Date.parse(String(a.starts_at))).toBe(14 * DAY);
  });
});

describe('closed visits are never restricted retroactively', () => {
  it('an incident after closure on a settled booking is inert and does not restrict', () => {
    s = scratchStore();
    const b = closedSelf(s.store);
    incidentBy(s.store, 'p-wang', b, 'safety_concern', 'urgent', atS(b, 600));
    // post-settlement incidents are non-blocking: no emergency path.
    expect(n(s.store, 'enforcement_actions')).toBe(0);
    expect(statusOf(s.store, 'p-chen').status).toBe('active');
  });
});

describe('report signals: qualification and rolling deduplication (§Q.5)', () => {
  const report = (sc: Scratch, caller: string, post: string, at: Date, category = 'harassment') =>
    fileContentReport({ store: sc.store, caller, now: at } as never, { clientId: uuid4(), kind: 'post', id: post, category: category as never }, true);

  it('an unrelated reporter is recorded unqualified; a related one counts once per 7 days; nothing restricts', () => {
    s = scratchStore();
    const b = confirmedSelf(s.store); // 王阿姨 and 小陈 now share a booking (a relationship)
    expect(report(s, 'p-zhou', V9_SEED.posts.chenPark, atS(b, -3000)).ok).toBe(true);
    expect(report(s, 'p-wang', V9_SEED.posts.chenPark, atS(b, -2900)).ok).toBe(true);
    expect(report(s, 'p-wang', V9_SEED.posts.chenTea, atS(b, -2800)).ok).toBe(true);
    const sig = rows<{ reporter_account_id: string; qualified: number; counted: number }>(
      s.store,
      "SELECT reporter_account_id, qualified, counted FROM risk_signals WHERE subject_account_id = 'p-chen' ORDER BY created_at",
    );
    expect(sig).toEqual([
      { reporter_account_id: 'p-zhou', qualified: 0, counted: 0 },
      { reporter_account_id: 'p-wang', qualified: 1, counted: 1 },
      { reporter_account_id: 'p-wang', qualified: 1, counted: 0 },
    ]);
    expect(n(s.store, 'enforcement_actions')).toBe(0);
    expect(statusOf(s.store, 'p-chen').status).toBe('active');
  });

  it('a category that is not signal-bearing records no signal', () => {
    s = scratchStore();
    const b = confirmedSelf(s.store);
    expect(report(s, 'p-wang', V9_SEED.posts.chenPark, atS(b, -2900), 'spam').ok).toBe(true);
    expect(n(s.store, 'risk_signals')).toBe(0);
  });
});

describe('review M2: suspension evidence must be about the subject', () => {
  it("the subject's own complaint is never evidence against them; an incident attributed to them is", () => {
    s = scratchStore();
    const b = confirmedSelf(s.store);
    toAwaiting(s.store, b);
    const own = incidentBy(s.store, 'p-wang', b, 'conduct_concern', 'routine', atS(b, 100)); // 王阿姨 about 小陈
    const about = incidentBy(s.store, 'p-chen', b, 'conduct_concern', 'routine', atS(b, 101)); // 小陈 about 王阿姨
    s.store.db.prepare("UPDATE incidents SET status = 'triaged' WHERE id IN (?, ?)").run(own, about);
    const item = itemsOf(s, 'p-wang')[0]!;
    const body = (evidence: string) => ({ expected_version: item.version, decision: 'confirm_suspension', reason_code: 'conduct', evidence_kind: 'incident', evidence_id: evidence });
    expect(decide(s, 'p-moderator', String(item.id), body(own), atS(b, 200))).toMatchObject({ ok: false, error: 'evidence_required' });
    expect(n(s.store, 'enforcement_actions')).toBe(0);
    expect(decide(s, 'p-moderator', String(item.id), body(about), atS(b, 200))).toMatchObject({ ok: true });
    expect(statusOf(s.store, 'p-wang').status).toBe('restricted');
  });
});
