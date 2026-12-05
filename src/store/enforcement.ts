// M10 Batch 2 (AUTH-M10-B2; M10_PLAN.md §C.4, §C.5, §Q.5; Batch 2 T0 items 2, 3, 7): the enforcement ledger.
//
// - `account_status` is DERIVED: every ledger change here is followed, in the same transaction, by
//   `store.recomputeAccountStatus` (db.ts, the one rule; I-14). Lifting or expiring one action never clears another.
// - No action is ever future-dated (D-M10-B1-2 as accepted): every new action starts at the effective write time
//   t = max(candidate demo time, persisted high-water, …) computed inside the transaction, and t is persisted as the
//   high-water with the write.
// - Signals (§C.5, §Q.5): derived only from accepted records (M07 incidents, M08 message reports, M09 content
//   reports, M07 late records). A report counts only when the reporter qualifies NOW and no counted signal of the
//   same (reporter, subject) lies in the preceding 7 demo days; the threshold counts relationship CLUSTERS.
// - Automated actions (temporary_risk, ≤ RISK_MAX_HOURS) come only from (a) an urgent, blocking safety or conduct
//   incident filed by a client-side reporter against that booking's companion (emergency; never stacks: it links
//   to an active automated action and raises its review priority), or (b) the distinct-reporter threshold (30-day
//   cooldown). Every other incident is a human review item only; the reporter is never restricted.
// - A human suspension needs a moderator, a reason and one substantiated evidence item (I-16).
// - Moderator authority and the historical conflict of interest are re-read inside every mutation.
// Nothing here is a reward or penalty input (I-21), and nothing reads private message content (I-19).
import { randomBytes } from 'node:crypto';
import {
  type EnforcementActionRow,
  type EnforcementReviewRow,
  type EvidenceKind,
  EVIDENCE_KINDS,
  REVIEW_ITEM_PRIORITY_MAX,
  RELATIONSHIP_DAYS,
  RELIABILITY_REVIEW_COUNT,
  THRESHOLD_WINDOW_DAYS,
  appealDeadline,
  countReporterClusters,
  deriveAccountStatus,
  emergencyAction,
  emergencySubject,
  isAppealableKind,
  reportThresholdDue,
  reporterQualifies,
  temporaryRiskEnd,
} from '../domain/enforcement.ts';
import { canModerate } from '../domain/order-rules.ts';
import { insertNoticeInTx } from './account-notices.ts';
import { effectiveTimeInTx, persistHighWaterInTx } from './clock.ts';
import type { Store } from './db.ts';
import { contentEvidenceInvolved } from './community.ts';
import { messageReportInvolved } from './messaging.ts';
import { reviewEvidenceInvolved } from './reviews.ts';

export type Refusal = { ok: false; error: string; field?: string };
const refuse = (error: string, field?: string): Refusal => (field === undefined ? { ok: false, error } : { ok: false, error, field });
const iso = (ms: number) => new Date(ms).toISOString();
const hex = () => randomBytes(8).toString('hex');
const DAY = 86_400_000;
const plain = <T>(r: unknown): T => ({ ...(r as object) }) as T;

/** The M10 effective write time (inside the caller's transaction): never below the persisted high-water. */
export const m10Time = (store: Store, candidate: Date, floors: readonly (string | null | undefined)[] = []): number =>
  effectiveTimeInTx(store, candidate.getTime(), floors);

/** Fresh moderator authority (stored grant + current capability); the operator flag never counts. */
export function isModeratorAccount(store: Store, id: string | null): boolean {
  if (!id) return false;
  const a = store.getAccountState(id);
  return a !== undefined && canModerate(a, store.listRoleGrants());
}

const isAccount = (store: Store, id: string | null | undefined): id is string => typeof id === 'string' && store.getAccountState(id) !== undefined;

// ---- recomputation ----------------------------------------------------------------------------------------

/**
 * Recomputes one account at t (caller's transaction) and records a neutral `restriction_expired` notice for each
 * unlifted action whose end has passed (once per action, by dedup key). Returns whether the stored status changed.
 */
export function recomputeInTx(store: Store, accountId: string, t: number): boolean {
  if (!store.db.isTransaction) throw new Error('recomputeInTx must run inside the caller\'s transaction');
  if (!isAccount(store, accountId) || !hasLedger(store, accountId)) return false; // fail-closed: no ledger, no recomputation
  const r = store.recomputeAccountStatus(accountId, t);
  const expired = store.db
    .prepare(
      `SELECT a.id FROM enforcement_actions a WHERE a.subject_account_id = ? AND a.ends_at IS NOT NULL AND a.ends_at <= ?
         AND NOT EXISTS (SELECT 1 FROM enforcement_lifts l WHERE l.action_id = a.id) ORDER BY a.id`,
    )
    .all(accountId, iso(t)) as { id: string }[];
  for (const e of expired) insertNoticeInTx(store, { recipient: accountId, kind: 'restriction_expired', refs: { actionId: e.id }, dedupKey: `restriction_expired:${e.id}`, t });
  return r.changed;
}

/**
 * A stored status with no ledger entry at all (only a raw write, never a store path) is left exactly as it is:
 * recomputation never turns an unexplained restriction into access (fail-closed).
 */
const hasLedger = (store: Store, accountId: string) => store.db.prepare('SELECT 1 FROM enforcement_actions WHERE subject_account_id = ? LIMIT 1').get(accountId) !== undefined;

/** Every account with a ledger entry, recomputed at t (sweep and clock advance). */
export function recomputeAllInTx(store: Store, t: number): number {
  const ids = store.db.prepare('SELECT DISTINCT subject_account_id AS id FROM enforcement_actions ORDER BY id').all() as { id: string }[];
  let changed = 0;
  for (const { id } of ids) if (recomputeInTx(store, id, t)) changed++;
  return changed;
}

/**
 * The read-time recomputation of `GET /api/me` (§C.4): writes ONLY when the derived status differs from the stored
 * one (so repeated reads write nothing; the accepted N62 property), in its own short transaction.
 */
