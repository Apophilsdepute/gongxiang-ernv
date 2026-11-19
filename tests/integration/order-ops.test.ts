// M03 T3: transactional order persistence and audit (src/store/orders.ts). No HTTP routes:
// these are the store operations that T4/T5 will expose. Scratch databases only.
// Clock fixed at 2026-12-01 10:00 Beijing time (M03_PLAN.md §8.1 test clock).
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { checksum } from '../../src/domain/checksum.ts';
import { openStore, type Store } from '../../src/store/db.ts';
import { closeOrder, createOrderDraft, decideModerationCase, editOrder, type OrderOpResult, submitOrder } from '../../src/store/orders.ts';
import { foreignKeyViolations } from '../../src/store/schema.ts';

const NOW = new Date('2026-12-01T02:00:00Z');
let dir: string;
let store: Store;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'gx-ops3-'));
  store = openStore(dir);
});
afterEach(() => {
  store.close();
  rmSync(dir, { recursive: true, force: true });
});

const snapshot = () => checksum({ ...store.dumpFixtureTables(), audit: store.auditEvents() });
const ok = (r: OrderOpResult) => {
  if (!r.ok) throw new Error(`expected ok, got ${JSON.stringify(r)}`);
  return r;
};
const complete = {
  category: 'mahjong',
  description: '周六一起打麻将',
  duration_min: 120,
  price_fen: 8000,
  schedule_kind: 'fixed',
  fixed_start: '2026-12-12T14:00',
  place_type: 'public',
  area_code: 'bj-haidian',
};
const create = (actorId: string | null, input: unknown) => createOrderDraft(store, { actorId, input, now: NOW });
const submit = (actorId: string | null, orderId: string, expectedRevision: unknown) =>
  submitOrder(store, { actorId, orderId, input: { expectedRevision }, now: NOW });
const edit = (actorId: string | null, orderId: string, input: unknown) => editOrder(store, { actorId, orderId, input, now: NOW });
const decide = (actorId: string | null, caseId: string, input: unknown) =>
  decideModerationCase(store, { actorId, caseId, input, now: NOW });
const restrict = (id: string) => store.setAccountStatus({ personaId: id, status: 'restricted', reasonCode: null, since: 'x' });
const identityPending = (id: string) =>
  store.setCheck({ personaId: id, checkType: 'identity', result: 'pending', decidedAt: 'x', evidenceRef: 'mock-ev-x' });

describe('create → submit (AT-01, AT-03; PR-001, PR-012)', () => {
  it('王阿姨 (self) creates and submits a Mahjong order → published, audited with ids only', () => {
    const d = ok(create('p-wang', { recipientId: 'r-wang', ...complete }));
    expect(d.order).toMatchObject({ status: 'draft', revision: 1, requester_account_id: 'p-wang', recipient_id: 'r-wang' });
    expect(d.order.id).toMatch(/^o-[0-9a-f]{16}$/);
    const s = ok(submit('p-wang', d.order.id, 1));
    expect(s.order).toMatchObject({ status: 'published', revision: 2 });
    expect(s.case).toBeNull();
    expect(store.listScreenings(d.order.id)).toMatchObject([{ order_revision: 2, outcome: 'pass', rule_ids: '[]' }]);
    const audit = store.auditEvents();
    expect(audit.map((e) => [e.actor, e.operation])).toEqual([
      ['p-wang', 'order_created'],
      ['p-wang', 'order_submitted'],
    ]);
    expect(JSON.parse(audit[1]!.detail)).toEqual({
      order_id: d.order.id,
      revision: 2,
      outcome: 'pass',
      rule_ids: [],
      rules_version: 'screening-rules-v1',
      status: 'published',
    });
  });

  it('李女士 (active manager) creates for 李奶奶 (accountless) → requester ≠ recipient', () => {
    const d = ok(create('p-li-daughter', { recipientId: 'r-li', ...complete, category: 'chat', place_type: 'home' }));
    expect(d.order).toMatchObject({ requester_account_id: 'p-li-daughter', recipient_id: 'r-li' });
  });

  it('a prohibited description is held with a prohibited case; an errand with a review case', () => {
    const a = ok(create('p-wang', { recipientId: 'r-wang', ...complete, description: '想找人陪同就医' }));
    const sa = ok(submit('p-wang', a.order.id, 1));
    expect(sa.order.status).toBe('held');
    expect(sa.case).toMatchObject({ severity: 'prohibited', status: 'open', order_revision: 2 });
    const b = ok(create('p-wang', { recipientId: 'r-wang', ...complete, category: 'errand', description: '买菜' }));
    expect(ok(submit('p-wang', b.order.id, 1)).case).toMatchObject({ severity: 'review' });
  });

  it('an incomplete draft or an out-of-range schedule cannot be submitted (state unchanged)', () => {
    const d = ok(create('p-wang', { recipientId: 'r-wang', category: 'chat' }));
    const before = snapshot();
    expect(submit('p-wang', d.order.id, 1)).toEqual({ ok: false, error: 'incomplete_order', field: 'duration_min' });
    expect(snapshot()).toBe(before);
    const e = ok(create('p-wang', { recipientId: 'r-wang', ...complete, fixed_start: '2026-12-01T14:00' }));
    expect(submit('p-wang', e.order.id, 1)).toEqual({ ok: false, error: 'schedule_out_of_range', field: 'fixed_start' });
  });
});

