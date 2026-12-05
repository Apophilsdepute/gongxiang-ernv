// M10 Batch 2 (AUTH-M10-B2; M10_PLAN.md §C.6, §Q.6, I-12): appeals of a temporary restriction, a suspension, an
// M09 content removal or a review removal.
//
// - The subject (or author) files once per decision, within 14 demo days of it; a restriction never blocks an
//   appeal. The statement is screened (prohibited content is refused; nothing else is held back).
// - A moderator independent of the appealed decision (not its decider, not involved in its subject matter) decides
//   `upheld` or `reversed`.
//   - enforcement: an ACTIVE action is lifted (`appeal_reversed`) and the status recomputed; an action that already
//     ended or was lifted stays as it is, and the reversal is record-only (`overturned`).
//   - content and reviews: restored only after revalidation (§Q.6). A newer valid decision is never overridden:
//     if any check fails, nothing is restored and the outcome is `reversed_restore_blocked` with the reason.
// - The appellant receives `appeal_received` and `appeal_decided` notices in category terms only.
import { randomBytes } from 'node:crypto';
import { screenCommunityText } from '../domain/community-screening.ts';
import { APPEAL_STATEMENT_MAX, APPEAL_TARGET_KINDS, type AppealTargetKind } from '../domain/enforcement.ts';
import { insertNoticeInTx } from './account-notices.ts';
import { persistHighWaterInTx } from './clock.ts';
import { contentDecisionInvolved, restoreAfterAppealInTx } from './community.ts';
import type { Store } from './db.ts';
import { actionInvolved, isModeratorAccount, m10Time, recomputeInTx, type Refusal } from './enforcement.ts';
import { restoreReviewAfterAppealInTx, reviewDecisionInvolved } from './reviews.ts';

const iso = (ms: number) => new Date(ms).toISOString();
const hex = () => randomBytes(8).toString('hex');
const refuse = (error: string, field?: string): Refusal => (field === undefined ? { ok: false, error } : { ok: false, error, field });
const UUID4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const ID = /^[a-z]{2}-[0-9a-f]{16}$/;
const DAY = 86_400_000;
/** Illustrative: at most this many appeals per appellant per demo day. */
export const APPEALS_PER_DAY = 3;

type AppealRow = {
  id: string;
  target_kind: AppealTargetKind;
  target_id: string;
  appellant_account_id: string;
  statement: string;
  rule_ids: string;
  status: 'pending' | 'decided';
  decided_by: string | null;
  outcome: string | null;
  outcome_reason: string | null;
  version: number;
  client_id: string;
  created_at: string;
  decided_at: string | null;
};
const plain = <T>(r: unknown): T => ({ ...(r as object) }) as T;

/** The appealed decision: its subject (who may appeal), its time and deadline; undefined = unknown. */
function targetOf(store: Store, kind: AppealTargetKind, id: string): { subject: string; at: string; deadline: string } | undefined {
  if (kind === 'enforcement') {
    const a = store.db.prepare("SELECT subject_account_id, created_at, appeal_deadline FROM enforcement_actions WHERE id = ? AND kind IN ('temporary_risk', 'suspension')").get(id) as
      | { subject_account_id: string; created_at: string; appeal_deadline: string }
      | undefined;
    return a && { subject: a.subject_account_id, at: a.created_at, deadline: a.appeal_deadline };
  }
  if (kind === 'content_decision') {
    const d = store.db
      .prepare(
        `SELECT d.created_at, coalesce((SELECT author_account_id FROM community_posts WHERE id = d.target_post_id),
                                       (SELECT author_account_id FROM post_comments WHERE id = d.target_comment_id)) AS author
           FROM content_decisions d WHERE d.id = ? AND d.action = 'remove'`,
      )
      .get(id) as { created_at: string; author: string } | undefined;
    return d && { subject: d.author, at: d.created_at, deadline: iso(Date.parse(d.created_at) + 14 * DAY) };
  }
  const r = store.db
    .prepare("SELECT d.created_at, d.appeal_deadline, v.author_account_id FROM review_decisions d JOIN booking_reviews v ON v.id = d.review_id WHERE d.id = ? AND d.action IN ('reject_held', 'remove')")
    .get(id) as { created_at: string; appeal_deadline: string; author_account_id: string } | undefined;
  return r && { subject: r.author_account_id, at: r.created_at, deadline: r.appeal_deadline };
}