export function recomputeOnRead(store: Store, accountId: string, nowMs: number): void {
  if (!isAccount(store, accountId) || !hasLedger(store, accountId)) return;
  const stored = store.db.prepare('SELECT status, reason_code FROM account_status WHERE persona_id = ?').get(accountId) as { status: string; reason_code: string | null } | undefined;
  const actions = (store.db.prepare('SELECT * FROM enforcement_actions WHERE subject_account_id = ?').all(accountId) as EnforcementActionRow[]).map((r) => plain<EnforcementActionRow>(r));
  const lifted = new Set(
    (store.db.prepare('SELECT l.action_id AS id FROM enforcement_lifts l JOIN enforcement_actions a ON a.id = l.action_id WHERE a.subject_account_id = ?').all(accountId) as { id: string }[]).map((x) => x.id),
  );
  const d = deriveAccountStatus(actions, lifted, nowMs);
  if (stored && stored.status === d.status && stored.reason_code === (d.status === 'restricted' ? d.action.reason_code : null)) return;
  store.transaction(() => {
    const t = effectiveTimeInTx(store, nowMs);
    if (recomputeInTx(store, accountId, t)) persistHighWaterInTx(store, t);
  });
}

// ---- review items -----------------------------------------------------------------------------------------

function insertReviewItemInTx(store: Store, i: { subject: string; trigger: EnforcementReviewRow['trigger']; actionId?: string; incidentId?: string; priority: number; t: number }): string {
  const id = `er-${hex()}`;
  store.db
    .prepare(
      `INSERT INTO enforcement_reviews (id, subject_account_id, trigger, action_id, incident_id, priority, status, decided_by, decision, decided_at, version, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 'open', NULL, NULL, NULL, 1, ?)`,
    )
    .run(id, i.subject, i.trigger, i.actionId ?? null, i.incidentId ?? null, Math.min(i.priority, REVIEW_ITEM_PRIORITY_MAX), iso(i.t));
  return id;
}

/** Raises an open item's priority (only ever upwards; a decided item is never reopened). */
function raisePriorityInTx(store: Store, itemId: string, to: number): void {
  store.db
    .prepare("UPDATE enforcement_reviews SET priority = ?, version = version + 1 WHERE id = ? AND status = 'open' AND priority < ?")
    .run(Math.min(to, REVIEW_ITEM_PRIORITY_MAX), itemId, Math.min(to, REVIEW_ITEM_PRIORITY_MAX));
}

/** The subject's unlifted temporary_risk active at t (latest), if any. */
function activeAutomated(store: Store, subject: string, t: number): EnforcementActionRow | null {
  const r = store.db
    .prepare(
      `SELECT * FROM enforcement_actions a WHERE a.subject_account_id = ? AND a.kind = 'temporary_risk' AND a.ends_at > ?
         AND NOT EXISTS (SELECT 1 FROM enforcement_lifts l WHERE l.action_id = a.id) ORDER BY a.created_at DESC, a.id DESC LIMIT 1`,
    )
    .get(subject, iso(t));
  return r === undefined ? null : plain<EnforcementActionRow>(r);
}

function imposeTemporaryInTx(store: Store, p: { subject: string; origin: 'emergency_trigger' | 'report_threshold'; bookingId: string | null; t: number }): string {
  const id = `ea-${hex()}`;
  const at = iso(p.t);
  store.db
    .prepare(
      `INSERT INTO enforcement_actions (id, subject_account_id, kind, origin, scope, reason_code, starts_at, ends_at, decided_by, booking_id,
         evidence_kind, evidence_id, appeal_deadline, created_at)
       VALUES (?, ?, 'temporary_risk', ?, 'marketplace', ?, ?, ?, NULL, ?, NULL, NULL, ?, ?)`,
    )
    .run(id, p.subject, p.origin, p.origin === 'emergency_trigger' ? 'emergency_incident' : 'distinct_reports', at, temporaryRiskEnd(at), p.bookingId, appealDeadline(at), at);
  insertReviewItemInTx(store, {
    subject: p.subject,
    trigger: p.origin === 'emergency_trigger' ? 'emergency' : 'report_threshold',
    actionId: id,
    priority: p.origin === 'emergency_trigger' ? REVIEW_ITEM_PRIORITY_MAX : REVIEW_ITEM_PRIORITY_MAX - 2,
    t: p.t,
  });
  insertNoticeInTx(store, { recipient: p.subject, kind: 'restriction_applied', refs: { actionId: id }, dedupKey: `restriction_applied:${id}`, t: p.t });
  recomputeInTx(store, p.subject, p.t);
  persistHighWaterInTx(store, p.t);
  store.appendAudit({ actor: 'system', operation: 'enforcement_imposed', detail: JSON.stringify({ action_id: id, kind: 'temporary_risk', origin: p.origin }), at });
  return id;
}

// ---- incident hook (§Q.5 subject attribution; Batch 2 T0 item 7) -----------------------------------------

const CLIENT_ROLES = ['recipient', 'requester', 'requester_history', 'operator_for_recipient'];

/**
 * Called by `insertIncidentInTx` (visits.ts) inside the filing transaction, after the incident row. One signal per
 * incident; the emergency path or a human review item. The reporter is never the subject and never restricted.
 */
export function onIncidentFiledInTx(store: Store, incidentId: string, t: number): void {
  const inc = store.db.prepare('SELECT * FROM incidents WHERE id = ?').get(incidentId) as
    | { id: string; booking_id: string; reporter_account_id: string; reporter_role: string; category: string; severity: string; blocking: number }
    | undefined;
  if (!inc) return;
  const b = store.db.prepare('SELECT companion_account_id, requester_account_id FROM bookings WHERE id = ?').get(inc.booking_id) as
    | { companion_account_id: string; requester_account_id: string }
    | undefined;
  if (!b) return;
  // Subject: the companion for a client-side reporter; the booking's requester (the client side) for a companion
  // reporter. Never the reporter; an undeterminable subject records nothing.
  const subject = CLIENT_ROLES.includes(inc.reporter_role) ? b.companion_account_id : inc.reporter_role === 'companion' ? b.requester_account_id : null;
  if (!subject || subject === inc.reporter_account_id || !isAccount(store, subject)) return;
  const urgent = inc.severity === 'urgent' && inc.blocking === 1;
  store.db
    .prepare(
      `INSERT INTO risk_signals (id, subject_account_id, signal, source_kind, source_id, reporter_account_id, qualified, counted, created_at)
       VALUES (?, ?, ?, 'incident', ?, ?, 1, 0, ?)`,
    )
    .run(`rs-${hex()}`, subject, urgent ? 'incident_urgent_blocking' : 'incident_routine', inc.id, inc.reporter_role === 'operator_for_recipient' ? null : inc.reporter_account_id, iso(t));
  const emergency = emergencySubject(inc, b);
  if (emergency !== null) {
    const bookingHas = store.db.prepare('SELECT 1 FROM enforcement_actions WHERE booking_id = ?').get(inc.booking_id) !== undefined;
    const active = activeAutomated(store, emergency, t);
    const what = emergencyAction({ activeAutomatedActionId: active?.id ?? null, bookingHasEmergencyAction: bookingHas });
    if (what === 'impose') {
      imposeTemporaryInTx(store, { subject: emergency, origin: 'emergency_trigger', bookingId: inc.booking_id, t });
      return;
    }
    if (what === 'link' && active) {
      // Never extends, renews or stacks: the active action's open review item rises to the top.
      const item = store.db.prepare("SELECT id FROM enforcement_reviews WHERE action_id = ? AND status = 'open'").get(active.id) as { id: string } | undefined;
      if (item) raisePriorityInTx(store, item.id, REVIEW_ITEM_PRIORITY_MAX);
    }
  }
  insertReviewItemInTx(store, { subject, trigger: 'incident_review', incidentId: inc.id, priority: urgent ? REVIEW_ITEM_PRIORITY_MAX - 1 : 3, t });
}

