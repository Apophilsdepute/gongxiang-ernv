// RW-B1 (AUTH-RW-B1; RW_B1_T0.md §4–§7): the rewards store. Reconciliation, the shop, equip, settings, the read
// cursor, referral codes and the read projections.
//
// - Reads never write (§6, RW-I 11). Every write runs in one BEGIN IMMEDIATE transaction (`transactionStrict`), so
//   a refusal rolls back and two writers are serialized (RW-I 2).
// - Activation is decided by the rowid watermark only (§3.2): a source row earns iff its rowid exceeds the policy
//   mark of its table. Timestamps decide only the Beijing cap and week windows (C4) and the display.
// - Grants are append-only and keyed by a UNIQUE effect key (RW-I 1); previously granted points are never
//   displaced and never reversed (L-RW-1).
// - Rewards are never an input to enforcement, matching, discovery or moderation, and enforcement, signal or appeal
//   events are never inputs here (I-21). Only the booking's requester and companion login accounts earn (RW-I 10).
import { randomBytes } from 'node:crypto';
import {
  addDaysIso,
  beijingDay,
  beijingMonday,
  codeFromBytes,
  COMMENT_MIN_CHARS,
  COSMETICS,
  COUPON_VALIDITY_DAYS,
  COUPONS,
  DAILY_CAP,
  EARN,
  KIND_RANK,
  LEVEL_EXCLUSIVES,
  levelOf,
  MILESTONES,
  nextThreshold,
  nonWhitespaceLength,
  normalizeText,
  POST_MIN_CHARS,
  priceOf,
  RW_POLICY_VERSION,
  type SettingsInput,
  type ShopItem,
  type Slot,
  slotOf,
  type SourceKind,
} from '../domain/rewards.ts';
import type { Store } from './db.ts';

export type RwRefusal = { ok: false; error: string; field?: string };
const refuse = (error: string): RwRefusal => ({ ok: false, error });
const hex = () => randomBytes(8).toString('hex');
const iso = (d: Date) => d.toISOString();

export type JournalRow = {
  seq: number;
  id: string;
  account_id: string;
  entry_type: 'earn' | 'spend';
  source_kind: SourceKind;
  source_ref: string;
  effect_key: string;
  points: number;
  growth: number;
  policy_version: number;
  source_at: string;
  created_at: string;
};
export type PolicyRow = { version: number; effective_at: string; post_rowid_mark: number; comment_rowid_mark: number; settlement_rowid_mark: number; created_at: string };

export const policyOf = (store: Store): PolicyRow =>
  store.db.prepare('SELECT * FROM rw_policy WHERE version = ?').get(RW_POLICY_VERSION) as PolicyRow;
const sumOf = (store: Store, account: string, col: 'points' | 'growth') =>
  (store.db.prepare(`SELECT coalesce(sum(${col}), 0) AS n FROM rw_journal WHERE account_id = ?`).get(account) as { n: number }).n;
export const balanceOf = (store: Store, account: string) => sumOf(store, account, 'points');
export const growthOf = (store: Store, account: string) => sumOf(store, account, 'growth');
const isLoginAccount = (store: Store, id: string) => store.db.prepare("SELECT 1 FROM personas WHERE id = ? AND kind = 'account'").get(id) !== undefined;