/**
 * Batch 3 Q1 (AUTH-M10-B3): whether a content or review removal is still the EFFECTIVE decision on its target: no
 * later decision exists on the same post, comment or review, and the target is still removed (not restored, kept,
 * re-decided or author-deleted). A superseded or overturned removal is therefore never appealable. Enforcement
 * actions are not affected (§Q.6: an expired or lifted action stays appealable, with a record-only reversal).
 */
function stillEffective(store: Store, kind: AppealTargetKind, id: string): boolean {
  if (kind === 'enforcement') return true;
  if (kind === 'content_decision') {
    const r = store.db
      .prepare(
        `SELECT 1 FROM content_decisions d
          WHERE d.id = ? AND d.action = 'remove'
            AND NOT EXISTS (SELECT 1 FROM content_decisions l
                             WHERE l.id <> d.id AND l.target_post_id IS d.target_post_id AND l.target_comment_id IS d.target_comment_id
                               AND (l.created_at > d.created_at OR (l.created_at = d.created_at AND l.id > d.id)))
            AND coalesce((SELECT status FROM community_posts WHERE id = d.target_post_id),
                         (SELECT status FROM post_comments WHERE id = d.target_comment_id)) = 'removed'`,
      )
      .get(id);
    return r !== undefined;
  }
  const r = store.db
    .prepare(
      `SELECT 1 FROM review_decisions d JOIN booking_reviews v ON v.id = d.review_id
        WHERE d.id = ? AND d.action IN ('reject_held', 'remove') AND v.status = 'removed'
          AND NOT EXISTS (SELECT 1 FROM review_decisions l
                           WHERE l.review_id = d.review_id AND l.id <> d.id
                             AND (l.created_at > d.created_at OR (l.created_at = d.created_at AND l.id > d.id)))`,
    )
    .get(id);
  return r !== undefined;
}

export type AppealEligibility =
  | { ok: true; deadline: string }
  | { ok: false; error: 'not_found' | 'appeal_exists' | 'appeal_window_closed' | 'invalid_transition'; deadline?: string };

/**
 * The ONE eligibility predicate (Q1) used by `fileAppeal` (inside its transaction), by the author's review view
 * (G2) and by the eligible-appeals listing (G3), so the three cannot disagree. Order: unknown or someone else's →
 * not_found; already appealed → appeal_exists; no longer the effective decision → invalid_transition; past the
 * deadline → appeal_window_closed. Discovery is never authorization: `fileAppeal` evaluates it again at submission.
 */
export function appealEligibility(store: Store, viewerId: string, kind: AppealTargetKind, id: string, t: number): AppealEligibility {
  const target = targetOf(store, kind, id);
  if (!target || target.subject !== viewerId) return { ok: false, error: 'not_found' };
  if (store.db.prepare('SELECT 1 FROM appeals WHERE target_kind = ? AND target_id = ?').get(kind, id)) return { ok: false, error: 'appeal_exists', deadline: target.deadline };
  if (!stillEffective(store, kind, id)) return { ok: false, error: 'invalid_transition', deadline: target.deadline };
  if (t > Date.parse(target.deadline)) return { ok: false, error: 'appeal_window_closed', deadline: target.deadline };
  return { ok: true, deadline: target.deadline };
}

