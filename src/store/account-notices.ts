// M10 Batch 2 (AUTH-M10-B2; M10_PLAN.md §F.2 as amended by T0-Q2 = B, I-18): account notices.
//
// Writes: `insertNoticeInTx` only, inside the caller's transaction. The dedup key is checked FIRST (an_insert_guard
// refuses a duplicate key before the UNIQUE constraint, so `ON CONFLICT DO NOTHING` cannot be used), so a repeated
// event writes nothing.
//
// Reads: ONE projection (`projectAccountNotice`) serves the services list, the unread count and mark-read, so a
// count never reveals an item the list hides (I-18, the M09 N85 pattern). A notice whose referent became
// unreadable (a booking the viewer no longer reads, a plan of a recipient the manager no longer manages) is
// hidden from all three; the rows are never deleted. A projected notice carries category terms only: never a
// reporter, a signal, a count, review content or another person's identity.
import { randomBytes } from 'node:crypto';
import type { AccountNoticeKind, AccountNoticeRow } from '../domain/enforcement.ts';
import { relationTo } from '../domain/recipients.ts';
import { bookingViewFor } from './bookings.ts';
import type { Store } from './db.ts';

const iso = (ms: number) => new Date(ms).toISOString();

export type NoticeRefs = { bookingId?: string; reviewId?: string; planId?: string; actionId?: string; appealId?: string };