describe('authorization (P-01, P-04, P-15, O1–O4)', () => {
  it('unrelated and nonexistent recipients look the same (not_found); nothing is written', () => {
    const before = snapshot();
    for (const [actor, rid] of [
      ['p-li-daughter', 'r-wang'],
      ['p-chen', 'r-li'],
      ['p-community', 'r-wang'],
      ['p-moderator', 'r-li'],
      ['p-wang', 'r-nope'],
    ] as const) {
      expect(create(actor, { recipientId: rid, ...complete })).toEqual({ ok: false, error: 'not_found' });
    }
    expect(snapshot()).toBe(before);
  });

  it('no acting account, or a recipient-only record as actor → no_persona', () => {
    expect(create(null, { recipientId: 'r-wang', ...complete })).toEqual({ ok: false, error: 'no_persona' });
    expect(create('p-li-recipient', { recipientId: 'r-li', ...complete })).toEqual({ ok: false, error: 'no_persona' });
  });

  it('forged requester, status, revision and role fields have no effect (O5)', () => {
    const d = ok(
      create('p-wang', {
        recipientId: 'r-wang',
        ...complete,
        requester_account_id: 'p-chen',
        status: 'published',
        revision: 9,
        role: 'moderator',
        city_code: 'shanghai',
      }),
    );
    expect(d.order).toMatchObject({ requester_account_id: 'p-wang', status: 'draft', revision: 1, city_code: 'beijing' });
  });

  it('other accounts cannot modify or even detect an order (not_found)', () => {
    for (const actor of ['p-li-daughter', 'p-chen', 'p-community', 'p-moderator']) {
      expect(edit(actor, 'o-wang-1', { expectedRevision: 1, description: 'x' })).toEqual({ ok: false, error: 'not_found' });
      expect(submit(actor, 'o-wang-2', 1)).toEqual({ ok: false, error: 'not_found' });
      expect(closeOrder(store, { actorId: actor, orderId: 'o-wang-1', input: { expectedRevision: 1 }, now: NOW })).toEqual({ ok: false, error: 'not_found' });
    }
    expect(edit('p-wang', 'o-nope', { expectedRevision: 1 })).toEqual({ ok: false, error: 'not_found' });
  });

  it('a revoked manager loses the orders and the recipient at once (O2)', () => {
    store.setManagerAuthStatus('ma-li-1', 'revoked', 'x');
    expect(edit('p-li-daughter', 'o-li-1', { expectedRevision: 1, description: '新' })).toEqual({ ok: false, error: 'not_found' });
    expect(create('p-li-daughter', { recipientId: 'r-li', ...complete })).toEqual({ ok: false, error: 'not_found' });
  });

  it('identity pending manager → not_found; restored → allowed again', () => {
    identityPending('p-li-daughter');
    expect(edit('p-li-daughter', 'o-li-1', { expectedRevision: 1, description: '新' })).toEqual({ ok: false, error: 'not_found' });
    store.setCheck({ personaId: 'p-li-daughter', checkType: 'identity', result: 'passed', decidedAt: 'x', evidenceRef: 'mock-ev-x' });
    expect(edit('p-li-daughter', 'o-li-1', { expectedRevision: 1, description: '妈妈想聊天' }).ok).toBe(true);
  });

  it('restricted self-requester: writes refused with requester_not_eligible (O3)', () => {
    restrict('p-wang');
    expect(create('p-wang', { recipientId: 'r-wang', ...complete })).toEqual({ ok: false, error: 'requester_not_eligible' });
    expect(edit('p-wang', 'o-wang-1', { expectedRevision: 1, description: 'x' })).toEqual({ ok: false, error: 'requester_not_eligible' });
  });
});