/** Independence (§C.6): the appealed decision's moderator and everyone involved in its subject matter. */
function appealConflicts(store: Store, a: AppealRow): Set<string> {
  if (a.target_kind === 'enforcement') {
    const s = actionInvolved(store, a.target_id) ?? new Set<string>();
    const d = store.db.prepare('SELECT decided_by FROM enforcement_actions WHERE id = ?').get(a.target_id) as { decided_by: string | null } | undefined;
    if (d?.decided_by) s.add(d.decided_by);
    // Review L1: every moderator who decided a review item about this action (e.g. kept an automated restriction).
    (store.db.prepare('SELECT decided_by AS m FROM enforcement_reviews WHERE action_id = ? AND decided_by IS NOT NULL').all(a.target_id) as { m: string }[]).forEach((x) => s.add(x.m));
    return s;
  }
  if (a.target_kind === 'content_decision') return contentDecisionInvolved(store, a.target_id) ?? new Set<string>();
  return reviewDecisionInvolved(store, a.target_id) ?? new Set<string>();
}

// ---- file ------------------------------------------------------------------------------------------------------

export function parseAppealBody(b: Record<string, unknown>): { ok: true; v: { clientId: string; kind: AppealTargetKind; targetId: string; statement: string } } | Refusal {
  const allowed = ['expected_viewer', 'client_id', 'target_kind', 'target_id', 'statement'];
  if (Object.keys(b).some((k) => !allowed.includes(k))) return refuse('invalid_body', 'body');
  if (typeof b.client_id !== 'string' || !UUID4.test(b.client_id)) return refuse('invalid_body', 'client_id');
  if (typeof b.target_kind !== 'string' || !(APPEAL_TARGET_KINDS as readonly string[]).includes(b.target_kind)) return refuse('invalid_body', 'target_kind');
  if (typeof b.target_id !== 'string' || !ID.test(b.target_id)) return refuse('invalid_body', 'target_id');
  if (typeof b.statement !== 'string') return refuse('invalid_body', 'statement');
  const st = b.statement.trim();
  if (st.length === 0 || [...st].length > APPEAL_STATEMENT_MAX || st.includes('\r') || st.includes('\0')) return refuse('invalid_body', 'statement');
  return { ok: true, v: { clientId: b.client_id, kind: b.target_kind as AppealTargetKind, targetId: b.target_id, statement: st } };
}

export type FileAppealResult = { ok: true; appealId: string; replay?: true } | Refusal;

export function fileAppeal(store: Store, p: { appellantId: string; body: Record<string, unknown>; now: Date }): FileAppealResult {
  return store.transactionStrict((): FileAppealResult => {
    if (!store.getAccountState(p.appellantId)) return refuse('no_persona');
    const parsed = parseAppealBody(p.body);
    if (!parsed.ok) return parsed;
    const v = parsed.v;
    const prior = store.db.prepare('SELECT * FROM appeals WHERE appellant_account_id = ? AND client_id = ?').get(p.appellantId, v.clientId);
    if (prior !== undefined) {
      const a = plain<AppealRow>(prior);
      return a.target_kind === v.kind && a.target_id === v.targetId && a.statement === v.statement ? { ok: true, appealId: a.id, replay: true } : refuse('idempotency_key_reused');
    }
    // A decision about someone else is indistinguishable from an unknown one.
    const target = targetOf(store, v.kind, v.targetId);
    if (!target || target.subject !== p.appellantId) return refuse('not_found');
    const t = m10Time(store, p.now, [target.at]);
    // Q1: the shared predicate, re-evaluated here inside the write transaction (never trusted from a listing).
    const elig = appealEligibility(store, p.appellantId, v.kind, v.targetId, t);
    if (!elig.ok) return refuse(elig.error);
    const recent = store.db.prepare('SELECT count(*) AS n FROM appeals WHERE appellant_account_id = ? AND created_at > ?').get(p.appellantId, iso(t - DAY)) as { n: number };
    if (recent.n >= APPEALS_PER_DAY) return refuse('rate_limited');
    const s = screenCommunityText(v.statement);
    if (s.outcome === 'hold_prohibited') return refuse('content_prohibited');
    const id = `ap-${hex()}`;
    const at = iso(t);
    store.db
      .prepare(
        `INSERT INTO appeals (id, target_kind, target_id, appellant_account_id, statement, rule_ids, status, decided_by, outcome, outcome_reason, version, client_id, created_at, decided_at)
         VALUES (?, ?, ?, ?, ?, ?, 'pending', NULL, NULL, NULL, 1, ?, ?, NULL)`,
      )
      .run(id, v.kind, v.targetId, p.appellantId, v.statement, JSON.stringify(s.rule_ids), v.clientId, at);
    insertNoticeInTx(store, { recipient: p.appellantId, kind: 'appeal_received', refs: { appealId: id }, dedupKey: `appeal_received:${id}`, t });
    store.appendAudit({ actor: p.appellantId, operation: 'appeal_filed', detail: JSON.stringify({ appeal_id: id, target_kind: v.kind }), at });
    persistHighWaterInTx(store, t);
    return { ok: true, appealId: id };
  });
}