/** Appends one journal row inside the caller's transaction; the insert trigger enforces sequence, account and balance. */
function appendJournalInTx(
  store: Store,
  e: { account: string; type: 'earn' | 'spend'; kind: SourceKind; ref: string; key: string; points: number; sourceAt: string; nowIso: string },
): JournalRow {
  const seq = (store.db.prepare('SELECT coalesce(max(seq), 0) + 1 AS s FROM rw_journal').get() as { s: number }).s;
  const row: JournalRow = {
    seq,
    id: `rj-${hex()}`,
    account_id: e.account,
    entry_type: e.type,
    source_kind: e.kind,
    source_ref: e.ref,
    effect_key: e.key,
    points: e.points,
    growth: e.type === 'earn' ? e.points : 0,
    policy_version: RW_POLICY_VERSION,
    source_at: e.sourceAt,
    created_at: e.nowIso,
  };
  store.db
    .prepare(
      `INSERT INTO rw_journal (seq, id, account_id, entry_type, source_kind, source_ref, effect_key, points, growth, policy_version, source_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(row.seq, row.id, row.account_id, row.entry_type, row.source_kind, row.source_ref, row.effect_key, row.points, row.growth, row.policy_version, row.source_at, row.created_at);
  return row;
}

// ---- Candidates (§4.1, §4.2) -------------------------------------------------------------------------------------

type PostCand = { kind: 'post'; id: string; at: string; text: string };
type CommentCand = { kind: 'comment'; id: string; at: string; postId: string };
type SettledCand = { kind: 'settled'; id: string; at: string; role: 'requester' | 'companion' };
type Cand = PostCand | CommentCand | SettledCand;

/**
 * Posts by `account` past the post mark that meet the objective content criteria now (§4.1). The screening outcome
 * of the current revision is `pass`, or a moderator approved that revision after a held screening (a human false-
 * positive finding replaces the automated outcome; the C4 late-approval case).
 */
function postCandidates(store: Store, account: string, mark: number): PostCand[] {
  const rows = store.db
    .prepare(
      `SELECT p.id, p.published_at AS at, r.body, r.media_count FROM community_posts p
       JOIN post_revisions r ON r.post_id = p.id AND r.rev = p.current_rev
       WHERE p.rowid > ? AND p.author_account_id = ? AND p.status = 'visible'
         AND (r.outcome = 'pass' OR EXISTS (SELECT 1 FROM content_decisions d WHERE d.target_post_id = p.id AND d.action = 'approve' AND d.created_at >= r.created_at))`,
    )
    .all(mark, account) as { id: string; at: string; body: string; media_count: number }[];
  return rows
    .filter((r) => nonWhitespaceLength(r.body) >= POST_MIN_CHARS || r.media_count >= 1)
    .map((r) => ({ kind: 'post' as const, id: r.id, at: r.at, text: normalizeText(r.body) }));
}

/** Visible comments by `account` past the comment mark, on another member's post, long enough (§4.1). */
function commentCandidates(store: Store, account: string, mark: number): CommentCand[] {
  const rows = store.db
    .prepare(
      // RW-B2 (AUTH-RW-B2, Info 1): an ungranted comment also needs an eligible, visible parent post at grant time —
      // visible, readable (media not withdrawn) and with an eligible current revision (the post rule above, D-RW-B1-1).
      // Points already granted are never reversed: the journal is append-only and only ungranted sources reach here.
      `SELECT c.id, c.created_at AS at, c.post_id, c.body FROM post_comments c JOIN community_posts p ON p.id = c.post_id
       JOIN post_revisions r ON r.post_id = p.id AND r.rev = p.current_rev
       WHERE c.rowid > ? AND c.author_account_id = ? AND c.status = 'visible' AND p.author_account_id <> c.author_account_id
         AND p.status = 'visible' AND p.media_withdrawn_at IS NULL
         AND (r.outcome = 'pass' OR EXISTS (SELECT 1 FROM content_decisions d WHERE d.target_post_id = p.id AND d.action = 'approve' AND d.created_at >= r.created_at))`,
    )
    .all(mark, account) as { id: string; at: string; post_id: string; body: string }[];
  return rows.filter((r) => nonWhitespaceLength(r.body) >= COMMENT_MIN_CHARS).map((r) => ({ kind: 'comment' as const, id: r.id, at: r.at, postId: r.post_id }));
}

export type SettlementExclusion = { booking_id: string; reason: 'no_positive_payout' | 'no_check_in' | 'no_check_in_audit' };

/**
 * C5: payout settlements past the settlement mark with every piece of visit-start evidence (§4.2). A booking
 * missing a piece is excluded with its reason; nothing is inferred.
 */
export function eligibleSettlements(store: Store, mark: number): { eligible: { booking: string; at: string; requester: string; companion: string }[]; excluded: SettlementExclusion[] } {
  const rows = store.db
    .prepare(
      `SELECT s.booking_id, s.at, b.requester_account_id AS requester, b.companion_account_id AS companion,
         (SELECT amount_fen FROM mock_payouts m WHERE m.booking_id = s.booking_id) AS paid,
         (SELECT checked_in_at FROM visits v WHERE v.booking_id = s.booking_id) AS checked_in_at,
         EXISTS (SELECT 1 FROM audit_events a WHERE a.operation = 'visit_checked_in' AND a.actor = b.companion_account_id
                 AND json_valid(a.detail) AND json_extract(a.detail, '$.booking_id') = s.booking_id) AS audited
       FROM visit_settlements s JOIN bookings b ON b.id = s.booking_id
       WHERE s.rowid > ? AND s.outcome = 'payout' AND s.basis IN ('requester_confirmed', 'auto_window', 'moderator_payout')
       ORDER BY s.rowid`,
    )
    .all(mark) as { booking_id: string; at: string; requester: string; companion: string; paid: number | null; checked_in_at: string | null; audited: number }[];
  const eligible: { booking: string; at: string; requester: string; companion: string }[] = [];
  const excluded: SettlementExclusion[] = [];
  for (const r of rows) {
    if (!(r.paid !== null && r.paid > 0)) excluded.push({ booking_id: r.booking_id, reason: 'no_positive_payout' });
    else if (r.checked_in_at === null) excluded.push({ booking_id: r.booking_id, reason: 'no_check_in' });
    else if (!r.audited) excluded.push({ booking_id: r.booking_id, reason: 'no_check_in_audit' });
    else eligible.push({ booking: r.booking_id, at: r.at, requester: r.requester, companion: r.companion });
  }
  return { eligible, excluded };
}

// ---- Reconciliation (§4.3) ---------------------------------------------------------------------------------------

const grantsOf = (store: Store, account: string) => store.db.prepare('SELECT * FROM rw_journal WHERE account_id = ? ORDER BY seq').all(account) as JournalRow[];

/** Reconciles one login account inside the caller's transaction. Returns the number of new grants. */
export function reconcileAccountInTx(store: Store, account: string, nowIso: string, settled = eligibleSettlements(store, policyOf(store).settlement_rowid_mark).eligible): number {
  if (!isLoginAccount(store, account)) return 0;
  const policy = policyOf(store);
  const journal = grantsOf(store, account);
  const keys = new Set(journal.map((j) => j.effect_key));
  const refs = new Set(journal.filter((j) => j.entry_type === 'earn').map((j) => `${j.source_kind === 'first_post' ? 'post' : j.source_kind === 'first_settled' ? 'settled' : j.source_kind}:${j.source_ref}`));
  let hasFirstPost = journal.some((j) => j.source_kind === 'first_post');
  let hasFirstSettled = journal.some((j) => j.source_kind === 'first_settled');
  // Cap counters from existing grants, per Beijing day of source_at (grants only grow; nothing is displaced).
  const daily = new Map<string, number>();
  const bump = (k: string) => daily.set(k, (daily.get(k) ?? 0) + 1);
  const commentPosts = new Set<string>();
  const postTexts = new Set<string>();
  for (const j of journal) {
    if (j.source_kind === 'post' || j.source_kind === 'first_post') {
      bump(`post:${beijingDay(j.source_at)}`);
      // Every revision of an earned post, so editing it after the grant does not free its text (review Low 1).
      for (const r of store.db.prepare('SELECT body FROM post_revisions WHERE post_id = ?').all(j.source_ref) as { body: string }[]) postTexts.add(normalizeText(r.body));
    }
    if (j.source_kind === 'comment') {
      bump(`comment:${beijingDay(j.source_at)}`);
      const c = store.db.prepare('SELECT post_id FROM post_comments WHERE id = ?').get(j.source_ref) as { post_id: string } | undefined;
      if (c) commentPosts.add(c.post_id);
    }
  }

  const cands: Cand[] = [
    ...postCandidates(store, account, policy.post_rowid_mark),
    ...commentCandidates(store, account, policy.comment_rowid_mark),
    ...settled.flatMap((s): SettledCand[] => [
      ...(s.requester === account ? [{ kind: 'settled' as const, id: s.booking, at: s.at, role: 'requester' as const }] : []),
      ...(s.companion === account ? [{ kind: 'settled' as const, id: s.booking, at: s.at, role: 'companion' as const }] : []),
    ]),
  ];
  cands.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : KIND_RANK[a.kind]! - KIND_RANK[b.kind]! || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)));

  let granted = 0;
  const grant = (kind: SourceKind, ref: string, key: string, points: number, sourceAt: string) => {
    appendJournalInTx(store, { account, type: 'earn', kind, ref, key, points, sourceAt, nowIso });
    keys.add(key);
    granted++;
  };
  for (const c of cands) {
    if (c.kind === 'post') {
      if (refs.has(`post:${c.id}`) || postTexts.has(c.text)) continue;
      const day = `post:${beijingDay(c.at)}`;
      if ((daily.get(day) ?? 0) >= DAILY_CAP.post) continue;
      if (!hasFirstPost) {
        grant('first_post', c.id, `post:${c.id}`, EARN.first_post, c.at);
        hasFirstPost = true;
      } else grant('post', c.id, `post:${c.id}`, EARN.post, c.at);
      refs.add(`post:${c.id}`);
      postTexts.add(c.text);
      bump(day);
    } else if (c.kind === 'comment') {
      if (refs.has(`comment:${c.id}`) || commentPosts.has(c.postId)) continue;
      const day = `comment:${beijingDay(c.at)}`;
      if ((daily.get(day) ?? 0) >= DAILY_CAP.comment) continue;
      grant('comment', c.id, `comment:${c.id}`, EARN.comment, c.at);
      refs.add(`comment:${c.id}`);
      commentPosts.add(c.postId);
      bump(day);
    } else {
      const ref = `${c.id}:${c.role}`;
      if (refs.has(`settled:${ref}`)) continue;
      if (!hasFirstSettled) {
        grant('first_settled', ref, `first_settled:${account}`, EARN.first_settled, c.at);
        hasFirstSettled = true;
      } else grant('settled', ref, `settled:${c.id}:${c.role}`, EARN.settled, c.at);
      refs.add(`settled:${ref}`);
    }
  }

  // Weekly participation: once per Beijing week with at least one community grant; source_at = the earliest one.
  const after = grantsOf(store, account);
  const weeks = new Map<string, string>();
  for (const j of after) {
    if (j.source_kind !== 'first_post' && j.source_kind !== 'post' && j.source_kind !== 'comment') continue;
    const m = beijingMonday(j.source_at);
    const cur = weeks.get(m);
    if (cur === undefined || j.source_at < cur) weeks.set(m, j.source_at);
  }
  for (const [monday, at] of [...weeks.entries()].sort()) {
    const key = `week:${account}:${monday}`;
    if (!keys.has(key)) grant('week', monday, key, EARN.week, at);
  }

  // Milestones on the count of settlement grants; source_at = the n-th settlement grant's source_at.
  const settledGrants = after.filter((j) => j.source_kind === 'first_settled' || j.source_kind === 'settled');
  for (const m of MILESTONES) {
    const key = `milestone:${account}:${m.n}`;
    if (settledGrants.length >= m.n && !keys.has(key)) grant('milestone', String(m.n), key, m.points, settledGrants[m.n - 1]!.source_at);
  }
  return granted;
}

/** Creates the account's opaque code once (S1-b); never changes it. */
function ensureCodeInTx(store: Store, account: string, nowIso: string): string {
  const have = store.db.prepare('SELECT code FROM rw_referral_codes WHERE account_id = ?').get(account) as { code: string } | undefined;
  if (have) return have.code;
  for (let i = 0; i < 16; i++) {
    const code = codeFromBytes(randomBytes(32));
    if (code === null || store.db.prepare('SELECT 1 FROM rw_referral_codes WHERE code = ?').get(code)) continue;
    store.db.prepare('INSERT INTO rw_referral_codes (account_id, code, created_at) VALUES (?, ?, ?)').run(account, code, nowIso);
    return code;
  }
  throw new Error('referral code generation failed');
}

/**
 * POST /api/rewards/sync (C6): `revalidate` runs FIRST inside the transaction (session, reset epoch, account), with no
 * await between it and the writes. A false result writes nothing and answers viewer_changed.
 */
export function syncAccount(store: Store, p: { account: string; now: Date; revalidate: () => boolean }): { ok: true; granted: number; code: string } | RwRefusal {
  return store.transactionStrict(() => {
    if (!p.revalidate()) return refuse('viewer_changed');
    if (!isLoginAccount(store, p.account)) return refuse('not_found');
    const nowIso = iso(p.now);
    const granted = reconcileAccountInTx(store, p.account, nowIso);
    const code = ensureCodeInTx(store, p.account, nowIso);
    return { ok: true as const, granted, code };
  });
}

/** OPS reconcile-all: every login account, in id order; plus the C5 exclusion summary (never stored). */
export function reconcileAll(store: Store, p: { now: Date; revalidate: () => boolean }): { ok: true; accounts: number; granted: number; excluded: SettlementExclusion[] } | RwRefusal {
  return store.transactionStrict(() => {
    if (!p.revalidate()) return refuse('operator_context_changed');
    const nowIso = iso(p.now);
    const s = eligibleSettlements(store, policyOf(store).settlement_rowid_mark);
    const accounts = (store.db.prepare("SELECT id FROM personas WHERE kind = 'account' ORDER BY id").all() as { id: string }[]).map((r) => r.id);
    let granted = 0;
    for (const a of accounts) granted += reconcileAccountInTx(store, a, nowIso, s.eligible);
    return { ok: true as const, accounts: accounts.length, granted, excluded: s.excluded };
  });
}

// ---- Shop (C7, Q9) ---------------------------------------------------------------------------------------------------

export type ShopHooks = { afterDebit?: () => void; afterIssue?: () => void };
export type ShopResult = { ok: true; replay: boolean; item: ShopItem; target_id: string; points: number; balance: number };

function targetItem(store: Store, debit: JournalRow): ShopItem | undefined {
  if (debit.source_kind === 'shop_coupon') {
    const c = store.db.prepare('SELECT face_fen FROM rw_coupons WHERE id = ?').get(debit.source_ref) as { face_fen: number } | undefined;
    return c ? (`coupon_${c.face_fen}` as ShopItem) : undefined;
  }
  return (store.db.prepare('SELECT item_id FROM rw_entitlements WHERE id = ?').get(debit.source_ref) as { item_id: ShopItem } | undefined)?.item_id;
}

export function purchase(store: Store, p: { account: string; clientId: string; item: ShopItem; now: Date; revalidate: () => boolean; hooks?: ShopHooks }): ShopResult | RwRefusal {
  return store.transactionStrict<ShopResult | RwRefusal>(() => {
    if (!p.revalidate()) return refuse('viewer_changed');
    const key = `shop:${p.account}:${p.clientId}`;
    const prior = store.db.prepare('SELECT * FROM rw_journal WHERE effect_key = ?').get(key) as JournalRow | undefined;
    if (prior) {
      const item = targetItem(store, prior);
      if (item !== p.item) return refuse('idempotency_key_reused');
      return { ok: true, replay: true, item, target_id: prior.source_ref, points: -prior.points, balance: balanceOf(store, p.account) };
    }
    const nowIso = iso(p.now);
    const coupon = COUPONS.find((c) => c.item === p.item);
    const cosmetic = COSMETICS.find((c) => c.item === p.item);
    if (cosmetic && store.db.prepare('SELECT 1 FROM rw_entitlements WHERE owner_account_id = ? AND item_id = ?').get(p.account, cosmetic.item)) return refuse('already_owned');
    const price = priceOf(p.item);
    if (balanceOf(store, p.account) < price) return refuse('insufficient_points');
    const targetId = coupon ? `rc-${hex()}` : `re-${hex()}`;
    const debit = appendJournalInTx(store, { account: p.account, type: 'spend', kind: coupon ? 'shop_coupon' : 'shop_cosmetic', ref: targetId, key, points: -price, sourceAt: nowIso, nowIso });
    p.hooks?.afterDebit?.();
    if (coupon) {
      store.db
        .prepare('INSERT INTO rw_coupons (id, owner_account_id, source, face_fen, min_spend_fen, journal_seq, issued_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
        .run(targetId, p.account, 'points', coupon.face_fen, coupon.min_spend_fen, debit.seq, nowIso, addDaysIso(nowIso, COUPON_VALIDITY_DAYS));
    } else {
      store.db.prepare('INSERT INTO rw_entitlements (id, owner_account_id, item_id, journal_seq, acquired_at) VALUES (?, ?, ?, ?, ?)').run(targetId, p.account, p.item, debit.seq, nowIso);
    }
    p.hooks?.afterIssue?.();
    return { ok: true, replay: false, item: p.item, target_id: targetId, points: price, balance: balanceOf(store, p.account) };
  });
}

// ---- Equip, settings, read cursor ------------------------------------------------------------------------------------

const canWear = (store: Store, account: string, item: string): boolean => {
  const ex = LEVEL_EXCLUSIVES.find((e) => e.item === item);
  if (ex) return growthOf(store, account) >= ex.min_growth;
  return store.db.prepare('SELECT 1 FROM rw_entitlements WHERE owner_account_id = ? AND item_id = ?').get(account, item) !== undefined;
};

export function equip(store: Store, p: { account: string; slot: Slot; item: string | null; now: Date; revalidate: () => boolean }): { ok: true; equipped: Record<string, string> } | RwRefusal {
  return store.transactionStrict(() => {
    if (!p.revalidate()) return refuse('viewer_changed');
    if (p.item === null) store.db.prepare('DELETE FROM rw_equipped WHERE account_id = ? AND slot = ?').run(p.account, p.slot);
    else {
      if (slotOf(p.item) !== p.slot) return refuse('invalid_body');
      if (!canWear(store, p.account, p.item)) return refuse('not_owned');
      store.db
        .prepare('INSERT INTO rw_equipped (account_id, slot, item_id, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT (account_id, slot) DO UPDATE SET item_id = excluded.item_id, updated_at = excluded.updated_at')
        .run(p.account, p.slot, p.item, iso(p.now));
    }
    return { ok: true as const, equipped: equippedOf(store, p.account) };
  });
}

type SettingsRow = { account_id: string; badge_visible: number; goal_item_id: string | null; revision: number; updated_at: string };
const settingsRow = (store: Store, account: string) => store.db.prepare('SELECT * FROM rw_settings WHERE account_id = ?').get(account) as SettingsRow | undefined;

export function updateSettings(store: Store, p: { account: string; input: SettingsInput; now: Date; revalidate: () => boolean }) {
  return store.transactionStrict(() => {
    if (!p.revalidate()) return refuse('viewer_changed');
    const cur = settingsRow(store, p.account);
    if ((cur?.revision ?? 0) !== p.input.expectedRevision) return refuse('stale_revision');
    const badge = p.input.badgeVisible ?? (cur ? cur.badge_visible === 1 : true);
    const goal = p.input.goalItem !== undefined ? p.input.goalItem : (cur?.goal_item_id ?? null);
    const at = cur && cur.updated_at > iso(p.now) ? cur.updated_at : iso(p.now);
    if (!cur) store.db.prepare('INSERT INTO rw_settings (account_id, badge_visible, goal_item_id, revision, updated_at) VALUES (?, ?, ?, 1, ?)').run(p.account, badge ? 1 : 0, goal, at);
    else store.db.prepare('UPDATE rw_settings SET badge_visible = ?, goal_item_id = ?, revision = revision + 1, updated_at = ? WHERE account_id = ?').run(badge ? 1 : 0, goal, at, p.account);
    return { ok: true as const, settings: settingsOf(store, p.account) };
  });
}

/** C8: the cursor never moves backwards, never past `through_seq` and never past the caller's own highest entry. */
export function markRewardsRead(store: Store, p: { account: string; throughSeq: number; now: Date; revalidate: () => boolean }) {
  return store.transactionStrict(() => {
    if (!p.revalidate()) return refuse('viewer_changed');
    const ownMax = (store.db.prepare('SELECT coalesce(max(seq), 0) AS m FROM rw_journal WHERE account_id = ?').get(p.account) as { m: number }).m;
    const cur = store.db.prepare('SELECT read_through_seq, updated_at FROM rw_reads WHERE account_id = ?').get(p.account) as { read_through_seq: number; updated_at: string } | undefined;
    const next = Math.max(cur?.read_through_seq ?? 0, Math.min(p.throughSeq, ownMax));
    if (!cur) store.db.prepare('INSERT INTO rw_reads (account_id, read_through_seq, updated_at) VALUES (?, ?, ?)').run(p.account, next, iso(p.now));
    else if (next !== cur.read_through_seq) store.db.prepare('UPDATE rw_reads SET read_through_seq = ?, updated_at = ? WHERE account_id = ?').run(next, iso(p.now), p.account);
    return { ok: true as const, read_through_seq: next, unread: unreadCount(store, p.account) };
  });
}

// ---- Pure read projections (no write of any kind) --------------------------------------------------------------------

const readThrough = (store: Store, account: string) =>
  (store.db.prepare('SELECT read_through_seq FROM rw_reads WHERE account_id = ?').get(account) as { read_through_seq: number } | undefined)?.read_through_seq ?? 0;
export const unreadCount = (store: Store, account: string) =>
  (store.db.prepare('SELECT count(*) AS n FROM rw_journal WHERE account_id = ? AND seq > ?').get(account, readThrough(store, account)) as { n: number }).n;

export function equippedOf(store: Store, account: string): Record<string, string> {
  const rows = store.db.prepare('SELECT slot, item_id FROM rw_equipped WHERE account_id = ? ORDER BY slot').all(account) as { slot: string; item_id: string }[];
  // An exclusive is worn only while the level is held; growth never decreases, so this is a guard, not a change.
  return Object.fromEntries(rows.filter((r) => canWear(store, account, r.item_id)).map((r) => [r.slot, r.item_id]));
}
export function settingsOf(store: Store, account: string) {
  const s = settingsRow(store, account);
  return { badge_visible: s ? s.badge_visible === 1 : true, goal_item: s?.goal_item_id ?? null, revision: s?.revision ?? 0 };
}

export type RewardsEntry = { seq: number; kind: SourceKind; points: number; source_at: string; at: string; read: boolean };
const entryOf = (j: JournalRow, through: number): RewardsEntry => ({ seq: j.seq, kind: j.source_kind, points: j.points, source_at: j.source_at, at: j.created_at, read: j.seq <= through });

/** GET /api/rewards/me: the caller's own data only (RW-I 6). */
export function rewardsOf(store: Store, account: string, now: Date) {
  const nowIso = iso(now);
  const balance = balanceOf(store, account);
  const growth = growthOf(store, account);
  const through = readThrough(store, account);
  const settings = settingsOf(store, account);
  const coupons = (store.db.prepare('SELECT * FROM rw_coupons WHERE owner_account_id = ? ORDER BY issued_at DESC, id').all(account) as {
    id: string; face_fen: number; min_spend_fen: number; issued_at: string; expires_at: string;
  }[]).map((c) => ({ id: c.id, face_fen: c.face_fen, min_spend_fen: c.min_spend_fen, issued_at: c.issued_at, expires_at: c.expires_at, status: nowIso >= c.expires_at ? 'expired' : 'available' }));
  const owned = (store.db.prepare('SELECT item_id FROM rw_entitlements WHERE owner_account_id = ? ORDER BY item_id').all(account) as { item_id: string }[]).map((r) => r.item_id);
  const goal = settings.goal_item === null ? null : { item: settings.goal_item, points: priceOf(settings.goal_item as ShopItem), progress: Math.min(balance, priceOf(settings.goal_item as ShopItem)) };
  const journal = (store.db.prepare('SELECT * FROM rw_journal WHERE account_id = ? ORDER BY seq DESC LIMIT 20').all(account) as JournalRow[]).map((j) => entryOf(j, through));
  return {
    balance,
    growth,
    level: levelOf(growth),
    next_threshold: nextThreshold(growth),
    goal,
    coupons,
    owned,
    exclusives: LEVEL_EXCLUSIVES.filter((e) => growth >= e.min_growth).map((e) => e.item),
    equipped: equippedOf(store, account),
    settings,
    code: (store.db.prepare('SELECT code FROM rw_referral_codes WHERE account_id = ?').get(account) as { code: string } | undefined)?.code ?? null,
    unread: unreadCount(store, account),
    read_through_seq: through,
    journal,
  };
}

export const REWARDS_PAGE_SIZE = 20;
/** The notification-centre rewards category: the caller's entries, newest first, paged by `seq`. */
export function rewardsNotices(store: Store, account: string, beforeSeq: number | undefined) {
  const through = readThrough(store, account);
  const rows = store.db
    .prepare(`SELECT * FROM rw_journal WHERE account_id = ?${beforeSeq !== undefined ? ' AND seq < ?' : ''} ORDER BY seq DESC LIMIT ?`)
    .all(...(beforeSeq !== undefined ? [account, beforeSeq, REWARDS_PAGE_SIZE + 1] : [account, REWARDS_PAGE_SIZE + 1])) as JournalRow[];
  const page = rows.slice(0, REWARDS_PAGE_SIZE);
  return { items: page.map((j) => entryOf(j, through)), next_cursor: rows.length > REWARDS_PAGE_SIZE ? String(page.at(-1)!.seq) : null };
}

/**
 * The V1 social badge (OD-RW-6, C1): the level number only, for an author the caller is already authorized to see
 * (the M09 projections apply their block and visibility rules first). Null when the owner hid it. Read live.
 */
export function levelBadgeOf(store: Store, account: string): number | null {
  if (!settingsOf(store, account).badge_visible) return null;
  return levelOf(growthOf(store, account));
}