// ---- report hook (§C.5, §Q.5) -----------------------------------------------------------------------------

/** Report categories that may become a risk signal (a review report never does). */
export const SIGNAL_REPORT_CATEGORIES: readonly string[] = ['harassment', 'scam_or_off_platform_payment', 'safety_concern', 'private_information', 'unauthorized_media'];

/** Booking parties (requester, companion, recipient self account, bound manager) of every booking, as SQL. */
const PARTIES = `SELECT b.id AS booking_id, b.created_at AS at, x.acct AS acct FROM bookings b
  JOIN (SELECT id AS bid, requester_account_id AS acct FROM bookings
        UNION ALL SELECT id, companion_account_id FROM bookings
        UNION ALL SELECT b2.id, r.self_account_id FROM bookings b2 JOIN recipient_profiles r ON r.id = b2.recipient_id WHERE r.self_account_id IS NOT NULL
        UNION ALL SELECT ba.booking_id, m.manager_account_id FROM booking_authority ba JOIN manager_authorizations m ON m.id = ba.manager_auth_id) x
    ON x.bid = b.id`;

/**
 * A booking shared by `a` and `b`, created after `sinceIso` (when given) and no later than `untilIso` (when given).
 * Follow-up item 2: report qualification passes the report time as the upper bound, so a booking made after the
 * report never qualifies it retroactively. (Clustering links stay any-time: merging more reporters is conservative.)
 */
function sharedBooking(store: Store, a: string, b: string, sinceIso: string | null, untilIso: string | null): boolean {
  return (
    store.db
      .prepare(
        `SELECT 1 FROM (${PARTIES}) p JOIN (${PARTIES}) q ON q.booking_id = p.booking_id
          WHERE p.acct = ? AND q.acct = ? AND (? IS NULL OR p.at > ?) AND (? IS NULL OR p.at <= ?) LIMIT 1`,
      )
      .get(a, b, sinceIso, sinceIso, untilIso, untilIso) !== undefined
  );
}

/**
 * Follow-up item 2: an accepted social conversation that provably existed at `atIso`. The threads row keeps only
 * its latest decision, so the only historical fact available is: it is accepted now and that acceptance was decided
 * no later than the report. A conversation accepted (or re-accepted) after the report, or no longer accepted, does
 * not qualify (conservative: no history, no relationship).
 */
function acceptedConversationAt(store: Store, a: string, b: string, atIso: string): boolean {
  const [lo, hi] = a < b ? [a, b] : [b, a];
  return (
    store.db.prepare("SELECT 1 FROM threads WHERE kind = 'social' AND state = 'accepted' AND member_lo = ? AND member_hi = ? AND decided_at <= ?").get(lo, hi, atIso) !==
    undefined
  );
}

/** For a content report: the reporter authored the post the reported comment belongs to (the target thread). */
function authorOfReportedThread(store: Store, reportId: string, reporter: string): boolean {
  return (
    store.db
      .prepare('SELECT 1 FROM content_reports r JOIN post_comments c ON c.id = r.target_comment_id JOIN community_posts p ON p.id = c.post_id WHERE r.id = ? AND p.author_account_id = ?')
      .get(reportId, reporter) !== undefined
  );
}

/** Clustering links (§Q.5): a shared booking (any time) or manager authorizations over the same recipient. */
function linked(store: Store, a: string, b: string): boolean {
  if (sharedBooking(store, a, b, null, null)) return true;
  return (
    store.db
      .prepare(
        `SELECT 1 FROM (SELECT recipient_id AS r, manager_account_id AS acct FROM manager_authorizations
                        UNION SELECT id, self_account_id FROM recipient_profiles WHERE self_account_id IS NOT NULL) x
           JOIN (SELECT recipient_id AS r, manager_account_id AS acct FROM manager_authorizations
                 UNION SELECT id, self_account_id FROM recipient_profiles WHERE self_account_id IS NOT NULL) y ON y.r = x.r
         WHERE x.acct = ? AND y.acct = ? LIMIT 1`,
      )
      .get(a, b) !== undefined
  );
}

/**
 * Called by M08 `fileReport` and M09 `fileContentReport` inside their transactions, after the report row. No effect
 * on the report's own semantics. Records a signal for a signal-bearing category; a counted signal may trigger the
 * distinct-reporter threshold.
 */