export type OwnAppeal = { id: string; target_kind: AppealTargetKind; target_id: string; status: string; outcome: string | null; outcome_reason: string | null; created_at: string; decided_at: string | null };

/** The appellant only (404 for anyone else). Never the deciding moderator. */
export function ownAppeal(store: Store, viewerId: string, id: string): OwnAppeal | undefined {
  const r = store.db.prepare('SELECT * FROM appeals WHERE id = ? AND appellant_account_id = ?').get(id, viewerId);
  if (r === undefined) return undefined;
  const a = plain<AppealRow>(r);
  return { id: a.id, target_kind: a.target_kind, target_id: a.target_id, status: a.status, outcome: a.outcome, outcome_reason: a.outcome_reason, created_at: a.created_at, decided_at: a.decided_at };
}

// ---- G3: the caller's own appealable decisions ---------------------------------------------------------------------

export type EligibleAppealItem = {
  target_kind: 'content_decision' | 'review_decision';
  target_id: string;
  /** post | comment | review: which kind of the caller's own content was removed. */
  content_kind: 'post' | 'comment' | 'review';
  reason_code: string | null;
  decided_at: string;
  appeal_deadline: string;
  appealable: boolean;
  appeal: { id: string; status: string; outcome: string | null } | null;
};

/** The appeal (if any) the caller filed for this decision; never anyone else's. */
export function ownAppealFor(store: Store, viewerId: string, kind: AppealTargetKind, id: string): { id: string; status: string; outcome: string | null } | null {
  const a = store.db.prepare('SELECT id, status, outcome FROM appeals WHERE target_kind = ? AND target_id = ? AND appellant_account_id = ?').get(kind, id, viewerId) as
    | { id: string; status: string; outcome: string | null }
    | undefined;
  return a ? { ...a } : null;
}

/**
 * G3 (`GET /api/appeals/eligible`): the caller's own M09 post and comment removals and M10 review removals that are
 * appealable now (the shared Q1 predicate) or that the caller already appealed. Never content, author, reporter,
 * moderator, evidence or anyone else's decision. Enforcement appeals stay in `GET /api/me/enforcement`.
 */
export function eligibleAppeals(store: Store, viewerId: string, now: Date): EligibleAppealItem[] {
  const t = now.getTime();
  const content = store.db
    .prepare(
      `SELECT d.id, d.reason_code, d.created_at, CASE WHEN d.target_post_id IS NOT NULL THEN 'post' ELSE 'comment' END AS ck
         FROM content_decisions d
        WHERE d.action = 'remove'
          AND coalesce((SELECT author_account_id FROM community_posts WHERE id = d.target_post_id),
                       (SELECT author_account_id FROM post_comments WHERE id = d.target_comment_id)) = ?`,
    )
    .all(viewerId) as { id: string; reason_code: string | null; created_at: string; ck: 'post' | 'comment' }[];
  const reviews = store.db
    .prepare(
      `SELECT d.id, d.reason_code, d.created_at FROM review_decisions d JOIN booking_reviews v ON v.id = d.review_id
        WHERE d.action IN ('reject_held', 'remove') AND v.author_account_id = ?`,
    )
    .all(viewerId) as { id: string; reason_code: string | null; created_at: string }[];
  const out: EligibleAppealItem[] = [];
  const add = (kind: 'content_decision' | 'review_decision', ck: EligibleAppealItem['content_kind'], d: { id: string; reason_code: string | null; created_at: string }) => {
    const e = appealEligibility(store, viewerId, kind, d.id, t);
    const appeal = ownAppealFor(store, viewerId, kind, d.id);
    if (!e.ok && appeal === null) return;
    out.push({ target_kind: kind, target_id: d.id, content_kind: ck, reason_code: d.reason_code, decided_at: d.created_at, appeal_deadline: e.deadline!, appealable: e.ok, appeal });
  };
  content.forEach((d) => add('content_decision', d.ck, d));
  reviews.forEach((d) => add('review_decision', 'review', d));
  return out.sort((a, b) => (a.decided_at < b.decided_at ? 1 : a.decided_at > b.decided_at ? -1 : a.target_id < b.target_id ? 1 : -1));
}

