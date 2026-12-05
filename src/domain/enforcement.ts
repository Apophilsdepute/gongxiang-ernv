// M10 Batch 1 T1 (AUTH-M10-B1; M10_PLAN.md §C.4–§C.6, §Q.5, §Q.6): pure enforcement, risk-signal and appeal
// rules. No I/O. The trusted store (Batch 2) applies them; the fixture-v10 guards are the structural second
// line. All numeric parameters are ILLUSTRATIVE classroom values (O-05/O-06/O-07 stay open).

export const ENFORCEMENT_KINDS = ['temporary_risk', 'suspension', 'ops_simulated'] as const;
export type EnforcementKind = (typeof ENFORCEMENT_KINDS)[number];
export const ENFORCEMENT_ORIGINS = ['emergency_trigger', 'report_threshold', 'moderator', 'ops', 'migration'] as const;
export type EnforcementOrigin = (typeof ENFORCEMENT_ORIGINS)[number];
export const ENFORCEMENT_SCOPES = ['marketplace'] as const;
/** The lift bases (§Q.8: `ops_clear`, never `ops_cleared`). Expiry is never written as a lift. */
export const LIFT_BASES = ['appeal_reversed', 'moderator_lift', 'ops_clear'] as const;
export type LiftBasis = (typeof LIFT_BASES)[number];
/** Evidence a human suspension must link to (§Q.5: reports or signals alone are insufficient). */
export const EVIDENCE_KINDS = ['incident', 'content_decision', 'message_report', 'review'] as const;
export type EvidenceKind = (typeof EVIDENCE_KINDS)[number];

export const SIGNAL_SOURCE_KINDS = ['incident', 'message_report', 'content_report', 'reliability'] as const;
export type SignalSourceKind = (typeof SIGNAL_SOURCE_KINDS)[number];
export const SIGNALS = ['incident_urgent_blocking', 'incident_routine', 'message_report', 'content_report', 'reliability_pattern'] as const;
export type Signal = (typeof SIGNALS)[number];

export const ENFORCEMENT_REVIEW_TRIGGERS = ['emergency', 'report_threshold', 'incident_review', 'reliability_pattern'] as const;
export type EnforcementReviewTrigger = (typeof ENFORCEMENT_REVIEW_TRIGGERS)[number];
export const ENFORCEMENT_REVIEW_STATUSES = ['open', 'decided'] as const;
export const ENFORCEMENT_REVIEW_DECISIONS = ['confirm_suspension', 'release_early', 'no_further_action'] as const;
export type EnforcementReviewDecision = (typeof ENFORCEMENT_REVIEW_DECISIONS)[number];
export const REVIEW_ITEM_PRIORITY_MAX = 9;

export const APPEAL_TARGET_KINDS = ['enforcement', 'content_decision', 'review_decision'] as const;
export type AppealTargetKind = (typeof APPEAL_TARGET_KINDS)[number];
export const APPEAL_STATUSES = ['pending', 'decided'] as const;
export const APPEAL_OUTCOMES = ['upheld', 'reversed', 'overturned', 'reversed_restore_blocked'] as const;
export type AppealOutcome = (typeof APPEAL_OUTCOMES)[number];
export const APPEAL_BLOCK_REASONS = ['superseded', 'version_changed', 'target_deleted', 'not_eligible', 'screening', 'media_unauthorized', 'author_suspended'] as const;
export const APPEAL_STATEMENT_MAX = 300;

/** Illustrative parameters (§C.5, §Q.5, §Q.6). */
export const RISK_MAX_HOURS = 72;
export const APPEAL_WINDOW_DAYS = 14;
export const AUTOMATION_COOLDOWN_DAYS = 30;
export const SIGNAL_DEDUP_DAYS = 7;
export const THRESHOLD_WINDOW_DAYS = 7;
export const RISK_DISTINCT_REPORTERS = 3;
export const RELIABILITY_REVIEW_COUNT = 3;
export const RELATIONSHIP_DAYS = 60;

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** Precedence of the reason shown on a derived restriction (§C.4): suspension > temporary_risk > ops_simulated. */
export const KIND_PRECEDENCE: Readonly<Record<EnforcementKind, number>> = { suspension: 3, temporary_risk: 2, ops_simulated: 1 };