export function onReportFiledInTx(store: Store, r: { sourceKind: 'message_report' | 'content_report'; sourceId: string; reporter: string; subject: string; category: string; t: number }): void {
  if (!SIGNAL_REPORT_CATEGORIES.includes(r.category)) return;
  if (r.reporter === r.subject || !isAccount(store, r.subject)) return;
  if (r.sourceKind === 'content_report') {
    const qualified = reportQualifies(store, r.reporter, r.subject, r.t, r.sourceKind, r.sourceId);
    // Rolling 7-day deduplication per (reporter, subject), checked in this BEGIN IMMEDIATE transaction.
    const dup = signalEvents(store, r.subject).some((e) => e.counted && e.reporter === r.reporter && Date.parse(e.at) > r.t - 7 * DAY);
    store.db
      .prepare(
        `INSERT INTO risk_signals (id, subject_account_id, signal, source_kind, source_id, reporter_account_id, qualified, counted, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(`rs-${hex()}`, r.subject, r.sourceKind, r.sourceKind, r.sourceId, r.reporter, qualified ? 1 : 0, qualified && !dup ? 1 : 0, iso(r.t));
  }
  // D-M10-B2-2: a message report is never materialized as a risk_signals row (accepted N88: an M08 mutation writes
  // no non-M08 row); it is derived from the M08 report itself by `signalEvents`. Only a threshold effect writes.
  const mine = signalEvents(store, r.subject).find((e) => e.source_kind === r.sourceKind && e.source_id === r.sourceId);
  if (!mine?.counted) return;
  const clusters = clustersSince(store, r.subject, r.t);
  const priorStarts = (store.db.prepare("SELECT starts_at AS s FROM enforcement_actions WHERE subject_account_id = ? AND kind = 'temporary_risk'").all(r.subject) as { s: string }[]).map(
    (x) => x.s,
  );
  if (reportThresholdDue(clusters, priorStarts, r.t)) {
    imposeTemporaryInTx(store, { subject: r.subject, origin: 'report_threshold', bookingId: null, t: r.t });
    return;
  }
  if (clusters >= 3) {
    // Cooldown: a further trigger only raises the priority of the subject's open automated review item.
    const item = store.db
      .prepare("SELECT id, priority FROM enforcement_reviews WHERE subject_account_id = ? AND status = 'open' AND action_id IS NOT NULL ORDER BY created_at DESC, id DESC LIMIT 1")
      .get(r.subject) as { id: string; priority: number } | undefined;
    if (item) raisePriorityInTx(store, item.id, item.priority + 1);
  }
}

/** §Q.5 qualification of one report at time `t`: active, verified, unrestricted reporter related to the subject. */
function reportQualifies(store: Store, reporter: string, subject: string, t: number, sourceKind: string, sourceId: string): boolean {
  const rep = store.getAccountState(reporter);
  const sinceRel = iso(t - RELATIONSHIP_DAYS * DAY);
  const at = iso(t);
  const related =
    sharedBooking(store, reporter, subject, sinceRel, at) ||
    acceptedConversationAt(store, reporter, subject, at) ||
    (sourceKind === 'content_report' && authorOfReportedThread(store, sourceId, reporter));
  return reporterQualifies({
    reporterActive: rep !== undefined,
    reporterVerified: rep !== undefined && rep.checks.phone === 'passed' && rep.checks.identity === 'passed',
    reporterRestricted: rep?.status !== 'active',
    isSubject: false,
    related,
  });
}

export type SignalEvent = { source_kind: string; source_id: string; reporter: string | null; qualified: boolean; counted: boolean; at: string };

/**
 * Every signal about `subject`, oldest first: the stored risk_signals rows plus the message reports against the
 * subject's messages (derived, D-M10-B2-2). A derived event's qualification uses the reporter's current state and
 * the relationship at the report time; it counts when qualified and no counted event of the same reporter lies in
 * the preceding 7 days (the stored rows carry their own values, computed the same way when written).
 */
export function signalEvents(store: Store, subject: string): SignalEvent[] {
  const stored = (
    store.db.prepare('SELECT source_kind, source_id, reporter_account_id, qualified, counted, created_at FROM risk_signals WHERE subject_account_id = ?').all(subject) as {
      source_kind: string;
      source_id: string;
      reporter_account_id: string | null;
      qualified: number;
      counted: number;
      created_at: string;
    }[]
  ).map((x) => ({ source_kind: x.source_kind, source_id: x.source_id, reporter: x.reporter_account_id, qualified: x.qualified === 1, counted: x.counted === 1, at: x.created_at, derived: false }));
  const cats = SIGNAL_REPORT_CATEGORIES.map(() => '?').join(', ');
  const msg = (
    store.db
      .prepare(
        `SELECT r.id, r.reporter_account_id AS reporter, r.created_at FROM message_reports r JOIN messages m ON m.id = r.message_id
          WHERE m.sender_account_id = ? AND r.reporter_account_id <> ? AND r.category IN (${cats})`,
      )
      .all(subject, subject, ...SIGNAL_REPORT_CATEGORIES) as { id: string; reporter: string; created_at: string }[]
  ).map((x) => ({
    source_kind: 'message_report',
    source_id: x.id,
    reporter: x.reporter as string | null,
    qualified: reportQualifies(store, x.reporter, subject, Date.parse(x.created_at), 'message_report', x.id),
    counted: false,
    at: x.created_at,
    derived: true,
  }));
  const all = [...stored, ...msg].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : a.source_id < b.source_id ? -1 : a.source_id > b.source_id ? 1 : 0));
  for (let i = 0; i < all.length; i++) {
    const e = all[i]!;
    if (!e.derived) continue;
    const t = Date.parse(e.at);
    e.counted = e.qualified && !all.slice(0, i).some((p) => p.counted && p.reporter === e.reporter && Date.parse(p.at) > t - 7 * DAY);
  }
  return all.map(({ derived: _d, ...e }) => e);
}

/** Reporter clusters among the counted signals of the threshold window ending at `t`. */
function clustersSince(store: Store, subject: string, t: number): number {
  const since = t - THRESHOLD_WINDOW_DAYS * DAY;
  const reporters = [
    ...new Set(
      signalEvents(store, subject)
        .filter((e) => e.counted && e.reporter !== null && Date.parse(e.at) > since && Date.parse(e.at) <= t)
        .map((e) => e.reporter!),
    ),
  ].sort();
  const links: [string, string][] = [];
  for (let i = 0; i < reporters.length; i++) for (let j = i + 1; j < reporters.length; j++) if (linked(store, reporters[i]!, reporters[j]!)) links.push([reporters[i]!, reporters[j]!]);
  return countReporterClusters(reporters, links);
}

/** Every reporter that ever signalled about `subject` (conflict of interest). */
function signalReporters(store: Store, subject: string): string[] {
  return [...new Set(signalEvents(store, subject).map((e) => e.reporter).filter((x): x is string => x !== null))];
}

// ---- reliability pattern (§C.5; a review item only, never a restriction; O-05 OPEN) ------------------------

/** Sweep: a companion with ≥ RELIABILITY_REVIEW_COUNT recorded late check-outs, no-shows or own cancellations in 30 demo days. */
export function reliabilityScanInTx(store: Store, t: number): number {
  const since = iso(t - 30 * DAY);
  const rows = store.db
    .prepare(
      `SELECT acct, id, at FROM (
         SELECT l.actor AS acct, l.id AS id, l.at AS at FROM visit_late_records l
         UNION ALL SELECT b.companion_account_id, b.id, v.closed_at FROM visits v JOIN bookings b ON b.id = v.booking_id WHERE v.close_reason = 'companion_no_show'
         UNION ALL SELECT companion_account_id, id, ended_at FROM bookings WHERE status = 'cancelled' AND end_reason = 'companion_cancelled')
       WHERE at > ? AND at <= ? ORDER BY acct, at DESC, id DESC`,
    )
    .all(since, iso(t)) as { acct: string; id: string; at: string }[];
  const by = new Map<string, { id: string; n: number }>();
  for (const r of rows) {
    const e = by.get(r.acct);
    if (e) e.n++;
    else by.set(r.acct, { id: r.id, n: 1 });
  }
  let created = 0;
  for (const [acct, e] of by) {
    if (e.n < RELIABILITY_REVIEW_COUNT || !isAccount(store, acct)) continue;
    if (store.db.prepare("SELECT 1 FROM enforcement_reviews WHERE subject_account_id = ? AND trigger = 'reliability_pattern' AND status = 'open'").get(acct)) continue;
    if (store.db.prepare("SELECT 1 FROM risk_signals WHERE source_kind = 'reliability' AND source_id = ?").get(e.id)) continue;
    store.db
      .prepare(
        `INSERT INTO risk_signals (id, subject_account_id, signal, source_kind, source_id, reporter_account_id, qualified, counted, created_at)
         VALUES (?, ?, 'reliability_pattern', 'reliability', ?, NULL, 0, 0, ?)`,
      )
      .run(`rs-${hex()}`, acct, e.id, iso(t));
    insertReviewItemInTx(store, { subject: acct, trigger: 'reliability_pattern', priority: 1, t });
    created++;
  }
  return created;
}

// ---- moderator queue, decisions and lifts -----------------------------------------------------------------

/**
 * Historical conflict of interest for a review item (I-17): the subject; every party (bound manager included) of the
 * action's or incident's booking; the incident reporter; every reporter of any signal about the subject.
 */
function itemInvolved(store: Store, item: EnforcementReviewRow): Set<string> {
  const out = new Set<string>([item.subject_account_id]);
  const add = (sql: string, ...args: (string | null)[]) => (store.db.prepare(sql).all(...args) as { a: string | null }[]).forEach((r) => r.a && out.add(r.a));
  const bookings = new Set<string>();
  if (item.action_id) {
    const a = store.db.prepare('SELECT booking_id FROM enforcement_actions WHERE id = ?').get(item.action_id) as { booking_id: string | null } | undefined;
    if (a?.booking_id) bookings.add(a.booking_id);
  }
  if (item.incident_id) {
    const i = store.db.prepare('SELECT booking_id, reporter_account_id FROM incidents WHERE id = ?').get(item.incident_id) as { booking_id: string; reporter_account_id: string } | undefined;
    if (i) {
      bookings.add(i.booking_id);
      out.add(i.reporter_account_id);
    }
  }
  for (const b of bookings) add(`SELECT acct AS a FROM (${PARTIES}) WHERE booking_id = ?`, b);
  for (const x of signalReporters(store, item.subject_account_id)) out.add(x);
  return out;
}

export type ModEnforcementItem = {
  id: string;
  trigger: EnforcementReviewRow['trigger'];
  priority: number;
  status: EnforcementReviewRow['status'];
  version: number;
  created_at: string;
  subject: { display_name: string; status: string };
  action: { id: string; kind: string; origin: string; starts_at: string; ends_at: string | null; active: boolean } | null;
  incident: { id: string; category: string; severity: string; status: string } | null;
  /** Relationship and timing summary (§C.5): no reporter identity, no report text. */
  signals: { source_kind: string; qualified: boolean; counted: boolean; at: string; cluster: number }[];
  decision: { decision: string; decided_at: string } | null;
  /** G4 (detail only): substantiated records about the subject that this moderator may cite, valid at read time. */
  evidence_candidates?: EvidenceCandidate[];
};

/** No text, reporter, author, moderator or booking: the kind, the opaque id, a category and the time (and a content target). */
export type EvidenceCandidate = { kind: EvidenceKind; id: string; category: string | null; at: string; target?: { kind: 'post' | 'comment'; id: string } };

/**
 * G4 (AUTH-M10-B3): built from the SAME `evidenceOk` and `evidenceInvolved` checks `decideReviewItem` applies at
 * submission, so a listed candidate is exactly one that would be accepted now. A listing is never authorization:
 * the decision revalidates both (a candidate invalidated between read and submit is refused).
 */
function evidenceCandidates(store: Store, subject: string, mod: string): EvidenceCandidate[] {
  const raw: EvidenceCandidate[] = [];
  for (const r of store.db
    .prepare(
      `SELECT i.id, i.category, i.created_at FROM incidents i JOIN bookings b ON b.id = i.booking_id
        WHERE (b.companion_account_id = ? OR b.requester_account_id = ?) AND i.status <> 'open' ORDER BY i.created_at DESC, i.id DESC`,
    )
    .all(subject, subject) as { id: string; category: string; created_at: string }[])
    raw.push({ kind: 'incident', id: r.id, category: r.category, at: r.created_at });
  for (const r of store.db
    .prepare(
      `SELECT d.id, d.reason_code, d.created_at, d.target_post_id AS p, d.target_comment_id AS c FROM content_decisions d
        WHERE d.action = 'remove' AND coalesce((SELECT author_account_id FROM community_posts WHERE id = d.target_post_id),
                                               (SELECT author_account_id FROM post_comments WHERE id = d.target_comment_id)) = ?
        ORDER BY d.created_at DESC, d.id DESC`,
    )
    .all(subject) as { id: string; reason_code: string | null; created_at: string; p: string | null; c: string | null }[])
    raw.push({ kind: 'content_decision', id: r.id, category: r.reason_code, at: r.created_at, target: r.p ? { kind: 'post', id: r.p } : { kind: 'comment', id: r.c! } });
  for (const r of store.db
    .prepare(
      `SELECT r.id, r.category, r.created_at FROM message_reports r JOIN messages m ON m.id = r.message_id
        WHERE m.sender_account_id = ? AND r.status = 'closed' ORDER BY r.created_at DESC, r.id DESC`,
    )
    .all(subject) as { id: string; category: string; created_at: string }[])
    raw.push({ kind: 'message_report', id: r.id, category: r.category, at: r.created_at });
  for (const r of store.db
    .prepare(
      `SELECT v.id, v.updated_at, (SELECT d.reason_code FROM review_decisions d WHERE d.review_id = v.id ORDER BY d.created_at DESC, d.id DESC LIMIT 1) AS reason
         FROM booking_reviews v WHERE v.author_account_id = ? AND v.status = 'removed' ORDER BY v.updated_at DESC, v.id DESC`,
    )
    .all(subject) as { id: string; updated_at: string; reason: string | null }[])
    raw.push({ kind: 'review', id: r.id, category: r.reason, at: r.updated_at });
  return raw.filter((c) => evidenceOk(store, subject, c.kind, c.id) && !evidenceInvolved(store, c.kind, c.id).has(mod)).slice(0, 50);
}

function itemView(store: Store, item: EnforcementReviewRow, t: number): ModEnforcementItem {
  const a = item.action_id ? plain<EnforcementActionRow>(store.db.prepare('SELECT * FROM enforcement_actions WHERE id = ?').get(item.action_id)) : null;
  const lifted = a ? store.db.prepare('SELECT 1 FROM enforcement_lifts WHERE action_id = ?').get(a.id) !== undefined : false;
  const inc = item.incident_id
    ? (store.db.prepare('SELECT id, category, severity, status FROM incidents WHERE id = ?').get(item.incident_id) as ModEnforcementItem['incident'])
    : null;
  const sigs = signalEvents(store, item.subject_account_id).reverse().slice(0, 50);
  const reporters = [...new Set(sigs.map((s) => s.reporter).filter((x): x is string => x !== null))].sort();
  const links: [string, string][] = [];
  for (let i = 0; i < reporters.length; i++) for (let j = i + 1; j < reporters.length; j++) if (linked(store, reporters[i]!, reporters[j]!)) links.push([reporters[i]!, reporters[j]!]);
  // Cluster numbers are per-item labels (1, 2, …), never account ids.
  const clusterOf = new Map<string, number>();
  const parent = new Map(reporters.map((r) => [r, r]));
  const find = (x: string): string => (parent.get(x) === x ? x : find(parent.get(x)!));
  for (const [x, y] of links) parent.set(find(x), find(y));
  for (const r of reporters) {
    const root = find(r);
    if (!clusterOf.has(root)) clusterOf.set(root, clusterOf.size + 1);
  }
  const subject = store.getAccountState(item.subject_account_id);
  return {
    id: item.id,
    trigger: item.trigger,
    priority: item.priority,
    status: item.status,
    version: item.version,
    created_at: item.created_at,
    subject: { display_name: store.getPersona(item.subject_account_id)?.display_name ?? '', status: subject?.status ?? 'restricted' },
    action: a ? { id: a.id, kind: a.kind, origin: a.origin, starts_at: a.starts_at, ends_at: a.ends_at, active: !lifted && (a.ends_at === null || Date.parse(a.ends_at) > t) } : null,
    incident: inc ? { ...inc } : null,
    signals: sigs.map((s) => ({
      source_kind: s.source_kind,
      qualified: s.qualified,
      counted: s.counted,
      at: s.at,
      cluster: s.reporter ? clusterOf.get(find(s.reporter))! : 0,
    })),
    decision: item.decision ? { decision: item.decision, decided_at: item.decided_at! } : null,
  };
}

/** The open queue (highest priority first), conflicted items omitted. null = not a moderator. */
export function modEnforcementQueue(store: Store, mod: string, now: Date): ModEnforcementItem[] | null {
  if (!isModeratorAccount(store, mod)) return null;
  const items = (store.db.prepare("SELECT * FROM enforcement_reviews WHERE status = 'open' ORDER BY priority DESC, created_at ASC, id ASC").all() as EnforcementReviewRow[]).map((r) => plain<EnforcementReviewRow>(r));
  return items.filter((i) => !itemInvolved(store, i).has(mod)).map((i) => itemView(store, i, now.getTime()));
}

export function modEnforcementItem(store: Store, mod: string, id: string, now: Date): ModEnforcementItem | 'not_moderator' | 'conflict' | undefined {
  if (!isModeratorAccount(store, mod)) return 'not_moderator';
  const r = store.db.prepare('SELECT * FROM enforcement_reviews WHERE id = ?').get(id);
  if (r === undefined) return undefined;
  const item = plain<EnforcementReviewRow>(r);
  if (itemInvolved(store, item).has(mod)) return 'conflict';
  return { ...itemView(store, item, now.getTime()), evidence_candidates: evidenceCandidates(store, item.subject_account_id, mod) };
}

export const SUSPENSION_REASONS = ['safety', 'conduct', 'harassment', 'off_platform_payment', 'repeated_violations'] as const;
export const SUSPENSION_DURATIONS_DAYS = [7, 14, 30] as const;

type DecideBody = {
  expectedVersion: number;
  decision: 'confirm_suspension' | 'release_early' | 'no_further_action';
  reasonCode: string | null;
  evidenceKind: EvidenceKind | null;
  evidenceId: string | null;
  durationDays: number | null;
};

export function parseDecideBody(b: Record<string, unknown>): { ok: true; v: DecideBody } | Refusal {
  const allowed = ['expected_viewer', 'expected_version', 'decision', 'reason_code', 'evidence_kind', 'evidence_id', 'duration_days'];
  if (Object.keys(b).some((k) => !allowed.includes(k))) return refuse('invalid_body', 'body');
  if (!Number.isSafeInteger(b.expected_version) || (b.expected_version as number) < 1) return refuse('invalid_body', 'expected_version');
  const d = b.decision;
  if (d !== 'confirm_suspension' && d !== 'release_early' && d !== 'no_further_action') return refuse('invalid_body', 'decision');
  if (d !== 'confirm_suspension') {
    for (const k of ['reason_code', 'evidence_kind', 'evidence_id', 'duration_days']) if (k in b) return refuse('invalid_body', k);
    return { ok: true, v: { expectedVersion: b.expected_version as number, decision: d, reasonCode: null, evidenceKind: null, evidenceId: null, durationDays: null } };
  }
  if (typeof b.reason_code !== 'string' || !(SUSPENSION_REASONS as readonly string[]).includes(b.reason_code)) return refuse('invalid_body', 'reason_code');
  if (typeof b.evidence_kind !== 'string' || !(EVIDENCE_KINDS as readonly string[]).includes(b.evidence_kind)) return refuse('invalid_body', 'evidence_kind');
  if (typeof b.evidence_id !== 'string' || !/^[a-z]{2}-[0-9a-f]{16}$/.test(b.evidence_id)) return refuse('invalid_body', 'evidence_id');
  const dd = b.duration_days;
  if (dd !== undefined && dd !== null && !(SUSPENSION_DURATIONS_DAYS as readonly unknown[]).includes(dd)) return refuse('invalid_body', 'duration_days');
  return {
    ok: true,
    v: {
      expectedVersion: b.expected_version as number,
      decision: d,
      reasonCode: b.reason_code,
      evidenceKind: b.evidence_kind as EvidenceKind,
      evidenceId: b.evidence_id,
      durationDays: (dd as number | null | undefined) ?? null,
    },
  };
}

/** §Q.5: the substantiated evidence a suspension must link to (mirrors ea_insert_guard; checked first for a clear 422). */
function evidenceOk(store: Store, subject: string, kind: EvidenceKind, id: string): boolean {
  const q = (sql: string, ...a: string[]) => store.db.prepare(sql).get(...a) !== undefined;
  switch (kind) {
    case 'incident':
      // Review M2: the incident must be ABOUT the subject under the attribution rule (a client-side report about the
      // companion, or a companion report about the requester) and never the subject's own report. The database
      // guard stays the looser backstop (L-M10-B2-5).
      return q(
        `SELECT 1 FROM incidents i JOIN bookings pb ON pb.id = i.booking_id
         WHERE i.id = ? AND i.status <> 'open' AND i.reporter_account_id <> ?
           AND ((i.reporter_role IN ('recipient', 'requester', 'requester_history', 'operator_for_recipient') AND pb.companion_account_id = ?)
             OR (i.reporter_role = 'companion' AND pb.requester_account_id = ?))`,
        id,
        subject,
        subject,
        subject,
      );
    case 'content_decision':
      return q(
        // Follow-up item 1: the cited removal must still be the effective decision on its target (no later restore).
        `SELECT 1 FROM content_decisions d WHERE d.id = ? AND d.action = 'remove' AND coalesce(
           (SELECT author_account_id FROM community_posts WHERE id = d.target_post_id), (SELECT author_account_id FROM post_comments WHERE id = d.target_comment_id)) = ?
           AND NOT EXISTS (SELECT 1 FROM content_decisions l WHERE l.id <> d.id
             AND l.target_post_id IS d.target_post_id AND l.target_comment_id IS d.target_comment_id
             AND (l.created_at > d.created_at OR (l.created_at = d.created_at AND l.id > d.id)))`,
        id,
        subject,
      );
    case 'message_report':
      return q(
        "SELECT 1 FROM message_reports r JOIN messages m ON m.id = r.message_id WHERE r.id = ? AND r.status = 'closed' AND r.outcome = 'reviewed_noted' AND m.sender_account_id = ?",
        id,
        subject,
      );
    case 'review':
      // Follow-up item 1: a screening hold alone is never substantiated misconduct. Only a review that is currently
      // removed by a human moderator decision (reject_held or remove, with a reason) qualifies, and that decision must
      // be the latest one on the review. The looser database guard stays the backstop (no schema change authorized).
      return q(
        `SELECT 1 FROM booking_reviews v WHERE v.id = ? AND v.author_account_id = ? AND v.status = 'removed'
           AND (SELECT d.action FROM review_decisions d WHERE d.review_id = v.id ORDER BY d.created_at DESC, d.id DESC LIMIT 1) IN ('reject_held', 'remove')`,
        id,
        subject,
      );
  }
}

/** The historical involvement in one evidence record, by the conflict rule of its own domain (M07, M09, M08, M10). */
function evidenceInvolved(store: Store, kind: EvidenceKind, id: string): Set<string> {
  switch (kind) {
    case 'incident': {
      const out = new Set<string>();
      const i = store.db.prepare('SELECT booking_id, reporter_account_id FROM incidents WHERE id = ?').get(id) as { booking_id: string; reporter_account_id: string } | undefined;
      if (i) {
        out.add(i.reporter_account_id);
        (store.db.prepare(`SELECT acct AS a FROM (${PARTIES}) WHERE booking_id = ?`).all(i.booking_id) as { a: string }[]).forEach((x) => out.add(x.a));
      }
      return out;
    }
    case 'content_decision':
      return contentEvidenceInvolved(store, id) ?? new Set();
    case 'message_report':
      return messageReportInvolved(store, id) ?? new Set();
    case 'review':
      return reviewEvidenceInvolved(store, id) ?? new Set();
  }
}

export type DecideResult = { ok: true; itemId: string; actionId: string | null } | Refusal;

/** POST /api/mod/enforcement/:reviewId/decide. Order: not moderator → 404; unknown → 404; conflict → 403; body → 400; version/state → 409. */
export function decideReviewItem(store: Store, p: { mod: string; itemId: string; parse: () => { ok: true; v: DecideBody } | Refusal; now: Date }): DecideResult {
  return store.transactionStrict((): DecideResult => {
    if (!isModeratorAccount(store, p.mod)) return refuse('not_moderator');
    const r = store.db.prepare('SELECT * FROM enforcement_reviews WHERE id = ?').get(p.itemId);
    if (r === undefined) return refuse('not_found');
    const item = plain<EnforcementReviewRow>(r);
    if (itemInvolved(store, item).has(p.mod)) return refuse('conflict_of_interest');
    const body = p.parse();
    if (!body.ok) return body;
    const v = body.v;
    if (item.status !== 'open') return refuse('invalid_transition');
    if (item.version !== v.expectedVersion) return refuse('stale_version');
    const t = m10Time(store, p.now, [item.created_at]);
    const at = iso(t);
    let actionId: string | null = null;
    if (v.decision === 'confirm_suspension') {
      if (!evidenceOk(store, item.subject_account_id, v.evidenceKind!, v.evidenceId!)) return refuse('evidence_required', 'evidence_id');
      // Follow-up item 1: the cited evidence's own historical conflict rule applies to the deciding moderator too.
      if (evidenceInvolved(store, v.evidenceKind!, v.evidenceId!).has(p.mod)) return refuse('conflict_of_interest');
      actionId = `ea-${hex()}`;
      store.db
        .prepare(
          `INSERT INTO enforcement_actions (id, subject_account_id, kind, origin, scope, reason_code, starts_at, ends_at, decided_by, booking_id,
             evidence_kind, evidence_id, appeal_deadline, created_at)
           VALUES (?, ?, 'suspension', 'moderator', 'marketplace', ?, ?, ?, ?, NULL, ?, ?, ?, ?)`,
        )
        .run(actionId, item.subject_account_id, v.reasonCode, at, v.durationDays === null ? null : iso(t + v.durationDays * DAY), p.mod, v.evidenceKind, v.evidenceId, appealDeadline(at), at);
      insertNoticeInTx(store, { recipient: item.subject_account_id, kind: 'restriction_applied', refs: { actionId }, dedupKey: `restriction_applied:${actionId}`, t });
    } else if (v.decision === 'release_early') {
      if (!item.action_id) return refuse('invalid_transition');
      const a = plain<EnforcementActionRow>(store.db.prepare('SELECT * FROM enforcement_actions WHERE id = ?').get(item.action_id));
      const lifted = store.db.prepare('SELECT 1 FROM enforcement_lifts WHERE action_id = ?').get(a.id) !== undefined;
      if (lifted || (a.ends_at !== null && Date.parse(a.ends_at) <= t)) return refuse('invalid_transition');
      store.db.prepare("INSERT INTO enforcement_lifts (action_id, basis, actor_account_id, at) VALUES (?, 'moderator_lift', ?, ?)").run(a.id, p.mod, at);
      insertNoticeInTx(store, { recipient: item.subject_account_id, kind: 'restriction_lifted', refs: { actionId: a.id }, dedupKey: `restriction_lifted:${a.id}`, t });
    }
    store.db
      .prepare("UPDATE enforcement_reviews SET status = 'decided', decided_by = ?, decision = ?, decided_at = ?, version = version + 1 WHERE id = ?")
      .run(p.mod, v.decision, at, item.id);
    recomputeInTx(store, item.subject_account_id, t);
    persistHighWaterInTx(store, t);
    store.appendAudit({ actor: p.mod, operation: 'enforcement_review_decided', detail: JSON.stringify({ item_id: item.id, decision: v.decision, action_id: actionId }), at });
    return { ok: true, itemId: item.id, actionId };
  });
}

export type LiftResult = { ok: true; actionId: string; status: string } | Refusal;

/**
 * Historical involvement in an action: the subject, the parties of its booking and every reporter who ever
 * signalled about the subject. (Appeal independence additionally excludes the deciding moderator: appeals.ts.)
 */
export function actionInvolved(store: Store, actionId: string): Set<string> | undefined {
  const r = store.db.prepare('SELECT * FROM enforcement_actions WHERE id = ?').get(actionId);
  if (r === undefined) return undefined;
  const a = plain<EnforcementActionRow>(r);
  const out = new Set<string>([a.subject_account_id]);
  if (a.booking_id) (store.db.prepare(`SELECT acct AS a FROM (${PARTIES}) WHERE booking_id = ?`).all(a.booking_id) as { a: string }[]).forEach((x) => out.add(x.a));
  for (const x of signalReporters(store, a.subject_account_id)) out.add(x);
  return out;
}

/** POST /api/mod/enforcement/:actionId/lift: a moderator lift of ONE active temporary_risk or suspension. */
export function liftAction(store: Store, p: { mod: string; actionId: string; parse: () => { ok: true } | Refusal; now: Date }): LiftResult {
  return store.transactionStrict((): LiftResult => {
    if (!isModeratorAccount(store, p.mod)) return refuse('not_moderator');
    const r = store.db.prepare('SELECT * FROM enforcement_actions WHERE id = ?').get(p.actionId);
    if (r === undefined) return refuse('not_found');
    const a = plain<EnforcementActionRow>(r);
    if (actionInvolved(store, a.id)!.has(p.mod)) return refuse('conflict_of_interest');
    const body = p.parse();
    if (!body.ok) return body;
    if (!isAppealableKind(a.kind)) return refuse('invalid_transition');
    const t = m10Time(store, p.now, [a.created_at]);
    const lifted = store.db.prepare('SELECT 1 FROM enforcement_lifts WHERE action_id = ?').get(a.id) !== undefined;
    if (lifted || (a.ends_at !== null && Date.parse(a.ends_at) <= t)) return refuse('invalid_transition');
    const at = iso(t);
    store.db.prepare("INSERT INTO enforcement_lifts (action_id, basis, actor_account_id, at) VALUES (?, 'moderator_lift', ?, ?)").run(a.id, p.mod, at);
    // An open review item about this action is decided `release_early` with the same lift (er_update_guard).
    const item = store.db.prepare("SELECT id FROM enforcement_reviews WHERE action_id = ? AND status = 'open'").get(a.id) as { id: string } | undefined;
    if (item)
      store.db
        .prepare("UPDATE enforcement_reviews SET status = 'decided', decided_by = ?, decision = 'release_early', decided_at = ?, version = version + 1 WHERE id = ?")
        .run(p.mod, at, item.id);
    insertNoticeInTx(store, { recipient: a.subject_account_id, kind: 'restriction_lifted', refs: { actionId: a.id }, dedupKey: `restriction_lifted:${a.id}`, t });
    recomputeInTx(store, a.subject_account_id, t);
    persistHighWaterInTx(store, t);
    store.appendAudit({ actor: p.mod, operation: 'enforcement_lifted', detail: JSON.stringify({ action_id: a.id, basis: 'moderator_lift' }), at });
    return { ok: true, actionId: a.id, status: store.getAccountState(a.subject_account_id)!.status };
  });
}

// ---- own view (GET /api/me/enforcement) -------------------------------------------------------------------

export type OwnAction = {
  id: string;
  kind: string;
  reason_code: string | null;
  starts_at: string;
  ends_at: string | null;
  active: boolean;
  lifted: { basis: string; at: string } | null;
  appealable: boolean;
  appeal_deadline: string | null;
  appeal: { id: string; status: string; outcome: string | null } | null;
};

/** Own actions in category terms: never a reporter, a signal, a count or the deciding moderator. */
export function ownEnforcement(store: Store, accountId: string, now: Date): { status: string; actions: OwnAction[] } {
  const t = now.getTime();
  const rows = (store.db.prepare('SELECT * FROM enforcement_actions WHERE subject_account_id = ? ORDER BY created_at DESC, id DESC').all(accountId) as EnforcementActionRow[]).map((r) =>
    plain<EnforcementActionRow>(r),
  );
  const actions = rows.map((a): OwnAction => {
    const l = store.db.prepare('SELECT basis, at FROM enforcement_lifts WHERE action_id = ?').get(a.id) as { basis: string; at: string } | undefined;
    const ap = store.db.prepare("SELECT id, status, outcome FROM appeals WHERE target_kind = 'enforcement' AND target_id = ?").get(a.id) as
      | { id: string; status: string; outcome: string | null }
      | undefined;
    const appealableKind = isAppealableKind(a.kind);
    return {
      id: a.id,
      kind: a.kind,
      reason_code: a.reason_code,
      starts_at: a.starts_at,
      ends_at: a.ends_at,
      active: !l && (a.ends_at === null || Date.parse(a.ends_at) > t),
      lifted: l ? { basis: l.basis, at: l.at } : null,
      appealable: appealableKind && !ap && a.appeal_deadline !== null && t <= Date.parse(a.appeal_deadline),
      appeal_deadline: appealableKind ? a.appeal_deadline : null,
      appeal: ap ? { ...ap } : null,
    };
  });
  return { status: store.getAccountState(accountId)?.status ?? 'restricted', actions };
}