// ---- moderator ---------------------------------------------------------------------------------------------------

export type ModAppealItem = { id: string; target_kind: AppealTargetKind; version: number; statement: string; created_at: string; target: Record<string, string | null> };

function targetSummary(store: Store, a: AppealRow): Record<string, string | null> {
  if (a.target_kind === 'enforcement') {
    const x = store.db.prepare('SELECT kind, origin, reason_code, starts_at, ends_at FROM enforcement_actions WHERE id = ?').get(a.target_id) as Record<string, string | null>;
    return { ...x };
  }
  if (a.target_kind === 'content_decision') {
    const x = store.db.prepare("SELECT reason_code, created_at, CASE WHEN target_post_id IS NOT NULL THEN 'post' ELSE 'comment' END AS target FROM content_decisions WHERE id = ?").get(a.target_id) as Record<string, string | null>;
    return { ...x };
  }
  const x = store.db
    .prepare('SELECT d.action, d.reason_code, d.created_at, v.stars, v.text FROM review_decisions d JOIN booking_reviews v ON v.id = d.review_id WHERE d.id = ?')
    .get(a.target_id) as Record<string, string | null>;
  return { ...x, stars: String(x.stars) };
}

export function modAppealQueue(store: Store, mod: string): ModAppealItem[] | null {
  if (!isModeratorAccount(store, mod)) return null;
  const rows = (store.db.prepare("SELECT * FROM appeals WHERE status = 'pending' ORDER BY created_at, id").all() as AppealRow[]).map((r) => plain<AppealRow>(r));
  return rows
    .filter((a) => !appealConflicts(store, a).has(mod) && a.appellant_account_id !== mod)
    .map((a) => ({ id: a.id, target_kind: a.target_kind, version: a.version, statement: a.statement, created_at: a.created_at, target: targetSummary(store, a) }));
}

export function parseAppealDecideBody(b: Record<string, unknown>): { ok: true; v: { expectedVersion: number; decision: 'upheld' | 'reversed' } } | Refusal {
  if (Object.keys(b).some((k) => !['expected_viewer', 'expected_version', 'decision'].includes(k))) return refuse('invalid_body', 'body');
  if (!Number.isSafeInteger(b.expected_version) || (b.expected_version as number) < 1) return refuse('invalid_body', 'expected_version');
  if (b.decision !== 'upheld' && b.decision !== 'reversed') return refuse('invalid_body', 'decision');
  return { ok: true, v: { expectedVersion: b.expected_version as number, decision: b.decision } };
}

export type DecideAppealResult = { ok: true; appealId: string; outcome: string; outcome_reason: string | null } | Refusal;