describe('privacy guard (OD-5): contact text is refused, never stored or audited', () => {
  const contacts = ['电话13800138000', '微信号：wang_ayi88', '微信号abcdef', 'wx abcdef', 'mail a@b.com', '中关村大街27号', 'www.example.com'];
  for (const text of contacts) {
    it(`refuses ${JSON.stringify(text)} on create and on edit`, () => {
      const before = snapshot();
      expect(create('p-wang', { recipientId: 'r-wang', category: 'chat', description: text })).toEqual({ ok: false, error: 'contact_info_not_allowed' });
      expect(edit('p-wang', 'o-wang-2', { expectedRevision: 1, description: text })).toEqual({ ok: false, error: 'contact_info_not_allowed' });
      expect(snapshot()).toBe(before);
      const all = JSON.stringify({ d: store.dumpFixtureTables(), a: store.auditEvents() });
      expect(all).not.toContain(text);
    });
  }

  it('audit details never contain description text', () => {
    const d = ok(create('p-wang', { recipientId: 'r-wang', ...complete, description: '独特的描述文字甲乙丙' }));
    ok(submit('p-wang', d.order.id, 1));
    ok(edit('p-wang', d.order.id, { expectedRevision: 2, description: '帮忙洗澡丁戊己' }));
    for (const e of store.auditEvents()) {
      expect(e.detail).not.toMatch(/甲乙丙|丁戊己|洗澡/);
    }
  });
});

describe('editing a submitted order is rescreened atomically (OD-4, P-13, AT-17)', () => {
  it('published Mahjong edited to bathing → held in the same transaction, prohibited case opened', () => {
    const r = ok(edit('p-wang', 'o-wang-1', { expectedRevision: 1, description: '帮忙洗澡' }));
    expect(r.order).toMatchObject({ status: 'held', revision: 2, description: '帮忙洗澡' });
    expect(store.getOrder('o-wang-1')).toMatchObject({ status: 'held', revision: 2 });
    expect(r.case).toMatchObject({ severity: 'prohibited', status: 'open', order_revision: 2 });
    expect(store.auditEvents().map((e) => e.operation)).toEqual(['order_updated', 'order_submitted']);
  });

  it('a held order edited into a compliant request publishes and supersedes the old case (the only path for a prohibited order)', () => {
    const r = ok(edit('p-li-daughter', 'o-li-2', { expectedRevision: 1, description: '陪奶奶在公园散步聊天', category: 'chat', place_type: 'home' }));
    expect(r.order.status).toBe('published');
    expect(store.getCase('mc-li-2')?.status).toBe('superseded');
    expect(store.openCaseForOrder('o-li-2')).toBeUndefined();
  });

  it('a held review case edited to add a prohibited cue → new prohibited case', () => {
    const r = ok(edit('p-wang', 'o-wang-3', { expectedRevision: 1, description: '买菜后陪同就医' }));
    expect(store.getCase('mc-wang-3')?.status).toBe('superseded');
    expect(r.case?.severity).toBe('prohibited');
  });

  it('a fault after the order write rolls back everything (screening, case, audit)', () => {
    const before = snapshot();
    // Fault injection: make the case insert fail via a temporary trigger.
    store.db.exec("CREATE TEMP TRIGGER boom BEFORE INSERT ON moderation_cases BEGIN SELECT RAISE(ABORT, 'injected'); END;");
    expect(() => edit('p-wang', 'o-wang-1', { expectedRevision: 1, description: '帮忙洗澡' })).toThrow(/injected/);
    store.db.exec('DROP TRIGGER boom');
    expect(snapshot()).toBe(before);
  });

  it('a draft edit is not screened', () => {
    const r = ok(edit('p-wang', 'o-wang-2', { expectedRevision: 1, description: '帮忙喂药' }));
    expect(r.order.status).toBe('draft');
    expect(store.listScreenings('o-wang-2')).toEqual([]);
  });
});