/** Inserts one notice unless its dedup key exists. Returns whether a row was written. Caller's transaction only. */
export function insertNoticeInTx(store: Store, n: { recipient: string; kind: AccountNoticeKind; refs: NoticeRefs; dedupKey: string; t: number }): boolean {
  if (!store.db.isTransaction) throw new Error('insertNoticeInTx must run inside the caller\'s transaction');
  if (store.db.prepare('SELECT 1 FROM account_notices WHERE dedup_key = ?').get(n.dedupKey) !== undefined) return false;
  store.db
    .prepare(
      `INSERT INTO account_notices (id, recipient_account_id, kind, booking_id, review_id, plan_id, action_id, appeal_id, dedup_key, created_at, read_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
    )
    .run(
      `an-${randomBytes(8).toString('hex')}`,
      n.recipient,
      n.kind,
      n.refs.bookingId ?? null,
      n.refs.reviewId ?? null,
      n.refs.planId ?? null,
      n.refs.actionId ?? null,
      n.refs.appealId ?? null,
      n.dedupKey,
      iso(n.t),
    );
  return true;
}

type Target =
  | { route: 'booking'; id: string }
  | { route: 'recurring_plan'; id: string }
  | { route: 'recurring_offer'; proposal_id: string; plan_ref: string | null }
  | { route: 'enforcement' } | { route: 'appeal'; id: string };
export type AccountNoticeItem = {
  id: string;
  kind: AccountNoticeKind;
  at: string;
  read: boolean;
  target: Target;
  /** Category terms only (I-18). */
  detail: Record<string, string | null>;
};

/** The single I-18 projection: null = hidden (from the list, the count and mark-read alike). */
export function projectAccountNotice(store: Store, viewer: string, n: AccountNoticeRow, now: Date): AccountNoticeItem | null {
  if (n.recipient_account_id !== viewer) return null;
  const base = { id: n.id, kind: n.kind, at: n.created_at, read: n.read_at !== null };
  if (n.booking_id !== null) {
    const actor = store.getAccountState(viewer);
    if (!actor || !bookingViewFor(store, actor, n.booking_id, now)) return null;
    const detail: Record<string, string | null> = {};
    if (n.review_id !== null) {
      const r = store.db.prepare('SELECT side, author_account_id FROM booking_reviews WHERE id = ?').get(n.review_id) as { side: string; author_account_id: string } | undefined;
      if (!r) return null;
      // Never which side the counterpart wrote or whether it exists beyond the release itself.
      detail.own = r.author_account_id === viewer ? 'yes' : 'no';
      if (n.kind === 'review_removed') {
        const d = store.db
          .prepare("SELECT reason_code FROM review_decisions WHERE review_id = ? AND action IN ('reject_held', 'remove') ORDER BY created_at DESC, id DESC LIMIT 1")
          .get(n.review_id) as { reason_code: string | null } | undefined;
        detail.reason = d?.reason_code ?? null;
      }
    }
    return { ...base, target: { route: 'booking', id: n.booking_id }, detail };
  }
  if (n.plan_id !== null) {
    const p = store.db.prepare('SELECT owner_account_id, recipient_id FROM recurring_plans WHERE id = ?').get(n.plan_id) as { owner_account_id: string; recipient_id: string } | undefined;
    if (!p) return null;
    if (n.kind === 'recurring_offer') {
      // G5 (AUTH-M10-B3): the companion's offer notice opens the accepted M05 proposal view (which applies its own
      // state and authorization). Only the stored instance's proposal, only while the viewer is that proposal's
      // companion; `plan_ref` (the opaque plan id, nothing else) only while the plan is active. No plan fields.
      const inst = n.dedup_key.startsWith('recurring_offer:') ? n.dedup_key.slice('recurring_offer:'.length) : '';
      const x = store.db
        .prepare(
          `SELECT i.proposal_id, r.status FROM recurring_instances i JOIN recurring_plans r ON r.id = i.plan_id JOIN proposals g ON g.id = i.proposal_id
            WHERE i.id = ? AND i.plan_id = ? AND g.companion_account_id = ?`,
        )
        .get(inst, n.plan_id, viewer) as { proposal_id: string; status: string } | undefined;
      if (!x) return null;
      return { ...base, target: { route: 'recurring_offer', proposal_id: x.proposal_id, plan_ref: x.status === 'active' ? n.plan_id : null }, detail: {} };
    }
    if (!ownerMayAct(store, viewer, p.recipient_id)) return null;
    return { ...base, target: { route: 'recurring_plan', id: n.plan_id }, detail: {} };
  }
  if (n.action_id !== null) {
    const a = store.db.prepare('SELECT kind, reason_code, ends_at FROM enforcement_actions WHERE id = ?').get(n.action_id) as
      | { kind: string; reason_code: string | null; ends_at: string | null }
      | undefined;
    if (!a) return null;
    // Category and end time only: never a reporter, a signal, a count or the moderator.
    return { ...base, target: { route: 'enforcement' }, detail: { restriction: a.kind, ends_at: a.ends_at } };
  }
  const ap = store.db.prepare('SELECT target_kind, outcome, outcome_reason FROM appeals WHERE id = ?').get(n.appeal_id) as
    | { target_kind: string; outcome: string | null; outcome_reason: string | null }
    | undefined;
  if (!ap) return null;
  return {
    ...base,
    target: { route: 'appeal', id: n.appeal_id! },
    detail: { target_kind: ap.target_kind, ...(n.kind === 'appeal_decided' ? { outcome: ap.outcome, outcome_reason: ap.outcome_reason } : {}) },
  };
}

/** The self account of the recipient, or a manager authorized for them NOW (reading needs no capability). */
function ownerMayAct(store: Store, viewer: string, recipientId: string): boolean {
  const r = store.getRecipient(recipientId);
  if (!r) return false;
  return relationTo({ id: viewer }, r, store.listManagerAuths()) !== null;
}

/** Every visible notice of the viewer, newest first (at DESC, id ASC, as the services list). */
export function visibleAccountNotices(store: Store, viewer: string, now: Date): { row: AccountNoticeRow; item: AccountNoticeItem }[] {
  const rows = store.db.prepare('SELECT * FROM account_notices WHERE recipient_account_id = ? ORDER BY created_at DESC, id ASC').all(viewer) as AccountNoticeRow[];
  const out: { row: AccountNoticeRow; item: AccountNoticeItem }[] = [];
  for (const r of rows) {
    const row = { ...r };
    const item = projectAccountNotice(store, viewer, row, now);
    if (item) out.push({ row, item });
  }
  return out;
}

/** Marks visible notices read (caller's transaction). `pick` selects among the visible unread ones. */
export function markAccountNoticesReadInTx(store: Store, viewer: string, now: Date, pick: (n: { id: string; at: string }) => boolean): number {
  const nowIso = now.toISOString();
  const upd = store.db.prepare('UPDATE account_notices SET read_at = ? WHERE id = ? AND read_at IS NULL');
  let n = 0;
  for (const x of visibleAccountNotices(store, viewer, now)) {
    if (x.item.read || !pick({ id: x.row.id, at: x.row.created_at })) continue;
    upd.run(x.row.created_at > nowIso ? x.row.created_at : nowIso, x.row.id);
    n++;
  }
  return n;
}