/** Order: not moderator → 404; unknown → 404; conflict → 403; body → 400; state → 409; version → 409. */
export function decideAppeal(store: Store, p: { mod: string; appealId: string; parse: () => ReturnType<typeof parseAppealDecideBody>; now: Date }): DecideAppealResult {
  return store.transactionStrict((): DecideAppealResult => {
    if (!isModeratorAccount(store, p.mod)) return refuse('not_moderator');
    const r = store.db.prepare('SELECT * FROM appeals WHERE id = ?').get(p.appealId);
    if (r === undefined) return refuse('not_found');
    const a = plain<AppealRow>(r);
    if (a.appellant_account_id === p.mod || appealConflicts(store, a).has(p.mod)) return refuse('conflict_of_interest');
    const body = p.parse();
    if (!body.ok) return body;
    if (a.status !== 'pending') return refuse('invalid_transition');
    if (body.v.expectedVersion !== a.version) return refuse('stale_version');
    const t = m10Time(store, p.now, [a.created_at]);
    const at = iso(t);
    const decide = (outcome: string, reason: string | null) =>
      store.db.prepare("UPDATE appeals SET status = 'decided', decided_by = ?, outcome = ?, outcome_reason = ?, decided_at = ?, version = version + 1 WHERE id = ?").run(p.mod, outcome, reason, at, a.id);
    let outcome = 'upheld';
    let reason: string | null = null;
    if (body.v.decision === 'upheld') decide('upheld', null);
    else if (a.target_kind === 'enforcement') {
      const act = store.db.prepare('SELECT subject_account_id, ends_at FROM enforcement_actions WHERE id = ?').get(a.target_id) as { subject_account_id: string; ends_at: string | null };
      const lifted = store.db.prepare('SELECT 1 FROM enforcement_lifts WHERE action_id = ?').get(a.target_id) !== undefined;
      const active = !lifted && (act.ends_at === null || Date.parse(act.ends_at) > t);
      if (active) {
        // The appeal is decided first: the `appeal_reversed` lift requires a reversed appeal by this moderator.
        outcome = 'reversed';
        decide(outcome, null);
        store.db.prepare("INSERT INTO enforcement_lifts (action_id, basis, actor_account_id, at) VALUES (?, 'appeal_reversed', ?, ?)").run(a.target_id, p.mod, at);
        const item = store.db.prepare("SELECT id FROM enforcement_reviews WHERE action_id = ? AND status = 'open'").get(a.target_id) as { id: string } | undefined;
        if (item) store.db.prepare("UPDATE enforcement_reviews SET status = 'decided', decided_by = ?, decision = 'no_further_action', decided_at = ?, version = version + 1 WHERE id = ?").run(p.mod, at, item.id);
        insertNoticeInTx(store, { recipient: act.subject_account_id, kind: 'restriction_lifted', refs: { actionId: a.target_id }, dedupKey: `restriction_lifted:${a.target_id}`, t });
        recomputeInTx(store, act.subject_account_id, t);
      } else {
        // Already ended or lifted: record-only (§Q.6).
        outcome = 'overturned';
        decide(outcome, null);
      }
    } else if (a.target_kind === 'content_decision') {
      const res = restoreAfterAppealInTx(store, { moderator: p.mod, decisionId: a.target_id, t });
      outcome = res.ok ? 'reversed' : 'reversed_restore_blocked';
      reason = res.ok ? null : res.reason;
      decide(outcome, reason);
    } else {
      // The review restore decision requires a reversed appeal by this moderator: decide first inside a savepoint
      // and fall back to `reversed_restore_blocked` (nothing restored) when revalidation fails.
      store.db.exec('SAVEPOINT appeal_review');
      decide('reversed', null);
      const block = restoreReviewAfterAppealInTx(store, { moderator: p.mod, decisionId: a.target_id, t });
      if (block === null) {
        store.db.exec('RELEASE appeal_review');
        outcome = 'reversed';
      } else {
        store.db.exec('ROLLBACK TO appeal_review');
        store.db.exec('RELEASE appeal_review');
        outcome = 'reversed_restore_blocked';
        reason = block;
        decide(outcome, reason);
      }
    }
    insertNoticeInTx(store, { recipient: a.appellant_account_id, kind: 'appeal_decided', refs: { appealId: a.id }, dedupKey: `appeal_decided:${a.id}`, t });
    store.appendAudit({ actor: p.mod, operation: 'appeal_decided', detail: JSON.stringify({ appeal_id: a.id, outcome }), at });
    persistHighWaterInTx(store, t);
    return { ok: true, appealId: a.id, outcome, outcome_reason: reason };
  });
}