export type EnforcementActionRow = {
  id: string;
  subject_account_id: string;
  kind: EnforcementKind;
  origin: EnforcementOrigin;
  scope: 'marketplace';
  reason_code: string | null;
  starts_at: string;
  ends_at: string | null;
  decided_by: string | null;
  booking_id: string | null;
  evidence_kind: EvidenceKind | null;
  evidence_id: string | null;
  appeal_deadline: string | null;
  created_at: string;
};
export type EnforcementLiftRow = { action_id: string; basis: LiftBasis; actor_account_id: string | null; at: string };
export type RiskSignalRow = {
  id: string;
  subject_account_id: string;
  signal: Signal;
  source_kind: SignalSourceKind;
  source_id: string;
  reporter_account_id: string | null;
  qualified: 0 | 1;
  counted: 0 | 1;
  created_at: string;
};
export type EnforcementReviewRow = {
  id: string;
  subject_account_id: string;
  trigger: EnforcementReviewTrigger;
  action_id: string | null;
  incident_id: string | null;
  priority: number;
  status: (typeof ENFORCEMENT_REVIEW_STATUSES)[number];
  decided_by: string | null;
  decision: EnforcementReviewDecision | null;
  decided_at: string | null;
  version: number;
  created_at: string;
};
export type AppealRow = {
  id: string;
  target_kind: AppealTargetKind;
  target_id: string;
  appellant_account_id: string;
  statement: string;
  rule_ids: string;
  status: (typeof APPEAL_STATUSES)[number];
  decided_by: string | null;
  outcome: AppealOutcome | null;
  outcome_reason: string | null;
  version: number;
  client_id: string;
  created_at: string;
  decided_at: string | null;
};

/** ISO-8601 (ms, UTC) plus `ms` milliseconds. */
export const isoPlus = (iso: string, ms: number): string => new Date(Date.parse(iso) + ms).toISOString();

/**
 * I-14 activity: not lifted and not expired. Not gated on `starts_at`: every action takes effect when written
 * (no action is ever future-dated, and an inherited migration action keeps its historical `since` text,
 * which need not parse). Recorded as deviation D-M10-B1-2.
 */
export function isActionActive(a: Pick<EnforcementActionRow, 'ends_at'>, lifted: boolean, nowMs: number): boolean {
  if (lifted) return false;
  return a.ends_at === null || nowMs < Date.parse(a.ends_at);
}

export type DerivedStatus = { status: 'active' } | { status: 'restricted'; action: EnforcementActionRow };

/**
 * The composition rule (§C.4, I-14): restricted iff any action is active. The reported action is the one of
 * highest precedence, the latest first. Lifting or expiring one action never clears another.
 */
export function deriveAccountStatus(actions: readonly EnforcementActionRow[], liftedIds: ReadonlySet<string>, nowMs: number): DerivedStatus {
  const active = actions.filter((a) => isActionActive(a, liftedIds.has(a.id), nowMs));
  if (active.length === 0) return { status: 'active' };
  const best = [...active].sort(
    (x, y) => KIND_PRECEDENCE[y.kind] - KIND_PRECEDENCE[x.kind] || (y.created_at < x.created_at ? -1 : y.created_at > x.created_at ? 1 : 0) || (y.id < x.id ? -1 : 1),
  )[0]!;
  return { status: 'restricted', action: best };
}

/** Kinds a subject may appeal (§C.6): never the OPS demo control. */
export const isAppealableKind = (k: EnforcementKind): boolean => k === 'temporary_risk' || k === 'suspension';

/** §Q.6: the latest permitted appeal time, fixed at decision time. */
export const appealDeadline = (decidedAtIso: string): string => isoPlus(decidedAtIso, APPEAL_WINDOW_DAYS * DAY);
export const withinAppealWindow = (deadlineIso: string, nowMs: number): boolean => nowMs <= Date.parse(deadlineIso);

/** §C.4: a `temporary_risk` is bounded by RISK_MAX_HOURS (also a SQL CHECK). */
export const temporaryRiskEnd = (startsAtIso: string): string => isoPlus(startsAtIso, RISK_MAX_HOURS * HOUR);

export const CLIENT_SIDE_REPORTER_ROLES = ['recipient', 'requester', 'requester_history', 'operator_for_recipient'] as const;
export const EMERGENCY_CATEGORIES = ['safety_concern', 'conduct_concern'] as const;

/**
 * §Q.5 incident subject attribution: an emergency automated restriction is due only for an urgent, blocking
 * safety or conduct incident filed by a client-side reporter, against that booking's companion. Every other
 * incident is a human review item only; the reporter is never restricted.
 */