describe('revisions, retries and terminal states', () => {
  it('double-submit of a complete draft → exactly one screening and one stale_revision', () => {
    const d = ok(create('p-wang', { recipientId: 'r-wang', ...complete }));
    expect(submit('p-wang', d.order.id, 1).ok).toBe(true);
    expect(submit('p-wang', d.order.id, 1)).toEqual({ ok: false, error: 'stale_revision' });
    expect(store.listScreenings(d.order.id)).toHaveLength(1);
  });
  it('two store connections racing on the same submit: exactly one wins', () => {
    const d = ok(create('p-wang', { recipientId: 'r-wang', ...complete }));
    const other = openStore(dir);
    try {
      const a = submitOrder(store, { actorId: 'p-wang', orderId: d.order.id, input: { expectedRevision: 1 }, now: NOW });
      const b = submitOrder(other, { actorId: 'p-wang', orderId: d.order.id, input: { expectedRevision: 1 }, now: NOW });
      expect([a.ok, b.ok].sort()).toEqual([false, true]);
      expect(store.listScreenings(d.order.id)).toHaveLength(1);
    } finally {
      other.close();
    }
  });
  it('closed and rejected orders are terminal', () => {
    ok(closeOrder(store, { actorId: 'p-wang', orderId: 'o-wang-1', input: { expectedRevision: 1 }, now: NOW }));
    expect(edit('p-wang', 'o-wang-1', { expectedRevision: 2, description: 'x' })).toEqual({ ok: false, error: 'invalid_transition' });
    expect(closeOrder(store, { actorId: 'p-wang', orderId: 'o-wang-1', input: { expectedRevision: 2 }, now: NOW })).toEqual({ ok: false, error: 'invalid_transition' });
  });
  it('closing a held order supersedes its open case', () => {
    ok(closeOrder(store, { actorId: 'p-wang', orderId: 'o-wang-3', input: { expectedRevision: 1 }, now: NOW }));
    expect(store.getCase('mc-wang-3')?.status).toBe('superseded');
    expect(foreignKeyViolations(store.db)).toEqual([]);
  });
});

