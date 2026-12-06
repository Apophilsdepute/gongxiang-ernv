// RW-B1 (AUTH-RW-B1; RW_B1_T0.md §3.1, §7, §7.1 C3, C7; §2.5 probes as permanent tests): fixture-v11 structure,
// the journal and issue guards, single-debit purchases, coupon validity, equip, settings, codes and reset.
// Scratch databases only.
import { Worker } from 'node:worker_threads';
import { afterEach, describe, expect, it } from 'vitest';
import { FIXTURE_TABLES, V11_TABLES } from '../../src/domain/fixture.ts';
import { CODE_ALPHABET } from '../../src/domain/rewards.ts';
import { openStore } from '../../src/store/db.ts';
import { resetToFixture } from '../../src/store/reset.ts';
import { equip, markRewardsRead, purchase, rewardsOf, unreadCount, updateSettings } from '../../src/store/rewards.ts';
import { m11CoherenceProblems, V11_OBJECTS } from '../../src/store/schema.ts';
import { always, credit, journal, type Scratch, scratchStore, sync } from '../support/rw.ts';

const opened: Scratch[] = [];
afterEach(() => {
  for (const s of opened.splice(0)) s.done();
});
const fresh = () => {
  const s = scratchStore('gx-rw-');
  opened.push(s);
  return s;
};
const NOW = new Date('2026-12-02T02:00:00.000Z');
/** Reopens the scratch store (or only marks it closed when the database cannot be opened). */
function reopen(s: Scratch, open = true): void {
  if (open) {
    s.store = openStore(s.dir);
    s.db = s.store.db;
  }
}
const k = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const buy = (s: Scratch, item: string, n: number, account = 'p-zhou', hooks = {}) =>
  purchase(s.store, { account, clientId: k(n), item: item as never, now: NOW, revalidate: always, hooks });
const count = (s: Scratch, t: string) => (s.db.prepare(`SELECT count(*) AS n FROM ${t}`).get() as { n: number }).n;
const insertJournal = (s: Scratch, o: { seq?: number; account?: string; type?: string; kind?: string; ref?: string; key?: string; points?: number; growth?: number }) =>
  s.db
    .prepare(`INSERT INTO rw_journal (seq, id, account_id, entry_type, source_kind, source_ref, effect_key, points, growth, policy_version, source_at, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, '2026-12-01T00:00:00.000Z', '2026-12-01T00:00:00.000Z')`)
    .run(
      o.seq ?? (s.db.prepare('SELECT coalesce(max(seq), 0) + 1 AS s FROM rw_journal').get() as { s: number }).s,
      `rj-${Math.random().toString(16).slice(2, 10).padStart(8, '0')}00000000`,
      o.account ?? 'p-zhou', o.type ?? 'earn', o.kind ?? 'post', o.ref ?? 'x', o.key ?? `k-${Math.random()}`, o.points ?? 10, o.growth ?? o.points ?? 10,
    );

describe('structure (§3.1; §2.5)', () => {
  it('8 rewards tables, 71 managed fixture tables, 75 database tables; 24 named rewards objects; F1 prefixes', () => {
    const s = fresh();
    expect(V11_TABLES).toHaveLength(8);
    expect(FIXTURE_TABLES).toHaveLength(71);
    expect((s.db.prepare("SELECT count(*) AS n FROM sqlite_master WHERE type = 'table'").get() as { n: number }).n).toBe(75);
    expect(V11_OBJECTS).toHaveLength(24);
    for (const o of [...V11_TABLES, ...V11_OBJECTS]) expect(o).toMatch(/^rwg?_/);
    expect(m11CoherenceProblems(s.db)).toEqual([]);
    for (const t of V11_TABLES) expect(count(s, t), t).toBe(t === 'rw_policy' ? 1 : 0);
  });
});