export function emergencySubject(
  incident: { severity: string; blocking: number; category: string; reporter_role: string; reporter_account_id: string },
  booking: { companion_account_id: string },
): string | null {
  if (incident.severity !== 'urgent' || incident.blocking !== 1) return null;
  if (!(EMERGENCY_CATEGORIES as readonly string[]).includes(incident.category)) return null;
  if (!(CLIENT_SIDE_REPORTER_ROLES as readonly string[]).includes(incident.reporter_role)) return null;
  if (booking.companion_account_id === incident.reporter_account_id) return null;
  return booking.companion_account_id;
}

/** §Q.5 rolling deduplication: a signal counts only if no counted one of the pair lies in the preceding 7 days. */
export function signalCounts(
  prior: readonly Pick<RiskSignalRow, 'reporter_account_id' | 'subject_account_id' | 'counted' | 'created_at'>[],
  reporter: string,
  subject: string,
  atIso: string,
): boolean {
  const at = Date.parse(atIso);
  return !prior.some(
    (s) => s.counted === 1 && s.reporter_account_id === reporter && s.subject_account_id === subject && Date.parse(s.created_at) > at - SIGNAL_DEDUP_DAYS * DAY && Date.parse(s.created_at) <= at,
  );
}

/** Report-derived signal qualification (§C.5) from facts the store reads live. */
export function reporterQualifies(f: { reporterActive: boolean; reporterVerified: boolean; reporterRestricted: boolean; isSubject: boolean; related: boolean }): boolean {
  return f.reporterActive && f.reporterVerified && !f.reporterRestricted && !f.isSubject && f.related;
}

/**
 * §Q.5 relationship clustering: reporters linked (shared booking, or manager authorizations for the same
 * recipient) form one cluster. Returns the number of clusters among `reporters`.
 */
export function countReporterClusters(reporters: readonly string[], links: readonly (readonly [string, string])[]): number {
  const parent = new Map<string, string>(reporters.map((r) => [r, r]));
  const find = (x: string): string => {
    let r = x;
    while (parent.get(r) !== r) r = parent.get(r)!;
    parent.set(x, r);
    return r;
  };
  for (const [a, b] of links) {
    if (!parent.has(a) || !parent.has(b)) continue;
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(ra, rb);
  }
  return new Set(reporters.map(find)).size;
}

/** §C.5 / §Q.5: the report-threshold trigger, subject to the 30-day cooldown of automated actions. */
export function reportThresholdDue(clusterCount: number, priorAutomatedStarts: readonly string[], nowMs: number): boolean {
  if (clusterCount < RISK_DISTINCT_REPORTERS) return false;
  return !priorAutomatedStarts.some((s) => Date.parse(s) > nowMs - AUTOMATION_COOLDOWN_DAYS * DAY);
}

/**
 * §Q.5: an emergency never extends, renews or stacks on an active automated action (it links to it), and
 * at most one emergency action exists per booking.
 */
export function emergencyAction(f: { activeAutomatedActionId: string | null; bookingHasEmergencyAction: boolean }): 'impose' | 'link' | 'none' {
  if (f.bookingHasEmergencyAction) return 'none';
  return f.activeAutomatedActionId === null ? 'impose' : 'link';
}

/** §Q.6: the outcome of a reversed appeal of an enforcement action (record only once it is no longer active). */
export function enforcementReversal(active: boolean): 'lift' | 'overturned' {
  return active ? 'lift' : 'overturned';
}

// ---- account notices (§F.2 as amended by T0-Q2 = B: booking-bound review notices live here too) ----------

/** Kind → the single reference column it carries (`booking` kinds may also carry a review). */
export const ACCOUNT_NOTICE_KINDS = [
  'review_open',
  'review_released',
  'review_removed',
  'review_restored',
  'recurring_offer',
  'recurring_plan_ended',
  'recurring_companion_left',
  'restriction_applied',
  'restriction_lifted',
  'restriction_expired',
  'appeal_received',
  'appeal_decided',
] as const;
export type AccountNoticeKind = (typeof ACCOUNT_NOTICE_KINDS)[number];
export type AccountNoticeRow = {
  id: string;
  recipient_account_id: string;
  kind: AccountNoticeKind;
  booking_id: string | null;
  review_id: string | null;
  plan_id: string | null;
  action_id: string | null;
  appeal_id: string | null;
  dedup_key: string;
  created_at: string;
  read_at: string | null;
};