describe('moderation decisions (store level; T5 routes are not part of Batch 1)', () => {
  const approve = { decision: 'approve', reasonCode: 'within_scope', orderRevision: 1 };
  const reject = (reasonCode: string) => ({ decision: 'reject', reasonCode, orderRevision: 1 });

  it('approve the review case → o-wang-3 published; audited with the moderator persona as actor', () => {
    const r = ok(decide('p-moderator', 'mc-wang-3', approve));
    expect(r.order).toMatchObject({ id: 'o-wang-3', status: 'published', revision: 2 });
    expect(r.case).toMatchObject({ status: 'decided', decision: 'approve', reason_code: 'within_scope', decided_by: 'p-moderator' });
    const [e] = store.auditEvents();
    expect([e!.actor, e!.operation, JSON.parse(e!.detail)]).toEqual([
      'p-moderator',
      'moderation_decided',
      { case_id: 'mc-wang-3', order_id: 'o-wang-3', revision: 1, decision: 'approve', reason_code: 'within_scope' },
    ]);
  });

  it('reject the prohibited case → o-li-2 rejected (independent of the approval above)', () => {
    ok(decide('p-moderator', 'mc-li-2', reject('out_of_scope_medical')));
    expect(store.getOrder('o-li-2')?.status).toBe('rejected');
  });

  describe('NON-NEGOTIABLE: approving a prohibited case is refused and changes nothing', () => {
    const forged: unknown[] = [
      approve,
      { ...approve, severity: 'review' },
      { ...approve, force: true, override: true, outcome: 'pass' },
      { ...approve, caseSeverity: 'review', kase: { severity: 'review' } },
    ];
    for (const input of forged) {
      it(JSON.stringify(input), () => {
        const before = snapshot();
        expect(decide('p-moderator', 'mc-li-2', input)).toEqual({ ok: false, error: 'prohibited_not_approvable' });
        expect(snapshot()).toBe(before);
        expect(store.getOrder('o-li-2')?.status).toBe('held');
      });
    }
    it('a medical-accompaniment and an off-platform-payment request are reject-only too', () => {
      for (const text of ['想找人陪同就医', '线下付款，别走平台']) {
        const d = ok(create('p-wang', { recipientId: 'r-wang', ...complete, description: text }));
        const s = ok(submit('p-wang', d.order.id, 1));
        expect(decide('p-moderator', s.case!.id, { ...approve, orderRevision: 2 })).toEqual({ ok: false, error: 'prohibited_not_approvable' });
        expect(ok(decide('p-moderator', s.case!.id, { ...reject('other_policy'), orderRevision: 2 })).order.status).toBe('rejected');
      }
    });
    it('a mere doctor mention is review and approvable', () => {
      const d = ok(create('p-wang', { recipientId: 'r-wang', ...complete, category: 'park_walk', description: '医生朋友推荐去公园散步' }));
      const s = ok(submit('p-wang', d.order.id, 1));
      expect(s.case?.severity).toBe('review');
      expect(ok(decide('p-moderator', s.case!.id, { ...approve, orderRevision: 2 })).order.status).toBe('published');
    });
  });

  it('only an active, verified moderator decides; operator status is irrelevant here', () => {
    for (const a of ['p-wang', 'p-li-daughter', 'p-chen', 'p-community']) {
      expect(decide(a, 'mc-wang-3', approve)).toEqual({ ok: false, error: 'not_moderator' });
      expect(decide(a, 'mc-nope', approve)).toEqual({ ok: false, error: 'not_moderator' });
    }
    expect(decide(null, 'mc-wang-3', approve)).toEqual({ ok: false, error: 'no_persona' });
    restrict('p-moderator');
    expect(decide('p-moderator', 'mc-wang-3', approve)).toEqual({ ok: false, error: 'not_moderator' });
  });

  it('identity-pending moderator loses moderation', () => {
    identityPending('p-moderator');
    expect(decide('p-moderator', 'mc-wang-3', approve)).toEqual({ ok: false, error: 'not_moderator' });
  });

  it('unknown case → not_found (for a moderator)', () => {
    expect(decide('p-moderator', 'mc-nope', approve)).toEqual({ ok: false, error: 'not_found' });
  });

  it('a decision on a stale revision (requester edited in between) is refused; the case is superseded', () => {
    ok(edit('p-wang', 'o-wang-3', { expectedRevision: 1, description: '周一下午陪我去超市买菜' }));
    expect(decide('p-moderator', 'mc-wang-3', approve)).toEqual({ ok: false, error: 'case_not_open' });
    const newCase = store.openCaseForOrder('o-wang-3')!;
    expect(decide('p-moderator', newCase.id, approve)).toEqual({ ok: false, error: 'stale_revision' });
  });

  it('repeated or racing decisions: exactly one succeeds', () => {
    const other = openStore(dir);
    try {
      const a = decideModerationCase(store, { actorId: 'p-moderator', caseId: 'mc-wang-3', input: approve, now: NOW });
      const b = decideModerationCase(other, { actorId: 'p-moderator', caseId: 'mc-wang-3', input: reject('other_policy'), now: NOW });
      expect([a.ok, b.ok]).toEqual([true, false]);
      expect(b).toEqual({ ok: false, error: 'case_not_open' });
      expect(store.auditEvents().filter((e) => e.operation === 'moderation_decided')).toHaveLength(1);
    } finally {
      other.close();
    }
  });
});