describe('journal guards (RW-I 1, 3, 10)', () => {
  it('sequence must be max + 1; recipient profiles refused; duplicate effect key refused; update and delete refused', () => {
    const s = fresh();
    insertJournal(s, { key: 'a' });
    expect(() => insertJournal(s, { seq: 3 })).toThrow(/rw_journal insert refused/);
    expect(() => insertJournal(s, { account: 'p-li-recipient' })).toThrow(/rw_journal insert refused/);
    expect(() => insertJournal(s, { key: 'a' })).toThrow(/UNIQUE/);
    expect(() => insertJournal(s, { type: 'earn', points: 10, growth: 9 })).toThrow(/CHECK/);
    expect(() => s.db.prepare('UPDATE rw_journal SET points = 1').run()).toThrow(/append-only/);
    expect(() => s.db.prepare('DELETE FROM rw_journal').run()).toThrow(/reset/);
    expect(() => s.db.prepare('UPDATE rw_policy SET post_rowid_mark = 0').run()).toThrow(/immutable/);
  });

  it('a spend may not overdraw (the balance check is a trigger in the same transaction)', () => {
    const s = fresh();
    insertJournal(s, { points: 100 });
    expect(() => insertJournal(s, { type: 'spend', kind: 'shop_coupon', points: -250, growth: 0 })).toThrow(/balance/);
  });
});

describe('C7: one debit, one item', () => {
  it('a purchase writes exactly one debit and one item; the balance falls, growth does not', () => {
    const s = fresh();
    credit(s.store, 'p-zhou', 800);
    const r = buy(s, 'coupon_1000', 1);
    expect(r).toMatchObject({ ok: true, replay: false, item: 'coupon_1000', points: 500, balance: 300 });
    const me = rewardsOf(s.store, 'p-zhou', NOW);
    expect([me.balance, me.growth, me.coupons.length]).toEqual([300, 800, 1]);
    expect(me.coupons[0]).toMatchObject({ face_fen: 1000, min_spend_fen: 1000, status: 'available', expires_at: '2027-03-02T02:00:00.000Z' });
  });

  it('insufficient points, an owned cosmetic and a reused client id with a different item are refused with no write', () => {
    const s = fresh();
    credit(s.store, 'p-zhou', 400);
    expect(buy(s, 'coupon_1000', 1)).toEqual({ ok: false, error: 'insufficient_points' });
    expect(buy(s, 'flower', 2)).toMatchObject({ ok: true });
    expect(buy(s, 'flower', 3)).toEqual({ ok: false, error: 'already_owned' });
    expect(buy(s, 'coupon_500', 2)).toEqual({ ok: false, error: 'idempotency_key_reused' });
    expect(buy(s, 'flower', 2)).toMatchObject({ ok: true, replay: true });
    expect(journal(s.store).filter((j) => j.entry_type === 'spend')).toHaveLength(1);
  });

  it('fault injection after the debit and after the issue: no debit and no partial item', () => {
    const s = fresh();
    credit(s.store, 'p-zhou', 1000);
    const before = journal(s.store);
    for (const hooks of [{ afterDebit: () => { throw new Error('fault'); } }, { afterIssue: () => { throw new Error('fault'); } }]) {
      expect(() => buy(s, 'coupon_500', 9, 'p-zhou', hooks)).toThrow('fault');
      expect(journal(s.store)).toEqual(before);
      expect([count(s, 'rw_coupons'), count(s, 'rw_entitlements')]).toEqual([0, 0]);
    }
  });

  it('issue guards: a face mismatch, a second item on one debit and cross-table reuse are refused', () => {
    const s = fresh();
    credit(s.store, 'p-zhou', 1000);
    const r = buy(s, 'coupon_500', 1) as { target_id: string };
    const seq = (s.db.prepare('SELECT journal_seq FROM rw_coupons').get() as { journal_seq: number }).journal_seq;
    expect(() => s.db.prepare(`INSERT INTO rw_entitlements (id, owner_account_id, item_id, journal_seq, acquired_at) VALUES ('re-00000000000000ab', 'p-zhou', 'flower', ?, '2026-12-02T02:00:00.000Z')`).run(seq)).toThrow(/own exact points debit/);
    expect(() => s.db.prepare(`INSERT INTO rw_coupons (id, owner_account_id, source, face_fen, min_spend_fen, journal_seq, issued_at, expires_at) VALUES (?, 'p-zhou', 'points', 500, 500, ?, '2026-12-02T02:00:00.000Z', '2027-01-01T00:00:00.000Z')`).run('rc-00000000000000ab', seq)).toThrow(/UNIQUE|own exact/);
    insertJournal(s, { type: 'spend', kind: 'shop_coupon', ref: 'rc-00000000000000cd', points: -250, growth: 0 });
    const seq2 = (s.db.prepare('SELECT max(seq) AS m FROM rw_journal').get() as { m: number }).m;
    expect(() => s.db.prepare(`INSERT INTO rw_coupons (id, owner_account_id, source, face_fen, min_spend_fen, journal_seq, issued_at, expires_at) VALUES ('rc-00000000000000cd', 'p-zhou', 'points', 1000, 1000, ?, '2026-12-02T02:00:00.000Z', '2027-01-01T00:00:00.000Z')`).run(seq2)).toThrow(/own exact/);
    expect(() => insertJournal(s, { type: 'spend', kind: 'shop_coupon', ref: r.target_id, points: -250, growth: 0 })).toThrow(/UNIQUE/);
  });

  it('a committed orphan debit is flagged by coherence and refuses open (so the app, and its reset, cannot start)', () => {
    const s = fresh();
    credit(s.store, 'p-zhou', 1000);
    insertJournal(s, { type: 'spend', kind: 'shop_coupon', ref: 'rc-00000000000000ef', points: -250, growth: 0 });
    expect(m11CoherenceProblems(s.db)).toEqual([expect.stringMatching(/^spend_without_issue:/)]);
    s.store.close();
    expect(() => openStore(s.dir)).toThrow(/rewards coherence check failed/);
    reopen(s, false);
  });

  it('two concurrent purchases with balance for one: exactly one succeeds (separate connections)', async () => {
    const s = fresh();
    credit(s.store, 'p-zhou', 300);
    s.store.close();
    const barrier = new SharedArrayBuffer(8);
    const flag = new Int32Array(barrier);
    const worker = new URL('../support/rw-race-worker.ts', import.meta.url);
    const jobs = [1, 2, 3].map((i) => ({ dataDir: s.dir, barrier, op: 'shop', account: 'p-zhou', args: { clientId: k(i), item: 'coupon_500' }, nowMs: NOW.getTime() }));
    const ws = jobs.map((j) => new Worker(worker, { workerData: j }));
    const results = ws.map((w) => new Promise<{ ok: boolean; error?: string }>((res, rej) => (w.once('message', res), w.once('error', rej))));
    const deadline = Date.now() + 20_000;
    while (Atomics.load(flag, 1) < jobs.length && Date.now() < deadline) await new Promise((r) => setTimeout(r, 5));
    Atomics.store(flag, 0, 1);
    Atomics.notify(flag, 0);
    const out = await Promise.all(results);
    await Promise.all(ws.map((w) => w.terminate()));
    reopen(s);
    expect(out.filter((x) => x.ok)).toHaveLength(1);
    for (const x of out.filter((y) => !y.ok)) expect(x.error).toBe('insufficient_points');
    expect([count(s, 'rw_coupons'), journal(s.store).filter((j) => j.entry_type === 'spend').length]).toEqual([1, 1]);
    expect(m11CoherenceProblems(s.db)).toEqual([]);
  }, 30_000);
});

describe('C3: coupon validity on the demo clock', () => {
  it('expired coupons are listed as expired, never available; the points balance is unaffected', () => {
    const s = fresh();
    credit(s.store, 'p-zhou', 500);
    buy(s, 'coupon_500', 1);
    const at = (iso: string) => rewardsOf(s.store, 'p-zhou', new Date(iso));
    expect(at('2027-03-02T01:59:59.999Z').coupons[0]!.status).toBe('available');
    expect(at('2027-03-02T02:00:00.000Z').coupons[0]!.status).toBe('expired');
    expect(at('2027-03-02T02:00:00.000Z').balance).toBe(250);
  });
});

describe('equip, settings, read cursor, codes', () => {
  it('only an owned item or a reached level exclusive can be equipped; the slot must match; unequip deletes', () => {
    const s = fresh();
    const eq = (slot: string, item: string | null) => equip(s.store, { account: 'p-zhou', slot: slot as never, item, now: NOW, revalidate: always });
    expect(eq('hand', 'flower')).toEqual({ ok: false, error: 'not_owned' });
    expect(eq('neck', 'lv5_medal')).toEqual({ ok: false, error: 'not_owned' });
    credit(s.store, 'p-zhou', 7500);
    buy(s, 'shell', 1);
    expect(eq('shell', 'shell')).toEqual({ ok: true, equipped: { shell: 'shell' } });
    expect(eq('neck', 'lv5_medal')).toEqual({ ok: true, equipped: { neck: 'lv5_medal', shell: 'shell' } });
    expect(eq('head', 'lv7_hat')).toEqual({ ok: false, error: 'not_owned' });
    expect(eq('shell', null)).toEqual({ ok: true, equipped: { neck: 'lv5_medal' } });
    expect(() => s.db.prepare("INSERT INTO rw_equipped (account_id, slot, item_id, updated_at) VALUES ('p-wang', 'hand', 'flower', '2026-12-02T02:00:00.000Z')").run()).toThrow(/owned/);
    expect(() => s.db.prepare("INSERT INTO rw_equipped (account_id, slot, item_id, updated_at) VALUES ('p-zhou', 'hand', 'shell', '2026-12-02T02:00:00.000Z')").run()).toThrow(/CHECK/);
  });

  it('settings change by exactly one revision; no row means the badge is visible', () => {
    const s = fresh();
    const set = (expectedRevision: number, o: Record<string, unknown>) => updateSettings(s.store, { account: 'p-zhou', input: { expectedRevision, ...o }, now: NOW, revalidate: always });
    expect(rewardsOf(s.store, 'p-zhou', NOW).settings).toEqual({ badge_visible: true, goal_item: null, revision: 0 });
    expect(set(1, { badgeVisible: false })).toEqual({ ok: false, error: 'stale_revision' });
    expect(set(0, { badgeVisible: false })).toMatchObject({ ok: true, settings: { badge_visible: false, revision: 1 } });
    expect(set(1, { goalItem: 'cap' })).toMatchObject({ ok: true, settings: { badge_visible: false, goal_item: 'cap', revision: 2 } });
    expect(() => s.db.prepare("UPDATE rw_settings SET revision = 5 WHERE account_id = 'p-zhou'").run()).toThrow(/one revision/);
  });

  it('C8: equal timestamps, late older entries and concurrent entries stay unread; the cursor never moves back or past through_seq', () => {
    const s = fresh();
    const read = (through: number, account = 'p-zhou') => markRewardsRead(s.store, { account, throughSeq: through, now: NOW, revalidate: always });
    credit(s.store, 'p-zhou', 10); // seq 1
    credit(s.store, 'p-wang', 10); // seq 2 (another account)
    credit(s.store, 'p-zhou', 10); // seq 3, same timestamps as seq 1
    expect(read(1)).toMatchObject({ ok: true, read_through_seq: 1, unread: 1 });
    credit(s.store, 'p-zhou', 10); // seq 4: created after the list the viewer saw
    expect(read(3)).toMatchObject({ read_through_seq: 3, unread: 1 });
    expect(read(1)).toMatchObject({ read_through_seq: 3 }); // never backwards
    expect(read(999)).toMatchObject({ read_through_seq: 4, unread: 0 }); // bounded by the caller's own highest entry
    expect(unreadCount(s.store, 'p-wang')).toBe(1);
    expect(() => s.db.prepare("UPDATE rw_reads SET read_through_seq = 2 WHERE account_id = 'p-zhou'").run()).toThrow(/forward/);
  });

  it('referral codes: 10 characters from the alphabet, unique, immutable, created once by sync', () => {
    const s = fresh();
    const a = sync(s.store, 'p-zhou').code;
    expect(a).toMatch(new RegExp(`^[${CODE_ALPHABET}]{10}$`));
    expect(sync(s.store, 'p-zhou').code).toBe(a);
    const b = sync(s.store, 'p-wang').code;
    expect(b).not.toBe(a);
    expect(() => s.db.prepare("UPDATE rw_referral_codes SET code = 'AAAAAAAAAA'").run()).toThrow(/immutable/);
    expect(() => s.db.prepare("INSERT INTO rw_referral_codes (account_id, code, created_at) VALUES ('p-li-recipient', '2222222222', '2026-12-02T02:00:00.000Z')").run()).toThrow(/login account/);
    expect(() => s.db.prepare("INSERT INTO rw_referral_codes (account_id, code, created_at) VALUES ('p-chen', '0000000000', '2026-12-02T02:00:00.000Z')").run()).toThrow(/CHECK/);
  });
});

describe('reset (RW-I 9)', () => {
  it('reset clears every rewards row and restores the policy row with the seeded marks', () => {
    const s = fresh();
    credit(s.store, 'p-zhou', 1000);
    buy(s, 'coupon_500', 1);
    sync(s.store, 'p-zhou');
    resetToFixture(s.store, { actor: 'operator' });
    for (const t of V11_TABLES) expect(count(s, t), t).toBe(t === 'rw_policy' ? 1 : 0);
    expect(s.db.prepare('SELECT post_rowid_mark, comment_rowid_mark, settlement_rowid_mark FROM rw_policy').get()).toEqual({ post_rowid_mark: 9, comment_rowid_mark: 5, settlement_rowid_mark: 0 });
  });
});
