// SQLite schema and fixture row writers for the isolated demo database.
// BASE_SCHEMA is the M01 schema (unchanged). V2_SCHEMA adds the M02 tables (unchanged).
// V3_SCHEMA adds the M03 order tables (M03_PLAN.md §4). V4_SCHEMA adds the M04 opaque listing
// refs and read-only companion profiles (M04_PLAN.md §7).
// Every M02/M03 foreign key uses SQLite's default NO ACTION (no CASCADE / SET NULL):
// a reset that does not know these tables fails as a whole instead of half-succeeding
// (M02 plan §4.3, §9.1).
import type { DatabaseSync } from 'node:sqlite';
import { type FixtureData, type FixtureV11Data, type OrderRow, V10_TABLES, V11_TABLES } from '../domain/fixture.ts';
import { APPROVE_REASONS, CASE_STATUSES, MOD_DECISIONS, ORDER_STATUSES, REJECT_REASONS, ROLES } from '../domain/order-rules.ts';
import {
  AREA_CODES,
  CITY_CODES,
  DURATIONS,
  MAX_DESCRIPTION_CHARS,
  ORDER_CATEGORIES,
  PLACE_TYPES,
  PRICE_MAX_FEN,
  PRICE_MIN_FEN,
  SCHEDULE_KINDS,
  WINDOW_BANDS,
} from '../domain/orders.ts';
import { CASE_SEVERITIES, SCREENING_OUTCOMES } from '../domain/screening.ts';
import {
  AVAILABILITY_SLOTS,
  LISTING_STATUSES,
  MAX_ALIAS_CHARS,
  MAX_HEADLINE_CHARS,
  PROFILE_ACTIVITIES,
  RATE_MAX_FEN,
  RATE_MIN_FEN,
  RATE_UNITS,
} from '../domain/companions.ts';
import {
  type AcceptanceRow,
  CLOSE_REASONS,
  ORIGINS,
  PARTIES,
  PROPOSAL_STATUSES,
  type ProposalRow,
  type RevisionRow,
  TERMINAL_STATUSES,
} from '../domain/negotiation.ts';
import {
  type BookingRow,
  BOOKING_STATUSES,
  CANCEL_REASONS,
  CONSENT_DECISIONS,
  CONSENT_METHODS,
  CONSENT_STAGES,
  type ConsentRow,
  END_REASONS,
  LEDGER_KINDS,
  type LedgerRow,
  type MeetingPlaceRow,
  OPERATOR_ACTOR,
  PLACE_KINDS,
  RECIPIENT_DECLINE_REASONS,
  VOID_REASONS,
} from '../domain/booking.ts';
import {
  ARRIVAL_DECISIONS,
  BASIS_CLOSE_REASON,
  BINDING_RELATIONS,
  BINDING_SOURCES,
  CLOSURE_ROLES,
  CLOSURE_TIMINGS,
  DEMO_POLICY,
  DISPUTE_REASONS,
  DISPUTE_RESOLUTIONS,
  DISPUTE_STATUSES,
  INCIDENT_CATEGORIES,
  INCIDENT_REPORTER_ROLES,
  INCIDENT_SEVERITIES,
  INCIDENT_STATUSES,
  LATE_RECORD_KINDS,
  LEGACY_BASIS,
  NOTIFICATION_TYPES,
  PAYOUT_BASES,
  PRE_VISIT_BASES,
  REVIEW_REASONS,
  SETTLEMENT_BASES,
  SETTLEMENT_OUTCOMES,
  VISIT_BOUND_BASES,
  VISIT_CLOSE_REASONS,
  VISIT_STATES,
  type ArrivalConsentRow,
  type BookingAuthorityRow,
  type BookingClosureRow,
  type DemoClockRow,
  type DisputeRow,
  type IncidentRow,
  type LateRecordRow,
  type NotificationRow,
  type PayoutRow,
  type SettlementRow,
  type VisitRow,
} from '../domain/visits.ts';
import {
  type BlockRow,
  type MemberHandleRow,
  type MessageReportRow,
  type MessageRow,
  REPORT_CATEGORIES,
  REPORT_OUTCOMES,
  REPORT_STATUSES,
  SOCIAL_STATES,
  type ThreadReadRow,
  type ThreadRow,
} from '../domain/messaging.ts';
import { BODY_MAX_CHARS, SEQ_MAX } from '../domain/messaging-text.ts';
import {
  COMMENT_BODY_MAX,
  COMMENT_STATUSES,
  CONTENT_REPORT_CATEGORIES,
  CONTENT_REPORT_OUTCOMES,
  CONTENT_REPORT_STATUSES,
  type CommunityPostRow,
  type ContentDecisionRow,
  type ContentReportRow,
  FINDINGS,
  type MemberFollowRow,
  MOD_ACTIONS,
  POST_BODY_MAX,
  POST_MEDIA_MAX,
  POST_STATUSES,
  type PostCommentRow,
  type PostLikeRow,
  type PostMediaRow,
  type PostRevisionRow,
  REMOVE_REASONS,
  STORED_OUTCOMES,
} from '../domain/community.ts';
import { COMMUNITY_SCREENING_VERSION, STORABLE_RULE_IDS } from '../domain/community-screening.ts';
import {
  ACCOUNT_NOTICE_KINDS,
  APPEAL_BLOCK_REASONS,
  APPEAL_OUTCOMES,
  APPEAL_STATEMENT_MAX,
  APPEAL_STATUSES,
  APPEAL_TARGET_KINDS,
  APPEAL_WINDOW_DAYS,
  AUTOMATION_COOLDOWN_DAYS,
  ENFORCEMENT_KINDS,
  ENFORCEMENT_ORIGINS,
  ENFORCEMENT_REVIEW_DECISIONS,
  ENFORCEMENT_REVIEW_STATUSES,
  ENFORCEMENT_REVIEW_TRIGGERS,
  ENFORCEMENT_SCOPES,
  EVIDENCE_KINDS,
  LIFT_BASES,
  REVIEW_ITEM_PRIORITY_MAX,
  RISK_MAX_HOURS,
  SIGNAL_DEDUP_DAYS,
  SIGNAL_SOURCE_KINDS,
  SIGNALS,
} from '../domain/enforcement.ts';
import { END_REASON_BY, PLAN_END_REASONS, PLAN_ENDED_BY, PLAN_STATUSES, RECURRENCE_MAX_INSTANCES } from '../domain/repeat.ts';
import {
  REVIEW_AUTHOR_ROLES,
  REVIEW_DECISION_ACTIONS,
  REVIEW_ELIGIBLE_CLOSE_REASONS,
  REVIEW_REMOVE_REASONS,
  REVIEW_REPORT_OUTCOMES,
  REVIEW_REPORT_REASONS,
  REVIEW_REPORT_STATUSES,
  REVIEW_SCREENING_VERSION,
  REVIEW_SIDES,
  REVIEW_STATUSES,
  REVIEW_STORABLE_RULE_IDS,
  REVIEW_TAGS,
  REVIEW_TAGS_MAX,
  REVIEW_TEXT_MAX,
} from '../domain/reviews.ts';
import {
  AUTH_STATUSES,
  GRANTED_VIA,
  MEDIA_KINDS,
  MEDIA_SCOPES,
  type MediaAssetRow,
  type MediaAssetSubjectRow,
  type MediaAuthorizationAssetRow,
  type MediaAuthorizationRow,
  type MediaTakedownRow,
  MOCK_EVIDENCE_LABEL,
  REVOKED_VIA,
  VISIBILITY_SCOPE,
} from '../domain/media-auth.ts';
import { ACTORLESS_KINDS, KIND_SHAPE, type NoticeReadRow, SOCIAL_KINDS, type SocialNotificationRow } from '../domain/notification-center.ts';

/** SQL list literal from trusted compile-time constants, e.g. ('a', 'b'). */
const sqlIn = (values: readonly (string | number)[]) =>
  `(${values.map((v) => (typeof v === 'number' ? String(v) : `'${v}'`)).join(', ')})`;

export const BASE_SCHEMA = `
CREATE TABLE IF NOT EXISTS meta (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS personas (
  id           TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  age          INTEGER NOT NULL,
  area_label   TEXT NOT NULL,
  role_label   TEXT NOT NULL,
  kind         TEXT NOT NULL CHECK (kind IN ('account', 'recipient_profile')),
  switchable   INTEGER NOT NULL CHECK (switchable IN (0, 1)),
  bio          TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS audit_events (
  seq       INTEGER PRIMARY KEY AUTOINCREMENT,
  at        TEXT NOT NULL,
  actor     TEXT NOT NULL,
  operation TEXT NOT NULL,
  detail    TEXT NOT NULL
);
CREATE TRIGGER IF NOT EXISTS audit_no_update BEFORE UPDATE ON audit_events
  BEGIN SELECT RAISE(ABORT, 'audit_events is append-only'); END;
CREATE TRIGGER IF NOT EXISTS audit_no_delete BEFORE DELETE ON audit_events
  BEGIN SELECT RAISE(ABORT, 'audit_events is append-only'); END;
`;

export const V2_SCHEMA = `
CREATE TABLE IF NOT EXISTS account_status (
  persona_id  TEXT PRIMARY KEY REFERENCES personas(id),
  status      TEXT NOT NULL CHECK (status IN ('active', 'restricted')),
  reason_code TEXT,
  since       TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS mock_verifications (
  persona_id        TEXT NOT NULL REFERENCES personas(id),
  check_type        TEXT NOT NULL CHECK (check_type IN ('phone', 'identity', 'student', 'orientation')),
  result            TEXT NOT NULL CHECK (result IN ('passed', 'pending', 'failed')),
  decided_at        TEXT NOT NULL,
  evidence_ref_mock TEXT NOT NULL,
  PRIMARY KEY (persona_id, check_type)
);
CREATE TABLE IF NOT EXISTS recipient_profiles (
  id              TEXT PRIMARY KEY,
  persona_id      TEXT NOT NULL REFERENCES personas(id),
  self_account_id TEXT REFERENCES personas(id),
  approx_area     TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS manager_authorizations (
  id                 TEXT PRIMARY KEY,
  recipient_id       TEXT NOT NULL REFERENCES recipient_profiles(id),
  manager_account_id TEXT NOT NULL REFERENCES personas(id),
  status             TEXT NOT NULL CHECK (status IN ('pending', 'active', 'revoked')),
  origin             TEXT NOT NULL CHECK (origin IN ('fixture_seed', 'demo_simulation')),
  created_at         TEXT NOT NULL,
  effective_at       TEXT,
  revoked_at         TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS one_active_manager_per_recipient
  ON manager_authorizations (recipient_id) WHERE status = 'active';
`;

/**
 * M03 order tables. Defence in depth on top of the domain rules:
 * - CHECK constraints mirror the approved catalogs; no address or contact column exists.
 * - A prohibited moderation case can never record an approval (table CHECK), its severity
 *   must match its screening (insert trigger) and can never change (update trigger).
 * - Screenings are immutable once written.
 * - At most one open case per order (partial unique index).
 */
export const V3_SCHEMA = `
CREATE TABLE IF NOT EXISTS role_grants (
  persona_id TEXT NOT NULL REFERENCES personas(id),
  role       TEXT NOT NULL CHECK (role IN ${sqlIn(ROLES)}),
  origin     TEXT NOT NULL CHECK (origin IN ('fixture_seed')),
  granted_at TEXT NOT NULL,
  PRIMARY KEY (persona_id, role)
);
CREATE TABLE IF NOT EXISTS orders (
  id                   TEXT PRIMARY KEY,
  requester_account_id TEXT NOT NULL REFERENCES personas(id),
  recipient_id         TEXT NOT NULL REFERENCES recipient_profiles(id),
  status               TEXT NOT NULL CHECK (status IN ${sqlIn(ORDER_STATUSES)}),
  revision             INTEGER NOT NULL CHECK (revision >= 1),
  category             TEXT NOT NULL CHECK (category IN ${sqlIn(ORDER_CATEGORIES)}),
  description          TEXT NOT NULL CHECK (length(description) <= ${MAX_DESCRIPTION_CHARS}),
  duration_min         INTEGER CHECK (duration_min IS NULL OR duration_min IN ${sqlIn(DURATIONS)}),
  price_fen            INTEGER CHECK (price_fen IS NULL OR
                         (price_fen BETWEEN ${PRICE_MIN_FEN} AND ${PRICE_MAX_FEN} AND price_fen % 100 = 0)),
  schedule_kind        TEXT CHECK (schedule_kind IS NULL OR schedule_kind IN ${sqlIn(SCHEDULE_KINDS)}),
  fixed_start          TEXT,
  window_from          TEXT,
  window_to            TEXT,
  window_band          TEXT CHECK (window_band IS NULL OR window_band IN ${sqlIn(Object.keys(WINDOW_BANDS))}),
  place_type           TEXT CHECK (place_type IS NULL OR place_type IN ${sqlIn(PLACE_TYPES)}),
  city_code            TEXT NOT NULL CHECK (city_code IN ${sqlIn(CITY_CODES)}),
  area_code            TEXT CHECK (area_code IS NULL OR area_code IN ${sqlIn(AREA_CODES)}),
  created_at           TEXT NOT NULL,
  updated_at           TEXT NOT NULL,
  submitted_at         TEXT,
  CHECK (status = 'draft' OR (duration_min IS NOT NULL AND price_fen IS NOT NULL AND schedule_kind IS NOT NULL
         AND place_type IS NOT NULL AND area_code IS NOT NULL AND submitted_at IS NOT NULL)),
  CHECK (CASE schedule_kind
           WHEN 'fixed' THEN window_from IS NULL AND window_to IS NULL AND window_band IS NULL
                         AND (status = 'draft' OR fixed_start IS NOT NULL)
           WHEN 'flexible' THEN fixed_start IS NULL
                         AND (status = 'draft' OR (window_from IS NOT NULL AND window_to IS NOT NULL AND window_band IS NOT NULL))
           ELSE fixed_start IS NULL AND window_from IS NULL AND window_to IS NULL AND window_band IS NULL
         END),
  CHECK (category <> 'park_walk' OR place_type IS NULL OR place_type = 'public')
);
CREATE TABLE IF NOT EXISTS order_screenings (
  id             TEXT PRIMARY KEY,
  order_id       TEXT NOT NULL REFERENCES orders(id),
  order_revision INTEGER NOT NULL,
  rules_version  TEXT NOT NULL,
  outcome        TEXT NOT NULL CHECK (outcome IN ${sqlIn(SCREENING_OUTCOMES)}),
  rule_ids       TEXT NOT NULL,
  screened_at    TEXT NOT NULL,
  UNIQUE (order_id, order_revision)
);
CREATE TABLE IF NOT EXISTS moderation_cases (
  id             TEXT PRIMARY KEY,
  order_id       TEXT NOT NULL REFERENCES orders(id),
  order_revision INTEGER NOT NULL,
  screening_id   TEXT NOT NULL REFERENCES order_screenings(id),
  severity       TEXT NOT NULL CHECK (severity IN ${sqlIn(CASE_SEVERITIES)}),
  status         TEXT NOT NULL CHECK (status IN ${sqlIn(CASE_STATUSES)}),
  decision       TEXT CHECK (decision IS NULL OR decision IN ${sqlIn(MOD_DECISIONS)}),
  reason_code    TEXT CHECK (reason_code IS NULL OR reason_code IN ${sqlIn([...APPROVE_REASONS, ...REJECT_REASONS])}),
  decided_by     TEXT REFERENCES personas(id),
  decided_at     TEXT,
  CHECK (NOT (severity = 'prohibited' AND decision = 'approve')),
  CHECK ((status = 'decided') = (decision IS NOT NULL AND reason_code IS NOT NULL
                                 AND decided_by IS NOT NULL AND decided_at IS NOT NULL)),
  CHECK (decision IS NULL OR (decision = 'approve') = (reason_code IN ${sqlIn(APPROVE_REASONS)}))
);
CREATE UNIQUE INDEX IF NOT EXISTS one_open_case_per_order
  ON moderation_cases (order_id) WHERE status = 'open';
CREATE TRIGGER IF NOT EXISTS case_severity_matches_screening BEFORE INSERT ON moderation_cases
  WHEN NEW.severity IS NOT (SELECT CASE outcome WHEN 'hold_prohibited' THEN 'prohibited'
                                                WHEN 'hold_review' THEN 'review' END
                            FROM order_screenings WHERE id = NEW.screening_id AND order_id = NEW.order_id
                              AND order_revision = NEW.order_revision)
  BEGIN SELECT RAISE(ABORT, 'moderation case severity must match its screening'); END;
CREATE TRIGGER IF NOT EXISTS case_identity_immutable BEFORE UPDATE OF severity, order_id, order_revision, screening_id
  ON moderation_cases
  BEGIN SELECT RAISE(ABORT, 'moderation case severity and identity are immutable'); END;
CREATE TRIGGER IF NOT EXISTS screenings_no_update BEFORE UPDATE ON order_screenings
  BEGIN SELECT RAISE(ABORT, 'order_screenings is immutable'); END;
`;

/** Names of every M03 index and trigger (structure check on open). */
export const V3_OBJECTS = [
  'one_open_case_per_order',
  'case_severity_matches_screening',
  'case_identity_immutable',
  'screenings_no_update',
] as const;

const HEX16 = '[0-9a-f]'.repeat(16);

/** A JSON array value set check for a trigger: every element must be in `values`. */
const jsonArrayBad = (col: string, values: readonly string[]) =>
  `(NOT json_valid(NEW.${col}) OR json_type(NEW.${col}) <> 'array' OR json_array_length(NEW.${col}) = 0
     OR EXISTS (SELECT 1 FROM json_each(NEW.${col}) WHERE type <> 'text' OR value NOT IN ${sqlIn(values)})
     OR (SELECT count(DISTINCT value) FROM json_each(NEW.${col})) <> json_array_length(NEW.${col}))`;

/**
 * M04 tables (M04_PLAN.md §7). Defence in depth on top of the domain rules:
 * - order_refs: one opaque `l-` + 16 hex ref per order, unique and immutable.
 * - companion_profiles: catalog CHECKs; JSON array values, account-only owner and a public
 *   alias that neither contains nor is contained in the persona's display name are enforced by an insert trigger;
 *   profiles are READ-ONLY in M04 (OD-M4-8): any UPDATE is refused. Reset deletes and
 *   re-inserts. Eligibility is never stored.
 */
export const V4_SCHEMA = `
CREATE TABLE IF NOT EXISTS order_refs (
  order_id TEXT PRIMARY KEY REFERENCES orders(id),
  ref      TEXT NOT NULL UNIQUE CHECK (ref GLOB 'l-${HEX16}')
);
CREATE TABLE IF NOT EXISTS companion_profiles (
  id             TEXT PRIMARY KEY CHECK (id GLOB 'cp-${HEX16}'),
  persona_id     TEXT NOT NULL UNIQUE REFERENCES personas(id),
  public_alias   TEXT NOT NULL CHECK (length(trim(public_alias)) >= 1 AND length(public_alias) <= ${MAX_ALIAS_CHARS}),
  headline       TEXT NOT NULL CHECK (length(headline) <= ${MAX_HEADLINE_CHARS}),
  activities     TEXT NOT NULL,
  rate_fen       INTEGER NOT NULL CHECK (rate_fen BETWEEN ${RATE_MIN_FEN} AND ${RATE_MAX_FEN} AND rate_fen % 100 = 0),
  rate_unit      TEXT NOT NULL CHECK (rate_unit IN ${sqlIn(RATE_UNITS)}),
  availability   TEXT NOT NULL,
  service_areas  TEXT NOT NULL,
  listing_status TEXT NOT NULL CHECK (listing_status IN ${sqlIn(LISTING_STATUSES)}),
  updated_at     TEXT NOT NULL
);
CREATE TRIGGER IF NOT EXISTS order_refs_immutable BEFORE UPDATE ON order_refs
  BEGIN SELECT RAISE(ABORT, 'order_refs is immutable'); END;
CREATE TRIGGER IF NOT EXISTS companion_profile_valid BEFORE INSERT ON companion_profiles
  WHEN ${jsonArrayBad('activities', PROFILE_ACTIVITIES)}
    OR ${jsonArrayBad('availability', AVAILABILITY_SLOTS)}
    OR ${jsonArrayBad('service_areas', AREA_CODES)}
    OR (SELECT kind FROM personas WHERE id = NEW.persona_id) IS NOT 'account'
    OR EXISTS (SELECT 1 FROM personas WHERE id = NEW.persona_id
               AND (instr(NEW.public_alias, display_name) > 0 OR instr(display_name, NEW.public_alias) > 0))
  BEGIN SELECT RAISE(ABORT, 'invalid companion profile'); END;
CREATE TRIGGER IF NOT EXISTS companion_profiles_read_only BEFORE UPDATE ON companion_profiles
  BEGIN SELECT RAISE(ABORT, 'companion_profiles is read-only in M04'); END;
`;

/** Names of every M04 index and trigger (structure check on open). */
export const V4_OBJECTS = ['order_refs_immutable', 'companion_profile_valid', 'companion_profiles_read_only'] as const;

const LOCAL_DT_GLOB = "'[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T[0-9][0-9]:[0-9][0-9]'";
const LIVE = "('open', 'agreed')";
/** True (as SQL) when the transaction-scoped fixture-reset lock is held (§9.1). */
const RESET_LOCK_HELD = "EXISTS (SELECT 1 FROM maintenance_lock WHERE purpose = 'fixture_reset')";

/**
 * M05 tables (M05_PLAN.md §3.1–§3.3, §9.1, §9.3; OD-M5-ALL). STRICT tables (exact storage
 * types). Defence in depth beneath the domain rules; the invariant ids match the plan:
 *  I1  agreed ⇔ agreed_revision IS current_revision (NULL-safe; non-agreed rows hold NULL)
 *  I2  agreement only with both party acceptances of the current revision
 *  I3  a reservation only on a live order-origin proposal
 *  I4  an agreed order-origin proposal holds the reservation
 *  I5  at most one reservation per order (partial unique index; covers reopening)
 *  I6  no new proposal on a reserved order; new rows start open, rev 1, unreserved
 *  I7  no duplicate live proposal per (order, companion) or (profile, recipient)
 *  I8  terminal rows frozen; identity immutable; revision advances by exactly +1 (only while open)
 *  I9a deletes only while the fixture-reset lock is held; I9b revisions/acceptances never updated
 *      (REPLACE conflict resolution is refused too: every insert guard also rejects an existing key,
 *      because REPLACE's implicit delete fires no trigger while recursive_triggers is off)
 *  I9c the lock can only be taken in an isolated-demo database
 *  I10 a revision only for the current revision of an open proposal, by that party's account
 *  I11 an acceptance only of the current revision of an open proposal, by that party's account
 *  I12 the current revision exists at COMMIT (deferred composite foreign key)
 */
export const V5_SCHEMA = `
CREATE TABLE IF NOT EXISTS maintenance_lock (
  id      INTEGER PRIMARY KEY CHECK (id = 1),
  purpose TEXT NOT NULL CHECK (purpose = 'fixture_reset')
) STRICT;
CREATE TABLE IF NOT EXISTS proposals (
  id                   TEXT PRIMARY KEY CHECK (id GLOB 'ng-${HEX16}'),
  origin               TEXT NOT NULL CHECK (origin IN ${sqlIn(ORIGINS)}),
  order_id             TEXT REFERENCES orders(id),
  order_revision       INTEGER CHECK (order_revision IS NULL OR order_revision >= 1),
  profile_id           TEXT REFERENCES companion_profiles(id),
  requester_account_id TEXT NOT NULL REFERENCES personas(id),
  recipient_id         TEXT NOT NULL REFERENCES recipient_profiles(id),
  companion_account_id TEXT NOT NULL REFERENCES personas(id),
  category             TEXT NOT NULL CHECK (category IN ${sqlIn(ORDER_CATEGORIES)}),
  place_type           TEXT NOT NULL CHECK (place_type IN ${sqlIn(PLACE_TYPES)}),
  city_code            TEXT NOT NULL CHECK (city_code IN ${sqlIn(CITY_CODES)}),
  area_code            TEXT NOT NULL CHECK (area_code IN ${sqlIn(AREA_CODES)}),
  status               TEXT NOT NULL CHECK (status IN ${sqlIn(PROPOSAL_STATUSES)}),
  close_reason         TEXT CHECK (close_reason IS NULL OR close_reason IN ${sqlIn(CLOSE_REASONS)}),
  current_revision     INTEGER NOT NULL CHECK (current_revision >= 1),
  agreed_revision      INTEGER,
  reserved             INTEGER NOT NULL CHECK (reserved IN (0, 1)),
  created_at           TEXT NOT NULL,
  updated_at           TEXT NOT NULL,
  CHECK ((status = 'agreed' AND agreed_revision IS NOT NULL AND agreed_revision IS current_revision)
      OR (status <> 'agreed' AND agreed_revision IS NULL)),
  CHECK (reserved = 0 OR (origin = 'order' AND status IN ${LIVE})),
  CHECK (NOT (origin = 'order' AND status = 'agreed') OR reserved = 1),
  CHECK ((status = 'lapsed' AND close_reason IS NOT NULL) OR (status <> 'lapsed' AND close_reason IS NULL)),
  CHECK ((origin = 'order' AND order_id IS NOT NULL AND order_revision IS NOT NULL AND profile_id IS NULL)
      OR (origin = 'profile' AND order_id IS NULL AND order_revision IS NULL AND profile_id IS NOT NULL)),
  CHECK (requester_account_id <> companion_account_id),
  FOREIGN KEY (id, current_revision) REFERENCES proposal_revisions(proposal_id, revision_no)
    DEFERRABLE INITIALLY DEFERRED
) STRICT;
CREATE TABLE IF NOT EXISTS proposal_revisions (
  proposal_id         TEXT NOT NULL REFERENCES proposals(id),
  revision_no         INTEGER NOT NULL CHECK (revision_no >= 1),
  proposed_by         TEXT NOT NULL CHECK (proposed_by IN ${sqlIn(PARTIES)}),
  proposed_by_account TEXT NOT NULL REFERENCES personas(id),
  start_local         TEXT NOT NULL CHECK (start_local GLOB ${LOCAL_DT_GLOB}),
  duration_min        INTEGER NOT NULL CHECK (duration_min IN ${sqlIn(DURATIONS)}),
  price_fen           INTEGER NOT NULL CHECK (price_fen BETWEEN ${PRICE_MIN_FEN} AND ${PRICE_MAX_FEN} AND price_fen % 100 = 0),
  created_at          TEXT NOT NULL,
  PRIMARY KEY (proposal_id, revision_no)
) STRICT;
CREATE TABLE IF NOT EXISTS proposal_acceptances (
  proposal_id TEXT NOT NULL,
  revision_no INTEGER NOT NULL,
  party       TEXT NOT NULL CHECK (party IN ${sqlIn(PARTIES)}),
  account_id  TEXT NOT NULL REFERENCES personas(id),
  accepted_at TEXT NOT NULL,
  PRIMARY KEY (proposal_id, revision_no, party),
  FOREIGN KEY (proposal_id, revision_no) REFERENCES proposal_revisions(proposal_id, revision_no)
) STRICT;

CREATE UNIQUE INDEX IF NOT EXISTS one_reservation_per_order ON proposals (order_id) WHERE reserved = 1;
CREATE UNIQUE INDEX IF NOT EXISTS one_live_application ON proposals (order_id, companion_account_id)
  WHERE origin = 'order' AND status IN ${LIVE};
CREATE UNIQUE INDEX IF NOT EXISTS one_live_direct_request ON proposals (profile_id, recipient_id)
  WHERE origin = 'profile' AND status IN ${LIVE};

CREATE TRIGGER IF NOT EXISTS proposal_insert_guard BEFORE INSERT ON proposals
  WHEN NEW.status IS NOT 'open' OR NEW.current_revision IS NOT 1 OR NEW.reserved IS NOT 0
    OR NEW.agreed_revision IS NOT NULL OR NEW.close_reason IS NOT NULL
    OR (NEW.origin = 'order' AND EXISTS (SELECT 1 FROM proposals WHERE order_id = NEW.order_id AND reserved = 1))
    OR EXISTS (SELECT 1 FROM proposals WHERE id = NEW.id)
  BEGIN SELECT RAISE(ABORT, 'invalid new proposal'); END;
CREATE TRIGGER IF NOT EXISTS proposal_terminal_frozen BEFORE UPDATE ON proposals
  WHEN OLD.status IN ${sqlIn(TERMINAL_STATUSES)}
  BEGIN SELECT RAISE(ABORT, 'terminal proposals are immutable'); END;
CREATE TRIGGER IF NOT EXISTS proposal_identity_immutable BEFORE UPDATE OF
    id, origin, order_id, order_revision, profile_id, requester_account_id, recipient_id,
    companion_account_id, category, place_type, city_code, area_code, created_at ON proposals
  BEGIN SELECT RAISE(ABORT, 'proposal identity is immutable'); END;
CREATE TRIGGER IF NOT EXISTS proposal_revision_step BEFORE UPDATE ON proposals
  WHEN NEW.current_revision IS NOT OLD.current_revision
   AND (NEW.current_revision IS NOT OLD.current_revision + 1 OR NEW.status IS NOT 'open'
        OR NOT EXISTS (SELECT 1 FROM proposal_revisions WHERE proposal_id = OLD.id AND revision_no = OLD.current_revision))
  BEGIN SELECT RAISE(ABORT, 'a proposal revision advances by exactly one and reopens'); END;
CREATE TRIGGER IF NOT EXISTS proposal_reopen_needs_revision BEFORE UPDATE ON proposals
  WHEN OLD.status = 'agreed' AND NEW.status = 'open' AND NEW.current_revision IS NOT OLD.current_revision + 1
  BEGIN SELECT RAISE(ABORT, 'an agreement is only reopened by a new revision'); END;
CREATE TRIGGER IF NOT EXISTS proposal_agreement_needs_both BEFORE UPDATE ON proposals
  WHEN NEW.status = 'agreed' AND (
    SELECT count(*) FROM proposal_acceptances
    WHERE proposal_id = NEW.id AND revision_no = NEW.current_revision AND party IN ${sqlIn(PARTIES)}) <> 2
  BEGIN SELECT RAISE(ABORT, 'an agreement needs both acceptances of the current revision'); END;
CREATE TRIGGER IF NOT EXISTS proposal_reserve_on_agreement BEFORE UPDATE OF reserved ON proposals
  WHEN OLD.reserved = 0 AND NEW.reserved = 1 AND NEW.status IS NOT 'agreed'
  BEGIN SELECT RAISE(ABORT, 'a reservation is only taken by an agreement'); END;
CREATE TRIGGER IF NOT EXISTS proposal_delete_guard BEFORE DELETE ON proposals
  WHEN NOT ${RESET_LOCK_HELD}
  BEGIN SELECT RAISE(ABORT, 'proposals are deleted only by the fixture reset'); END;

CREATE TRIGGER IF NOT EXISTS revision_insert_guard BEFORE INSERT ON proposal_revisions
  WHEN NOT EXISTS (
    SELECT 1 FROM proposals p WHERE p.id = NEW.proposal_id AND p.status = 'open'
      AND p.current_revision = NEW.revision_no
      AND NEW.proposed_by_account = CASE NEW.proposed_by WHEN 'requester' THEN p.requester_account_id
                                                         ELSE p.companion_account_id END)
    OR EXISTS (SELECT 1 FROM proposal_revisions WHERE proposal_id = NEW.proposal_id AND revision_no = NEW.revision_no)
  BEGIN SELECT RAISE(ABORT, 'a revision must be the current revision of an open proposal, by that party'); END;
CREATE TRIGGER IF NOT EXISTS revisions_no_update BEFORE UPDATE ON proposal_revisions
  BEGIN SELECT RAISE(ABORT, 'proposal_revisions is immutable'); END;
CREATE TRIGGER IF NOT EXISTS revisions_delete_guard BEFORE DELETE ON proposal_revisions
  WHEN NOT ${RESET_LOCK_HELD}
  BEGIN SELECT RAISE(ABORT, 'proposal_revisions is deleted only by the fixture reset'); END;

CREATE TRIGGER IF NOT EXISTS acceptance_insert_guard BEFORE INSERT ON proposal_acceptances
  WHEN NOT EXISTS (
    SELECT 1 FROM proposals p WHERE p.id = NEW.proposal_id AND p.status = 'open'
      AND p.current_revision = NEW.revision_no
      AND NEW.account_id = CASE NEW.party WHEN 'requester' THEN p.requester_account_id
                                          ELSE p.companion_account_id END)
    OR EXISTS (SELECT 1 FROM proposal_acceptances
               WHERE proposal_id = NEW.proposal_id AND revision_no = NEW.revision_no AND party = NEW.party)
  BEGIN SELECT RAISE(ABORT, 'an acceptance must be of the current revision of an open proposal, by that party'); END;
CREATE TRIGGER IF NOT EXISTS acceptances_no_update BEFORE UPDATE ON proposal_acceptances
  BEGIN SELECT RAISE(ABORT, 'proposal_acceptances is immutable'); END;
CREATE TRIGGER IF NOT EXISTS acceptances_delete_guard BEFORE DELETE ON proposal_acceptances
  WHEN NOT ${RESET_LOCK_HELD}
  BEGIN SELECT RAISE(ABORT, 'proposal_acceptances is deleted only by the fixture reset'); END;

CREATE TRIGGER IF NOT EXISTS maintenance_lock_demo_only BEFORE INSERT ON maintenance_lock
  WHEN (SELECT value FROM meta WHERE key = 'environment') IS NOT 'isolated-demo'
  BEGIN SELECT RAISE(ABORT, 'the maintenance lock exists only in an isolated-demo database'); END;
CREATE TRIGGER IF NOT EXISTS maintenance_lock_no_update BEFORE UPDATE ON maintenance_lock
  BEGIN SELECT RAISE(ABORT, 'maintenance_lock is not updatable'); END;
`;

/** Names of every M05 index and trigger plus the lock table (structure check on open). */
export const V5_OBJECTS = [
  'maintenance_lock',
  'one_reservation_per_order',
  'one_live_application',
  'one_live_direct_request',
  'proposal_insert_guard',
  'proposal_terminal_frozen',
  'proposal_identity_immutable',
  'proposal_revision_step',
  'proposal_reopen_needs_revision',
  'proposal_agreement_needs_both',
  'proposal_reserve_on_agreement',
  'proposal_delete_guard',
  'revision_insert_guard',
  'revisions_no_update',
  'revisions_delete_guard',
  'acceptance_insert_guard',
  'acceptances_no_update',
  'acceptances_delete_guard',
  'maintenance_lock_demo_only',
  'maintenance_lock_no_update',
] as const;

const DECLINES = sqlIn(RECIPIENT_DECLINE_REASONS);
/** SQL: the latest consent decision of booking alias `b` (its row with seq = consent_seq). */
const latestDecision = (b: string) => `(SELECT decision FROM visit_consents WHERE booking_id = ${b}.id AND seq = ${b}.consent_seq)`;
/** SQL: the booking's proposal is still agreed at exactly its revision (B3, B11). */
const AGREED_AT_REVISION = `EXISTS (SELECT 1 FROM proposals p WHERE p.id = NEW.proposal_id AND p.status = 'agreed'
       AND p.agreed_revision = NEW.revision_no AND p.current_revision = NEW.revision_no)`;
const VENUE_UNCHANGED = 'NEW.venue_accepted_at IS OLD.venue_accepted_at AND NEW.venue_accepted_by IS OLD.venue_accepted_by';
const SEQ_SAME = 'NEW.consent_seq = OLD.consent_seq';
const SEQ_NEXT = 'NEW.consent_seq = OLD.consent_seq + 1';
const NEW_LATEST = '(SELECT decision FROM visit_consents WHERE booking_id = NEW.id AND seq = NEW.consent_seq)';

/**
 * M06 tables (M06_PLAN.md §3, §4.2, §6, §8.1; OD-M6-ALL; C4). STRICT tables. Defence in depth
 * beneath the domain rules; invariant ids match the plan:
 *  B1  booking identity immutable                     (bk_identity_immutable)
 *  B2–B5 parties, agreed revision/terms, venue, initial state (bk_insert_guard)
 *  B6, B10–B12, B14 the ONLY permitted updates are U1–U5 (bk_update_guard)
 *  B7, B8 consent channel/actor and sequence           (vc_insert_guard)
 *  B9  charge/release payer, amount, uniqueness         (ml_insert_guard + partial unique indexes)
 *  B13 one live booking per proposal                    (bk_one_live_per_proposal)
 *  B15 a booked proposal is frozen except expiry lapse  (bk_freeze_proposal)
 *  B16 a booked order is frozen                         (bk_freeze_order)
 *  B18 deletes only under the reset lock                (*_delete_guard)
 *  B20 layer (a): no further booking after declines     (bk_reschedule_guard). Layer (b), the
 *      termination of the proposal on the second decline, is store-level (no trigger forces it).
 * Every insert guard also rejects an existing key (REPLACE conflict resolution, as in M05 I9b).
 */
export const V6_SCHEMA = `
CREATE TABLE IF NOT EXISTS meeting_places (
  id              TEXT PRIMARY KEY CHECK (id GLOB 'mp-${HEX16}'),
  kind            TEXT NOT NULL CHECK (kind IN ${sqlIn(PLACE_KINDS)}),
  recipient_id    TEXT REFERENCES recipient_profiles(id),
  area_code       TEXT CHECK (area_code IS NULL OR area_code IN ${sqlIn(AREA_CODES)}),
  label_public_zh TEXT NOT NULL UNIQUE CHECK (instr(label_public_zh, '虚构') > 0 AND length(label_public_zh) <= 60),
  label_public_en TEXT NOT NULL UNIQUE CHECK (instr(label_public_en, 'Fictional') > 0 AND length(label_public_en) <= 120),
  label_party_zh  TEXT NOT NULL UNIQUE CHECK (instr(label_party_zh, '虚构') > 0 AND length(label_party_zh) <= 60),
  label_party_en  TEXT NOT NULL UNIQUE CHECK (instr(label_party_en, 'Fictional') > 0 AND length(label_party_en) <= 120),
  detail_zh       TEXT NOT NULL CHECK (instr(detail_zh, '虚构') > 0 AND length(detail_zh) <= 200),
  detail_en       TEXT NOT NULL CHECK (instr(detail_en, 'Fictional') > 0 AND length(detail_en) <= 400),
  CHECK ((kind = 'home' AND recipient_id IS NOT NULL AND area_code IS NULL)
      OR (kind = 'public' AND recipient_id IS NULL AND area_code IS NOT NULL)),
  CHECK (kind = 'home' OR (label_party_zh = label_public_zh AND label_party_en = label_public_en))
) STRICT;
CREATE TABLE IF NOT EXISTS bookings (
  id                   TEXT PRIMARY KEY CHECK (id GLOB 'bk-${HEX16}'),
  proposal_id          TEXT NOT NULL REFERENCES proposals(id),
  revision_no          INTEGER NOT NULL CHECK (revision_no >= 1),
  recipient_id         TEXT NOT NULL REFERENCES recipient_profiles(id),
  requester_account_id TEXT NOT NULL REFERENCES personas(id),
  companion_account_id TEXT NOT NULL REFERENCES personas(id),
  meeting_place_id     TEXT NOT NULL REFERENCES meeting_places(id),
  start_local          TEXT NOT NULL CHECK (start_local GLOB ${LOCAL_DT_GLOB}),
  start_min            INTEGER NOT NULL,
  end_min              INTEGER NOT NULL,
  duration_min         INTEGER NOT NULL CHECK (duration_min IN ${sqlIn(DURATIONS)}),
  amount_fen           INTEGER NOT NULL CHECK (amount_fen BETWEEN ${PRICE_MIN_FEN} AND ${PRICE_MAX_FEN} AND amount_fen % 100 = 0),
  status               TEXT NOT NULL CHECK (status IN ${sqlIn(BOOKING_STATUSES)}),
  end_reason           TEXT CHECK (end_reason IS NULL OR end_reason IN ${sqlIn(END_REASONS)}),
  version              INTEGER NOT NULL CHECK (version >= 1),
  consent_seq          INTEGER NOT NULL CHECK (consent_seq >= 0),
  venue_accepted_at    TEXT,
  venue_accepted_by    TEXT REFERENCES personas(id),
  created_at           TEXT NOT NULL,
  updated_at           TEXT NOT NULL,
  confirmed_at         TEXT,
  ended_at             TEXT,
  CHECK (start_min = (CAST(strftime('%s', start_local) AS INTEGER) - 28800) / 60),
  CHECK (end_min = start_min + duration_min),
  CHECK ((venue_accepted_at IS NULL) = (venue_accepted_by IS NULL)),
  CHECK ((status IN ('void', 'cancelled')) = (end_reason IS NOT NULL AND ended_at IS NOT NULL)),
  CHECK (status <> 'void' OR end_reason IN ${sqlIn(VOID_REASONS)}),
  CHECK (status <> 'cancelled' OR end_reason IN ${sqlIn(CANCEL_REASONS)}),
  CHECK ((status IN ('confirmed', 'cancelled')) = (confirmed_at IS NOT NULL)),
  CHECK (requester_account_id <> companion_account_id),
  FOREIGN KEY (proposal_id, revision_no) REFERENCES proposal_revisions(proposal_id, revision_no)
) STRICT;
CREATE TABLE IF NOT EXISTS visit_consents (
  id               TEXT PRIMARY KEY CHECK (id GLOB 'vc-${HEX16}'),
  booking_id       TEXT NOT NULL REFERENCES bookings(id),
  seq              INTEGER NOT NULL CHECK (seq >= 1),
  revision_no      INTEGER NOT NULL,
  meeting_place_id TEXT NOT NULL REFERENCES meeting_places(id),
  stage            TEXT NOT NULL CHECK (stage IN ${sqlIn(CONSENT_STAGES)}),
  decision         TEXT NOT NULL CHECK (decision IN ${sqlIn(CONSENT_DECISIONS)}),
  method           TEXT NOT NULL CHECK (method IN ${sqlIn(CONSENT_METHODS)}),
  actor            TEXT NOT NULL,
  at               TEXT NOT NULL,
  UNIQUE (booking_id, seq)
) STRICT;
CREATE TABLE IF NOT EXISTS mock_ledger_entries (
  id               TEXT PRIMARY KEY CHECK (id GLOB 'ml-${HEX16}'),
  booking_id       TEXT NOT NULL REFERENCES bookings(id),
  kind             TEXT NOT NULL CHECK (kind IN ${sqlIn(LEDGER_KINDS)}),
  amount_fen       INTEGER NOT NULL CHECK (amount_fen > 0),
  payer_account_id TEXT NOT NULL REFERENCES personas(id),
  idempotency_key  TEXT,
  at               TEXT NOT NULL,
  CHECK ((kind = 'charge') = (idempotency_key IS NOT NULL))
) STRICT;

CREATE UNIQUE INDEX IF NOT EXISTS bk_one_live_per_proposal ON bookings (proposal_id) WHERE status IN ('pending', 'confirmed');
CREATE UNIQUE INDEX IF NOT EXISTS ml_one_charge ON mock_ledger_entries (booking_id) WHERE kind = 'charge';
CREATE UNIQUE INDEX IF NOT EXISTS ml_one_release ON mock_ledger_entries (booking_id) WHERE kind = 'release';
CREATE UNIQUE INDEX IF NOT EXISTS ml_charge_key ON mock_ledger_entries (idempotency_key) WHERE kind = 'charge';

CREATE TRIGGER IF NOT EXISTS mp_insert_guard BEFORE INSERT ON meeting_places
  WHEN EXISTS (SELECT 1 FROM meeting_places WHERE id = NEW.id OR label_public_zh = NEW.label_public_zh
               OR label_public_en = NEW.label_public_en OR label_party_zh = NEW.label_party_zh OR label_party_en = NEW.label_party_en)
  BEGIN SELECT RAISE(ABORT, 'meeting place already exists'); END;
CREATE TRIGGER IF NOT EXISTS mp_public_label_anonymous BEFORE INSERT ON meeting_places
  WHEN EXISTS (SELECT 1 FROM personas WHERE instr(NEW.label_public_zh, display_name) > 0 OR instr(NEW.label_public_en, display_name) > 0)
  BEGIN SELECT RAISE(ABORT, 'a public venue label must not identify a person'); END;
CREATE TRIGGER IF NOT EXISTS mp_read_only BEFORE UPDATE ON meeting_places
  BEGIN SELECT RAISE(ABORT, 'meeting_places is read-only'); END;
CREATE TRIGGER IF NOT EXISTS mp_delete_guard BEFORE DELETE ON meeting_places
  WHEN NOT ${RESET_LOCK_HELD}
  BEGIN SELECT RAISE(ABORT, 'meeting_places is deleted only by the fixture reset'); END;

CREATE TRIGGER IF NOT EXISTS bk_insert_guard BEFORE INSERT ON bookings
  WHEN NEW.status IS NOT 'pending' OR NEW.version IS NOT 1 OR NEW.consent_seq IS NOT 0
    OR NEW.venue_accepted_at IS NOT NULL OR NEW.venue_accepted_by IS NOT NULL OR NEW.end_reason IS NOT NULL
    OR NEW.confirmed_at IS NOT NULL OR NEW.ended_at IS NOT NULL
    OR EXISTS (SELECT 1 FROM bookings WHERE id = NEW.id)
    OR NOT EXISTS (
      SELECT 1 FROM proposals p JOIN proposal_revisions r ON r.proposal_id = p.id AND r.revision_no = NEW.revision_no
      WHERE p.id = NEW.proposal_id AND p.status = 'agreed' AND p.agreed_revision = NEW.revision_no
        AND p.current_revision = NEW.revision_no AND p.recipient_id = NEW.recipient_id
        AND p.requester_account_id = NEW.requester_account_id AND p.companion_account_id = NEW.companion_account_id
        AND r.start_local = NEW.start_local AND r.duration_min = NEW.duration_min AND r.price_fen = NEW.amount_fen)
    OR NOT EXISTS (
      SELECT 1 FROM meeting_places m JOIN proposals p ON p.id = NEW.proposal_id
      WHERE m.id = NEW.meeting_place_id AND m.kind = p.place_type
        AND ((m.kind = 'home' AND m.recipient_id = NEW.recipient_id) OR (m.kind = 'public' AND m.area_code = p.area_code)))
  BEGIN SELECT RAISE(ABORT, 'invalid new booking'); END;
CREATE TRIGGER IF NOT EXISTS bk_reschedule_guard BEFORE INSERT ON bookings
  WHEN (SELECT count(*) FROM bookings WHERE proposal_id = NEW.proposal_id AND end_reason IN ${DECLINES}) >= 2
    OR EXISTS (SELECT 1 FROM bookings WHERE proposal_id = NEW.proposal_id AND end_reason IN ${DECLINES}
               AND (revision_no = NEW.revision_no OR (start_local = NEW.start_local AND duration_min = NEW.duration_min)))
    OR EXISTS (SELECT 1 FROM bookings d JOIN bookings b ON b.proposal_id = d.proposal_id
               WHERE d.proposal_id = NEW.proposal_id AND d.end_reason IN ${DECLINES}
                 AND b.revision_no > d.revision_no AND b.revision_no <> NEW.revision_no)
  BEGIN SELECT RAISE(ABORT, 'the recipient declined: no further booking on these terms'); END;
CREATE TRIGGER IF NOT EXISTS bk_identity_immutable BEFORE UPDATE OF
    id, proposal_id, revision_no, recipient_id, requester_account_id, companion_account_id, meeting_place_id,
    start_local, start_min, end_min, duration_min, amount_fen, created_at ON bookings
  BEGIN SELECT RAISE(ABORT, 'booking identity is immutable'); END;
CREATE TRIGGER IF NOT EXISTS bk_update_guard BEFORE UPDATE ON bookings
  WHEN NOT (
    NEW.version = OLD.version + 1 AND NEW.updated_at >= OLD.updated_at AND OLD.status IN ('pending', 'confirmed')
    AND (${SEQ_SAME} OR (${SEQ_NEXT} AND ${NEW_LATEST} IS NOT NULL))
    AND (
      -- U1 venue accept
      (OLD.status = 'pending' AND NEW.status = 'pending' AND OLD.venue_accepted_at IS NULL
        AND NEW.venue_accepted_at IS NOT NULL AND NEW.venue_accepted_by IS OLD.companion_account_id
        AND ${SEQ_SAME} AND NEW.end_reason IS NULL AND NEW.ended_at IS NULL AND NEW.confirmed_at IS NULL
        AND ${AGREED_AT_REVISION})
      -- U2 consent grant
      OR (OLD.status = 'pending' AND NEW.status = 'pending' AND OLD.venue_accepted_at IS NOT NULL AND ${VENUE_UNCHANGED}
        AND ${SEQ_NEXT} AND ${NEW_LATEST} = 'grant'
        AND NEW.end_reason IS NULL AND NEW.ended_at IS NULL AND NEW.confirmed_at IS NULL
        AND ${AGREED_AT_REVISION})
      -- U3 void
      OR (OLD.status = 'pending' AND NEW.status = 'void' AND ${VENUE_UNCHANGED} AND NEW.confirmed_at IS NULL
        AND NOT EXISTS (SELECT 1 FROM mock_ledger_entries WHERE booking_id = NEW.id)
        AND ((NEW.end_reason = 'consent_refused' AND ${SEQ_NEXT} AND ${NEW_LATEST} = 'refuse')
          OR (NEW.end_reason = 'consent_withdrawn' AND ${SEQ_NEXT} AND ${NEW_LATEST} = 'withdraw')
          OR (NEW.end_reason NOT IN ${DECLINES} AND ${SEQ_SAME})))
      -- U4 confirm
      OR (OLD.status = 'pending' AND NEW.status = 'confirmed' AND OLD.venue_accepted_at IS NOT NULL AND ${VENUE_UNCHANGED}
        AND NEW.confirmed_at IS NOT NULL AND NEW.end_reason IS NULL AND NEW.ended_at IS NULL
        AND ${SEQ_SAME} AND ${NEW_LATEST} = 'grant' AND ${AGREED_AT_REVISION}
        AND (SELECT count(*) FROM mock_ledger_entries WHERE booking_id = NEW.id AND kind = 'charge') = 1
        AND NOT EXISTS (SELECT 1 FROM mock_ledger_entries WHERE booking_id = NEW.id AND kind = 'release')
        AND NOT EXISTS (SELECT 1 FROM bookings o WHERE o.id <> NEW.id AND o.status = 'confirmed'
          AND (o.companion_account_id = NEW.companion_account_id OR o.recipient_id = NEW.recipient_id)
          AND o.start_min < NEW.end_min AND NEW.start_min < o.end_min))
      -- U5 cancel
      OR (OLD.status = 'confirmed' AND NEW.status = 'cancelled' AND ${VENUE_UNCHANGED} AND NEW.confirmed_at IS OLD.confirmed_at
        AND EXISTS (SELECT 1 FROM mock_ledger_entries WHERE booking_id = NEW.id AND kind = 'release')
        AND ((NEW.end_reason = 'consent_withdrawn' AND ${SEQ_NEXT} AND ${NEW_LATEST} = 'withdraw')
          OR (NEW.end_reason <> 'consent_withdrawn' AND ${SEQ_SAME})))
    ))
  BEGIN SELECT RAISE(ABORT, 'booking update is not a permitted write pattern'); END;
CREATE TRIGGER IF NOT EXISTS bk_delete_guard BEFORE DELETE ON bookings
  WHEN NOT ${RESET_LOCK_HELD}
  BEGIN SELECT RAISE(ABORT, 'bookings are deleted only by the fixture reset'); END;

CREATE TRIGGER IF NOT EXISTS vc_insert_guard BEFORE INSERT ON visit_consents
  WHEN EXISTS (SELECT 1 FROM visit_consents WHERE id = NEW.id)
    OR NOT EXISTS (
      SELECT 1 FROM bookings b JOIN recipient_profiles r ON r.id = b.recipient_id
      WHERE b.id = NEW.booking_id AND NEW.seq = b.consent_seq + 1 AND NEW.revision_no = b.revision_no
        AND NEW.meeting_place_id = b.meeting_place_id AND b.venue_accepted_at IS NOT NULL
        AND NEW.actor <> b.companion_account_id
        AND ((NEW.method = 'self_account' AND r.self_account_id IS NOT NULL AND NEW.actor = r.self_account_id)
          OR (NEW.method = 'operator_simulation' AND r.self_account_id IS NULL AND NEW.actor = '${OPERATOR_ACTOR}'))
        AND ((NEW.decision IN ('grant', 'refuse') AND b.status = 'pending' AND ${latestDecision('b')} IS NOT 'grant')
          OR (NEW.decision = 'withdraw' AND b.status IN ('pending', 'confirmed') AND ${latestDecision('b')} IS 'grant')))
  BEGIN SELECT RAISE(ABORT, 'consent must come from the recipient channel, in sequence, for the current booking'); END;
CREATE TRIGGER IF NOT EXISTS vc_no_update BEFORE UPDATE ON visit_consents
  BEGIN SELECT RAISE(ABORT, 'visit_consents is append-only'); END;
CREATE TRIGGER IF NOT EXISTS vc_delete_guard BEFORE DELETE ON visit_consents
  WHEN NOT ${RESET_LOCK_HELD}
  BEGIN SELECT RAISE(ABORT, 'visit_consents is deleted only by the fixture reset'); END;

CREATE TRIGGER IF NOT EXISTS ml_insert_guard BEFORE INSERT ON mock_ledger_entries
  WHEN EXISTS (SELECT 1 FROM mock_ledger_entries WHERE id = NEW.id)
    OR (NEW.kind = 'charge' AND EXISTS (SELECT 1 FROM mock_ledger_entries WHERE kind = 'charge' AND idempotency_key = NEW.idempotency_key))
    OR NOT EXISTS (
      SELECT 1 FROM bookings b
      WHERE b.id = NEW.booking_id AND NEW.payer_account_id = b.requester_account_id AND NEW.amount_fen = b.amount_fen
        AND ((NEW.kind = 'charge' AND b.status = 'pending' AND ${latestDecision('b')} IS 'grant'
              AND NOT EXISTS (SELECT 1 FROM mock_ledger_entries WHERE booking_id = b.id))
          OR (NEW.kind = 'release' AND b.status = 'confirmed'
              AND EXISTS (SELECT 1 FROM mock_ledger_entries WHERE booking_id = b.id AND kind = 'charge')
              AND NOT EXISTS (SELECT 1 FROM mock_ledger_entries WHERE booking_id = b.id AND kind = 'release'))))
  BEGIN SELECT RAISE(ABORT, 'invalid mock ledger entry'); END;
CREATE TRIGGER IF NOT EXISTS ml_no_update BEFORE UPDATE ON mock_ledger_entries
  BEGIN SELECT RAISE(ABORT, 'mock_ledger_entries is append-only'); END;
CREATE TRIGGER IF NOT EXISTS ml_delete_guard BEFORE DELETE ON mock_ledger_entries
  WHEN NOT ${RESET_LOCK_HELD}
  BEGIN SELECT RAISE(ABORT, 'mock_ledger_entries is deleted only by the fixture reset'); END;

CREATE TRIGGER IF NOT EXISTS bk_freeze_proposal BEFORE UPDATE ON proposals
  WHEN EXISTS (SELECT 1 FROM bookings WHERE proposal_id = OLD.id AND status = 'confirmed')
   AND NOT (NEW.status = 'lapsed' AND NEW.close_reason = 'expired' AND NEW.current_revision = OLD.current_revision)
  BEGIN SELECT RAISE(ABORT, 'a proposal with a confirmed booking is frozen'); END;
CREATE TRIGGER IF NOT EXISTS bk_freeze_order BEFORE UPDATE ON orders
  WHEN EXISTS (SELECT 1 FROM bookings b JOIN proposals p ON p.id = b.proposal_id WHERE p.order_id = OLD.id AND b.status = 'confirmed')
  BEGIN SELECT RAISE(ABORT, 'an order with a confirmed booking is frozen'); END;
`;

/** Names of every M06 index and trigger (structure check on open). */
export const V6_OBJECTS = [
  'bk_one_live_per_proposal',
  'ml_one_charge',
  'ml_one_release',
  'ml_charge_key',
  'mp_insert_guard',
  'mp_public_label_anonymous',
  'mp_read_only',
  'mp_delete_guard',
  'bk_insert_guard',
  'bk_reschedule_guard',
  'bk_identity_immutable',
  'bk_update_guard',
  'bk_delete_guard',
  'vc_insert_guard',
  'vc_no_update',
  'vc_delete_guard',
  'ml_insert_guard',
  'ml_no_update',
  'ml_delete_guard',
  'bk_freeze_proposal',
  'bk_freeze_order',
] as const;

/** Rows of these tables are deleted children-first; insertion is the reverse. */
const DELETE_ORDER = [
  // RW-B1 (fixture-v11): children first.
  'rw_referral_codes',
  'rw_reads',
  'rw_settings',
  'rw_equipped',
  'rw_entitlements',
  'rw_coupons',
  'rw_journal',
  'rw_policy',
  // M10 (fixture-v10): children first.
  'account_notices',
  'enforcement_lifts',
  'appeals',
  'enforcement_reviews',
  'enforcement_actions',
  'risk_signals',
  'review_reports',
  'review_decisions',
  'booking_reviews',
  'recurring_instances',
  'recurring_plans',
  'rebook_links',
  'favorites',
  // M09 (fixture-v9): children first (posts → revisions is a deferred key, checked at COMMIT).
  'notice_reads',
  'social_notifications',
  'content_reports',
  'content_decisions',
  'media_takedowns',
  'post_likes',
  'member_follows',
  'post_comments',
  'post_media',
  'post_revisions',
  'community_posts',
  'media_authorization_assets',
  'media_authorizations',
  'media_asset_subjects',
  'media_assets',
  // M08 (fixture-v8): children first; messages before threads (the threads → messages key is deferred).
  'message_reports',
  'thread_reads',
  'blocks',
  'messages',
  'threads',
  'member_handles',
  'mock_notifications',
  'visit_late_records',
  'incidents',
  'disputes',
  'booking_closures',
  'mock_payouts',
  'visit_settlements',
  'arrival_consents',
  'visits',
  'booking_authority',
  'demo_clock',
  'mock_ledger_entries',
  'visit_consents',
  'bookings',
  'proposal_acceptances',
  'proposal_revisions',
  'proposals',
  'meeting_places',
  'companion_profiles',
  'order_refs',
  'moderation_cases',
  'order_screenings',
  'orders',
  'role_grants',
  'manager_authorizations',
  'recipient_profiles',
  'mock_verifications',
  'account_status',
  'personas',
] as const;

export type DeletableTable = (typeof DELETE_ORDER)[number];

/** Deletes rows of the given fixture tables in foreign-key-safe order. */
export function deleteFixtureRows(db: DatabaseSync, tables: readonly DeletableTable[]): void {
  for (const t of DELETE_ORDER) if (tables.includes(t)) db.exec(`DELETE FROM ${t}`);
}

/** Inserts the given parts of a fixture, parents first. Missing parts are skipped. */
export function insertFixture(db: DatabaseSync, data: Partial<FixtureData>): void {
  const run = (sql: string, rows: readonly unknown[][]) => {
    // Skip absent parts entirely: a table that does not exist yet (e.g. an M03 table during
    // the v1→v2 step) must not even be prepared.
    if (rows.length === 0) return;
    const stmt = db.prepare(sql);
    for (const r of rows) stmt.run(...(r as (string | number | null)[]));
  };
  run(
    `INSERT INTO personas (id, display_name, age, area_label, role_label, kind, switchable, bio)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    (data.personas ?? []).map((p) => [p.id, p.display_name, p.age, p.area_label, p.role_label, p.kind, p.switchable ? 1 : 0, p.bio]),
  );
  run(
    'INSERT INTO account_status (persona_id, status, reason_code, since) VALUES (?, ?, ?, ?)',
    (data.account_status ?? []).map((r) => [r.persona_id, r.status, r.reason_code, r.since]),
  );
  run(
    `INSERT INTO mock_verifications (persona_id, check_type, result, decided_at, evidence_ref_mock)
     VALUES (?, ?, ?, ?, ?)`,
    (data.mock_verifications ?? []).map((r) => [r.persona_id, r.check_type, r.result, r.decided_at, r.evidence_ref_mock]),
  );
  run(
    'INSERT INTO recipient_profiles (id, persona_id, self_account_id, approx_area) VALUES (?, ?, ?, ?)',
    (data.recipient_profiles ?? []).map((r) => [r.id, r.persona_id, r.self_account_id, r.approx_area]),
  );
  run(
    `INSERT INTO manager_authorizations
       (id, recipient_id, manager_account_id, status, origin, created_at, effective_at, revoked_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    (data.manager_authorizations ?? []).map((r) => [
      r.id,
      r.recipient_id,
      r.manager_account_id,
      r.status,
      r.origin,
      r.created_at,
      r.effective_at,
      r.revoked_at,
    ]),
  );
  run(
    'INSERT INTO role_grants (persona_id, role, origin, granted_at) VALUES (?, ?, ?, ?)',
    (data.role_grants ?? []).map((r) => [r.persona_id, r.role, r.origin, r.granted_at]),
  );
  run(
    `INSERT INTO orders (${ORDER_COLUMNS.join(', ')}) VALUES (${ORDER_COLUMNS.map(() => '?').join(', ')})`,
    (data.orders ?? []).map((r) => ORDER_COLUMNS.map((c) => r[c])),
  );
  run(
    `INSERT INTO order_screenings (id, order_id, order_revision, rules_version, outcome, rule_ids, screened_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    (data.order_screenings ?? []).map((r) => [r.id, r.order_id, r.order_revision, r.rules_version, r.outcome, r.rule_ids, r.screened_at]),
  );
  run(
    `INSERT INTO moderation_cases
       (id, order_id, order_revision, screening_id, severity, status, decision, reason_code, decided_by, decided_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    (data.moderation_cases ?? []).map((r) => [
      r.id,
      r.order_id,
      r.order_revision,
      r.screening_id,
      r.severity,
      r.status,
      r.decision,
      r.reason_code,
      r.decided_by,
      r.decided_at,
    ]),
  );
  run(
    'INSERT INTO order_refs (order_id, ref) VALUES (?, ?)',
    (data.order_refs ?? []).map((r) => [r.order_id, r.ref]),
  );
  run(
    `INSERT INTO companion_profiles
       (id, persona_id, public_alias, headline, activities, rate_fen, rate_unit, availability, service_areas, listing_status, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    (data.companion_profiles ?? []).map((r) => [
      r.id,
      r.persona_id,
      r.public_alias,
      r.headline,
      r.activities,
      r.rate_fen,
      r.rate_unit,
      r.availability,
      r.service_areas,
      r.listing_status,
      r.updated_at,
    ]),
  );
  // M05: proposals, then revisions, then acceptances (fixture-v5 seeds none; I12 is deferred).
  run(
    `INSERT INTO proposals (${PROPOSAL_COLUMNS.join(', ')}) VALUES (${PROPOSAL_COLUMNS.map(() => '?').join(', ')})`,
    (data.proposals ?? []).map((r) => PROPOSAL_COLUMNS.map((c) => r[c])),
  );
  run(
    `INSERT INTO proposal_revisions (${REVISION_COLUMNS.join(', ')}) VALUES (${REVISION_COLUMNS.map(() => '?').join(', ')})`,
    (data.proposal_revisions ?? []).map((r) => REVISION_COLUMNS.map((c) => r[c])),
  );
  run(
    `INSERT INTO proposal_acceptances (${ACCEPTANCE_COLUMNS.join(', ')}) VALUES (${ACCEPTANCE_COLUMNS.map(() => '?').join(', ')})`,
    (data.proposal_acceptances ?? []).map((r) => ACCEPTANCE_COLUMNS.map((c) => r[c])),
  );
  // M06: venues (seeded), then bookings, consents and ledger entries (fixture-v6 seeds none).
  const ins = <K extends string>(table: string, cols: readonly K[], rows: readonly Record<K, unknown>[] | undefined) =>
    run(
      `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`,
      (rows ?? []).map((r) => cols.map((c) => r[c])),
    );
  ins('meeting_places', MEETING_PLACE_COLUMNS, data.meeting_places);
  ins('bookings', BOOKING_COLUMNS, data.bookings);
  ins('visit_consents', CONSENT_COLUMNS, data.visit_consents);
  ins('mock_ledger_entries', LEDGER_COLUMNS, data.mock_ledger_entries);
  // M07 (fixture-v7 seeds only the demo_clock row). NOTE: inserting a visit-bound settlement fires
  // vst_cascade, so a restore of non-empty M07 data is not a plain row copy (fixture-v7 has none).
  ins('booking_authority', BINDING_COLUMNS, data.booking_authority);
  ins('visits', VISIT_COLUMNS, data.visits);
  ins('arrival_consents', ARRIVAL_CONSENT_COLUMNS, data.arrival_consents);
  ins('visit_settlements', SETTLEMENT_COLUMNS, data.visit_settlements);
  ins('mock_payouts', PAYOUT_COLUMNS, data.mock_payouts);
  ins('booking_closures', CLOSURE_COLUMNS, data.booking_closures);
  ins('disputes', DISPUTE_COLUMNS, data.disputes);
  ins('incidents', INCIDENT_COLUMNS, data.incidents);
  ins('visit_late_records', LATE_RECORD_COLUMNS, data.visit_late_records);
  ins('mock_notifications', NOTIFICATION_COLUMNS, data.mock_notifications);
  ins('demo_clock', DEMO_CLOCK_COLUMNS, data.demo_clock);
  insertMessagingRows(db, data);
  insertCommunityRows(db, data);
  insertM10Rows(db, data);
  insertM11Rows(db, data as Partial<FixtureV11Data>);
}

/**
 * M10 (fixture-v10): the M10 tables are seeded EMPTY (OD-M10-22). Any stored M10 row has no replayable path
 * through the transition guards here, so a non-empty part throws rather than bypassing a guard.
 */
function insertM10Rows(db: DatabaseSync, data: Partial<FixtureData>): void {
  void db;
  for (const t of V10_TABLES) {
    if ((data[t] ?? []).length > 0) throw new Error(`insertM10Rows: stored ${t} rows have no replayable path (fixture-v10 seeds none)`);
  }
}

/** Column orders of the M08 tables. */
export const MEMBER_HANDLE_COLUMNS = ['account_id', 'handle'] as const satisfies readonly (keyof MemberHandleRow)[];
export const THREAD_COLUMNS = [
  'id',
  'kind',
  'member_lo',
  'member_hi',
  'requester_account_id',
  'state',
  'decided_by',
  'decided_at',
  'request_seq',
  'booking_id',
  'version',
  'created_at',
  'updated_at',
] as const satisfies readonly (keyof ThreadRow)[];
export const MESSAGE_COLUMNS = ['id', 'thread_id', 'seq', 'sender_account_id', 'body', 'client_msg_id', 'created_at'] as const satisfies readonly (keyof MessageRow)[];
export const THREAD_READ_COLUMNS = ['thread_id', 'account_id', 'last_read_seq', 'updated_at'] as const satisfies readonly (keyof ThreadReadRow)[];
export const BLOCK_COLUMNS = ['id', 'blocker_account_id', 'blocked_account_id', 'created_at', 'lifted_at'] as const satisfies readonly (keyof BlockRow)[];
export const MESSAGE_REPORT_COLUMNS = [
  'id',
  'message_id',
  'reporter_account_id',
  'category',
  'status',
  'outcome',
  'closed_by',
  'created_at',
  'closed_at',
] as const satisfies readonly (keyof MessageReportRow)[];

/**
 * M08 (fixture-v8): restores messaging rows THROUGH the ordinary structural guards — no bypass.
 * A social thread is inserted as `requested` (version 1), its seq-1 request message follows, then the
 * stored transition(s) are replayed as guarded UPDATEs (requested → accepted|declined, and declined →
 * accepted for a version-3 thread), and only then the later messages. Blocks are inserted active and
 * lifted afterwards; reports are inserted open and closed afterwards. The deferred threads → messages
 * key is satisfied at COMMIT. Runs only inside the caller's transaction.
 */
function insertMessagingRows(db: DatabaseSync, data: Partial<FixtureData>): void {
  const rows = <K extends string>(table: string, cols: readonly K[], list: readonly Record<K, unknown>[]) => {
    if (list.length === 0) return;
    const stmt = db.prepare(`INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`);
    for (const r of list) stmt.run(...(cols.map((c) => r[c]) as (string | number | null)[]));
  };
  rows('member_handles', MEMBER_HANDLE_COLUMNS, data.member_handles ?? []);
  const threads = data.threads ?? [];
  rows(
    'threads',
    THREAD_COLUMNS,
    threads.map((t) =>
      t.kind === 'social' ? { ...t, state: 'requested' as const, decided_by: null, decided_at: null, version: 1, updated_at: t.created_at } : t,
    ),
  );
  const messages = [...(data.messages ?? [])].sort((a, b) => a.thread_id.localeCompare(b.thread_id) || a.seq - b.seq);
  rows('messages', MESSAGE_COLUMNS, messages.filter((m) => m.seq === 1));
  // Statements are prepared only when there is something to replay: in an earlier upgrade step the M08
  // tables do not exist yet and must not even be prepared (as for every other fixture part).
  const transitions = threads.filter((t) => t.kind === 'social' && t.state !== 'requested');
  const step = transitions.length > 0 ? db.prepare('UPDATE threads SET state = ?, decided_by = ?, decided_at = ?, version = ?, updated_at = ? WHERE id = ?') : undefined;
  for (const t of transitions) {
    if (!step) break;
    if (t.version === 2) step.run(t.state, t.decided_by, t.decided_at, 2, t.updated_at, t.id);
    else if (t.version === 3 && t.state === 'accepted') {
      step.run('declined', t.decided_by, t.decided_at, 2, t.updated_at, t.id);
      step.run('accepted', t.decided_by, t.decided_at, 3, t.updated_at, t.id);
    } else throw new Error(`insertMessagingRows: thread ${t.id} has no replayable transition path`);
  }
  rows('messages', MESSAGE_COLUMNS, messages.filter((m) => m.seq > 1));
  rows('thread_reads', THREAD_READ_COLUMNS, data.thread_reads ?? []);
  const blocks = data.blocks ?? [];
  rows('blocks', BLOCK_COLUMNS, blocks.map((b) => ({ ...b, lifted_at: null })));
  const lifted = blocks.filter((b) => b.lifted_at !== null);
  if (lifted.length > 0) {
    const lift = db.prepare('UPDATE blocks SET lifted_at = ? WHERE id = ?');
    for (const b of lifted) lift.run(b.lifted_at, b.id);
  }
  const reports = data.message_reports ?? [];
  rows('message_reports', MESSAGE_REPORT_COLUMNS, reports.map((r) => ({ ...r, status: 'open' as const, outcome: null, closed_by: null, closed_at: null })));
  const closed = reports.filter((r) => r.status === 'closed');
  if (closed.length > 0) {
    const close = db.prepare("UPDATE message_reports SET status = 'closed', outcome = ?, closed_by = ?, closed_at = ? WHERE id = ?");
    for (const r of closed) close.run(r.outcome, r.closed_by, r.closed_at, r.id);
  }
}

/** Column orders of the M07 tables. */
export const BINDING_COLUMNS = ['booking_id', 'relation', 'manager_auth_id', 'source', 'bound_at'] as const satisfies readonly (keyof BookingAuthorityRow)[];
export const VISIT_COLUMNS = [
  'booking_id',
  'state',
  'version',
  'last_action',
  'last_actor',
  'arrived_at',
  'checked_in_at',
  'checked_out_at',
  'review_deadline',
  'review_reason',
  'closed_at',
  'close_reason',
  'created_at',
  'updated_at',
] as const satisfies readonly (keyof VisitRow)[];
export const ARRIVAL_CONSENT_COLUMNS = ['id', 'booking_id', 'seq', 'decision', 'method', 'actor', 'at'] as const satisfies readonly (keyof ArrivalConsentRow)[];
export const SETTLEMENT_COLUMNS = ['booking_id', 'outcome', 'basis', 'decided_by', 'at'] as const satisfies readonly (keyof SettlementRow)[];
export const PAYOUT_COLUMNS = ['booking_id', 'id', 'payee_account_id', 'amount_fen', 'basis', 'at'] as const satisfies readonly (keyof PayoutRow)[];
export const CLOSURE_COLUMNS = ['booking_id', 'timing', 'emergency', 'by_role', 'at'] as const satisfies readonly (keyof BookingClosureRow)[];
export const DISPUTE_COLUMNS = ['booking_id', 'reason_code', 'status', 'resolution', 'opened_by', 'opened_at', 'resolved_by', 'resolved_at'] as const satisfies readonly (keyof DisputeRow)[];
export const INCIDENT_COLUMNS = [
  'id',
  'booking_id',
  'reporter_account_id',
  'reporter_role',
  'category',
  'severity',
  'status',
  'blocking',
  'post_settlement',
  'created_at',
  'updated_at',
] as const satisfies readonly (keyof IncidentRow)[];
export const LATE_RECORD_COLUMNS = ['id', 'booking_id', 'kind', 'actor', 'at'] as const satisfies readonly (keyof LateRecordRow)[];
export const NOTIFICATION_COLUMNS = ['id', 'account_id', 'booking_id', 'type', 'at'] as const satisfies readonly (keyof NotificationRow)[];
export const DEMO_CLOCK_COLUMNS = ['id', 'offset_ms', 'high_water_ms'] as const satisfies readonly (keyof DemoClockRow)[];

/** Column orders of the M06 tables. */
export const MEETING_PLACE_COLUMNS = [
  'id',
  'kind',
  'recipient_id',
  'area_code',
  'label_public_zh',
  'label_public_en',
  'label_party_zh',
  'label_party_en',
  'detail_zh',
  'detail_en',
] as const satisfies readonly (keyof MeetingPlaceRow)[];
export const BOOKING_COLUMNS = [
  'id',
  'proposal_id',
  'revision_no',
  'recipient_id',
  'requester_account_id',
  'companion_account_id',
  'meeting_place_id',
  'start_local',
  'start_min',
  'end_min',
  'duration_min',
  'amount_fen',
  'status',
  'end_reason',
  'version',
  'consent_seq',
  'venue_accepted_at',
  'venue_accepted_by',
  'created_at',
  'updated_at',
  'confirmed_at',
  'ended_at',
] as const satisfies readonly (keyof BookingRow)[];
/** The only columns an UPDATE of a booking may name (identity columns never appear: B1). */
export const BOOKING_MUTABLE_COLUMNS = [
  'status',
  'end_reason',
  'version',
  'consent_seq',
  'venue_accepted_at',
  'venue_accepted_by',
  'updated_at',
  'confirmed_at',
  'ended_at',
] as const satisfies readonly (keyof BookingRow)[];
export const CONSENT_COLUMNS = ['id', 'booking_id', 'seq', 'revision_no', 'meeting_place_id', 'stage', 'decision', 'method', 'actor', 'at'] as const satisfies readonly (keyof ConsentRow)[];
export const LEDGER_COLUMNS = ['id', 'booking_id', 'kind', 'amount_fen', 'payer_account_id', 'idempotency_key', 'at'] as const satisfies readonly (keyof LedgerRow)[];

/** Column orders of the M05 tables. */
export const PROPOSAL_COLUMNS = [
  'id',
  'origin',
  'order_id',
  'order_revision',
  'profile_id',
  'requester_account_id',
  'recipient_id',
  'companion_account_id',
  'category',
  'place_type',
  'city_code',
  'area_code',
  'status',
  'close_reason',
  'current_revision',
  'agreed_revision',
  'reserved',
  'created_at',
  'updated_at',
] as const satisfies readonly (keyof ProposalRow)[];
export const REVISION_COLUMNS = [
  'proposal_id',
  'revision_no',
  'proposed_by',
  'proposed_by_account',
  'start_local',
  'duration_min',
  'price_fen',
  'created_at',
] as const satisfies readonly (keyof RevisionRow)[];
export const ACCEPTANCE_COLUMNS = ['proposal_id', 'revision_no', 'party', 'account_id', 'accepted_at'] as const satisfies readonly (keyof AcceptanceRow)[];

/** Column order of the orders table (insert and update helpers). */
export const ORDER_COLUMNS = [
  'id',
  'requester_account_id',
  'recipient_id',
  'status',
  'revision',
  'category',
  'description',
  'duration_min',
  'price_fen',
  'schedule_kind',
  'fixed_start',
  'window_from',
  'window_to',
  'window_band',
  'place_type',
  'city_code',
  'area_code',
  'created_at',
  'updated_at',
  'submitted_at',
] as const satisfies readonly (keyof OrderRow)[];

/** Rows reported by PRAGMA foreign_key_check (empty = consistent). */
export function foreignKeyViolations(db: DatabaseSync): unknown[] {
  return db.prepare('PRAGMA foreign_key_check').all();
}

/** `at` (M06): an explicit timestamp from the injected clock; older callers keep the wall clock. */
export type AuditInput = { actor: string; operation: string; detail: string; at?: string };

export function appendAudit(db: DatabaseSync, e: AuditInput): void {
  db.prepare('INSERT INTO audit_events (at, actor, operation, detail) VALUES (?, ?, ?, ?)').run(
    e.at ?? new Date().toISOString(),
    e.actor,
    e.operation,
    e.detail,
  );
}

// ---- M07 fixture-v7 (M07_PLAN.md §C–§D; OD-M7-ALL; AUTH-M07-B1 T2) ----------------------------

const PRE_BASES = sqlIn(PRE_VISIT_BASES);
const BOUND_BASES = sqlIn(VISIT_BOUND_BASES);
/** SQL: the close_reason a settlement basis maps to (§D.2). */
const closeReasonOf = (basis: string) =>
  `(CASE ${basis} ${Object.entries(BASIS_CLOSE_REASON)
    .map(([k, v]) => `WHEN '${k}' THEN '${v}'`)
    .join(' ')} END)`;
/** SQL: epoch seconds of an ISO timestamp (UTC 'Z' strings; minute precision is all that matters). */
const SECS = (x: string) => `CAST(strftime('%s', ${x}) AS INTEGER)`;
const HAS_VISIT = (bk: string) => `EXISTS (SELECT 1 FROM visits WHERE booking_id = ${bk})`;
const VISIT_STATE = (bk: string) => `(SELECT state FROM visits WHERE booking_id = ${bk})`;
const LATEST_ARRIVAL = (bk: string) => `(SELECT decision FROM arrival_consents WHERE booking_id = ${bk} ORDER BY seq DESC LIMIT 1)`;
const HAS_KIND = (bk: string, kind: string) => `EXISTS (SELECT 1 FROM mock_ledger_entries WHERE booking_id = ${bk} AND kind = '${kind}')`;
const HAS_PAYOUT = (bk: string) => `EXISTS (SELECT 1 FROM mock_payouts WHERE booking_id = ${bk})`;
const ACTIVE = (persona: string) => `(SELECT status FROM account_status WHERE persona_id = ${persona}) IS 'active'`;
/** SQL REL(b) (§C.3): self, or a manager binding whose BOUND authorization is still active. */
const REL_SQL = (bk: string) =>
  `EXISTS (SELECT 1 FROM booking_authority ba WHERE ba.booking_id = ${bk} AND (ba.relation = 'self'
     OR (ba.relation = 'manager' AND EXISTS (SELECT 1 FROM manager_authorizations m WHERE m.id = ba.manager_auth_id AND m.status = 'active'))))`;
const BLOCKING = (bk: string, statuses: readonly string[]) =>
  `EXISTS (SELECT 1 FROM incidents i WHERE i.booking_id = ${bk} AND i.blocking = 1 AND i.status IN ${sqlIn(statuses)})`;
/** SQL: the matching money row of the settlement aliased `s` exists. */
const MONEY_OF = (bk: string) =>
  `((s.outcome = 'release' AND ${HAS_KIND(bk, 'release')}) OR (s.outcome = 'payout' AND ${HAS_PAYOUT(bk)}))`;
const UNCHANGED_ORDER_COLS = ORDER_COLUMNS.filter((c) => c !== 'status' && c !== 'revision' && c !== 'updated_at')
  .map((c) => `NEW.${c} IS OLD.${c}`)
  .join(' AND ');
/** Pre-visit bases a U5 cancellation reason may carry (§D.5; emergency_prestart per ACC-M07-PLAN-DOC). */
const U5_BASIS_OK = `EXISTS (SELECT 1 FROM visit_settlements s WHERE s.booking_id = NEW.id AND (
       (NEW.end_reason IN ('requester_cancelled', 'companion_cancelled') AND s.basis IN ('party_cancel_early', 'party_cancel_late', 'emergency_prestart'))
    OR (NEW.end_reason = 'consent_withdrawn' AND s.basis IN ('consent_withdrawn_prior', 'emergency_prestart'))
    OR (NEW.end_reason = 'manager_authority_revoked' AND s.basis = 'authority_revoked_prestart')))`;

/** The four accepted M06 triggers that fixture-v7 replaces (DV-1). Same names, v7 bodies. */
export const V7_REPLACED_TRIGGERS = ['bk_update_guard', 'ml_insert_guard', 'vc_insert_guard', 'bk_freeze_order'] as const;

/**
 * M07 fixture-v7 schema. Applied AFTER V6_SCHEMA with the four V7_REPLACED_TRIGGERS dropped first
 * (`applyV7Schema`). Defence in depth beneath the domain rules (§D.4 tier 1); invariant ids I1–I14:
 *  - a settlement row (PK booking_id: one disposition, I3) needs its PRE-terminal state (vst_insert_guard);
 *  - every money row needs its matching settlement; release XOR payout (ml_insert_guard v7, mpo_insert_guard; I4);
 *  - visit-bound settlements are statement-atomic with their money row and terminal visit (vst_cascade; I6);
 *  - a closed visit needs its settlement and money; after a settlement only the matching close (vs_*_guard);
 *  - check-in needs the latest arrival decision = grant (I1); arrival consent only via the recipient channel (I8);
 *  - incident `blocking` only for current, generation-bound reporters; `post_settlement` exact (IC-M7-2);
 *  - the only update of a booked order is the system close after every visit closed (I11);
 *  - the demo clock never decreases (I12); bindings are immutable and generation-checked (I13);
 *  - every M07 table is append-only or guarded and deletable only under the reset lock (I14).
 * Every insert guard also rejects an existing key (REPLACE is refused, as in M05 I9b / M06).
 */
export const V7_SCHEMA = `
CREATE TABLE IF NOT EXISTS booking_authority (
  booking_id      TEXT PRIMARY KEY REFERENCES bookings(id),
  relation        TEXT NOT NULL CHECK (relation IN ${sqlIn(BINDING_RELATIONS)}),
  manager_auth_id TEXT REFERENCES manager_authorizations(id),
  source          TEXT NOT NULL CHECK (source IN ${sqlIn(BINDING_SOURCES)}),
  bound_at        TEXT NOT NULL,
  CHECK ((relation = 'manager') = (manager_auth_id IS NOT NULL)),
  CHECK (relation <> 'unbound' OR source = 'v7_backfill')
) STRICT;
CREATE TABLE IF NOT EXISTS visits (
  booking_id      TEXT PRIMARY KEY REFERENCES bookings(id),
  state           TEXT NOT NULL CHECK (state IN ${sqlIn(VISIT_STATES)}),
  version         INTEGER NOT NULL CHECK (version >= 1),
  last_action     TEXT NOT NULL,
  last_actor      TEXT NOT NULL,
  arrived_at      TEXT,
  checked_in_at   TEXT,
  checked_out_at  TEXT,
  review_deadline TEXT,
  review_reason   TEXT CHECK (review_reason IS NULL OR review_reason IN ${sqlIn(REVIEW_REASONS)}),
  closed_at       TEXT,
  close_reason    TEXT CHECK (close_reason IS NULL OR close_reason IN ${sqlIn(VISIT_CLOSE_REASONS)}),
  created_at      TEXT NOT NULL,
  updated_at      TEXT NOT NULL,
  CHECK ((state = 'closed') = (closed_at IS NOT NULL AND close_reason IS NOT NULL)),
  CHECK (state <> 'needs_review' OR review_reason IS NOT NULL),
  CHECK (state NOT IN ('awaiting_review', 'disputed') OR (checked_out_at IS NOT NULL AND review_deadline IS NOT NULL)),
  CHECK (state <> 'in_progress' OR checked_in_at IS NOT NULL),
  CHECK (state NOT IN ('arrived', 'arrival_confirmed') OR arrived_at IS NOT NULL),
  CHECK (checked_in_at IS NULL OR arrived_at IS NOT NULL),
  CHECK (checked_out_at IS NULL OR checked_in_at IS NOT NULL)
) STRICT;
CREATE TABLE IF NOT EXISTS arrival_consents (
  id         TEXT PRIMARY KEY CHECK (id GLOB 'ac-${HEX16}'),
  booking_id TEXT NOT NULL REFERENCES bookings(id),
  seq        INTEGER NOT NULL CHECK (seq >= 1),
  decision   TEXT NOT NULL CHECK (decision IN ${sqlIn(ARRIVAL_DECISIONS)}),
  method     TEXT NOT NULL CHECK (method IN ${sqlIn(CONSENT_METHODS)}),
  actor      TEXT NOT NULL,
  at         TEXT NOT NULL,
  UNIQUE (booking_id, seq)
) STRICT;
CREATE TABLE IF NOT EXISTS visit_settlements (
  booking_id TEXT PRIMARY KEY REFERENCES bookings(id),
  outcome    TEXT NOT NULL CHECK (outcome IN ${sqlIn(SETTLEMENT_OUTCOMES)}),
  basis      TEXT NOT NULL CHECK (basis IN ${sqlIn(SETTLEMENT_BASES)}),
  decided_by TEXT NOT NULL,
  at         TEXT NOT NULL,
  CHECK (outcome = CASE WHEN basis IN ${sqlIn(PAYOUT_BASES)} THEN 'payout' ELSE 'release' END)
) STRICT;
CREATE TABLE IF NOT EXISTS mock_payouts (
  booking_id       TEXT PRIMARY KEY REFERENCES bookings(id),
  id               TEXT NOT NULL UNIQUE CHECK (id GLOB 'po-${HEX16}'),
  payee_account_id TEXT NOT NULL REFERENCES personas(id),
  amount_fen       INTEGER NOT NULL CHECK (amount_fen > 0),
  basis            TEXT NOT NULL CHECK (basis IN ${sqlIn(PAYOUT_BASES)}),
  at               TEXT NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS booking_closures (
  booking_id TEXT PRIMARY KEY REFERENCES bookings(id),
  timing     TEXT NOT NULL CHECK (timing IN ${sqlIn(CLOSURE_TIMINGS)}),
  emergency  INTEGER NOT NULL CHECK (emergency IN (0, 1)),
  by_role    TEXT NOT NULL CHECK (by_role IN ${sqlIn(CLOSURE_ROLES)}),
  at         TEXT NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS disputes (
  booking_id  TEXT PRIMARY KEY REFERENCES bookings(id),
  reason_code TEXT NOT NULL CHECK (reason_code IN ${sqlIn(DISPUTE_REASONS)}),
  status      TEXT NOT NULL CHECK (status IN ${sqlIn(DISPUTE_STATUSES)}),
  resolution  TEXT CHECK (resolution IS NULL OR resolution IN ${sqlIn(DISPUTE_RESOLUTIONS)}),
  opened_by   TEXT NOT NULL,
  opened_at   TEXT NOT NULL,
  resolved_by TEXT,
  resolved_at TEXT,
  CHECK ((status = 'resolved') = (resolution IS NOT NULL AND resolved_by IS NOT NULL AND resolved_at IS NOT NULL))
) STRICT;
CREATE TABLE IF NOT EXISTS incidents (
  id                  TEXT PRIMARY KEY CHECK (id GLOB 'in-${HEX16}'),
  booking_id          TEXT NOT NULL REFERENCES bookings(id),
  reporter_account_id TEXT NOT NULL,
  reporter_role       TEXT NOT NULL CHECK (reporter_role IN ${sqlIn(INCIDENT_REPORTER_ROLES)}),
  category            TEXT NOT NULL CHECK (category IN ${sqlIn(INCIDENT_CATEGORIES)}),
  severity            TEXT NOT NULL CHECK (severity IN ${sqlIn(INCIDENT_SEVERITIES)}),
  status              TEXT NOT NULL CHECK (status IN ${sqlIn(INCIDENT_STATUSES)}),
  blocking            INTEGER NOT NULL CHECK (blocking IN (0, 1)),
  post_settlement     INTEGER NOT NULL CHECK (post_settlement IN (0, 1)),
  created_at          TEXT NOT NULL,
  updated_at          TEXT NOT NULL,
  CHECK (NOT (blocking = 1 AND post_settlement = 1))
) STRICT;
CREATE TABLE IF NOT EXISTS visit_late_records (
  id         TEXT PRIMARY KEY CHECK (id GLOB 'lr-${HEX16}'),
  booking_id TEXT NOT NULL REFERENCES bookings(id),
  kind       TEXT NOT NULL CHECK (kind IN ${sqlIn(LATE_RECORD_KINDS)}),
  actor      TEXT NOT NULL,
  at         TEXT NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS mock_notifications (
  id         TEXT PRIMARY KEY CHECK (id GLOB 'nt-${HEX16}'),
  account_id TEXT NOT NULL REFERENCES personas(id),
  booking_id TEXT NOT NULL REFERENCES bookings(id),
  type       TEXT NOT NULL CHECK (type IN ${sqlIn(NOTIFICATION_TYPES)}),
  at         TEXT NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS demo_clock (
  id            INTEGER PRIMARY KEY CHECK (id = 1),
  offset_ms     INTEGER NOT NULL CHECK (offset_ms >= 0),
  high_water_ms INTEGER NOT NULL CHECK (high_water_ms >= 0)
) STRICT;

CREATE TRIGGER IF NOT EXISTS bk_update_guard BEFORE UPDATE ON bookings
  WHEN NOT (
    NEW.version = OLD.version + 1 AND NEW.updated_at >= OLD.updated_at AND OLD.status IN ('pending', 'confirmed')
    AND (${SEQ_SAME} OR (${SEQ_NEXT} AND ${NEW_LATEST} IS NOT NULL))
    AND (
      -- U1 venue accept
      (OLD.status = 'pending' AND NEW.status = 'pending' AND OLD.venue_accepted_at IS NULL
        AND NEW.venue_accepted_at IS NOT NULL AND NEW.venue_accepted_by IS OLD.companion_account_id
        AND ${SEQ_SAME} AND NEW.end_reason IS NULL AND NEW.ended_at IS NULL AND NEW.confirmed_at IS NULL
        AND ${AGREED_AT_REVISION})
      -- U2 consent grant
      OR (OLD.status = 'pending' AND NEW.status = 'pending' AND OLD.venue_accepted_at IS NOT NULL AND ${VENUE_UNCHANGED}
        AND ${SEQ_NEXT} AND ${NEW_LATEST} = 'grant'
        AND NEW.end_reason IS NULL AND NEW.ended_at IS NULL AND NEW.confirmed_at IS NULL
        AND ${AGREED_AT_REVISION})
      -- U3 void
      OR (OLD.status = 'pending' AND NEW.status = 'void' AND ${VENUE_UNCHANGED} AND NEW.confirmed_at IS NULL
        AND NOT EXISTS (SELECT 1 FROM mock_ledger_entries WHERE booking_id = NEW.id)
        AND ((NEW.end_reason = 'consent_refused' AND ${SEQ_NEXT} AND ${NEW_LATEST} = 'refuse')
          OR (NEW.end_reason = 'consent_withdrawn' AND ${SEQ_NEXT} AND ${NEW_LATEST} = 'withdraw')
          OR (NEW.end_reason NOT IN ${DECLINES} AND ${SEQ_SAME})))
      -- U4 confirm
      OR (OLD.status = 'pending' AND NEW.status = 'confirmed' AND OLD.venue_accepted_at IS NOT NULL AND ${VENUE_UNCHANGED}
        AND NEW.confirmed_at IS NOT NULL AND NEW.end_reason IS NULL AND NEW.ended_at IS NULL
        AND ${SEQ_SAME} AND ${NEW_LATEST} = 'grant' AND ${AGREED_AT_REVISION}
        AND (SELECT count(*) FROM mock_ledger_entries WHERE booking_id = NEW.id AND kind = 'charge') = 1
        AND NOT EXISTS (SELECT 1 FROM mock_ledger_entries WHERE booking_id = NEW.id AND kind = 'release')
        AND NOT EXISTS (SELECT 1 FROM bookings o WHERE o.id <> NEW.id AND o.status = 'confirmed'
          AND (o.companion_account_id = NEW.companion_account_id OR o.recipient_id = NEW.recipient_id)
          AND o.start_min < NEW.end_min AND NEW.start_min < o.end_min))
      -- U5 cancel (v7: only before any visit, with its pre-visit settlement marker; DV-1, DV-2)
      OR (OLD.status = 'confirmed' AND NEW.status = 'cancelled' AND ${VENUE_UNCHANGED} AND NEW.confirmed_at IS OLD.confirmed_at
        AND EXISTS (SELECT 1 FROM mock_ledger_entries WHERE booking_id = NEW.id AND kind = 'release')
        AND NOT ${HAS_VISIT('NEW.id')} AND ${U5_BASIS_OK}
        AND ((NEW.end_reason = 'consent_withdrawn' AND ${SEQ_NEXT} AND ${NEW_LATEST} = 'withdraw')
          OR (NEW.end_reason <> 'consent_withdrawn' AND ${SEQ_SAME})))
    ))
  BEGIN SELECT RAISE(ABORT, 'booking update is not a permitted write pattern'); END;
CREATE TRIGGER IF NOT EXISTS vc_insert_guard BEFORE INSERT ON visit_consents
  WHEN EXISTS (SELECT 1 FROM visit_consents WHERE id = NEW.id)
    OR ${HAS_VISIT('NEW.booking_id')}
    OR NOT EXISTS (
      SELECT 1 FROM bookings b JOIN recipient_profiles r ON r.id = b.recipient_id
      WHERE b.id = NEW.booking_id AND NEW.seq = b.consent_seq + 1 AND NEW.revision_no = b.revision_no
        AND NEW.meeting_place_id = b.meeting_place_id AND b.venue_accepted_at IS NOT NULL
        AND NEW.actor <> b.companion_account_id
        AND ((NEW.method = 'self_account' AND r.self_account_id IS NOT NULL AND NEW.actor = r.self_account_id)
          OR (NEW.method = 'operator_simulation' AND r.self_account_id IS NULL AND NEW.actor = '${OPERATOR_ACTOR}'))
        AND ((NEW.decision IN ('grant', 'refuse') AND b.status = 'pending' AND ${latestDecision('b')} IS NOT 'grant')
          OR (NEW.decision = 'withdraw' AND b.status IN ('pending', 'confirmed') AND ${latestDecision('b')} IS 'grant')))
  BEGIN SELECT RAISE(ABORT, 'consent must come from the recipient channel, in sequence, for the current booking'); END;
CREATE TRIGGER IF NOT EXISTS ml_insert_guard BEFORE INSERT ON mock_ledger_entries
  WHEN EXISTS (SELECT 1 FROM mock_ledger_entries WHERE id = NEW.id)
    OR (NEW.kind = 'charge' AND EXISTS (SELECT 1 FROM mock_ledger_entries WHERE kind = 'charge' AND idempotency_key = NEW.idempotency_key))
    OR NOT EXISTS (
      SELECT 1 FROM bookings b
      WHERE b.id = NEW.booking_id AND NEW.payer_account_id = b.requester_account_id AND NEW.amount_fen = b.amount_fen
        AND ((NEW.kind = 'charge' AND b.status = 'pending' AND ${latestDecision('b')} IS 'grant'
              AND NOT EXISTS (SELECT 1 FROM mock_ledger_entries WHERE booking_id = b.id))
          OR (NEW.kind = 'release' AND b.status = 'confirmed'
              AND EXISTS (SELECT 1 FROM mock_ledger_entries WHERE booking_id = b.id AND kind = 'charge')
              AND NOT EXISTS (SELECT 1 FROM mock_ledger_entries WHERE booking_id = b.id AND kind = 'release')
              AND NOT ${HAS_PAYOUT('b.id')}
              AND EXISTS (SELECT 1 FROM visit_settlements s WHERE s.booking_id = b.id AND s.outcome = 'release'
                AND ((s.basis IN ${PRE_BASES} AND NOT ${HAS_VISIT('b.id')})
                  OR (s.basis IN ${BOUND_BASES} AND NOT EXISTS (SELECT 1 FROM visits WHERE booking_id = b.id AND state = 'closed')))))))
  BEGIN SELECT RAISE(ABORT, 'invalid mock ledger entry'); END;
CREATE TRIGGER IF NOT EXISTS bk_freeze_order BEFORE UPDATE ON orders
  WHEN EXISTS (SELECT 1 FROM bookings b JOIN proposals p ON p.id = b.proposal_id WHERE p.order_id = OLD.id AND b.status = 'confirmed')
   AND NOT (
         OLD.status IN ('published', 'held') AND NEW.status = 'closed'
     AND NEW.revision = OLD.revision + 1 AND NEW.updated_at >= OLD.updated_at
     AND ${UNCHANGED_ORDER_COLS}
     AND NOT EXISTS (SELECT 1 FROM bookings b JOIN proposals p ON p.id = b.proposal_id
                     WHERE p.order_id = OLD.id AND b.status = 'confirmed'
                       AND NOT EXISTS (SELECT 1 FROM visits v WHERE v.booking_id = b.id AND v.state = 'closed')))
  BEGIN SELECT RAISE(ABORT, 'an order with a confirmed booking is frozen'); END;

CREATE TRIGGER IF NOT EXISTS ba_insert_guard BEFORE INSERT ON booking_authority
  WHEN EXISTS (SELECT 1 FROM booking_authority WHERE booking_id = NEW.booking_id)
    OR NOT EXISTS (
      SELECT 1 FROM bookings b JOIN recipient_profiles r ON r.id = b.recipient_id
      WHERE b.id = NEW.booking_id
        AND ((NEW.relation = 'self' AND r.self_account_id IS NOT NULL AND r.self_account_id = b.requester_account_id)
          OR (NEW.relation = 'manager' AND EXISTS (SELECT 1 FROM manager_authorizations m WHERE m.id = NEW.manager_auth_id
                AND m.recipient_id = b.recipient_id AND m.manager_account_id = b.requester_account_id
                AND (NEW.source = 'v7_backfill' OR m.status = 'active')))
          OR (NEW.relation = 'unbound' AND NEW.source = 'v7_backfill'))
        AND ((NEW.source = 'v7_backfill' AND (SELECT value FROM meta WHERE key = 'fixture_version') IS 'fixture-v6')
          OR (NEW.source = 'at_creation' AND b.status = 'pending' AND b.version = 1)))
  BEGIN SELECT RAISE(ABORT, 'invalid booking authority binding'); END;
CREATE TRIGGER IF NOT EXISTS ba_no_update BEFORE UPDATE ON booking_authority
  BEGIN SELECT RAISE(ABORT, 'booking_authority is immutable'); END;
CREATE TRIGGER IF NOT EXISTS ba_delete_guard BEFORE DELETE ON booking_authority
  WHEN NOT ${RESET_LOCK_HELD}
  BEGIN SELECT RAISE(ABORT, 'booking_authority is deleted only by the fixture reset'); END;

CREATE TRIGGER IF NOT EXISTS vs_insert_guard BEFORE INSERT ON visits
  WHEN ${HAS_VISIT('NEW.booking_id')} OR NEW.version IS NOT 1 OR NEW.created_at IS NOT NEW.updated_at
    OR NOT EXISTS (SELECT 1 FROM bookings b WHERE b.id = NEW.booking_id AND b.status = 'confirmed')
    OR NOT EXISTS (SELECT 1 FROM booking_authority WHERE booking_id = NEW.booking_id)
    OR NOT (
      (NEW.state = 'arrived' AND NEW.arrived_at IS NOT NULL AND NEW.checked_in_at IS NULL AND NEW.review_reason IS NULL
        AND NOT EXISTS (SELECT 1 FROM visit_settlements WHERE booking_id = NEW.booking_id))
      OR (NEW.state = 'closed' AND NEW.arrived_at IS NULL AND EXISTS (SELECT 1 FROM visit_settlements s WHERE s.booking_id = NEW.booking_id
            AND s.basis IN ('companion_no_show', 'no_visit', 'recipient_stopped', 'emergency_pre_checkin', 'authority_revoked')
            AND ${closeReasonOf('s.basis')} = NEW.close_reason AND ${MONEY_OF('NEW.booking_id')})))
  BEGIN SELECT RAISE(ABORT, 'invalid new visit'); END;
CREATE TRIGGER IF NOT EXISTS vs_update_guard BEFORE UPDATE ON visits
  WHEN NOT (
    OLD.state <> 'closed' AND NEW.booking_id = OLD.booking_id AND NEW.created_at = OLD.created_at
    AND NEW.version = OLD.version + 1 AND NEW.updated_at >= OLD.updated_at
    AND (OLD.arrived_at IS NULL OR NEW.arrived_at IS OLD.arrived_at)
    AND (OLD.checked_in_at IS NULL OR NEW.checked_in_at IS OLD.checked_in_at)
    AND (OLD.checked_out_at IS NULL OR NEW.checked_out_at IS OLD.checked_out_at)
    AND (OLD.review_deadline IS NULL OR NEW.review_deadline IS OLD.review_deadline)
    AND (
      (NEW.state = 'closed' AND EXISTS (SELECT 1 FROM visit_settlements s WHERE s.booking_id = NEW.booking_id
         AND s.basis IN ${BOUND_BASES} AND ${closeReasonOf('s.basis')} = NEW.close_reason AND ${MONEY_OF('NEW.booking_id')}))
      OR (NEW.state <> 'closed' AND NOT EXISTS (SELECT 1 FROM visit_settlements WHERE booking_id = NEW.booking_id)
        AND NEW.close_reason IS NULL AND NEW.closed_at IS NULL
        AND ((OLD.state = 'arrived' AND NEW.state = 'arrival_confirmed' AND ${LATEST_ARRIVAL('NEW.booking_id')} IS 'grant')
          OR (OLD.state = 'arrival_confirmed' AND NEW.state = 'in_progress' AND ${LATEST_ARRIVAL('NEW.booking_id')} IS 'grant')
          OR (OLD.state = 'in_progress' AND NEW.state IN ('awaiting_review', 'needs_review'))
          OR (OLD.state = 'awaiting_review' AND NEW.state IN ('disputed', 'needs_review'))))))
  BEGIN SELECT RAISE(ABORT, 'visit update is not a permitted write pattern'); END;
CREATE TRIGGER IF NOT EXISTS vs_delete_guard BEFORE DELETE ON visits
  WHEN NOT ${RESET_LOCK_HELD}
  BEGIN SELECT RAISE(ABORT, 'visits are deleted only by the fixture reset'); END;

CREATE TRIGGER IF NOT EXISTS ac_insert_guard BEFORE INSERT ON arrival_consents
  WHEN EXISTS (SELECT 1 FROM arrival_consents WHERE id = NEW.id)
    OR NEW.seq IS NOT (SELECT count(*) + 1 FROM arrival_consents WHERE booking_id = NEW.booking_id)
    OR NOT EXISTS (
      SELECT 1 FROM bookings b JOIN recipient_profiles r ON r.id = b.recipient_id JOIN visits v ON v.booking_id = b.id
      WHERE b.id = NEW.booking_id AND v.state <> 'closed' AND NEW.actor <> b.companion_account_id
        AND ((NEW.method = 'self_account' AND r.self_account_id IS NOT NULL AND NEW.actor = r.self_account_id)
          OR (NEW.method = 'operator_simulation' AND r.self_account_id IS NULL AND NEW.actor = '${OPERATOR_ACTOR}'))
        AND ((NEW.decision IN ('grant', 'refuse') AND v.state = 'arrived') OR NEW.decision = 'withdraw'))
  BEGIN SELECT RAISE(ABORT, 'arrival consent must come from the recipient channel, in sequence, for an open visit'); END;
CREATE TRIGGER IF NOT EXISTS ac_no_update BEFORE UPDATE ON arrival_consents
  BEGIN SELECT RAISE(ABORT, 'arrival_consents is append-only'); END;
CREATE TRIGGER IF NOT EXISTS ac_delete_guard BEFORE DELETE ON arrival_consents
  WHEN NOT ${RESET_LOCK_HELD}
  BEGIN SELECT RAISE(ABORT, 'arrival_consents is deleted only by the fixture reset'); END;

CREATE TRIGGER IF NOT EXISTS vst_insert_guard BEFORE INSERT ON visit_settlements
  WHEN EXISTS (SELECT 1 FROM visit_settlements WHERE booking_id = NEW.booking_id)
    -- the outcome↔basis mapping is re-checked here, not only by the table CHECK: a connection with
    -- PRAGMA ignore_check_constraints must not be able to book a release basis as a payout
    OR NEW.basis NOT IN ${sqlIn(SETTLEMENT_BASES)}
    OR NEW.outcome IS NOT (CASE WHEN NEW.basis IN ${sqlIn(PAYOUT_BASES)} THEN 'payout' ELSE 'release' END)
    OR NOT EXISTS (
      SELECT 1 FROM bookings b WHERE b.id = NEW.booking_id AND (
        (NEW.basis = '${LEGACY_BASIS}' AND b.status = 'cancelled' AND ${HAS_KIND('b.id', 'release')} AND NOT ${HAS_PAYOUT('b.id')})
        OR (NEW.basis <> '${LEGACY_BASIS}' AND b.status = 'confirmed' AND ${HAS_KIND('b.id', 'charge')}
          AND NOT ${HAS_KIND('b.id', 'release')} AND NOT ${HAS_PAYOUT('b.id')}
          AND (
            (NEW.basis IN ${PRE_BASES} AND NOT ${HAS_VISIT('b.id')} AND (
                 (NEW.basis = 'party_cancel_early' AND ${SECS('NEW.at')} < b.start_min * 60
                   AND b.start_min * 60 - ${SECS('NEW.at')} >= ${DEMO_POLICY.lateCancelThresholdMin * 60})
              OR (NEW.basis = 'party_cancel_late' AND ${SECS('NEW.at')} < b.start_min * 60
                   AND b.start_min * 60 - ${SECS('NEW.at')} < ${DEMO_POLICY.lateCancelThresholdMin * 60})
              OR (NEW.basis IN ('authority_revoked_prestart', 'emergency_prestart') AND ${SECS('NEW.at')} < b.start_min * 60)
              OR (NEW.basis = 'consent_withdrawn_prior' AND ${SECS('NEW.at')} < b.end_min * 60)))
            OR (NEW.basis IN ('requester_confirmed', 'auto_window') AND ${VISIT_STATE('b.id')} IS 'awaiting_review'
              AND NOT EXISTS (SELECT 1 FROM disputes WHERE booking_id = b.id)
              AND NOT ${BLOCKING('b.id', ['open', 'triaged'])}
              AND ${ACTIVE('b.companion_account_id')} AND ${REL_SQL('b.id')}
              AND (NEW.basis <> 'requester_confirmed' OR ${ACTIVE('b.requester_account_id')})
              AND (NEW.basis <> 'auto_window' OR ${SECS('NEW.at')} >= ${SECS(`(SELECT review_deadline FROM visits WHERE booking_id = b.id)`)}))
            OR (NEW.basis = 'moderator_payout' AND ${VISIT_STATE('b.id')} IN ('disputed', 'needs_review') AND NOT ${BLOCKING('b.id', ['open'])})
            OR (NEW.basis = 'moderator_release' AND ${VISIT_STATE('b.id')} IN ('disputed', 'needs_review'))
            OR (NEW.basis = 'arrival_refused' AND ${VISIT_STATE('b.id')} IS 'arrived' AND ${LATEST_ARRIVAL('b.id')} IS 'refuse')
            OR (NEW.basis = 'recipient_stopped' AND ((${VISIT_STATE('b.id')} IN ('arrived', 'arrival_confirmed') AND ${LATEST_ARRIVAL('b.id')} IS 'withdraw')
                  OR (NOT ${HAS_VISIT('b.id')} AND ${SECS('NEW.at')} >= b.end_min * 60)))
            OR (NEW.basis = 'recipient_unavailable' AND ${VISIT_STATE('b.id')} IS 'arrived'
              AND ${SECS('NEW.at')} >= ${SECS(`(SELECT arrived_at FROM visits WHERE booking_id = b.id)`)} + ${DEMO_POLICY.unavailableAfterArrivalMin * 60})
            OR (NEW.basis = 'companion_no_show' AND NOT ${HAS_VISIT('b.id')} AND ${SECS('NEW.at')} >= b.start_min * 60 + ${DEMO_POLICY.noShowAfterStartMin * 60})
            OR (NEW.basis = 'no_visit' AND NOT ${HAS_VISIT('b.id')} AND ${SECS('NEW.at')} >= b.end_min * 60 + ${DEMO_POLICY.closeoutGraceAfterEndMin * 60})
            OR (NEW.basis = 'not_checked_in' AND ${VISIT_STATE('b.id')} IS 'arrival_confirmed'
              AND ${SECS('NEW.at')} >= b.end_min * 60 + ${DEMO_POLICY.closeoutGraceAfterEndMin * 60})
            OR (NEW.basis = 'emergency_pre_checkin' AND ((NOT ${HAS_VISIT('b.id')} AND ${SECS('NEW.at')} >= b.start_min * 60)
                  OR ${VISIT_STATE('b.id')} IN ('arrived', 'arrival_confirmed')))
            OR (NEW.basis = 'authority_revoked' AND EXISTS (SELECT 1 FROM booking_authority WHERE booking_id = b.id AND relation = 'manager')
              AND ((NOT ${HAS_VISIT('b.id')} AND ${SECS('NEW.at')} >= b.start_min * 60) OR ${VISIT_STATE('b.id')} IN ('arrived', 'arrival_confirmed')))
          ))))
  BEGIN SELECT RAISE(ABORT, 'invalid visit settlement'); END;
CREATE TRIGGER IF NOT EXISTS vst_cascade AFTER INSERT ON visit_settlements
  WHEN NEW.basis IN ${BOUND_BASES}
BEGIN
  INSERT INTO mock_payouts (booking_id, id, payee_account_id, amount_fen, basis, at)
    SELECT b.id, 'po-' || lower(hex(randomblob(8))), b.companion_account_id, b.amount_fen, NEW.basis, NEW.at
    FROM bookings b WHERE b.id = NEW.booking_id AND NEW.outcome = 'payout';
  INSERT INTO mock_ledger_entries (id, booking_id, kind, amount_fen, payer_account_id, idempotency_key, at)
    SELECT 'ml-' || lower(hex(randomblob(8))), b.id, 'release', b.amount_fen, b.requester_account_id, NULL, NEW.at
    FROM bookings b WHERE b.id = NEW.booking_id AND NEW.outcome = 'release';
  UPDATE visits SET state = 'closed', close_reason = ${closeReasonOf('NEW.basis')}, closed_at = NEW.at,
         version = version + 1, last_action = 'settle', last_actor = NEW.decided_by, updated_at = NEW.at
   WHERE booking_id = NEW.booking_id;
  INSERT INTO visits (booking_id, state, version, last_action, last_actor, closed_at, close_reason, created_at, updated_at)
    SELECT NEW.booking_id, 'closed', 1, 'settle', NEW.decided_by, NEW.at, ${closeReasonOf('NEW.basis')}, NEW.at, NEW.at
    WHERE NOT EXISTS (SELECT 1 FROM visits WHERE booking_id = NEW.booking_id);
END;
CREATE TRIGGER IF NOT EXISTS vst_no_update BEFORE UPDATE ON visit_settlements
  BEGIN SELECT RAISE(ABORT, 'visit_settlements is append-only'); END;
CREATE TRIGGER IF NOT EXISTS vst_delete_guard BEFORE DELETE ON visit_settlements
  WHEN NOT ${RESET_LOCK_HELD}
  BEGIN SELECT RAISE(ABORT, 'visit_settlements is deleted only by the fixture reset'); END;

CREATE TRIGGER IF NOT EXISTS mpo_insert_guard BEFORE INSERT ON mock_payouts
  WHEN EXISTS (SELECT 1 FROM mock_payouts WHERE booking_id = NEW.booking_id OR id = NEW.id)
    OR NOT EXISTS (
      SELECT 1 FROM bookings b JOIN visit_settlements s ON s.booking_id = b.id
      WHERE b.id = NEW.booking_id AND b.status = 'confirmed' AND s.outcome = 'payout' AND s.basis = NEW.basis
        AND NEW.basis IN ${sqlIn(PAYOUT_BASES)} AND NEW.id GLOB 'po-${HEX16}' AND NEW.amount_fen > 0
        AND NEW.payee_account_id = b.companion_account_id AND NEW.amount_fen = b.amount_fen
        AND ${HAS_KIND('b.id', 'charge')} AND NOT ${HAS_KIND('b.id', 'release')}
        AND NOT EXISTS (SELECT 1 FROM visits WHERE booking_id = b.id AND state = 'closed'))
  BEGIN SELECT RAISE(ABORT, 'invalid mock payout'); END;
CREATE TRIGGER IF NOT EXISTS mpo_no_update BEFORE UPDATE ON mock_payouts
  BEGIN SELECT RAISE(ABORT, 'mock_payouts is append-only'); END;
CREATE TRIGGER IF NOT EXISTS mpo_delete_guard BEFORE DELETE ON mock_payouts
  WHEN NOT ${RESET_LOCK_HELD}
  BEGIN SELECT RAISE(ABORT, 'mock_payouts is deleted only by the fixture reset'); END;

CREATE TRIGGER IF NOT EXISTS bc_insert_guard BEFORE INSERT ON booking_closures
  WHEN EXISTS (SELECT 1 FROM booking_closures WHERE booking_id = NEW.booking_id)
    OR NOT EXISTS (
      SELECT 1 FROM bookings b JOIN visit_settlements s ON s.booking_id = b.id
      WHERE b.id = NEW.booking_id AND b.status = 'cancelled'
        AND ((s.basis = 'party_cancel_early' AND NEW.timing = 'early' AND NEW.emergency = 0 AND NEW.by_role IN ('requester', 'companion'))
          OR (s.basis = 'party_cancel_late' AND NEW.timing = 'late' AND NEW.emergency = 0 AND NEW.by_role IN ('requester', 'companion'))
          OR (s.basis = 'emergency_prestart' AND NEW.emergency = 1)))
  BEGIN SELECT RAISE(ABORT, 'invalid booking closure'); END;
CREATE TRIGGER IF NOT EXISTS bc_no_update BEFORE UPDATE ON booking_closures
  BEGIN SELECT RAISE(ABORT, 'booking_closures is append-only'); END;
CREATE TRIGGER IF NOT EXISTS bc_delete_guard BEFORE DELETE ON booking_closures
  WHEN NOT ${RESET_LOCK_HELD}
  BEGIN SELECT RAISE(ABORT, 'booking_closures is deleted only by the fixture reset'); END;

CREATE TRIGGER IF NOT EXISTS dp_insert_guard BEFORE INSERT ON disputes
  WHEN EXISTS (SELECT 1 FROM disputes WHERE booking_id = NEW.booking_id)
    OR NEW.status IS NOT 'open' OR NEW.resolution IS NOT NULL
    OR EXISTS (SELECT 1 FROM visit_settlements WHERE booking_id = NEW.booking_id)
    OR ${VISIT_STATE('NEW.booking_id')} IS NOT 'disputed'
  BEGIN SELECT RAISE(ABORT, 'invalid dispute'); END;
CREATE TRIGGER IF NOT EXISTS dp_update_guard BEFORE UPDATE ON disputes
  WHEN NOT (
    OLD.status = 'open' AND NEW.status = 'resolved' AND NEW.booking_id = OLD.booking_id AND NEW.reason_code = OLD.reason_code
    AND NEW.opened_by = OLD.opened_by AND NEW.opened_at = OLD.opened_at
    AND EXISTS (SELECT 1 FROM visit_settlements s WHERE s.booking_id = NEW.booking_id
                AND s.basis IN ('moderator_payout', 'moderator_release') AND s.outcome = NEW.resolution))
  BEGIN SELECT RAISE(ABORT, 'a dispute is resolved only by its moderator settlement'); END;
CREATE TRIGGER IF NOT EXISTS dp_delete_guard BEFORE DELETE ON disputes
  WHEN NOT ${RESET_LOCK_HELD}
  BEGIN SELECT RAISE(ABORT, 'disputes are deleted only by the fixture reset'); END;

CREATE TRIGGER IF NOT EXISTS inc_insert_guard BEFORE INSERT ON incidents
  WHEN EXISTS (SELECT 1 FROM incidents WHERE id = NEW.id)
    OR NEW.status IS NOT 'open' OR NEW.created_at IS NOT NEW.updated_at
    OR NEW.post_settlement IS NOT (EXISTS (SELECT 1 FROM visit_settlements WHERE booking_id = NEW.booking_id))
    OR NOT EXISTS (
      SELECT 1 FROM bookings b JOIN recipient_profiles r ON r.id = b.recipient_id
      WHERE b.id = NEW.booking_id AND b.status IN ('confirmed', 'cancelled')
        AND ((NEW.reporter_role = 'recipient' AND r.self_account_id IS NOT NULL AND NEW.reporter_account_id = r.self_account_id)
          OR (NEW.reporter_role = 'operator_for_recipient' AND r.self_account_id IS NULL AND NEW.reporter_account_id = '${OPERATOR_ACTOR}')
          OR (NEW.reporter_role = 'companion' AND NEW.reporter_account_id = b.companion_account_id)
          OR (NEW.reporter_role = 'requester' AND NEW.reporter_account_id = b.requester_account_id AND ${REL_SQL('b.id')})
          OR (NEW.reporter_role = 'requester_history' AND NEW.reporter_account_id = b.requester_account_id AND NEW.blocking = 0)))
  BEGIN SELECT RAISE(ABORT, 'invalid incident'); END;
CREATE TRIGGER IF NOT EXISTS inc_update_guard BEFORE UPDATE ON incidents
  WHEN NOT (
    NEW.id = OLD.id AND NEW.booking_id = OLD.booking_id AND NEW.reporter_account_id = OLD.reporter_account_id
    AND NEW.reporter_role = OLD.reporter_role AND NEW.category = OLD.category AND NEW.severity = OLD.severity
    AND NEW.blocking = OLD.blocking AND NEW.post_settlement = OLD.post_settlement
    AND NEW.created_at = OLD.created_at AND NEW.updated_at >= OLD.updated_at
    AND ((OLD.status = 'open' AND NEW.status IN ('triaged', 'closed')) OR (OLD.status = 'triaged' AND NEW.status = 'closed')))
  BEGIN SELECT RAISE(ABORT, 'incident status only moves forward; identity is immutable'); END;
CREATE TRIGGER IF NOT EXISTS inc_delete_guard BEFORE DELETE ON incidents
  WHEN NOT ${RESET_LOCK_HELD}
  BEGIN SELECT RAISE(ABORT, 'incidents are deleted only by the fixture reset'); END;

CREATE TRIGGER IF NOT EXISTS lr_insert_guard BEFORE INSERT ON visit_late_records
  WHEN EXISTS (SELECT 1 FROM visit_late_records WHERE id = NEW.id)
    OR NOT EXISTS (SELECT 1 FROM bookings b JOIN visits v ON v.booking_id = b.id WHERE b.id = NEW.booking_id AND NEW.actor = b.companion_account_id)
  BEGIN SELECT RAISE(ABORT, 'invalid late record'); END;
CREATE TRIGGER IF NOT EXISTS lr_no_update BEFORE UPDATE ON visit_late_records
  BEGIN SELECT RAISE(ABORT, 'visit_late_records is append-only'); END;
CREATE TRIGGER IF NOT EXISTS lr_delete_guard BEFORE DELETE ON visit_late_records
  WHEN NOT ${RESET_LOCK_HELD}
  BEGIN SELECT RAISE(ABORT, 'visit_late_records is deleted only by the fixture reset'); END;

CREATE TRIGGER IF NOT EXISTS nt_insert_guard BEFORE INSERT ON mock_notifications
  WHEN EXISTS (SELECT 1 FROM mock_notifications WHERE id = NEW.id)
    OR (SELECT kind FROM personas WHERE id = NEW.account_id) IS NOT 'account'
    OR NOT EXISTS (SELECT 1 FROM bookings b JOIN recipient_profiles r ON r.id = b.recipient_id WHERE b.id = NEW.booking_id
      AND (NEW.account_id IN (b.requester_account_id, b.companion_account_id) OR NEW.account_id IS r.self_account_id))
  BEGIN SELECT RAISE(ABORT, 'a notification goes only to a party account'); END;
CREATE TRIGGER IF NOT EXISTS nt_no_update BEFORE UPDATE ON mock_notifications
  BEGIN SELECT RAISE(ABORT, 'mock_notifications is append-only'); END;
CREATE TRIGGER IF NOT EXISTS nt_delete_guard BEFORE DELETE ON mock_notifications
  WHEN NOT ${RESET_LOCK_HELD}
  BEGIN SELECT RAISE(ABORT, 'mock_notifications is deleted only by the fixture reset'); END;

CREATE TRIGGER IF NOT EXISTS dc_insert_guard BEFORE INSERT ON demo_clock
  WHEN EXISTS (SELECT 1 FROM demo_clock)
  BEGIN SELECT RAISE(ABORT, 'demo_clock has exactly one row'); END;
CREATE TRIGGER IF NOT EXISTS dc_forward_only BEFORE UPDATE ON demo_clock
  WHEN NEW.id IS NOT OLD.id OR NEW.offset_ms < OLD.offset_ms OR NEW.high_water_ms < OLD.high_water_ms
  BEGIN SELECT RAISE(ABORT, 'the demo clock only moves forward'); END;
CREATE TRIGGER IF NOT EXISTS dc_delete_guard BEFORE DELETE ON demo_clock
  WHEN NOT ${RESET_LOCK_HELD}
  BEGIN SELECT RAISE(ABORT, 'demo_clock is deleted only by the fixture reset'); END;
`;

/** Names of every M07 trigger (the four replaced V6 names are already in V6_OBJECTS). */
export const V7_OBJECTS = [
  'ba_insert_guard',
  'ba_no_update',
  'ba_delete_guard',
  'vs_insert_guard',
  'vs_update_guard',
  'vs_delete_guard',
  'ac_insert_guard',
  'ac_no_update',
  'ac_delete_guard',
  'vst_insert_guard',
  'vst_cascade',
  'vst_no_update',
  'vst_delete_guard',
  'mpo_insert_guard',
  'mpo_no_update',
  'mpo_delete_guard',
  'bc_insert_guard',
  'bc_no_update',
  'bc_delete_guard',
  'dp_insert_guard',
  'dp_update_guard',
  'dp_delete_guard',
  'inc_insert_guard',
  'inc_update_guard',
  'inc_delete_guard',
  'lr_insert_guard',
  'lr_no_update',
  'lr_delete_guard',
  'nt_insert_guard',
  'nt_no_update',
  'nt_delete_guard',
  'dc_insert_guard',
  'dc_forward_only',
  'dc_delete_guard',
] as const;

/** Applies the fixture-v7 layer on top of an exact V5+V6 schema: drop the four replaced triggers, then V7_SCHEMA. */
export function applyV7Schema(db: DatabaseSync): void {
  for (const t of V7_REPLACED_TRIGGERS) db.exec(`DROP TRIGGER IF EXISTS ${t}`);
  db.exec(V7_SCHEMA);
}

/**
 * M07_COHERENCE_SQL (§D.4 tier 3; OD-M7-26): cross-table invariants SQLite cannot check at COMMIT.
 * Each query returns the booking ids that violate it; empty everywhere = coherent.
 */
export const M07_COHERENCE_SQL: Readonly<Record<string, string>> = {
  settlement_without_money: `SELECT s.booking_id AS id FROM visit_settlements s WHERE NOT ${MONEY_OF('s.booking_id')}`,
  visit_bound_settlement_not_closed: `SELECT s.booking_id AS id FROM visit_settlements s WHERE s.basis IN ${BOUND_BASES}
     AND NOT EXISTS (SELECT 1 FROM visits v WHERE v.booking_id = s.booking_id AND v.state = 'closed' AND v.close_reason = ${closeReasonOf('s.basis')})`,
  pre_visit_settlement_not_cancelled: `SELECT s.booking_id AS id FROM visit_settlements s WHERE (s.basis IN ${PRE_BASES} OR s.basis = '${LEGACY_BASIS}')
     AND NOT EXISTS (SELECT 1 FROM bookings b WHERE b.id = s.booking_id AND b.status = 'cancelled')`,
  release_without_settlement: `SELECT l.booking_id AS id FROM mock_ledger_entries l WHERE l.kind = 'release'
     AND NOT EXISTS (SELECT 1 FROM visit_settlements s WHERE s.booking_id = l.booking_id AND s.outcome = 'release')`,
  payout_without_settlement: `SELECT p.booking_id AS id FROM mock_payouts p
     WHERE NOT EXISTS (SELECT 1 FROM visit_settlements s WHERE s.booking_id = p.booking_id AND s.outcome = 'payout')`,
  release_and_payout: `SELECT p.booking_id AS id FROM mock_payouts p WHERE ${HAS_KIND('p.booking_id', 'release')}`,
  settlement_outcome_mismatch: `SELECT s.booking_id AS id FROM visit_settlements s WHERE s.basis NOT IN ${sqlIn(SETTLEMENT_BASES)}
     OR s.outcome IS NOT (CASE WHEN s.basis IN ${sqlIn(PAYOUT_BASES)} THEN 'payout' ELSE 'release' END)`,
  payout_mismatch: `SELECT p.booking_id AS id FROM mock_payouts p JOIN bookings b ON b.id = p.booking_id
     LEFT JOIN visit_settlements s ON s.booking_id = p.booking_id
     WHERE p.payee_account_id IS NOT b.companion_account_id OR p.amount_fen IS NOT b.amount_fen
        OR p.basis IS NOT s.basis OR p.basis NOT IN ${sqlIn(PAYOUT_BASES)}`,
  release_mismatch: `SELECT l.booking_id AS id FROM mock_ledger_entries l JOIN bookings b ON b.id = l.booking_id
     WHERE l.kind = 'release' AND (l.payer_account_id IS NOT b.requester_account_id OR l.amount_fen IS NOT b.amount_fen)`,
  closed_visit_without_settlement: `SELECT v.booking_id AS id FROM visits v WHERE v.state = 'closed'
     AND NOT EXISTS (SELECT 1 FROM visit_settlements s WHERE s.booking_id = v.booking_id)`,
  booking_without_binding: `SELECT b.id AS id FROM bookings b WHERE NOT EXISTS (SELECT 1 FROM booking_authority ba WHERE ba.booking_id = b.id)`,
  demo_clock_rows: `SELECT 'demo_clock' AS id WHERE (SELECT count(*) FROM demo_clock) <> 1`,
};

/** Every coherence violation, as `rule:booking_id` strings (empty = coherent). */
export function coherenceProblems(db: DatabaseSync): string[] {
  const out: string[] = [];
  for (const [rule, sql] of Object.entries(M07_COHERENCE_SQL)) {
    for (const r of db.prepare(sql).all() as { id: string }[]) out.push(`${rule}:${r.id}`);
  }
  return out;
}

// ---- M08 fixture-v8 (M08_PLAN.md §E.1–§E.2; IC-M8-5; AUTH-M08-B1 T2) ------------------------------

/** ISO-8601 UTC with milliseconds, as produced by Date#toISOString. */
const ISO_MS = "'[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T[0-9][0-9]:[0-9][0-9]:[0-9][0-9].[0-9][0-9][0-9]Z'";
const H = '[0-9a-f]';
/** A lowercase UUID v4 (the client message id). */
const UUID4 = `'${H.repeat(8)}-${H.repeat(4)}-4${H.repeat(3)}-[89ab]${H.repeat(3)}-${H.repeat(12)}'`;
/** SQL: the persona is a login-capable account (NULL-safe: a missing persona is not an account). */
const ACCOUNT = (x: string) => `(SELECT kind FROM personas WHERE id = ${x}) IS 'account'`;
/**
 * SQL: `acct` is a STORED participant of thread `th` — a social member, or a booking's stored companion,
 * requester or recipient self-account. STRUCTURAL ONLY: this is not live authorization (manager
 * revocation, restriction, blocks and phases are checked by the trusted store; L-M8-10).
 */
const STORED_MEMBER = (th: string, acct: string) =>
  `EXISTS (SELECT 1 FROM threads t WHERE t.id = ${th} AND (
     (t.kind = 'social' AND ${acct} IN (t.member_lo, t.member_hi))
     OR (t.kind = 'booking' AND EXISTS (SELECT 1 FROM bookings b JOIN recipient_profiles r ON r.id = b.recipient_id
          WHERE b.id = t.booking_id AND (${acct} IN (b.companion_account_id, b.requester_account_id) OR ${acct} IS r.self_account_id)))))`;
const MAX_SEQ = (th: string) => `(SELECT coalesce(max(seq), 0) FROM messages WHERE thread_id = ${th})`;

/**
 * M08 fixture-v8 schema (applied after V7). Six STRICT tables; every M08 index and trigger is defined on
 * an M08 table. Every compound CHECK and every trigger condition is wrapped in coalesce(…) so that a
 * NULL-valued expression FAILS instead of silently passing (a NULL CHECK passes and a NULL trigger WHEN
 * does not fire in SQLite). Every insert guard rejects a row that conflicts on ANY unique key (primary, UNIQUE
 * or partial-unique), so INSERT OR REPLACE can never silently delete a row (its implicit delete fires no
 * delete guard while recursive_triggers is off; B1 code review finding 1). Deletes happen only
 * under the fixture-reset lock. The social thread → request-message key is DEFERRED: a social thread
 * cannot commit without its seq-1 request message (IC-M8-5).
 */
export const V8_SCHEMA = `
CREATE TABLE IF NOT EXISTS member_handles (
  account_id TEXT NOT NULL PRIMARY KEY REFERENCES personas(id),
  handle     TEXT NOT NULL UNIQUE CHECK (handle GLOB 'mb-${HEX16}')
) STRICT;
CREATE TABLE IF NOT EXISTS threads (
  id                   TEXT NOT NULL PRIMARY KEY CHECK (id GLOB 'th-${HEX16}'),
  kind                 TEXT NOT NULL CHECK (kind IN ('social', 'booking')),
  member_lo            TEXT REFERENCES personas(id),
  member_hi            TEXT REFERENCES personas(id),
  requester_account_id TEXT REFERENCES personas(id),
  state                TEXT CHECK (state IS NULL OR state IN ${sqlIn(SOCIAL_STATES)}),
  decided_by           TEXT REFERENCES personas(id),
  decided_at           TEXT CHECK (decided_at IS NULL OR decided_at GLOB ${ISO_MS}),
  request_seq          INTEGER CHECK (request_seq IS NULL OR request_seq = 1),
  booking_id           TEXT UNIQUE REFERENCES bookings(id),
  version              INTEGER NOT NULL CHECK (version >= 1),
  created_at           TEXT NOT NULL CHECK (created_at GLOB ${ISO_MS}),
  updated_at           TEXT NOT NULL CHECK (updated_at GLOB ${ISO_MS}),
  CHECK (coalesce(updated_at >= created_at, 0)),
  CHECK (coalesce(CASE kind
    WHEN 'social' THEN member_lo IS NOT NULL AND member_hi IS NOT NULL AND member_lo < member_hi
      AND requester_account_id IS NOT NULL AND requester_account_id IN (member_lo, member_hi)
      AND state IS NOT NULL AND request_seq IS NOT NULL AND booking_id IS NULL
      AND (CASE WHEN state = 'requested' THEN decided_by IS NULL AND decided_at IS NULL
                ELSE decided_by IS NOT NULL AND decided_at IS NOT NULL END)
      AND (decided_by IS NULL OR (decided_by IN (member_lo, member_hi) AND decided_by <> requester_account_id))
      AND (decided_at IS NULL OR decided_at >= created_at)
    WHEN 'booking' THEN booking_id IS NOT NULL AND member_lo IS NULL AND member_hi IS NULL AND requester_account_id IS NULL
      AND state IS NULL AND decided_by IS NULL AND decided_at IS NULL AND request_seq IS NULL AND version = 1
    ELSE 0 END, 0)),
  FOREIGN KEY (id, request_seq) REFERENCES messages(thread_id, seq) DEFERRABLE INITIALLY DEFERRED
) STRICT;
CREATE UNIQUE INDEX IF NOT EXISTS one_social_thread_per_pair ON threads (member_lo, member_hi) WHERE kind = 'social';
CREATE TABLE IF NOT EXISTS messages (
  id                TEXT NOT NULL PRIMARY KEY CHECK (id GLOB 'ms-${HEX16}'),
  thread_id         TEXT NOT NULL REFERENCES threads(id),
  seq               INTEGER NOT NULL CHECK (seq BETWEEN 1 AND ${SEQ_MAX}),
  sender_account_id TEXT NOT NULL REFERENCES personas(id),
  body              TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND ${BODY_MAX_CHARS} AND instr(body, char(13)) = 0 AND instr(CAST(body AS BLOB), x'00') = 0),
  client_msg_id     TEXT NOT NULL CHECK (client_msg_id GLOB ${UUID4}),
  created_at        TEXT NOT NULL CHECK (created_at GLOB ${ISO_MS}),
  UNIQUE (thread_id, seq),
  UNIQUE (sender_account_id, client_msg_id)
) STRICT;
CREATE TABLE IF NOT EXISTS thread_reads (
  thread_id     TEXT NOT NULL REFERENCES threads(id),
  account_id    TEXT NOT NULL REFERENCES personas(id),
  last_read_seq INTEGER NOT NULL CHECK (last_read_seq BETWEEN 0 AND ${SEQ_MAX}),
  updated_at    TEXT NOT NULL CHECK (updated_at GLOB ${ISO_MS}),
  PRIMARY KEY (thread_id, account_id)
) STRICT;
CREATE TABLE IF NOT EXISTS blocks (
  id                 TEXT NOT NULL PRIMARY KEY CHECK (id GLOB 'bl-${HEX16}'),
  blocker_account_id TEXT NOT NULL REFERENCES personas(id),
  blocked_account_id TEXT NOT NULL REFERENCES personas(id),
  created_at         TEXT NOT NULL CHECK (created_at GLOB ${ISO_MS}),
  lifted_at          TEXT CHECK (lifted_at IS NULL OR lifted_at GLOB ${ISO_MS}),
  CHECK (blocker_account_id <> blocked_account_id),
  CHECK (coalesce(lifted_at IS NULL OR lifted_at >= created_at, 0))
) STRICT;
CREATE UNIQUE INDEX IF NOT EXISTS one_active_block ON blocks (blocker_account_id, blocked_account_id) WHERE lifted_at IS NULL;
CREATE TABLE IF NOT EXISTS message_reports (
  id                  TEXT NOT NULL PRIMARY KEY CHECK (id GLOB 'mr-${HEX16}'),
  message_id          TEXT NOT NULL REFERENCES messages(id),
  reporter_account_id TEXT NOT NULL REFERENCES personas(id),
  category            TEXT NOT NULL CHECK (category IN ${sqlIn(REPORT_CATEGORIES)}),
  status              TEXT NOT NULL CHECK (status IN ${sqlIn(REPORT_STATUSES)}),
  outcome             TEXT CHECK (outcome IS NULL OR outcome IN ${sqlIn(REPORT_OUTCOMES)}),
  closed_by           TEXT REFERENCES personas(id),
  created_at          TEXT NOT NULL CHECK (created_at GLOB ${ISO_MS}),
  closed_at           TEXT CHECK (closed_at IS NULL OR closed_at GLOB ${ISO_MS}),
  UNIQUE (message_id, reporter_account_id),
  CHECK (coalesce(CASE WHEN status = 'closed' THEN outcome IS NOT NULL AND closed_by IS NOT NULL AND closed_at IS NOT NULL
                       ELSE outcome IS NULL AND closed_by IS NULL AND closed_at IS NULL END, 0)),
  CHECK (coalesce(closed_at IS NULL OR closed_at >= created_at, 0))
) STRICT;

CREATE TRIGGER IF NOT EXISTS mh_insert_guard BEFORE INSERT ON member_handles
  WHEN coalesce(EXISTS (SELECT 1 FROM member_handles WHERE account_id = NEW.account_id OR handle = NEW.handle)
    OR NOT ${ACCOUNT('NEW.account_id')}, 1)
  BEGIN SELECT RAISE(ABORT, 'invalid member handle'); END;
CREATE TRIGGER IF NOT EXISTS mh_no_update BEFORE UPDATE ON member_handles
  BEGIN SELECT RAISE(ABORT, 'member_handles is immutable'); END;
CREATE TRIGGER IF NOT EXISTS mh_delete_guard BEFORE DELETE ON member_handles
  WHEN NOT ${RESET_LOCK_HELD}
  BEGIN SELECT RAISE(ABORT, 'member_handles is deleted only by the fixture reset'); END;

CREATE TRIGGER IF NOT EXISTS th_insert_guard BEFORE INSERT ON threads
  WHEN coalesce(EXISTS (SELECT 1 FROM threads WHERE id = NEW.id)
    OR EXISTS (SELECT 1 FROM threads WHERE booking_id = NEW.booking_id)
    OR EXISTS (SELECT 1 FROM threads WHERE kind = 'social' AND NEW.kind = 'social' AND member_lo = NEW.member_lo AND member_hi = NEW.member_hi)
    OR NEW.version IS NOT 1 OR NEW.created_at IS NOT NEW.updated_at
    OR (NEW.kind = 'social' AND (NEW.state IS NOT 'requested' OR NOT ${ACCOUNT('NEW.member_lo')} OR NOT ${ACCOUNT('NEW.member_hi')}))
    OR (NEW.kind = 'booking' AND NOT EXISTS (SELECT 1 FROM bookings WHERE id = NEW.booking_id)), 1)
  BEGIN SELECT RAISE(ABORT, 'invalid thread'); END;
CREATE TRIGGER IF NOT EXISTS th_update_guard BEFORE UPDATE ON threads
  WHEN NOT coalesce(
    NEW.id = OLD.id AND NEW.kind = OLD.kind AND OLD.kind = 'social'
    AND NEW.member_lo = OLD.member_lo AND NEW.member_hi = OLD.member_hi AND NEW.requester_account_id = OLD.requester_account_id
    AND NEW.request_seq IS OLD.request_seq AND NEW.booking_id IS NULL AND NEW.created_at = OLD.created_at
    AND NEW.version = OLD.version + 1 AND NEW.updated_at >= OLD.updated_at AND NEW.decided_at IS NEW.updated_at
    AND ((OLD.state = 'requested' AND NEW.state IN ('accepted', 'declined'))
      OR (OLD.state = 'declined' AND NEW.state = 'accepted' AND NEW.decided_by = OLD.decided_by))
    AND EXISTS (SELECT 1 FROM messages m WHERE m.thread_id = OLD.id AND m.seq = 1 AND m.sender_account_id = OLD.requester_account_id), 0)
  BEGIN SELECT RAISE(ABORT, 'a thread changes only by a legal request transition'); END;
CREATE TRIGGER IF NOT EXISTS th_delete_guard BEFORE DELETE ON threads
  WHEN NOT ${RESET_LOCK_HELD}
  BEGIN SELECT RAISE(ABORT, 'threads are deleted only by the fixture reset'); END;

CREATE TRIGGER IF NOT EXISTS msg_insert_guard BEFORE INSERT ON messages
  WHEN coalesce(EXISTS (SELECT 1 FROM messages WHERE id = NEW.id)
    OR EXISTS (SELECT 1 FROM messages WHERE thread_id = NEW.thread_id AND seq = NEW.seq)
    OR EXISTS (SELECT 1 FROM messages WHERE sender_account_id = NEW.sender_account_id AND client_msg_id = NEW.client_msg_id)
    OR NOT ${ACCOUNT('NEW.sender_account_id')}
    OR NEW.seq IS NOT ${MAX_SEQ('NEW.thread_id')} + 1
    OR NEW.created_at < coalesce((SELECT max(created_at) FROM messages WHERE thread_id = NEW.thread_id), '')
    OR NOT EXISTS (SELECT 1 FROM threads t WHERE t.id = NEW.thread_id AND NEW.created_at >= t.created_at AND (
      (t.kind = 'social' AND (
         (NEW.seq = 1 AND t.state = 'requested' AND NEW.sender_account_id = t.requester_account_id)
         OR (NEW.seq > 1 AND t.state = 'accepted' AND NEW.sender_account_id IN (t.member_lo, t.member_hi))))
      OR (t.kind = 'booking' AND EXISTS (SELECT 1 FROM bookings b JOIN recipient_profiles r ON r.id = b.recipient_id
           WHERE b.id = t.booking_id AND b.status IN ('pending', 'confirmed')
             AND (NEW.sender_account_id = b.companion_account_id OR NEW.sender_account_id IS r.self_account_id
               OR (NEW.sender_account_id = b.requester_account_id AND ${REL_SQL('b.id')})))))), 1)
  BEGIN SELECT RAISE(ABORT, 'invalid message'); END;
CREATE TRIGGER IF NOT EXISTS msg_no_update BEFORE UPDATE ON messages
  BEGIN SELECT RAISE(ABORT, 'messages are append-only'); END;
CREATE TRIGGER IF NOT EXISTS msg_delete_guard BEFORE DELETE ON messages
  WHEN NOT ${RESET_LOCK_HELD}
  BEGIN SELECT RAISE(ABORT, 'messages are deleted only by the fixture reset'); END;

CREATE TRIGGER IF NOT EXISTS tr_insert_guard BEFORE INSERT ON thread_reads
  WHEN coalesce(EXISTS (SELECT 1 FROM thread_reads WHERE thread_id = NEW.thread_id AND account_id = NEW.account_id)
    OR NOT ${ACCOUNT('NEW.account_id')}
    OR NEW.last_read_seq > ${MAX_SEQ('NEW.thread_id')}
    OR NOT ${STORED_MEMBER('NEW.thread_id', 'NEW.account_id')}, 1)
  BEGIN SELECT RAISE(ABORT, 'invalid read marker'); END;
CREATE TRIGGER IF NOT EXISTS tr_update_guard BEFORE UPDATE ON thread_reads
  WHEN NOT coalesce(NEW.thread_id = OLD.thread_id AND NEW.account_id = OLD.account_id
    AND NEW.last_read_seq >= OLD.last_read_seq AND NEW.last_read_seq <= ${MAX_SEQ('NEW.thread_id')}
    AND NEW.updated_at >= OLD.updated_at, 0)
  BEGIN SELECT RAISE(ABORT, 'a read marker only moves forward'); END;
CREATE TRIGGER IF NOT EXISTS tr_delete_guard BEFORE DELETE ON thread_reads
  WHEN NOT ${RESET_LOCK_HELD}
  BEGIN SELECT RAISE(ABORT, 'thread_reads is deleted only by the fixture reset'); END;

CREATE TRIGGER IF NOT EXISTS bl_insert_guard BEFORE INSERT ON blocks
  WHEN coalesce(EXISTS (SELECT 1 FROM blocks WHERE id = NEW.id)
    OR EXISTS (SELECT 1 FROM blocks WHERE blocker_account_id = NEW.blocker_account_id AND blocked_account_id = NEW.blocked_account_id AND lifted_at IS NULL)
    OR NEW.lifted_at IS NOT NULL
    OR NOT ${ACCOUNT('NEW.blocker_account_id')} OR NOT ${ACCOUNT('NEW.blocked_account_id')}, 1)
  BEGIN SELECT RAISE(ABORT, 'invalid block'); END;
CREATE TRIGGER IF NOT EXISTS bl_update_guard BEFORE UPDATE ON blocks
  WHEN NOT coalesce(NEW.id = OLD.id AND NEW.blocker_account_id = OLD.blocker_account_id
    AND NEW.blocked_account_id = OLD.blocked_account_id AND NEW.created_at = OLD.created_at
    AND OLD.lifted_at IS NULL AND NEW.lifted_at IS NOT NULL, 0)
  BEGIN SELECT RAISE(ABORT, 'a block is only ever lifted, once'); END;
CREATE TRIGGER IF NOT EXISTS bl_delete_guard BEFORE DELETE ON blocks
  WHEN NOT ${RESET_LOCK_HELD}
  BEGIN SELECT RAISE(ABORT, 'blocks are deleted only by the fixture reset'); END;

CREATE TRIGGER IF NOT EXISTS mr_insert_guard BEFORE INSERT ON message_reports
  WHEN coalesce(EXISTS (SELECT 1 FROM message_reports WHERE id = NEW.id)
    OR EXISTS (SELECT 1 FROM message_reports WHERE message_id = NEW.message_id AND reporter_account_id = NEW.reporter_account_id)
    OR NEW.status IS NOT 'open'
    OR NOT ${ACCOUNT('NEW.reporter_account_id')}
    OR NOT EXISTS (SELECT 1 FROM messages m WHERE m.id = NEW.message_id AND m.sender_account_id <> NEW.reporter_account_id
                   AND NEW.created_at >= m.created_at AND ${STORED_MEMBER('m.thread_id', 'NEW.reporter_account_id')}), 1)
  BEGIN SELECT RAISE(ABORT, 'invalid message report'); END;
CREATE TRIGGER IF NOT EXISTS mr_update_guard BEFORE UPDATE ON message_reports
  WHEN NOT coalesce(NEW.id = OLD.id AND NEW.message_id = OLD.message_id AND NEW.reporter_account_id = OLD.reporter_account_id
    AND NEW.category = OLD.category AND NEW.created_at = OLD.created_at
    AND OLD.status = 'open' AND NEW.status = 'closed'
    AND ${ACCOUNT('NEW.closed_by')}
    AND EXISTS (SELECT 1 FROM role_grants g WHERE g.persona_id = NEW.closed_by AND g.role = 'moderator')
    AND NEW.closed_by <> NEW.reporter_account_id
    AND NEW.closed_by <> (SELECT sender_account_id FROM messages WHERE id = NEW.message_id), 0)
  BEGIN SELECT RAISE(ABORT, 'a message report is closed once, by a moderator who is neither party'); END;
CREATE TRIGGER IF NOT EXISTS mr_delete_guard BEFORE DELETE ON message_reports
  WHEN NOT ${RESET_LOCK_HELD}
  BEGIN SELECT RAISE(ABORT, 'message_reports is deleted only by the fixture reset'); END;
`;

/** Names of every M08 index and trigger (all on M08 tables). */
export const V8_OBJECTS = [
  'one_social_thread_per_pair',
  'one_active_block',
  'mh_insert_guard',
  'mh_no_update',
  'mh_delete_guard',
  'th_insert_guard',
  'th_update_guard',
  'th_delete_guard',
  'msg_insert_guard',
  'msg_no_update',
  'msg_delete_guard',
  'tr_insert_guard',
  'tr_update_guard',
  'tr_delete_guard',
  'bl_insert_guard',
  'bl_update_guard',
  'bl_delete_guard',
  'mr_insert_guard',
  'mr_update_guard',
  'mr_delete_guard',
] as const;

/** Applies the fixture-v8 layer on top of an exact fixture-v7 schema (nothing earlier is replaced). */
export function applyV8Schema(db: DatabaseSync): void {
  db.exec(V8_SCHEMA);
}

/**
 * M08_COHERENCE_SQL (M08_PLAN.md §E.2; IC-M8-5): cross-row M08 invariants, run on every open and after
 * every reset. Each query returns the offending ids; empty everywhere = coherent.
 */
export const M08_COHERENCE_SQL: Readonly<Record<string, string>> = {
  social_thread_without_request_message: `SELECT t.id AS id FROM threads t WHERE t.kind = 'social' AND NOT EXISTS (
     SELECT 1 FROM messages m WHERE m.thread_id = t.id AND m.seq = 1 AND m.sender_account_id = t.requester_account_id)`,
  message_seq_gap: `SELECT m.thread_id AS id FROM messages m GROUP BY m.thread_id HAVING max(m.seq) <> count(*)`,
  social_message_while_not_accepted: `SELECT m.id AS id FROM messages m JOIN threads t ON t.id = m.thread_id
     WHERE t.kind = 'social' AND m.seq > 1 AND t.state IS NOT 'accepted'`,
  booking_thread_without_booking: `SELECT t.id AS id FROM threads t WHERE t.kind = 'booking' AND NOT EXISTS (SELECT 1 FROM bookings b WHERE b.id = t.booking_id)`,
  read_beyond_last_message: `SELECT r.thread_id || '/' || r.account_id AS id FROM thread_reads r
     WHERE r.last_read_seq > (SELECT coalesce(max(seq), 0) FROM messages m WHERE m.thread_id = r.thread_id)`,
  read_by_non_member: `SELECT r.thread_id || '/' || r.account_id AS id FROM thread_reads r WHERE NOT ${STORED_MEMBER('r.thread_id', 'r.account_id')}`,
  report_by_non_member_or_sender: `SELECT x.id AS id FROM message_reports x JOIN messages m ON m.id = x.message_id
     WHERE x.reporter_account_id = m.sender_account_id OR NOT ${STORED_MEMBER('m.thread_id', 'x.reporter_account_id')}`,
  account_without_handle: `SELECT p.id AS id FROM personas p WHERE p.kind = 'account' AND NOT EXISTS (SELECT 1 FROM member_handles h WHERE h.account_id = p.id)`,
  handle_for_non_account: `SELECT h.account_id AS id FROM member_handles h WHERE NOT ${ACCOUNT('h.account_id')}`,
};

/** Every M08 coherence violation, as `rule:id` strings (empty = coherent). */
export function m08CoherenceProblems(db: DatabaseSync): string[] {
  const out: string[] = [];
  for (const [rule, sql] of Object.entries(M08_COHERENCE_SQL)) {
    for (const r of db.prepare(sql).all() as { id: string }[]) out.push(`${rule}:${r.id}`);
  }
  return out;
}

// ---- M09 fixture-v9 (M09_PLAN.md §E.1–§E.3; OD-M9-29; AUTH-M09-B1 T2) ----------------------------------

const ACTIVE_ACCOUNT = (x: string) => `(${ACCOUNT(x)} AND (SELECT status FROM account_status WHERE persona_id = ${x}) IS 'active')`;
const IS_MODERATOR = (x: string) => `EXISTS (SELECT 1 FROM role_grants g WHERE g.persona_id = ${x} AND g.role = 'moderator')`;
const KINDS_JSON = sqlIn(['["photo"]', '["video"]', '["photo","video"]']);
const POST_READABLE = (p: string) => `EXISTS (SELECT 1 FROM community_posts cp WHERE cp.id = ${p} AND cp.status = 'visible' AND cp.media_withdrawn_at IS NULL)`;
/** SQL: a JSON array of rule ids that holds only storable (review-tier) ids — never a prohibited one. */
const BAD_RULE_IDS = (col: string) => `EXISTS (SELECT 1 FROM json_each(${col}) j WHERE j.type IS NOT 'text' OR j.value NOT IN ${sqlIn(STORABLE_RULE_IDS)})`;
const TEXT_OK = (col: string, max: number) =>
  `length(${col}) BETWEEN 1 AND ${max} AND instr(${col}, char(13)) = 0 AND instr(CAST(${col} AS BLOB), x'00') = 0`;
/** SQL: the author of the post or comment target (two-key target pattern). */
const TARGET_AUTHOR = (post: string, comment: string) =>
  `coalesce((SELECT author_account_id FROM community_posts WHERE id = ${post}), (SELECT author_account_id FROM post_comments WHERE id = ${comment}))`;
const TARGET_VERSION = (post: string, comment: string) =>
  `coalesce((SELECT version FROM community_posts WHERE id = ${post}), (SELECT version FROM post_comments WHERE id = ${comment}))`;
const TARGET_STATUS = (post: string, comment: string) =>
  `coalesce((SELECT status FROM community_posts WHERE id = ${post}), (SELECT status FROM post_comments WHERE id = ${comment}))`;
const TARGET_CREATED = (post: string, comment: string) =>
  `coalesce((SELECT created_at FROM community_posts WHERE id = ${post}), (SELECT created_at FROM post_comments WHERE id = ${comment}))`;
/** SQL: some asset of the post's CURRENT revision is pinned by authorization `auth`. */
const CURRENT_MEDIA_PINNED_BY = (post: string, auth: string) =>
  `EXISTS (SELECT 1 FROM post_media pm JOIN community_posts cp ON cp.id = pm.post_id AND pm.rev = cp.current_rev
     JOIN media_authorization_assets x ON x.asset_id = pm.asset_id WHERE pm.post_id = ${post} AND x.authorization_id = ${auth})`;
/** SQL CHECK per notification kind (final clarification 2): actor and target columns by kind. */
const NOTIFICATION_SHAPE = `CASE kind ${SOCIAL_KINDS.map((k) => {
  const actor = ACTORLESS_KINDS.includes(k) ? 'actor_account_id IS NULL' : 'actor_account_id IS NOT NULL';
  const target = {
    post: 'post_id IS NOT NULL AND comment_id IS NULL',
    post_and_comment: 'post_id IS NOT NULL AND comment_id IS NOT NULL',
    none: 'post_id IS NULL AND comment_id IS NULL',
    post_or_comment: '(post_id IS NULL) <> (comment_id IS NULL)',
  }[KIND_SHAPE[k]];
  return `WHEN '${k}' THEN ${actor} AND ${target}`;
}).join(' ')} ELSE 0 END`;

/**
 * M09 fixture-v9 schema (applied after V8). Fifteen STRICT tables; every M09 index and trigger is defined on
 * an M09 table, so the v7 and v8 checks skip exactly these (M09_OWNED) and v9SchemaProblems owns them closed
 * world. Same conventions as V8_SCHEMA: every compound condition is NULL-safe (coalesce), every insert guard
 * rejects a conflict on ANY unique key (INSERT OR REPLACE can never silently delete), update guards admit
 * only legal transitions, and rows are deleted only under the fixture-reset lock. The catalogue tables are
 * inserted only under the lock (seed, migration and reset take it for that step). Moderator transitions of
 * posts and comments are bound to an append-only content_decisions row for the target's OLD version.
 * STRUCTURAL ONLY: live authorization, restriction, blocks, conflict of interest and rate limits are the
 * trusted store's job (Batch 2).
 */
/**
 * The catalogue tables accept rows only while the fixture-reset lock is held (reset) or while the
 * transaction-scoped seed marker exists (fresh seed and migration; written and removed by
 * insertCommunityRows inside the caller's transaction, never committed; a committed marker is refused on
 * open by the M09 coherence rule catalogue_seed_marker_left). Only the guarded reset inserts the lock.
 */
export const CATALOGUE_SEED_META_KEY = 'm09_catalogue_seed';
const CATALOGUE_WRITE = `(${RESET_LOCK_HELD} OR EXISTS (SELECT 1 FROM meta WHERE key = '${CATALOGUE_SEED_META_KEY}'))`;

export const V9_SCHEMA = `
CREATE TABLE IF NOT EXISTS media_assets (
  id                   TEXT NOT NULL PRIMARY KEY CHECK (id GLOB 'ma-${HEX16}'),
  kind                 TEXT NOT NULL CHECK (kind IN ${sqlIn(MEDIA_KINDS)}),
  depicts_identifiable INTEGER NOT NULL CHECK (depicts_identifiable IN (0, 1))
) STRICT;
CREATE TABLE IF NOT EXISTS media_asset_subjects (
  asset_id     TEXT NOT NULL REFERENCES media_assets(id),
  recipient_id TEXT NOT NULL REFERENCES recipient_profiles(id),
  PRIMARY KEY (asset_id, recipient_id)
) STRICT;
CREATE TABLE IF NOT EXISTS media_authorizations (
  id                    TEXT NOT NULL PRIMARY KEY CHECK (id GLOB 'pa-${HEX16}'),
  recipient_id          TEXT NOT NULL REFERENCES recipient_profiles(id),
  publisher_account_id  TEXT NOT NULL REFERENCES personas(id),
  kinds                 TEXT NOT NULL CHECK (kinds IN ${KINDS_JSON}),
  visibility_scope      TEXT NOT NULL CHECK (visibility_scope = '${VISIBILITY_SCOPE}'),
  media_scope           TEXT NOT NULL CHECK (media_scope IN ${sqlIn(MEDIA_SCOPES)}),
  asset_count           INTEGER NOT NULL CHECK (asset_count >= 1),
  status                TEXT NOT NULL CHECK (status IN ${sqlIn(AUTH_STATUSES)}),
  granted_via           TEXT NOT NULL CHECK (granted_via IN ${sqlIn(GRANTED_VIA)}),
  grantor_account_id    TEXT REFERENCES personas(id),
  client_id             TEXT NOT NULL UNIQUE CHECK (client_id GLOB ${UUID4}),
  revoked_via           TEXT CHECK (revoked_via IS NULL OR revoked_via IN ${sqlIn(REVOKED_VIA)}),
  revoked_by_account_id TEXT REFERENCES personas(id),
  granted_at            TEXT NOT NULL CHECK (granted_at GLOB ${ISO_MS}),
  revoked_at            TEXT CHECK (revoked_at IS NULL OR revoked_at GLOB ${ISO_MS}),
  version               INTEGER NOT NULL CHECK (version IN (1, 2)),
  mock_evidence         TEXT NOT NULL CHECK (mock_evidence = '${MOCK_EVIDENCE_LABEL}'),
  CHECK (coalesce(CASE status
    WHEN 'active' THEN revoked_via IS NULL AND revoked_by_account_id IS NULL AND revoked_at IS NULL AND version = 1
    ELSE revoked_via IS NOT NULL AND revoked_at IS NOT NULL AND revoked_at >= granted_at AND version = 2 END, 0)),
  CHECK (coalesce((granted_via = 'recipient_self') = (grantor_account_id IS NOT NULL), 0)),
  CHECK (coalesce(revoked_via IS NULL OR (revoked_via = 'ops_simulated_recipient') = (revoked_by_account_id IS NULL), 0))
) STRICT;
CREATE UNIQUE INDEX IF NOT EXISTS one_active_media_authorization ON media_authorizations (recipient_id, publisher_account_id) WHERE status = 'active';
CREATE TABLE IF NOT EXISTS media_authorization_assets (
  authorization_id TEXT NOT NULL REFERENCES media_authorizations(id),
  asset_id         TEXT NOT NULL REFERENCES media_assets(id),
  PRIMARY KEY (authorization_id, asset_id)
) STRICT;
CREATE TABLE IF NOT EXISTS community_posts (
  id                 TEXT NOT NULL PRIMARY KEY CHECK (id GLOB 'po-${HEX16}'),
  author_account_id  TEXT NOT NULL REFERENCES personas(id),
  status             TEXT NOT NULL CHECK (status IN ${sqlIn(POST_STATUSES)}),
  media_withdrawn_at TEXT CHECK (media_withdrawn_at IS NULL OR media_withdrawn_at GLOB ${ISO_MS}),
  version            INTEGER NOT NULL CHECK (version >= 1),
  current_rev        INTEGER NOT NULL CHECK (current_rev >= 1),
  client_id          TEXT NOT NULL CHECK (client_id GLOB ${UUID4}),
  created_at         TEXT NOT NULL CHECK (created_at GLOB ${ISO_MS}),
  published_at       TEXT NOT NULL CHECK (published_at GLOB ${ISO_MS}),
  updated_at         TEXT NOT NULL CHECK (updated_at GLOB ${ISO_MS}),
  UNIQUE (author_account_id, client_id),
  CHECK (coalesce(published_at = created_at AND updated_at >= created_at, 0)),
  CHECK (coalesce(media_withdrawn_at IS NULL OR media_withdrawn_at >= created_at, 0)),
  FOREIGN KEY (id, current_rev) REFERENCES post_revisions(post_id, rev) DEFERRABLE INITIALLY DEFERRED
) STRICT;
CREATE TABLE IF NOT EXISTS post_revisions (
  post_id       TEXT NOT NULL REFERENCES community_posts(id),
  rev           INTEGER NOT NULL CHECK (rev >= 1),
  body          TEXT NOT NULL CHECK (${TEXT_OK('body', POST_BODY_MAX)}),
  outcome       TEXT NOT NULL CHECK (outcome IN ${sqlIn(STORED_OUTCOMES)}),
  rule_ids      TEXT NOT NULL CHECK (json_valid(rule_ids) AND json_type(rule_ids) = 'array'),
  rules_version TEXT NOT NULL CHECK (rules_version = '${COMMUNITY_SCREENING_VERSION}'),
  media_count   INTEGER NOT NULL CHECK (media_count BETWEEN 0 AND ${POST_MEDIA_MAX}),
  created_at    TEXT NOT NULL CHECK (created_at GLOB ${ISO_MS}),
  PRIMARY KEY (post_id, rev),
  CHECK (coalesce((outcome = 'pass') = (rule_ids = '[]'), 0))
) STRICT;
CREATE TABLE IF NOT EXISTS post_media (
  post_id  TEXT NOT NULL,
  rev      INTEGER NOT NULL,
  position INTEGER NOT NULL CHECK (position BETWEEN 0 AND ${POST_MEDIA_MAX - 1}),
  asset_id TEXT NOT NULL REFERENCES media_assets(id),
  PRIMARY KEY (post_id, rev, position),
  UNIQUE (post_id, rev, asset_id),
  FOREIGN KEY (post_id, rev) REFERENCES post_revisions(post_id, rev)
) STRICT;
CREATE TABLE IF NOT EXISTS post_comments (
  id                TEXT NOT NULL PRIMARY KEY CHECK (id GLOB 'co-${HEX16}'),
  post_id           TEXT NOT NULL REFERENCES community_posts(id),
  parent_id         TEXT REFERENCES post_comments(id),
  author_account_id TEXT NOT NULL REFERENCES personas(id),
  body              TEXT NOT NULL CHECK (${TEXT_OK('body', COMMENT_BODY_MAX)}),
  status            TEXT NOT NULL CHECK (status IN ${sqlIn(COMMENT_STATUSES)}),
  version           INTEGER NOT NULL CHECK (version >= 1),
  outcome           TEXT NOT NULL CHECK (outcome IN ${sqlIn(STORED_OUTCOMES)}),
  rule_ids          TEXT NOT NULL CHECK (json_valid(rule_ids) AND json_type(rule_ids) = 'array'),
  rules_version     TEXT NOT NULL CHECK (rules_version = '${COMMUNITY_SCREENING_VERSION}'),
  client_id         TEXT NOT NULL CHECK (client_id GLOB ${UUID4}),
  created_at        TEXT NOT NULL CHECK (created_at GLOB ${ISO_MS}),
  updated_at        TEXT NOT NULL CHECK (updated_at GLOB ${ISO_MS}),
  UNIQUE (author_account_id, client_id),
  CHECK (coalesce(parent_id IS NULL OR parent_id <> id, 0)),
  CHECK (coalesce(updated_at >= created_at, 0)),
  CHECK (coalesce((outcome = 'pass') = (rule_ids = '[]'), 0))
) STRICT;
CREATE TABLE IF NOT EXISTS post_likes (
  post_id    TEXT NOT NULL REFERENCES community_posts(id),
  account_id TEXT NOT NULL REFERENCES personas(id),
  active     INTEGER NOT NULL CHECK (active IN (0, 1)),
  updated_at TEXT NOT NULL CHECK (updated_at GLOB ${ISO_MS}),
  PRIMARY KEY (post_id, account_id)
) STRICT;
CREATE TABLE IF NOT EXISTS member_follows (
  follower_id TEXT NOT NULL REFERENCES personas(id),
  followee_id TEXT NOT NULL REFERENCES personas(id),
  active      INTEGER NOT NULL CHECK (active IN (0, 1)),
  updated_at  TEXT NOT NULL CHECK (updated_at GLOB ${ISO_MS}),
  PRIMARY KEY (follower_id, followee_id),
  CHECK (follower_id <> followee_id)
) STRICT;
CREATE TABLE IF NOT EXISTS content_reports (
  id                  TEXT NOT NULL PRIMARY KEY CHECK (id GLOB 'cr-${HEX16}'),
  target_post_id      TEXT REFERENCES community_posts(id),
  target_comment_id   TEXT REFERENCES post_comments(id),
  reporter_account_id TEXT NOT NULL REFERENCES personas(id),
  category            TEXT NOT NULL CHECK (category IN ${sqlIn(CONTENT_REPORT_CATEGORIES)}),
  status              TEXT NOT NULL CHECK (status IN ${sqlIn(CONTENT_REPORT_STATUSES)}),
  client_id           TEXT NOT NULL CHECK (client_id GLOB ${UUID4}),
  created_at          TEXT NOT NULL CHECK (created_at GLOB ${ISO_MS}),
  closed_at           TEXT CHECK (closed_at IS NULL OR closed_at GLOB ${ISO_MS}),
  closed_by           TEXT REFERENCES personas(id),
  outcome             TEXT CHECK (outcome IS NULL OR outcome IN ${sqlIn(CONTENT_REPORT_OUTCOMES)}),
  UNIQUE (reporter_account_id, client_id),
  CHECK ((target_post_id IS NULL) <> (target_comment_id IS NULL)),
  CHECK (coalesce(CASE WHEN status = 'closed' THEN outcome IS NOT NULL AND closed_by IS NOT NULL AND closed_at IS NOT NULL
                       ELSE outcome IS NULL AND closed_by IS NULL AND closed_at IS NULL END, 0)),
  CHECK (coalesce(closed_at IS NULL OR closed_at >= created_at, 0))
) STRICT;
CREATE UNIQUE INDEX IF NOT EXISTS one_open_post_report ON content_reports (reporter_account_id, target_post_id) WHERE status = 'open' AND target_post_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS one_open_comment_report ON content_reports (reporter_account_id, target_comment_id) WHERE status = 'open' AND target_comment_id IS NOT NULL;
CREATE TABLE IF NOT EXISTS content_decisions (
  id                   TEXT NOT NULL PRIMARY KEY CHECK (id GLOB 'cd-${HEX16}'),
  target_post_id       TEXT REFERENCES community_posts(id),
  target_comment_id    TEXT REFERENCES post_comments(id),
  target_version       INTEGER NOT NULL CHECK (target_version >= 1),
  moderator_account_id TEXT NOT NULL REFERENCES personas(id),
  action               TEXT NOT NULL CHECK (action IN ${sqlIn(MOD_ACTIONS)}),
  reason_code          TEXT CHECK (reason_code IS NULL OR reason_code IN ${sqlIn(REMOVE_REASONS)}),
  finding              TEXT CHECK (finding IS NULL OR finding IN ${sqlIn(FINDINGS)}),
  ack_codes            TEXT NOT NULL CHECK (json_valid(ack_codes) AND json_type(ack_codes) = 'array'),
  created_at           TEXT NOT NULL CHECK (created_at GLOB ${ISO_MS}),
  CHECK ((target_post_id IS NULL) <> (target_comment_id IS NULL)),
  CHECK (coalesce((action = 'remove') = (reason_code IS NOT NULL), 0)),
  CHECK (coalesce(finding IS NOT NULL OR ack_codes = '[]', 0))
) STRICT;
CREATE TABLE IF NOT EXISTS media_takedowns (
  id                 TEXT NOT NULL PRIMARY KEY CHECK (id GLOB 'tk-${HEX16}'),
  authorization_id   TEXT NOT NULL REFERENCES media_authorizations(id),
  post_id            TEXT NOT NULL REFERENCES community_posts(id),
  status_at_takedown TEXT NOT NULL CHECK (status_at_takedown IN ('visible', 'held_review', 'removed')),
  created_at         TEXT NOT NULL CHECK (created_at GLOB ${ISO_MS}),
  UNIQUE (authorization_id, post_id)
) STRICT;
CREATE TABLE IF NOT EXISTS social_notifications (
  id                   TEXT NOT NULL PRIMARY KEY CHECK (id GLOB 'sn-${HEX16}'),
  recipient_account_id TEXT NOT NULL REFERENCES personas(id),
  kind                 TEXT NOT NULL CHECK (kind IN ${sqlIn(SOCIAL_KINDS)}),
  actor_account_id     TEXT REFERENCES personas(id),
  post_id              TEXT REFERENCES community_posts(id),
  comment_id           TEXT REFERENCES post_comments(id),
  dedup_key            TEXT NOT NULL UNIQUE CHECK (length(dedup_key) BETWEEN 1 AND 200),
  created_at           TEXT NOT NULL CHECK (created_at GLOB ${ISO_MS}),
  read_at              TEXT CHECK (read_at IS NULL OR read_at GLOB ${ISO_MS}),
  CHECK (coalesce(${NOTIFICATION_SHAPE}, 0)),
  CHECK (coalesce(read_at IS NULL OR read_at >= created_at, 0)),
  CHECK (coalesce(actor_account_id IS NULL OR actor_account_id <> recipient_account_id, 0))
) STRICT;
CREATE TABLE IF NOT EXISTS notice_reads (
  notification_id TEXT NOT NULL REFERENCES mock_notifications(id),
  account_id      TEXT NOT NULL REFERENCES personas(id),
  read_at         TEXT NOT NULL CHECK (read_at GLOB ${ISO_MS}),
  PRIMARY KEY (notification_id, account_id)
) STRICT;

CREATE TRIGGER IF NOT EXISTS mas_insert_guard BEFORE INSERT ON media_assets
  WHEN coalesce(EXISTS (SELECT 1 FROM media_assets WHERE id = NEW.id) OR NOT ${CATALOGUE_WRITE}, 1)
  BEGIN SELECT RAISE(ABORT, 'media assets are catalogue data, inserted only by seed, migration or reset'); END;
CREATE TRIGGER IF NOT EXISTS mas_no_update BEFORE UPDATE ON media_assets
  BEGIN SELECT RAISE(ABORT, 'media_assets is immutable'); END;
CREATE TRIGGER IF NOT EXISTS mas_delete_guard BEFORE DELETE ON media_assets
  WHEN NOT ${RESET_LOCK_HELD}
  BEGIN SELECT RAISE(ABORT, 'media_assets is deleted only by the fixture reset'); END;

CREATE TRIGGER IF NOT EXISTS mss_insert_guard BEFORE INSERT ON media_asset_subjects
  WHEN coalesce(EXISTS (SELECT 1 FROM media_asset_subjects WHERE asset_id = NEW.asset_id AND recipient_id = NEW.recipient_id)
    OR NOT ${CATALOGUE_WRITE}
    OR (SELECT depicts_identifiable FROM media_assets WHERE id = NEW.asset_id) IS NOT 1, 1)
  BEGIN SELECT RAISE(ABORT, 'invalid media asset subject'); END;
CREATE TRIGGER IF NOT EXISTS mss_no_update BEFORE UPDATE ON media_asset_subjects
  BEGIN SELECT RAISE(ABORT, 'media_asset_subjects is immutable'); END;
CREATE TRIGGER IF NOT EXISTS mss_delete_guard BEFORE DELETE ON media_asset_subjects
  WHEN NOT ${RESET_LOCK_HELD}
  BEGIN SELECT RAISE(ABORT, 'media_asset_subjects is deleted only by the fixture reset'); END;

CREATE TRIGGER IF NOT EXISTS pa_insert_guard BEFORE INSERT ON media_authorizations
  WHEN coalesce(EXISTS (SELECT 1 FROM media_authorizations WHERE id = NEW.id OR client_id = NEW.client_id)
    OR EXISTS (SELECT 1 FROM media_authorizations WHERE recipient_id = NEW.recipient_id AND publisher_account_id = NEW.publisher_account_id AND status = 'active')
    OR NEW.status IS NOT 'active'
    OR NOT ${ACCOUNT('NEW.publisher_account_id')}
    OR NOT EXISTS (SELECT 1 FROM recipient_profiles r WHERE r.id = NEW.recipient_id AND (
      (NEW.granted_via = 'recipient_self' AND r.self_account_id IS NOT NULL AND NEW.grantor_account_id = r.self_account_id)
      OR (NEW.granted_via = 'ops_simulated_recipient' AND r.self_account_id IS NULL AND NEW.grantor_account_id IS NULL))), 1)
  BEGIN SELECT RAISE(ABORT, 'invalid media authorization'); END;
CREATE TRIGGER IF NOT EXISTS pa_update_guard BEFORE UPDATE ON media_authorizations
  WHEN NOT coalesce(NEW.id = OLD.id AND NEW.recipient_id = OLD.recipient_id AND NEW.publisher_account_id = OLD.publisher_account_id
    AND NEW.kinds = OLD.kinds AND NEW.visibility_scope = OLD.visibility_scope AND NEW.media_scope = OLD.media_scope AND NEW.asset_count = OLD.asset_count
    AND NEW.granted_via = OLD.granted_via AND NEW.grantor_account_id IS OLD.grantor_account_id AND NEW.client_id = OLD.client_id
    AND NEW.granted_at = OLD.granted_at AND NEW.mock_evidence = OLD.mock_evidence
    AND OLD.status = 'active' AND NEW.status = 'revoked' AND NEW.version = OLD.version + 1
    AND EXISTS (SELECT 1 FROM recipient_profiles r WHERE r.id = NEW.recipient_id AND (
      (NEW.revoked_via = 'recipient_self' AND r.self_account_id IS NOT NULL AND NEW.revoked_by_account_id = r.self_account_id)
      OR (NEW.revoked_via = 'ops_simulated_recipient' AND r.self_account_id IS NULL AND NEW.revoked_by_account_id IS NULL)
      OR (NEW.revoked_via = 'manager_withdrawal' AND ${ACCOUNT('NEW.revoked_by_account_id')} AND EXISTS (SELECT 1 FROM manager_authorizations m
            WHERE m.recipient_id = NEW.recipient_id AND m.manager_account_id = NEW.revoked_by_account_id AND m.status = 'active')))), 0)
  BEGIN SELECT RAISE(ABORT, 'a media authorization is only ever revoked, once, by an allowed party'); END;
CREATE TRIGGER IF NOT EXISTS pa_delete_guard BEFORE DELETE ON media_authorizations
  WHEN NOT ${RESET_LOCK_HELD}
  BEGIN SELECT RAISE(ABORT, 'media_authorizations is deleted only by the fixture reset'); END;

CREATE TRIGGER IF NOT EXISTS paa_insert_guard BEFORE INSERT ON media_authorization_assets
  WHEN coalesce(EXISTS (SELECT 1 FROM media_authorization_assets WHERE authorization_id = NEW.authorization_id AND asset_id = NEW.asset_id)
    OR NOT EXISTS (SELECT 1 FROM media_authorizations a JOIN media_asset_subjects s ON s.recipient_id = a.recipient_id
      WHERE a.id = NEW.authorization_id AND a.status = 'active' AND s.asset_id = NEW.asset_id
        AND instr(a.kinds, '"' || (SELECT kind FROM media_assets WHERE id = NEW.asset_id) || '"') > 0)
    OR (SELECT count(*) FROM media_authorization_assets WHERE authorization_id = NEW.authorization_id)
       >= (SELECT asset_count FROM media_authorizations WHERE id = NEW.authorization_id), 1)
  BEGIN SELECT RAISE(ABORT, 'an authorization pins only its declared assets depicting its recipient, of an authorized kind, while active'); END;
CREATE TRIGGER IF NOT EXISTS paa_no_update BEFORE UPDATE ON media_authorization_assets
  BEGIN SELECT RAISE(ABORT, 'media_authorization_assets is immutable'); END;
CREATE TRIGGER IF NOT EXISTS paa_delete_guard BEFORE DELETE ON media_authorization_assets
  WHEN NOT ${RESET_LOCK_HELD}
  BEGIN SELECT RAISE(ABORT, 'media_authorization_assets is deleted only by the fixture reset'); END;

CREATE TRIGGER IF NOT EXISTS cp_insert_guard BEFORE INSERT ON community_posts
  WHEN coalesce(EXISTS (SELECT 1 FROM community_posts WHERE id = NEW.id)
    OR EXISTS (SELECT 1 FROM community_posts WHERE author_account_id = NEW.author_account_id AND client_id = NEW.client_id)
    OR NEW.status NOT IN ('visible', 'held_review') OR NEW.version IS NOT 1 OR NEW.current_rev IS NOT 1
    OR NEW.media_withdrawn_at IS NOT NULL OR NEW.updated_at IS NOT NEW.created_at
    OR NOT ${ACCOUNT('NEW.author_account_id')}, 1)
  BEGIN SELECT RAISE(ABORT, 'invalid community post'); END;
CREATE TRIGGER IF NOT EXISTS cp_update_guard BEFORE UPDATE ON community_posts
  WHEN NOT coalesce(NEW.id = OLD.id AND NEW.author_account_id = OLD.author_account_id AND NEW.client_id = OLD.client_id
    AND NEW.created_at = OLD.created_at AND NEW.published_at = OLD.published_at
    AND NEW.version = OLD.version + 1 AND NEW.updated_at >= OLD.updated_at AND OLD.status <> 'deleted'
    AND (
      (NEW.current_rev = OLD.current_rev + 1 AND OLD.status IN ('visible', 'held_review')
        AND EXISTS (SELECT 1 FROM post_revisions r WHERE r.post_id = NEW.id AND r.rev = NEW.current_rev
          AND NEW.status = (CASE WHEN OLD.status = 'held_review' OR r.outcome = 'hold_review' THEN 'held_review' ELSE 'visible' END))
        AND (NEW.media_withdrawn_at IS OLD.media_withdrawn_at OR (NEW.media_withdrawn_at IS NULL AND NOT EXISTS (
          SELECT 1 FROM media_takedowns t JOIN media_authorization_assets x ON x.authorization_id = t.authorization_id
            JOIN post_media pm ON pm.asset_id = x.asset_id AND pm.post_id = t.post_id
          WHERE t.post_id = NEW.id AND pm.rev = NEW.current_rev))))
      OR (NEW.current_rev = OLD.current_rev AND NEW.status = OLD.status AND OLD.media_withdrawn_at IS NULL
        AND NEW.media_withdrawn_at IS NOT NULL AND NEW.media_withdrawn_at = NEW.updated_at
        AND EXISTS (SELECT 1 FROM media_takedowns t WHERE t.post_id = NEW.id AND t.created_at = NEW.media_withdrawn_at))
      OR (NEW.current_rev = OLD.current_rev AND NEW.status = 'deleted' AND NEW.media_withdrawn_at IS OLD.media_withdrawn_at)
      OR (NEW.current_rev = OLD.current_rev AND NEW.media_withdrawn_at IS OLD.media_withdrawn_at
        AND EXISTS (SELECT 1 FROM content_decisions d WHERE d.target_post_id = NEW.id AND d.target_version = OLD.version AND (
          (d.action = 'approve' AND OLD.status = 'held_review' AND NEW.status = 'visible' AND NEW.media_withdrawn_at IS NULL)
          OR (d.action = 'remove' AND OLD.status IN ('visible', 'held_review') AND NEW.status = 'removed')
          OR (d.action = 'restore' AND OLD.status = 'removed' AND NEW.status = 'visible' AND NEW.media_withdrawn_at IS NULL))))
    ), 0)
  BEGIN SELECT RAISE(ABORT, 'a post changes only by a legal transition'); END;
CREATE TRIGGER IF NOT EXISTS cp_delete_guard BEFORE DELETE ON community_posts
  WHEN NOT ${RESET_LOCK_HELD}
  BEGIN SELECT RAISE(ABORT, 'community_posts is deleted only by the fixture reset'); END;

CREATE TRIGGER IF NOT EXISTS pr_insert_guard BEFORE INSERT ON post_revisions
  WHEN coalesce(EXISTS (SELECT 1 FROM post_revisions WHERE post_id = NEW.post_id AND rev = NEW.rev)
    OR NEW.rev IS NOT (SELECT coalesce(max(rev), 0) + 1 FROM post_revisions WHERE post_id = NEW.post_id)
    OR NOT EXISTS (SELECT 1 FROM community_posts p WHERE p.id = NEW.post_id AND NEW.created_at >= p.created_at AND (
      (NEW.rev = 1 AND p.current_rev = 1 AND p.version = 1 AND p.status = (CASE NEW.outcome WHEN 'pass' THEN 'visible' ELSE 'held_review' END))
      OR (NEW.rev = p.current_rev + 1 AND p.status IN ('visible', 'held_review'))))
    OR ${BAD_RULE_IDS('NEW.rule_ids')}, 1)
  BEGIN SELECT RAISE(ABORT, 'invalid post revision'); END;
CREATE TRIGGER IF NOT EXISTS pr_no_update BEFORE UPDATE ON post_revisions
  BEGIN SELECT RAISE(ABORT, 'post_revisions is append-only'); END;
CREATE TRIGGER IF NOT EXISTS pr_delete_guard BEFORE DELETE ON post_revisions
  WHEN NOT ${RESET_LOCK_HELD}
  BEGIN SELECT RAISE(ABORT, 'post_revisions is deleted only by the fixture reset'); END;

CREATE TRIGGER IF NOT EXISTS pm_insert_guard BEFORE INSERT ON post_media
  WHEN coalesce(EXISTS (SELECT 1 FROM post_media WHERE post_id = NEW.post_id AND rev = NEW.rev AND (position = NEW.position OR asset_id = NEW.asset_id))
    OR NEW.rev IS NOT (SELECT max(rev) FROM post_revisions WHERE post_id = NEW.post_id)
    OR NEW.position IS NOT (SELECT count(*) FROM post_media WHERE post_id = NEW.post_id AND rev = NEW.rev)
    OR NEW.position >= (SELECT media_count FROM post_revisions WHERE post_id = NEW.post_id AND rev = NEW.rev)
    OR (SELECT status FROM community_posts WHERE id = NEW.post_id) IS 'deleted'
    OR EXISTS (SELECT 1 FROM media_asset_subjects s WHERE s.asset_id = NEW.asset_id AND NOT EXISTS (
      SELECT 1 FROM media_authorizations a JOIN media_authorization_assets x ON x.authorization_id = a.id AND x.asset_id = NEW.asset_id
      WHERE a.recipient_id = s.recipient_id AND a.status = 'active'
        AND a.publisher_account_id = (SELECT author_account_id FROM community_posts WHERE id = NEW.post_id)
        AND instr(a.kinds, '"' || (SELECT kind FROM media_assets WHERE id = NEW.asset_id) || '"') > 0)), 1)
  BEGIN SELECT RAISE(ABORT, 'media not authorized for this post'); END;
CREATE TRIGGER IF NOT EXISTS pm_no_update BEFORE UPDATE ON post_media
  BEGIN SELECT RAISE(ABORT, 'post_media is append-only'); END;
CREATE TRIGGER IF NOT EXISTS pm_delete_guard BEFORE DELETE ON post_media
  WHEN NOT ${RESET_LOCK_HELD}
  BEGIN SELECT RAISE(ABORT, 'post_media is deleted only by the fixture reset'); END;

CREATE TRIGGER IF NOT EXISTS pc_insert_guard BEFORE INSERT ON post_comments
  WHEN coalesce(EXISTS (SELECT 1 FROM post_comments WHERE id = NEW.id)
    OR EXISTS (SELECT 1 FROM post_comments WHERE author_account_id = NEW.author_account_id AND client_id = NEW.client_id)
    OR NOT ${ACCOUNT('NEW.author_account_id')}
    OR NEW.version IS NOT 1 OR NEW.updated_at IS NOT NEW.created_at
    OR NEW.status IS NOT (CASE NEW.outcome WHEN 'pass' THEN 'visible' ELSE 'held_review' END)
    OR NOT ${POST_READABLE('NEW.post_id')}
    OR NEW.created_at < (SELECT created_at FROM community_posts WHERE id = NEW.post_id)
    OR (NEW.parent_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM post_comments c WHERE c.id = NEW.parent_id
      AND c.post_id = NEW.post_id AND c.parent_id IS NULL AND c.status = 'visible' AND NEW.created_at >= c.created_at))
    OR ${BAD_RULE_IDS('NEW.rule_ids')}, 1)
  BEGIN SELECT RAISE(ABORT, 'invalid comment'); END;
CREATE TRIGGER IF NOT EXISTS pc_update_guard BEFORE UPDATE ON post_comments
  WHEN NOT coalesce(NEW.id = OLD.id AND NEW.post_id = OLD.post_id AND NEW.parent_id IS OLD.parent_id
    AND NEW.author_account_id = OLD.author_account_id AND NEW.body = OLD.body AND NEW.outcome = OLD.outcome
    AND NEW.rule_ids = OLD.rule_ids AND NEW.rules_version = OLD.rules_version AND NEW.client_id = OLD.client_id
    AND NEW.created_at = OLD.created_at AND NEW.updated_at >= OLD.updated_at
    AND NEW.version = OLD.version + 1 AND OLD.status <> 'deleted'
    AND (NEW.status = 'deleted'
      OR EXISTS (SELECT 1 FROM content_decisions d WHERE d.target_comment_id = NEW.id AND d.target_version = OLD.version AND (
        (d.action = 'approve' AND OLD.status = 'held_review' AND NEW.status = 'visible')
        OR (d.action = 'remove' AND OLD.status IN ('visible', 'held_review') AND NEW.status = 'removed')
        OR (d.action = 'restore' AND OLD.status = 'removed' AND NEW.status = 'visible')))), 0)
  BEGIN SELECT RAISE(ABORT, 'a comment changes only by a legal versioned transition'); END;
CREATE TRIGGER IF NOT EXISTS pc_delete_guard BEFORE DELETE ON post_comments
  WHEN NOT ${RESET_LOCK_HELD}
  BEGIN SELECT RAISE(ABORT, 'post_comments is deleted only by the fixture reset'); END;

CREATE TRIGGER IF NOT EXISTS pl_insert_guard BEFORE INSERT ON post_likes
  WHEN coalesce(EXISTS (SELECT 1 FROM post_likes WHERE post_id = NEW.post_id AND account_id = NEW.account_id)
    OR NEW.active IS NOT 1 OR NOT ${ACCOUNT('NEW.account_id')} OR NOT ${POST_READABLE('NEW.post_id')}, 1)
  BEGIN SELECT RAISE(ABORT, 'invalid like'); END;
CREATE TRIGGER IF NOT EXISTS pl_update_guard BEFORE UPDATE ON post_likes
  WHEN NOT coalesce(NEW.post_id = OLD.post_id AND NEW.account_id = OLD.account_id AND NEW.active <> OLD.active
    AND NEW.updated_at >= OLD.updated_at AND (NEW.active = 0 OR ${POST_READABLE('NEW.post_id')}), 0)
  BEGIN SELECT RAISE(ABORT, 'a like only flips, on a readable post'); END;
CREATE TRIGGER IF NOT EXISTS pl_delete_guard BEFORE DELETE ON post_likes
  WHEN NOT ${RESET_LOCK_HELD}
  BEGIN SELECT RAISE(ABORT, 'post_likes is deleted only by the fixture reset'); END;

CREATE TRIGGER IF NOT EXISTS mf_insert_guard BEFORE INSERT ON member_follows
  WHEN coalesce(EXISTS (SELECT 1 FROM member_follows WHERE follower_id = NEW.follower_id AND followee_id = NEW.followee_id)
    OR NEW.active IS NOT 1 OR NOT ${ACCOUNT('NEW.follower_id')} OR NOT ${ACCOUNT('NEW.followee_id')}, 1)
  BEGIN SELECT RAISE(ABORT, 'invalid follow'); END;
CREATE TRIGGER IF NOT EXISTS mf_update_guard BEFORE UPDATE ON member_follows
  WHEN NOT coalesce(NEW.follower_id = OLD.follower_id AND NEW.followee_id = OLD.followee_id AND NEW.active <> OLD.active
    AND NEW.updated_at >= OLD.updated_at, 0)
  BEGIN SELECT RAISE(ABORT, 'a follow only flips'); END;
CREATE TRIGGER IF NOT EXISTS mf_delete_guard BEFORE DELETE ON member_follows
  WHEN NOT ${RESET_LOCK_HELD}
  BEGIN SELECT RAISE(ABORT, 'member_follows is deleted only by the fixture reset'); END;

CREATE TRIGGER IF NOT EXISTS crp_insert_guard BEFORE INSERT ON content_reports
  WHEN coalesce(EXISTS (SELECT 1 FROM content_reports WHERE id = NEW.id)
    OR EXISTS (SELECT 1 FROM content_reports WHERE reporter_account_id = NEW.reporter_account_id AND client_id = NEW.client_id)
    OR EXISTS (SELECT 1 FROM content_reports WHERE reporter_account_id = NEW.reporter_account_id AND status = 'open'
      AND target_post_id IS NEW.target_post_id AND target_comment_id IS NEW.target_comment_id)
    OR NEW.status IS NOT 'open'
    OR NOT ${ACCOUNT('NEW.reporter_account_id')}
    OR ${TARGET_AUTHOR('NEW.target_post_id', 'NEW.target_comment_id')} IS NULL
    OR ${TARGET_AUTHOR('NEW.target_post_id', 'NEW.target_comment_id')} = NEW.reporter_account_id
    OR NEW.created_at < ${TARGET_CREATED('NEW.target_post_id', 'NEW.target_comment_id')}, 1)
  BEGIN SELECT RAISE(ABORT, 'invalid content report'); END;
CREATE TRIGGER IF NOT EXISTS crp_update_guard BEFORE UPDATE ON content_reports
  WHEN NOT coalesce(NEW.id = OLD.id AND NEW.target_post_id IS OLD.target_post_id AND NEW.target_comment_id IS OLD.target_comment_id
    AND NEW.reporter_account_id = OLD.reporter_account_id AND NEW.category = OLD.category AND NEW.client_id = OLD.client_id
    AND NEW.created_at = OLD.created_at AND OLD.status = 'open' AND NEW.status = 'closed'
    AND ${ACCOUNT('NEW.closed_by')} AND ${IS_MODERATOR('NEW.closed_by')}
    AND NEW.closed_by <> NEW.reporter_account_id
    AND NEW.closed_by <> ${TARGET_AUTHOR('NEW.target_post_id', 'NEW.target_comment_id')}
    AND EXISTS (SELECT 1 FROM content_decisions d WHERE d.moderator_account_id = NEW.closed_by AND d.created_at = NEW.closed_at
      AND d.target_post_id IS NEW.target_post_id AND d.target_comment_id IS NEW.target_comment_id
      AND NEW.outcome = (CASE d.action WHEN 'remove' THEN 'actioned' ELSE 'no_action' END)), 0)
  BEGIN SELECT RAISE(ABORT, 'a content report is closed once, with a decision, by a moderator who is neither party'); END;
CREATE TRIGGER IF NOT EXISTS crp_delete_guard BEFORE DELETE ON content_reports
  WHEN NOT ${RESET_LOCK_HELD}
  BEGIN SELECT RAISE(ABORT, 'content_reports is deleted only by the fixture reset'); END;

CREATE TRIGGER IF NOT EXISTS cd_insert_guard BEFORE INSERT ON content_decisions
  WHEN coalesce(EXISTS (SELECT 1 FROM content_decisions WHERE id = NEW.id)
    OR NOT ${ACTIVE_ACCOUNT('NEW.moderator_account_id')} OR NOT ${IS_MODERATOR('NEW.moderator_account_id')}
    OR ${TARGET_AUTHOR('NEW.target_post_id', 'NEW.target_comment_id')} IS NULL
    OR ${TARGET_AUTHOR('NEW.target_post_id', 'NEW.target_comment_id')} = NEW.moderator_account_id
    OR NEW.target_version IS NOT ${TARGET_VERSION('NEW.target_post_id', 'NEW.target_comment_id')}
    OR NEW.created_at < ${TARGET_CREATED('NEW.target_post_id', 'NEW.target_comment_id')}
    OR EXISTS (SELECT 1 FROM json_each(NEW.ack_codes) j WHERE j.type IS NOT 'text'
      OR (j.value NOT IN ${sqlIn(STORABLE_RULE_IDS)} AND j.value NOT IN ${sqlIn(CONTENT_REPORT_CATEGORIES)}))
    OR NOT (CASE NEW.action
      WHEN 'approve' THEN ${TARGET_STATUS('NEW.target_post_id', 'NEW.target_comment_id')} = 'held_review'
      WHEN 'remove' THEN ${TARGET_STATUS('NEW.target_post_id', 'NEW.target_comment_id')} IN ('visible', 'held_review')
      WHEN 'restore' THEN ${TARGET_STATUS('NEW.target_post_id', 'NEW.target_comment_id')} = 'removed'
      WHEN 'keep' THEN ${TARGET_STATUS('NEW.target_post_id', 'NEW.target_comment_id')} = 'visible'
      ELSE 0 END), 1)
  BEGIN SELECT RAISE(ABORT, 'invalid content decision'); END;
CREATE TRIGGER IF NOT EXISTS cd_no_update BEFORE UPDATE ON content_decisions
  BEGIN SELECT RAISE(ABORT, 'content_decisions is append-only'); END;
CREATE TRIGGER IF NOT EXISTS cd_delete_guard BEFORE DELETE ON content_decisions
  WHEN NOT ${RESET_LOCK_HELD}
  BEGIN SELECT RAISE(ABORT, 'content_decisions is deleted only by the fixture reset'); END;

CREATE TRIGGER IF NOT EXISTS tk_insert_guard BEFORE INSERT ON media_takedowns
  WHEN coalesce(EXISTS (SELECT 1 FROM media_takedowns WHERE id = NEW.id OR (authorization_id = NEW.authorization_id AND post_id = NEW.post_id))
    OR NOT EXISTS (SELECT 1 FROM media_authorizations a JOIN community_posts p ON p.id = NEW.post_id
      WHERE a.id = NEW.authorization_id AND a.status = 'revoked' AND a.revoked_at = NEW.created_at
        AND p.author_account_id = a.publisher_account_id AND p.status = NEW.status_at_takedown)
    OR NOT ${CURRENT_MEDIA_PINNED_BY('NEW.post_id', 'NEW.authorization_id')}, 1)
  BEGIN SELECT RAISE(ABORT, 'invalid media takedown'); END;
CREATE TRIGGER IF NOT EXISTS tk_no_update BEFORE UPDATE ON media_takedowns
  BEGIN SELECT RAISE(ABORT, 'media_takedowns is append-only'); END;
CREATE TRIGGER IF NOT EXISTS tk_delete_guard BEFORE DELETE ON media_takedowns
  WHEN NOT ${RESET_LOCK_HELD}
  BEGIN SELECT RAISE(ABORT, 'media_takedowns is deleted only by the fixture reset'); END;

CREATE TRIGGER IF NOT EXISTS sn_insert_guard BEFORE INSERT ON social_notifications
  WHEN coalesce(EXISTS (SELECT 1 FROM social_notifications WHERE id = NEW.id OR dedup_key = NEW.dedup_key)
    OR NEW.read_at IS NOT NULL
    OR NOT ${ACCOUNT('NEW.recipient_account_id')}
    OR (NEW.actor_account_id IS NOT NULL AND NOT ${ACCOUNT('NEW.actor_account_id')})
    OR NOT (CASE NEW.kind
      WHEN 'post_liked' THEN NEW.dedup_key = 'like:' || NEW.post_id || ':' || NEW.actor_account_id
        AND NEW.recipient_account_id = (SELECT author_account_id FROM community_posts WHERE id = NEW.post_id)
        AND EXISTS (SELECT 1 FROM post_likes WHERE post_id = NEW.post_id AND account_id = NEW.actor_account_id)
      WHEN 'post_commented' THEN NEW.dedup_key = 'comment:' || NEW.comment_id
        AND NEW.recipient_account_id = (SELECT author_account_id FROM community_posts WHERE id = NEW.post_id)
        AND EXISTS (SELECT 1 FROM post_comments c WHERE c.id = NEW.comment_id AND c.post_id = NEW.post_id AND c.author_account_id = NEW.actor_account_id)
      WHEN 'comment_replied' THEN NEW.dedup_key = 'reply:' || NEW.comment_id
        AND EXISTS (SELECT 1 FROM post_comments c JOIN post_comments pc ON pc.id = c.parent_id
          WHERE c.id = NEW.comment_id AND c.post_id = NEW.post_id AND c.author_account_id = NEW.actor_account_id
            AND pc.author_account_id = NEW.recipient_account_id)
      WHEN 'new_follower' THEN NEW.dedup_key = 'follow:' || NEW.actor_account_id || ':' || NEW.recipient_account_id
        AND EXISTS (SELECT 1 FROM member_follows f WHERE f.follower_id = NEW.actor_account_id AND f.followee_id = NEW.recipient_account_id)
      WHEN 'post_media_withdrawn' THEN NEW.recipient_account_id = (SELECT author_account_id FROM community_posts WHERE id = NEW.post_id)
        AND EXISTS (SELECT 1 FROM media_takedowns t WHERE t.post_id = NEW.post_id AND NEW.dedup_key = 'withdrawn:' || t.id)
      WHEN 'content_held' THEN NEW.recipient_account_id = ${TARGET_AUTHOR('NEW.post_id', 'NEW.comment_id')}
        AND NEW.dedup_key = 'held:' || coalesce(NEW.post_id, NEW.comment_id) || ':' || ${TARGET_VERSION('NEW.post_id', 'NEW.comment_id')}
      ELSE NEW.recipient_account_id = ${TARGET_AUTHOR('NEW.post_id', 'NEW.comment_id')}
        AND EXISTS (SELECT 1 FROM content_decisions d WHERE d.target_post_id IS NEW.post_id AND d.target_comment_id IS NEW.comment_id
          AND d.action = (CASE NEW.kind WHEN 'content_removed' THEN 'remove' WHEN 'content_approved' THEN 'approve' ELSE 'restore' END)
          AND NEW.dedup_key = (CASE NEW.kind WHEN 'content_removed' THEN 'removed:' ELSE NEW.kind || ':' END) || d.id)
      END), 1)
  BEGIN SELECT RAISE(ABORT, 'invalid social notification'); END;
CREATE TRIGGER IF NOT EXISTS sn_update_guard BEFORE UPDATE ON social_notifications
  WHEN NOT coalesce(NEW.id = OLD.id AND NEW.recipient_account_id = OLD.recipient_account_id AND NEW.kind = OLD.kind
    AND NEW.actor_account_id IS OLD.actor_account_id AND NEW.post_id IS OLD.post_id AND NEW.comment_id IS OLD.comment_id
    AND NEW.dedup_key = OLD.dedup_key AND NEW.created_at = OLD.created_at
    AND OLD.read_at IS NULL AND NEW.read_at IS NOT NULL, 0)
  BEGIN SELECT RAISE(ABORT, 'a social notification is only marked read, once'); END;
CREATE TRIGGER IF NOT EXISTS sn_delete_guard BEFORE DELETE ON social_notifications
  WHEN NOT ${RESET_LOCK_HELD}
  BEGIN SELECT RAISE(ABORT, 'social_notifications is deleted only by the fixture reset'); END;

CREATE TRIGGER IF NOT EXISTS nr_insert_guard BEFORE INSERT ON notice_reads
  WHEN coalesce(EXISTS (SELECT 1 FROM notice_reads WHERE notification_id = NEW.notification_id AND account_id = NEW.account_id)
    OR NEW.account_id IS NOT (SELECT account_id FROM mock_notifications WHERE id = NEW.notification_id), 1)
  BEGIN SELECT RAISE(ABORT, 'a notice is marked read only by its own account, once'); END;
CREATE TRIGGER IF NOT EXISTS nr_no_update BEFORE UPDATE ON notice_reads
  BEGIN SELECT RAISE(ABORT, 'notice_reads is insert-once'); END;
CREATE TRIGGER IF NOT EXISTS nr_delete_guard BEFORE DELETE ON notice_reads
  WHEN NOT ${RESET_LOCK_HELD}
  BEGIN SELECT RAISE(ABORT, 'notice_reads is deleted only by the fixture reset'); END;
`;

/** Names of every M09 index and trigger (all on M09 tables), in schema order. */
export const V9_OBJECTS: readonly string[] = [...V9_SCHEMA.matchAll(/CREATE (?:UNIQUE INDEX|TRIGGER) IF NOT EXISTS (\w+)/g)].map((m) => m[1]!);

/** Applies the fixture-v9 layer on top of an exact fixture-v8 schema (nothing earlier is replaced). */
export function applyV9Schema(db: DatabaseSync): void {
  db.exec(V9_SCHEMA);
}

/** Column orders of the M09 tables. */
export const MEDIA_ASSET_COLUMNS = ['id', 'kind', 'depicts_identifiable'] as const satisfies readonly (keyof MediaAssetRow)[];
export const MEDIA_ASSET_SUBJECT_COLUMNS = ['asset_id', 'recipient_id'] as const satisfies readonly (keyof MediaAssetSubjectRow)[];
export const MEDIA_AUTH_COLUMNS = [
  'id',
  'recipient_id',
  'publisher_account_id',
  'kinds',
  'visibility_scope',
  'media_scope',
  'asset_count',
  'status',
  'granted_via',
  'grantor_account_id',
  'client_id',
  'revoked_via',
  'revoked_by_account_id',
  'granted_at',
  'revoked_at',
  'version',
  'mock_evidence',
] as const satisfies readonly (keyof MediaAuthorizationRow)[];
export const MEDIA_AUTH_ASSET_COLUMNS = ['authorization_id', 'asset_id'] as const satisfies readonly (keyof MediaAuthorizationAssetRow)[];
export const POST_COLUMNS = [
  'id',
  'author_account_id',
  'status',
  'media_withdrawn_at',
  'version',
  'current_rev',
  'client_id',
  'created_at',
  'published_at',
  'updated_at',
] as const satisfies readonly (keyof CommunityPostRow)[];
export const POST_REVISION_COLUMNS = ['post_id', 'rev', 'body', 'outcome', 'rule_ids', 'rules_version', 'media_count', 'created_at'] as const satisfies readonly (keyof PostRevisionRow)[];
export const POST_MEDIA_COLUMNS = ['post_id', 'rev', 'position', 'asset_id'] as const satisfies readonly (keyof PostMediaRow)[];
export const COMMENT_COLUMNS = [
  'id',
  'post_id',
  'parent_id',
  'author_account_id',
  'body',
  'status',
  'version',
  'outcome',
  'rule_ids',
  'rules_version',
  'client_id',
  'created_at',
  'updated_at',
] as const satisfies readonly (keyof PostCommentRow)[];
export const POST_LIKE_COLUMNS = ['post_id', 'account_id', 'active', 'updated_at'] as const satisfies readonly (keyof PostLikeRow)[];
export const FOLLOW_COLUMNS = ['follower_id', 'followee_id', 'active', 'updated_at'] as const satisfies readonly (keyof MemberFollowRow)[];
export const CONTENT_REPORT_COLUMNS = [
  'id',
  'target_post_id',
  'target_comment_id',
  'reporter_account_id',
  'category',
  'status',
  'client_id',
  'created_at',
  'closed_at',
  'closed_by',
  'outcome',
] as const satisfies readonly (keyof ContentReportRow)[];
export const CONTENT_DECISION_COLUMNS = [
  'id',
  'target_post_id',
  'target_comment_id',
  'target_version',
  'moderator_account_id',
  'action',
  'reason_code',
  'finding',
  'ack_codes',
  'created_at',
] as const satisfies readonly (keyof ContentDecisionRow)[];
export const TAKEDOWN_COLUMNS = ['id', 'authorization_id', 'post_id', 'status_at_takedown', 'created_at'] as const satisfies readonly (keyof MediaTakedownRow)[];
export const SOCIAL_NOTIFICATION_COLUMNS = [
  'id',
  'recipient_account_id',
  'kind',
  'actor_account_id',
  'post_id',
  'comment_id',
  'dedup_key',
  'created_at',
  'read_at',
] as const satisfies readonly (keyof SocialNotificationRow)[];
export const NOTICE_READ_COLUMNS = ['notification_id', 'account_id', 'read_at'] as const satisfies readonly (keyof NoticeReadRow)[];

/**
 * M09 (fixture-v9): restores community rows THROUGH the ordinary structural guards — no bypass. The
 * catalogue is inserted under the transaction-scoped seed marker (CATALOGUE_SEED_META_KEY), removed again
 * before this returns. Authorizations are inserted active; posts and comments in their creation state
 * (version 1) with revision 1 and its media; likes and follows active. Then the stored history is replayed
 * as guarded updates, in the seed order of §E.2: revocations, their takedowns and the withdrawal overlay,
 * author deletions, flipped likes and follows; then notifications (unread, then marked read) and notice
 * reads. A stored state with no replayable path throws (fixture-v9 seeds none). Runs only inside the
 * caller's transaction.
 */
function insertCommunityRows(db: DatabaseSync, data: Partial<FixtureData>): void {
  const rows = <K extends string>(table: string, cols: readonly K[], list: readonly Record<K, unknown>[]) => {
    if (list.length === 0) return;
    const stmt = db.prepare(`INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`);
    for (const r of list) stmt.run(...(cols.map((c) => r[c]) as (string | number | null)[]));
  };
  const assets = data.media_assets ?? [];
  const subjects = data.media_asset_subjects ?? [];
  if (assets.length > 0 || subjects.length > 0) {
    db.prepare('INSERT INTO meta (key, value) VALUES (?, ?)').run(CATALOGUE_SEED_META_KEY, 'seeding');
    rows('media_assets', MEDIA_ASSET_COLUMNS, assets);
    rows('media_asset_subjects', MEDIA_ASSET_SUBJECT_COLUMNS, subjects);
    db.prepare('DELETE FROM meta WHERE key = ?').run(CATALOGUE_SEED_META_KEY);
  }
  const auths = data.media_authorizations ?? [];
  rows(
    'media_authorizations',
    MEDIA_AUTH_COLUMNS,
    auths.map((a) => ({ ...a, status: 'active' as const, revoked_via: null, revoked_by_account_id: null, revoked_at: null, version: 1 })),
  );
  rows('media_authorization_assets', MEDIA_AUTH_ASSET_COLUMNS, data.media_authorization_assets ?? []);
  const posts = data.community_posts ?? [];
  const revisions = data.post_revisions ?? [];
  const media = data.post_media ?? [];
  const outcomeOf = (postId: string) => revisions.find((r) => r.post_id === postId && r.rev === 1)?.outcome;
  for (const p of posts) {
    if (p.current_rev !== 1) throw new Error(`insertCommunityRows: post ${p.id} has no replayable revision path`);
    rows('community_posts', POST_COLUMNS, [
      { ...p, status: outcomeOf(p.id) === 'pass' ? 'visible' : 'held_review', media_withdrawn_at: null, version: 1, updated_at: p.created_at },
    ]);
    rows('post_revisions', POST_REVISION_COLUMNS, revisions.filter((r) => r.post_id === p.id));
    rows('post_media', POST_MEDIA_COLUMNS, [...media.filter((m) => m.post_id === p.id)].sort((a, b) => a.position - b.position));
  }
  const comments = data.post_comments ?? [];
  const parentsFirst = [...comments].sort((a, b) => Number(a.parent_id !== null) - Number(b.parent_id !== null));
  rows(
    'post_comments',
    COMMENT_COLUMNS,
    parentsFirst.map((c) => ({ ...c, status: c.outcome === 'pass' ? 'visible' : 'held_review', version: 1, updated_at: c.created_at })),
  );
  const likes = data.post_likes ?? [];
  rows('post_likes', POST_LIKE_COLUMNS, likes.map((l) => ({ ...l, active: 1 as const })));
  const follows = data.member_follows ?? [];
  rows('member_follows', FOLLOW_COLUMNS, follows.map((f) => ({ ...f, active: 1 as const })));
  rows('content_decisions', CONTENT_DECISION_COLUMNS, data.content_decisions ?? []);
  if ((data.content_decisions ?? []).length > 0) throw new Error('insertCommunityRows: stored moderator decisions have no replayable path');

  // History: revocations → takedowns → withdrawal overlay.
  const revoked = auths.filter((a) => a.status === 'revoked');
  if (revoked.length > 0) {
    const revoke = db.prepare("UPDATE media_authorizations SET status = 'revoked', revoked_via = ?, revoked_by_account_id = ?, revoked_at = ?, version = 2 WHERE id = ?");
    for (const a of revoked) revoke.run(a.revoked_via, a.revoked_by_account_id, a.revoked_at, a.id);
  }
  rows('media_takedowns', TAKEDOWN_COLUMNS, data.media_takedowns ?? []);
  const later = posts.filter((p) => p.version > 1);
  const step = later.length > 0 ? db.prepare('UPDATE community_posts SET status = ?, media_withdrawn_at = ?, version = ?, updated_at = ? WHERE id = ?') : undefined;
  for (const p of later) {
    if (!step) break;
    const initial = outcomeOf(p.id) === 'pass' ? 'visible' : 'held_review';
    if (p.version === 2 && p.status === initial && p.media_withdrawn_at !== null) step.run(p.status, p.media_withdrawn_at, 2, p.updated_at, p.id);
    else if (p.version === 2 && p.status === 'deleted' && p.media_withdrawn_at === null) step.run('deleted', null, 2, p.updated_at, p.id);
    else throw new Error(`insertCommunityRows: post ${p.id} has no replayable transition path`);
  }
  const laterComments = comments.filter((c) => c.version > 1);
  const cstep = laterComments.length > 0 ? db.prepare('UPDATE post_comments SET status = ?, version = ?, updated_at = ? WHERE id = ?') : undefined;
  for (const c of laterComments) {
    if (!cstep) break;
    if (c.version === 2 && c.status === 'deleted') cstep.run('deleted', 2, c.updated_at, c.id);
    else throw new Error(`insertCommunityRows: comment ${c.id} has no replayable transition path`);
  }
  const unliked = likes.filter((l) => l.active === 0);
  if (unliked.length > 0) {
    const flip = db.prepare('UPDATE post_likes SET active = 0, updated_at = ? WHERE post_id = ? AND account_id = ?');
    for (const l of unliked) flip.run(l.updated_at, l.post_id, l.account_id);
  }
  const unfollowed = follows.filter((f) => f.active === 0);
  if (unfollowed.length > 0) {
    const flip = db.prepare('UPDATE member_follows SET active = 0, updated_at = ? WHERE follower_id = ? AND followee_id = ?');
    for (const f of unfollowed) flip.run(f.updated_at, f.follower_id, f.followee_id);
  }
  const reports = data.content_reports ?? [];
  if (reports.some((r) => r.status !== 'open')) throw new Error('insertCommunityRows: closed reports have no replayable path');
  rows('content_reports', CONTENT_REPORT_COLUMNS, reports);
  const notices = data.social_notifications ?? [];
  rows('social_notifications', SOCIAL_NOTIFICATION_COLUMNS, notices.map((n) => ({ ...n, read_at: null })));
  const read = notices.filter((n) => n.read_at !== null);
  if (read.length > 0) {
    const mark = db.prepare('UPDATE social_notifications SET read_at = ? WHERE id = ?');
    for (const n of read) mark.run(n.read_at, n.id);
  }
  rows('notice_reads', NOTICE_READ_COLUMNS, data.notice_reads ?? []);
}

/**
 * M09_COHERENCE_SQL (M09_PLAN.md §E.3): cross-row M09 invariants, run on every open and after every reset
 * and migration. Each query returns the offending ids; empty everywhere = coherent.
 */
export const M09_COHERENCE_SQL: Readonly<Record<string, string>> = {
  identifiable_asset_without_subject: `SELECT a.id AS id FROM media_assets a WHERE a.depicts_identifiable = 1
     AND NOT EXISTS (SELECT 1 FROM media_asset_subjects s WHERE s.asset_id = a.id)`,
  authorization_pin_count_mismatch: `SELECT a.id AS id FROM media_authorizations a
     WHERE a.asset_count <> (SELECT count(*) FROM media_authorization_assets x WHERE x.authorization_id = a.id)`,
  revision_media_count_mismatch: `SELECT r.post_id || '#' || r.rev AS id FROM post_revisions r
     WHERE r.media_count <> (SELECT count(*) FROM post_media m WHERE m.post_id = r.post_id AND m.rev = r.rev)`,
  post_revision_gap: `SELECT p.id AS id FROM community_posts p WHERE p.current_rev <> (SELECT count(*) FROM post_revisions r WHERE r.post_id = p.id)
     OR p.current_rev <> (SELECT max(rev) FROM post_revisions r WHERE r.post_id = p.id)`,
  unauthorized_media_served: `SELECT DISTINCT p.id AS id FROM community_posts p
     JOIN post_media pm ON pm.post_id = p.id AND pm.rev = p.current_rev
     JOIN media_asset_subjects s ON s.asset_id = pm.asset_id
     WHERE p.status <> 'deleted' AND p.media_withdrawn_at IS NULL AND NOT EXISTS (
       SELECT 1 FROM media_authorizations a JOIN media_authorization_assets x ON x.authorization_id = a.id AND x.asset_id = pm.asset_id
       JOIN media_assets ma ON ma.id = pm.asset_id
       WHERE a.recipient_id = s.recipient_id AND a.publisher_account_id = p.author_account_id AND a.status = 'active'
         AND instr(a.kinds, '"' || ma.kind || '"') > 0)`,
  revoked_media_not_withdrawn: `SELECT DISTINCT t.post_id AS id FROM media_takedowns t JOIN community_posts p ON p.id = t.post_id
     WHERE p.status <> 'deleted' AND p.media_withdrawn_at IS NULL AND ${CURRENT_MEDIA_PINNED_BY('t.post_id', 't.authorization_id')}`,
  withdrawn_without_takedown: `SELECT p.id AS id FROM community_posts p WHERE p.media_withdrawn_at IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM media_takedowns t WHERE t.post_id = p.id)`,
  takedown_of_active_authorization: `SELECT t.id AS id FROM media_takedowns t JOIN media_authorizations a ON a.id = t.authorization_id WHERE a.status <> 'revoked'`,
  comment_depth: `SELECT c.id AS id FROM post_comments c JOIN post_comments pc ON pc.id = c.parent_id WHERE pc.parent_id IS NOT NULL OR pc.post_id <> c.post_id`,
  notification_actor_is_recipient: `SELECT n.id AS id FROM social_notifications n WHERE n.actor_account_id = n.recipient_account_id`,
  catalogue_seed_marker_left: `SELECT key AS id FROM meta WHERE key = '${CATALOGUE_SEED_META_KEY}'`,
  notice_read_by_other_account: `SELECT r.notification_id || '/' || r.account_id AS id FROM notice_reads r
     WHERE r.account_id IS NOT (SELECT account_id FROM mock_notifications WHERE id = r.notification_id)`,
};

/** Every M09 coherence violation, as `rule:id` strings (empty = coherent). */
export function m09CoherenceProblems(db: DatabaseSync): string[] {
  const out: string[] = [];
  for (const [rule, sql] of Object.entries(M09_COHERENCE_SQL)) {
    for (const r of db.prepare(sql).all() as { id: string }[]) out.push(`${rule}:${r.id}`);
  }
  return out;
}

// ---- M10 fixture-v10 (M10_PLAN.md §E.1, §Q; AUTH-M10-B1 T2) --------------------------------------------------
//
// Thirteen STRICT tables with the M05+ guard pattern. STRUCTURAL ONLY: the guards refuse impossible rows and
// illegal transitions; live authorization (current manager authority, restriction, blocks, windows on the demo
// clock, conflicts of interest beyond the parties) is the trusted store's job (Batch 2). Every table is
// append-only or transition-only, and deleted only by the fixture reset.

/** SQL: ISO time `x` plus a fixed SQLite modifier, in the Date#toISOString format. */
const ISO_PLUS = (x: string, modifier: string) => `strftime('%Y-%m-%dT%H:%M:%fZ', ${x}, '${modifier}')`;
const DATE_GLOB = "'[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'";
/** SQL: `acct` is the companion, requester or recipient self-account of booking `b` (stored parties only). */
const BOOKING_PARTY = (b: string, acct: string) =>
  `EXISTS (SELECT 1 FROM bookings pb LEFT JOIN recipient_profiles pr ON pr.id = pb.recipient_id
     WHERE pb.id = ${b} AND ${acct} IN (pb.companion_account_id, pb.requester_account_id, pr.self_account_id))`;
const REVIEW_ELIGIBLE_VISIT = (b: string) =>
  `EXISTS (SELECT 1 FROM visits v WHERE v.booking_id = ${b} AND v.state = 'closed' AND v.close_reason IN ${sqlIn(REVIEW_ELIGIBLE_CLOSE_REASONS)})`;
const OPEN_DISPUTE = (b: string) => `EXISTS (SELECT 1 FROM disputes d WHERE d.booking_id = ${b} AND d.status = 'open')`;
const BAD_REVIEW_RULE_IDS = (col: string) =>
  `EXISTS (SELECT 1 FROM json_each(${col}) j WHERE j.type IS NOT 'text' OR j.value NOT IN ${sqlIn(REVIEW_STORABLE_RULE_IDS)})`;
/** SQL: the manager authorization `m` row is an active authority of `acct` over recipient `r`. */
const ACTIVE_MANAGER = (acct: string, r: string) =>
  `EXISTS (SELECT 1 FROM manager_authorizations m WHERE m.recipient_id = ${r} AND m.manager_account_id = ${acct} AND m.status = 'active')`;
/** SQL: an instance of plan `plan` other than `self` is outstanding (§Q.2: offered, agreed or booking_pending). */
const OUTSTANDING_SIBLING = (plan: string, self: string) =>
  `EXISTS (SELECT 1 FROM recurring_instances s JOIN proposals p ON p.id = s.proposal_id
     WHERE s.plan_id = ${plan} AND s.id <> ${self} AND (p.status = 'open' OR (p.status = 'agreed'
       AND NOT EXISTS (SELECT 1 FROM bookings b WHERE b.proposal_id = p.id AND b.status IN ('confirmed', 'void', 'cancelled')))))`;
/** SQL: proposal `prop` is an open profile proposal with exactly the plan's parties and structured terms. */
const PROPOSAL_MATCHES_PLAN = (prop: string, plan: string) =>
  `EXISTS (SELECT 1 FROM proposals p JOIN recurring_plans r ON r.id = ${plan} JOIN companion_profiles c ON c.id = r.profile_id
     WHERE p.id = ${prop} AND p.origin = 'profile' AND p.status = 'open' AND p.profile_id = r.profile_id
       AND p.requester_account_id = r.owner_account_id AND p.recipient_id = r.recipient_id
       AND p.companion_account_id = c.persona_id AND p.category = r.category AND p.place_type = r.place_type)`;
const REVIEW_PARTY = (rv: string, acct: string) =>
  `(${acct} = (SELECT author_account_id FROM booking_reviews WHERE id = ${rv})
     OR ${BOOKING_PARTY(`(SELECT booking_id FROM booking_reviews WHERE id = ${rv})`, acct)})`;
const MODERATOR_OK = (x: string) => `(${ACTIVE_ACCOUNT(x)} AND ${IS_MODERATOR(x)})`;

export const V10_SCHEMA = `
CREATE TABLE IF NOT EXISTS favorites (
  id               TEXT NOT NULL PRIMARY KEY CHECK (id GLOB 'fv-${HEX16}'),
  owner_account_id TEXT NOT NULL REFERENCES personas(id),
  recipient_id     TEXT REFERENCES recipient_profiles(id),
  profile_id       TEXT NOT NULL REFERENCES companion_profiles(id),
  created_at       TEXT NOT NULL CHECK (created_at GLOB ${ISO_MS}),
  removed_at       TEXT CHECK (removed_at IS NULL OR removed_at GLOB ${ISO_MS}),
  CHECK (coalesce(removed_at IS NULL OR removed_at >= created_at, 0))
) STRICT;
CREATE UNIQUE INDEX IF NOT EXISTS fv_active_self ON favorites (owner_account_id, profile_id) WHERE recipient_id IS NULL AND removed_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS fv_active_mgr ON favorites (owner_account_id, recipient_id, profile_id) WHERE recipient_id IS NOT NULL AND removed_at IS NULL;
CREATE TABLE IF NOT EXISTS rebook_links (
  proposal_id       TEXT NOT NULL PRIMARY KEY REFERENCES proposals(id),
  source_booking_id TEXT NOT NULL REFERENCES bookings(id),
  created_at        TEXT NOT NULL CHECK (created_at GLOB ${ISO_MS})
) STRICT;
CREATE TABLE IF NOT EXISTS recurring_plans (
  id               TEXT NOT NULL PRIMARY KEY CHECK (id GLOB 'rp-${HEX16}'),
  owner_account_id TEXT NOT NULL REFERENCES personas(id),
  recipient_id     TEXT NOT NULL REFERENCES recipient_profiles(id),
  profile_id       TEXT NOT NULL REFERENCES companion_profiles(id),
  category         TEXT NOT NULL CHECK (category IN ${sqlIn(ORDER_CATEGORIES)}),
  weekday          INTEGER NOT NULL CHECK (weekday BETWEEN 0 AND 6),
  start_hm         TEXT NOT NULL CHECK (start_hm GLOB '[0-2][0-9]:[0-5][0-9]' AND start_hm <= '23:59'),
  duration_min     INTEGER NOT NULL CHECK (duration_min IN ${sqlIn(DURATIONS)}),
  place_type       TEXT NOT NULL CHECK (place_type IN ${sqlIn(PLACE_TYPES)}),
  max_instances    INTEGER NOT NULL CHECK (max_instances BETWEEN 1 AND ${RECURRENCE_MAX_INSTANCES}),
  end_date         TEXT CHECK (end_date IS NULL OR (end_date GLOB ${DATE_GLOB} AND date(end_date) IS end_date)),
  status           TEXT NOT NULL CHECK (status IN ${sqlIn(PLAN_STATUSES)}),
  ended_by         TEXT CHECK (ended_by IS NULL OR ended_by IN ${sqlIn(PLAN_ENDED_BY)}),
  ended_reason     TEXT CHECK (ended_reason IS NULL OR ended_reason IN ${sqlIn(PLAN_END_REASONS)}),
  version          INTEGER NOT NULL CHECK (version >= 1),
  client_id        TEXT NOT NULL CHECK (client_id GLOB ${UUID4}),
  created_at       TEXT NOT NULL CHECK (created_at GLOB ${ISO_MS}),
  updated_at       TEXT NOT NULL CHECK (updated_at GLOB ${ISO_MS}),
  UNIQUE (owner_account_id, client_id),
  CHECK (coalesce((status = 'active') = (ended_by IS NULL AND ended_reason IS NULL), 0)),
  CHECK (coalesce(ended_reason IS NULL OR ended_by = (CASE ended_reason ${Object.entries(END_REASON_BY)
    .map(([r, b]) => `WHEN '${r}' THEN '${b}'`)
    .join(' ')} END), 0)),
  CHECK (coalesce(updated_at >= created_at, 0))
) STRICT;
CREATE TABLE IF NOT EXISTS recurring_instances (
  id          TEXT NOT NULL PRIMARY KEY CHECK (id GLOB 'ri-${HEX16}'),
  plan_id     TEXT NOT NULL REFERENCES recurring_plans(id),
  seq         INTEGER NOT NULL CHECK (seq BETWEEN 1 AND ${RECURRENCE_MAX_INSTANCES}),
  slot_date   TEXT NOT NULL CHECK (slot_date GLOB ${DATE_GLOB} AND date(slot_date) IS slot_date),
  proposal_id TEXT UNIQUE REFERENCES proposals(id),
  skipped_at  TEXT CHECK (skipped_at IS NULL OR skipped_at GLOB ${ISO_MS}),
  version     INTEGER NOT NULL CHECK (version >= 1),
  client_id   TEXT NOT NULL CHECK (client_id GLOB ${UUID4}),
  created_at  TEXT NOT NULL CHECK (created_at GLOB ${ISO_MS}),
  updated_at  TEXT NOT NULL CHECK (updated_at GLOB ${ISO_MS}),
  UNIQUE (plan_id, seq),
  UNIQUE (plan_id, slot_date),
  UNIQUE (plan_id, client_id),
  CHECK (coalesce(NOT (proposal_id IS NOT NULL AND skipped_at IS NOT NULL), 0)),
  CHECK (coalesce(updated_at >= created_at AND (skipped_at IS NULL OR skipped_at >= created_at), 0))
) STRICT;
CREATE TABLE IF NOT EXISTS booking_reviews (
  id                TEXT NOT NULL PRIMARY KEY CHECK (id GLOB 'rv-${HEX16}'),
  booking_id        TEXT NOT NULL REFERENCES bookings(id),
  side              TEXT NOT NULL CHECK (side IN ${sqlIn(REVIEW_SIDES)}),
  author_account_id TEXT NOT NULL REFERENCES personas(id),
  author_role       TEXT NOT NULL CHECK (author_role IN ${sqlIn(REVIEW_AUTHOR_ROLES)}),
  stars             INTEGER NOT NULL CHECK (stars BETWEEN 1 AND 5),
  tags              TEXT NOT NULL CHECK (json_valid(tags) AND json_type(tags) = 'array' AND json_array_length(tags) <= ${REVIEW_TAGS_MAX}),
  text              TEXT CHECK (text IS NULL OR (${TEXT_OK('text', REVIEW_TEXT_MAX)})),
  outcome           TEXT NOT NULL CHECK (outcome IN ${sqlIn(STORED_OUTCOMES)}),
  rule_ids          TEXT NOT NULL CHECK (json_valid(rule_ids) AND json_type(rule_ids) = 'array'),
  rules_version     TEXT NOT NULL CHECK (rules_version = '${REVIEW_SCREENING_VERSION}'),
  status            TEXT NOT NULL CHECK (status IN ${sqlIn(REVIEW_STATUSES)}),
  version           INTEGER NOT NULL CHECK (version >= 1),
  client_id         TEXT NOT NULL CHECK (client_id GLOB ${UUID4}),
  created_at        TEXT NOT NULL CHECK (created_at GLOB ${ISO_MS}),
  updated_at        TEXT NOT NULL CHECK (updated_at GLOB ${ISO_MS}),
  released_at       TEXT CHECK (released_at IS NULL OR released_at GLOB ${ISO_MS}),
  UNIQUE (booking_id, side),
  UNIQUE (author_account_id, client_id),
  CHECK (coalesce(CASE side WHEN 'companion_to_client' THEN author_role = 'companion' AND text IS NULL
                            ELSE author_role IN ('recipient_self', 'manager') END, 0)),
  CHECK (coalesce((outcome = 'pass') = (rule_ids = '[]'), 0)),
  CHECK (coalesce(text IS NOT NULL OR outcome = 'pass', 0)),
  CHECK (coalesce(CASE status WHEN 'released' THEN released_at IS NOT NULL WHEN 'removed' THEN 1 ELSE released_at IS NULL END, 0)),
  CHECK (coalesce(updated_at >= created_at AND (released_at IS NULL OR released_at >= created_at), 0))
) STRICT;
CREATE TABLE IF NOT EXISTS review_decisions (
  id                   TEXT NOT NULL PRIMARY KEY CHECK (id GLOB 'rd-${HEX16}'),
  review_id            TEXT NOT NULL REFERENCES booking_reviews(id),
  target_version       INTEGER NOT NULL CHECK (target_version >= 1),
  moderator_account_id TEXT NOT NULL REFERENCES personas(id),
  action               TEXT NOT NULL CHECK (action IN ${sqlIn(REVIEW_DECISION_ACTIONS)}),
  reason_code          TEXT CHECK (reason_code IS NULL OR reason_code IN ${sqlIn(REVIEW_REMOVE_REASONS)}),
  appeal_deadline      TEXT,
  created_at           TEXT NOT NULL CHECK (created_at GLOB ${ISO_MS}),
  CHECK (coalesce((action IN ('reject_held', 'remove')) = (reason_code IS NOT NULL), 0)),
  CHECK (coalesce(CASE WHEN action IN ('reject_held', 'remove') THEN appeal_deadline = ${ISO_PLUS('created_at', `+${APPEAL_WINDOW_DAYS} days`)}
                       ELSE appeal_deadline IS NULL END, 0))
) STRICT;
CREATE TABLE IF NOT EXISTS review_reports (
  id                  TEXT NOT NULL PRIMARY KEY CHECK (id GLOB 'rr-${HEX16}'),
  review_id           TEXT NOT NULL REFERENCES booking_reviews(id),
  reporter_account_id TEXT NOT NULL REFERENCES personas(id),
  reason              TEXT NOT NULL CHECK (reason IN ${sqlIn(REVIEW_REPORT_REASONS)}),
  status              TEXT NOT NULL CHECK (status IN ${sqlIn(REVIEW_REPORT_STATUSES)}),
  client_id           TEXT NOT NULL CHECK (client_id GLOB ${UUID4}),
  created_at          TEXT NOT NULL CHECK (created_at GLOB ${ISO_MS}),
  closed_by           TEXT REFERENCES personas(id),
  closed_at           TEXT CHECK (closed_at IS NULL OR closed_at GLOB ${ISO_MS}),
  outcome             TEXT CHECK (outcome IS NULL OR outcome IN ${sqlIn(REVIEW_REPORT_OUTCOMES)}),
  UNIQUE (reporter_account_id, client_id),
  CHECK (coalesce(CASE WHEN status = 'closed' THEN outcome IS NOT NULL AND closed_by IS NOT NULL AND closed_at IS NOT NULL
                       ELSE outcome IS NULL AND closed_by IS NULL AND closed_at IS NULL END, 0)),
  CHECK (coalesce(closed_at IS NULL OR closed_at >= created_at, 0))
) STRICT;
CREATE UNIQUE INDEX IF NOT EXISTS one_open_review_report ON review_reports (reporter_account_id, review_id) WHERE status = 'open';
CREATE TABLE IF NOT EXISTS risk_signals (
  id                  TEXT NOT NULL PRIMARY KEY CHECK (id GLOB 'rs-${HEX16}'),
  subject_account_id  TEXT NOT NULL REFERENCES personas(id),
  signal              TEXT NOT NULL CHECK (signal IN ${sqlIn(SIGNALS)}),
  source_kind         TEXT NOT NULL CHECK (source_kind IN ${sqlIn(SIGNAL_SOURCE_KINDS)}),
  source_id           TEXT NOT NULL CHECK (length(source_id) BETWEEN 1 AND 80),
  reporter_account_id TEXT REFERENCES personas(id),
  qualified           INTEGER NOT NULL CHECK (qualified IN (0, 1)),
  counted             INTEGER NOT NULL CHECK (counted IN (0, 1)),
  created_at          TEXT NOT NULL CHECK (created_at GLOB ${ISO_MS}),
  UNIQUE (source_kind, source_id),
  CHECK (coalesce(counted = 0 OR (qualified = 1 AND source_kind IN ('message_report', 'content_report') AND reporter_account_id IS NOT NULL), 0)),
  CHECK (coalesce(reporter_account_id IS NULL OR reporter_account_id <> subject_account_id, 0))
) STRICT;
CREATE TABLE IF NOT EXISTS enforcement_actions (
  id                 TEXT NOT NULL PRIMARY KEY CHECK (id GLOB 'ea-${HEX16}'),
  subject_account_id TEXT NOT NULL REFERENCES personas(id),
  kind               TEXT NOT NULL CHECK (kind IN ${sqlIn(ENFORCEMENT_KINDS)}),
  origin             TEXT NOT NULL CHECK (origin IN ${sqlIn(ENFORCEMENT_ORIGINS)}),
  scope              TEXT NOT NULL CHECK (scope IN ${sqlIn(ENFORCEMENT_SCOPES)}),
  reason_code        TEXT CHECK (reason_code IS NULL OR length(reason_code) <= 200),
  starts_at          TEXT NOT NULL,
  ends_at            TEXT CHECK (ends_at IS NULL OR ends_at GLOB ${ISO_MS}),
  decided_by         TEXT REFERENCES personas(id),
  booking_id         TEXT REFERENCES bookings(id),
  evidence_kind      TEXT CHECK (evidence_kind IS NULL OR evidence_kind IN ${sqlIn(EVIDENCE_KINDS)}),
  evidence_id        TEXT,
  appeal_deadline    TEXT,
  created_at         TEXT NOT NULL CHECK (created_at GLOB ${ISO_MS}),
  CHECK (coalesce(starts_at GLOB ${ISO_MS} OR origin = 'migration', 0)),
  CHECK (coalesce(CASE kind
    WHEN 'temporary_risk' THEN origin IN ('emergency_trigger', 'report_threshold') AND decided_by IS NULL AND ends_at IS NOT NULL
      AND ends_at > starts_at AND ends_at <= ${ISO_PLUS('starts_at', `+${RISK_MAX_HOURS} hours`)} AND evidence_kind IS NULL
    WHEN 'suspension' THEN origin = 'moderator' AND decided_by IS NOT NULL AND reason_code IS NOT NULL
      AND evidence_kind IS NOT NULL AND (ends_at IS NULL OR ends_at > starts_at) AND booking_id IS NULL
    ELSE origin IN ('ops', 'migration') AND decided_by IS NULL AND ends_at IS NULL AND evidence_kind IS NULL AND booking_id IS NULL END, 0)),
  CHECK (coalesce((origin = 'emergency_trigger') = (booking_id IS NOT NULL), 0)),
  CHECK (coalesce((evidence_kind IS NULL) = (evidence_id IS NULL), 0)),
  CHECK (coalesce(CASE WHEN kind IN ('temporary_risk', 'suspension') THEN appeal_deadline = ${ISO_PLUS('starts_at', `+${APPEAL_WINDOW_DAYS} days`)}
                       ELSE appeal_deadline IS NULL END, 0)),
  CHECK (coalesce(decided_by IS NULL OR decided_by <> subject_account_id, 0))
) STRICT;
CREATE UNIQUE INDEX IF NOT EXISTS one_emergency_action_per_booking ON enforcement_actions (booking_id) WHERE booking_id IS NOT NULL;
CREATE TABLE IF NOT EXISTS enforcement_reviews (
  id                 TEXT NOT NULL PRIMARY KEY CHECK (id GLOB 'er-${HEX16}'),
  subject_account_id TEXT NOT NULL REFERENCES personas(id),
  trigger            TEXT NOT NULL CHECK (trigger IN ${sqlIn(ENFORCEMENT_REVIEW_TRIGGERS)}),
  action_id          TEXT UNIQUE REFERENCES enforcement_actions(id),
  incident_id        TEXT UNIQUE REFERENCES incidents(id),
  priority           INTEGER NOT NULL CHECK (priority BETWEEN 0 AND ${REVIEW_ITEM_PRIORITY_MAX}),
  status             TEXT NOT NULL CHECK (status IN ${sqlIn(ENFORCEMENT_REVIEW_STATUSES)}),
  decided_by         TEXT REFERENCES personas(id),
  decision           TEXT CHECK (decision IS NULL OR decision IN ${sqlIn(ENFORCEMENT_REVIEW_DECISIONS)}),
  decided_at         TEXT CHECK (decided_at IS NULL OR decided_at GLOB ${ISO_MS}),
  version            INTEGER NOT NULL CHECK (version >= 1),
  created_at         TEXT NOT NULL CHECK (created_at GLOB ${ISO_MS}),
  CHECK (coalesce(CASE trigger WHEN 'emergency' THEN action_id IS NOT NULL WHEN 'report_threshold' THEN action_id IS NOT NULL AND incident_id IS NULL
                               WHEN 'incident_review' THEN action_id IS NULL AND incident_id IS NOT NULL
                               ELSE action_id IS NULL AND incident_id IS NULL END, 0)),
  CHECK (coalesce(CASE status WHEN 'decided' THEN decided_by IS NOT NULL AND decision IS NOT NULL AND decided_at IS NOT NULL AND decided_at >= created_at
                              ELSE decided_by IS NULL AND decision IS NULL AND decided_at IS NULL END, 0)),
  CHECK (coalesce(decided_by IS NULL OR decided_by <> subject_account_id, 0))
) STRICT;
CREATE TABLE IF NOT EXISTS appeals (
  id                   TEXT NOT NULL PRIMARY KEY CHECK (id GLOB 'ap-${HEX16}'),
  target_kind          TEXT NOT NULL CHECK (target_kind IN ${sqlIn(APPEAL_TARGET_KINDS)}),
  target_id            TEXT NOT NULL,
  appellant_account_id TEXT NOT NULL REFERENCES personas(id),
  statement            TEXT NOT NULL CHECK (${TEXT_OK('statement', APPEAL_STATEMENT_MAX)}),
  rule_ids             TEXT NOT NULL CHECK (json_valid(rule_ids) AND json_type(rule_ids) = 'array'),
  status               TEXT NOT NULL CHECK (status IN ${sqlIn(APPEAL_STATUSES)}),
  decided_by           TEXT REFERENCES personas(id),
  outcome              TEXT CHECK (outcome IS NULL OR outcome IN ${sqlIn(APPEAL_OUTCOMES)}),
  outcome_reason       TEXT CHECK (outcome_reason IS NULL OR outcome_reason IN ${sqlIn(APPEAL_BLOCK_REASONS)}),
  version              INTEGER NOT NULL CHECK (version >= 1),
  client_id            TEXT NOT NULL CHECK (client_id GLOB ${UUID4}),
  created_at           TEXT NOT NULL CHECK (created_at GLOB ${ISO_MS}),
  decided_at           TEXT CHECK (decided_at IS NULL OR decided_at GLOB ${ISO_MS}),
  UNIQUE (target_kind, target_id),
  UNIQUE (appellant_account_id, client_id),
  CHECK (coalesce(CASE status WHEN 'decided' THEN decided_by IS NOT NULL AND outcome IS NOT NULL AND decided_at IS NOT NULL AND decided_at >= created_at
                              ELSE decided_by IS NULL AND outcome IS NULL AND outcome_reason IS NULL AND decided_at IS NULL END, 0)),
  CHECK (coalesce((outcome = 'reversed_restore_blocked') = (outcome_reason IS NOT NULL), 1)),
  CHECK (coalesce(outcome IS NULL OR outcome <> 'overturned' OR target_kind = 'enforcement', 0)),
  CHECK (coalesce(outcome IS NULL OR outcome <> 'reversed_restore_blocked' OR target_kind <> 'enforcement', 0)),
  CHECK (coalesce(decided_by IS NULL OR decided_by <> appellant_account_id, 0))
) STRICT;
CREATE TABLE IF NOT EXISTS enforcement_lifts (
  action_id        TEXT NOT NULL PRIMARY KEY REFERENCES enforcement_actions(id),
  basis            TEXT NOT NULL CHECK (basis IN ${sqlIn(LIFT_BASES)}),
  actor_account_id TEXT REFERENCES personas(id),
  at               TEXT NOT NULL CHECK (at GLOB ${ISO_MS}),
  CHECK (coalesce((basis = 'ops_clear') = (actor_account_id IS NULL), 0))
) STRICT;
CREATE TABLE IF NOT EXISTS account_notices (
  id                   TEXT NOT NULL PRIMARY KEY CHECK (id GLOB 'an-${HEX16}'),
  recipient_account_id TEXT NOT NULL REFERENCES personas(id),
  kind                 TEXT NOT NULL CHECK (kind IN ${sqlIn(ACCOUNT_NOTICE_KINDS)}),
  booking_id           TEXT REFERENCES bookings(id),
  review_id            TEXT REFERENCES booking_reviews(id),
  plan_id              TEXT REFERENCES recurring_plans(id),
  action_id            TEXT REFERENCES enforcement_actions(id),
  appeal_id            TEXT REFERENCES appeals(id),
  dedup_key            TEXT NOT NULL UNIQUE CHECK (length(dedup_key) BETWEEN 1 AND 200),
  created_at           TEXT NOT NULL CHECK (created_at GLOB ${ISO_MS}),
  read_at              TEXT CHECK (read_at IS NULL OR read_at GLOB ${ISO_MS}),
  CHECK (coalesce(CASE
    WHEN kind = 'review_open' THEN booking_id IS NOT NULL AND review_id IS NULL AND plan_id IS NULL AND action_id IS NULL AND appeal_id IS NULL
    WHEN kind GLOB 'review_*' THEN booking_id IS NOT NULL AND review_id IS NOT NULL AND plan_id IS NULL AND action_id IS NULL AND appeal_id IS NULL
    WHEN kind GLOB 'recurring_*' THEN plan_id IS NOT NULL AND booking_id IS NULL AND review_id IS NULL AND action_id IS NULL AND appeal_id IS NULL
    WHEN kind GLOB 'restriction_*' THEN action_id IS NOT NULL AND booking_id IS NULL AND review_id IS NULL AND plan_id IS NULL AND appeal_id IS NULL
    ELSE appeal_id IS NOT NULL AND booking_id IS NULL AND review_id IS NULL AND plan_id IS NULL AND action_id IS NULL END, 0)),
  CHECK (coalesce(read_at IS NULL OR read_at >= created_at, 0))
) STRICT;

CREATE TRIGGER IF NOT EXISTS fv_insert_guard BEFORE INSERT ON favorites
  WHEN coalesce(EXISTS (SELECT 1 FROM favorites WHERE id = NEW.id)
    OR NEW.removed_at IS NOT NULL
    OR NOT ${ACCOUNT('NEW.owner_account_id')}
    OR (SELECT persona_id FROM companion_profiles WHERE id = NEW.profile_id) IS NEW.owner_account_id
    OR (NEW.recipient_id IS NOT NULL AND NOT ${ACTIVE_MANAGER('NEW.owner_account_id', 'NEW.recipient_id')}), 1)
  BEGIN SELECT RAISE(ABORT, 'invalid favorite'); END;
CREATE TRIGGER IF NOT EXISTS fv_update_guard BEFORE UPDATE ON favorites
  WHEN NOT coalesce(NEW.id = OLD.id AND NEW.owner_account_id = OLD.owner_account_id AND NEW.recipient_id IS OLD.recipient_id
    AND NEW.profile_id = OLD.profile_id AND NEW.created_at = OLD.created_at
    AND OLD.removed_at IS NULL AND NEW.removed_at IS NOT NULL, 0)
  BEGIN SELECT RAISE(ABORT, 'a favorite is only ever removed, once; a removed favorite is a tombstone'); END;
CREATE TRIGGER IF NOT EXISTS fv_delete_guard BEFORE DELETE ON favorites
  WHEN NOT ${RESET_LOCK_HELD}
  BEGIN SELECT RAISE(ABORT, 'favorites is deleted only by the fixture reset'); END;

CREATE TRIGGER IF NOT EXISTS rl_insert_guard BEFORE INSERT ON rebook_links
  WHEN coalesce(EXISTS (SELECT 1 FROM rebook_links WHERE proposal_id = NEW.proposal_id)
    OR NOT EXISTS (SELECT 1 FROM proposals p JOIN bookings b ON b.id = NEW.source_booking_id
      WHERE p.id = NEW.proposal_id AND p.origin = 'profile' AND p.status = 'open'
        AND p.recipient_id = b.recipient_id AND p.companion_account_id = b.companion_account_id)
    OR EXISTS (SELECT 1 FROM recurring_instances i WHERE i.proposal_id = NEW.proposal_id), 1)
  BEGIN SELECT RAISE(ABORT, 'invalid rebook link'); END;
CREATE TRIGGER IF NOT EXISTS rl_no_update BEFORE UPDATE ON rebook_links
  BEGIN SELECT RAISE(ABORT, 'rebook_links is insert-once'); END;
CREATE TRIGGER IF NOT EXISTS rl_delete_guard BEFORE DELETE ON rebook_links
  WHEN NOT ${RESET_LOCK_HELD}
  BEGIN SELECT RAISE(ABORT, 'rebook_links is deleted only by the fixture reset'); END;

CREATE TRIGGER IF NOT EXISTS rp_insert_guard BEFORE INSERT ON recurring_plans
  WHEN coalesce(EXISTS (SELECT 1 FROM recurring_plans WHERE id = NEW.id OR (owner_account_id = NEW.owner_account_id AND client_id = NEW.client_id))
    OR NEW.status IS NOT 'active' OR NEW.version IS NOT 1 OR NEW.updated_at IS NOT NEW.created_at
    OR NOT ${ACCOUNT('NEW.owner_account_id')}
    OR (SELECT persona_id FROM companion_profiles WHERE id = NEW.profile_id) IS NEW.owner_account_id
    OR NOT ((SELECT self_account_id FROM recipient_profiles WHERE id = NEW.recipient_id) IS NEW.owner_account_id
      OR ${ACTIVE_MANAGER('NEW.owner_account_id', 'NEW.recipient_id')}), 1)
  BEGIN SELECT RAISE(ABORT, 'invalid recurring plan'); END;
CREATE TRIGGER IF NOT EXISTS rp_update_guard BEFORE UPDATE ON recurring_plans
  WHEN NOT coalesce(NEW.id = OLD.id AND NEW.owner_account_id = OLD.owner_account_id AND NEW.recipient_id = OLD.recipient_id
    AND NEW.profile_id = OLD.profile_id AND NEW.category = OLD.category AND NEW.weekday = OLD.weekday AND NEW.start_hm = OLD.start_hm
    AND NEW.duration_min = OLD.duration_min AND NEW.place_type = OLD.place_type AND NEW.max_instances = OLD.max_instances
    AND NEW.end_date IS OLD.end_date AND NEW.client_id = OLD.client_id AND NEW.created_at = OLD.created_at
    AND NEW.version = OLD.version + 1 AND NEW.updated_at >= OLD.updated_at AND OLD.status = 'active', 0)
  BEGIN SELECT RAISE(ABORT, 'a plan changes only while active: a version bump, or its end'); END;
CREATE TRIGGER IF NOT EXISTS rp_delete_guard BEFORE DELETE ON recurring_plans
  WHEN NOT ${RESET_LOCK_HELD}
  BEGIN SELECT RAISE(ABORT, 'recurring_plans is deleted only by the fixture reset'); END;

CREATE TRIGGER IF NOT EXISTS ri_insert_guard BEFORE INSERT ON recurring_instances
  WHEN coalesce(EXISTS (SELECT 1 FROM recurring_instances WHERE id = NEW.id)
    OR NEW.seq IS NOT (SELECT coalesce(max(seq), 0) + 1 FROM recurring_instances WHERE plan_id = NEW.plan_id)
    OR NEW.seq > (SELECT max_instances FROM recurring_plans WHERE id = NEW.plan_id)
    OR (SELECT status FROM recurring_plans WHERE id = NEW.plan_id) IS NOT 'active'
    OR NEW.version IS NOT 1 OR NEW.skipped_at IS NOT NULL OR NEW.updated_at IS NOT NEW.created_at
    OR CAST(strftime('%w', NEW.slot_date) AS INTEGER) IS NOT (SELECT weekday FROM recurring_plans WHERE id = NEW.plan_id)
    OR NEW.slot_date > coalesce((SELECT end_date FROM recurring_plans WHERE id = NEW.plan_id), '9999-12-31')
    OR (NEW.proposal_id IS NOT NULL AND (NOT ${PROPOSAL_MATCHES_PLAN('NEW.proposal_id', 'NEW.plan_id')}
      OR ${OUTSTANDING_SIBLING('NEW.plan_id', 'NEW.id')}
      OR EXISTS (SELECT 1 FROM rebook_links l WHERE l.proposal_id = NEW.proposal_id))), 1)
  BEGIN SELECT RAISE(ABORT, 'invalid recurring instance'); END;
CREATE TRIGGER IF NOT EXISTS ri_update_guard BEFORE UPDATE ON recurring_instances
  WHEN NOT coalesce(NEW.id = OLD.id AND NEW.plan_id = OLD.plan_id AND NEW.seq = OLD.seq AND NEW.slot_date = OLD.slot_date
    AND NEW.client_id = OLD.client_id AND NEW.created_at = OLD.created_at
    AND NEW.version = OLD.version + 1 AND NEW.updated_at >= OLD.updated_at
    AND OLD.proposal_id IS NULL AND OLD.skipped_at IS NULL
    AND (SELECT status FROM recurring_plans WHERE id = NEW.plan_id) = 'active'
    AND ((NEW.proposal_id IS NOT NULL AND NEW.skipped_at IS NULL AND ${PROPOSAL_MATCHES_PLAN('NEW.proposal_id', 'NEW.plan_id')}
          AND NOT ${OUTSTANDING_SIBLING('NEW.plan_id', 'NEW.id')}
          AND NOT EXISTS (SELECT 1 FROM rebook_links l WHERE l.proposal_id = NEW.proposal_id))
      OR (NEW.proposal_id IS NULL AND NEW.skipped_at IS NOT NULL AND NEW.skipped_at = NEW.updated_at)), 0)
  BEGIN SELECT RAISE(ABORT, 'a pending instance is only offered (one outstanding per plan) or skipped, once'); END;
CREATE TRIGGER IF NOT EXISTS ri_delete_guard BEFORE DELETE ON recurring_instances
  WHEN NOT ${RESET_LOCK_HELD}
  BEGIN SELECT RAISE(ABORT, 'recurring_instances is deleted only by the fixture reset'); END;

CREATE TRIGGER IF NOT EXISTS rv_insert_guard BEFORE INSERT ON booking_reviews
  WHEN coalesce(EXISTS (SELECT 1 FROM booking_reviews WHERE id = NEW.id OR (booking_id = NEW.booking_id AND side = NEW.side)
      OR (author_account_id = NEW.author_account_id AND client_id = NEW.client_id))
    OR NEW.status IS NOT (CASE NEW.outcome WHEN 'pass' THEN 'sealed' ELSE 'held' END)
    OR NEW.version IS NOT 1 OR NEW.updated_at IS NOT NEW.created_at OR NEW.released_at IS NOT NULL
    OR NOT ${ACTIVE_ACCOUNT('NEW.author_account_id')}
    OR NOT ${REVIEW_ELIGIBLE_VISIT('NEW.booking_id')}
    OR NEW.created_at < (SELECT closed_at FROM visits WHERE booking_id = NEW.booking_id)
    OR ${OPEN_DISPUTE('NEW.booking_id')}
    OR ${BAD_REVIEW_RULE_IDS('NEW.rule_ids')}
    OR EXISTS (SELECT 1 FROM json_each(NEW.tags) j WHERE j.type IS NOT 'text'
      OR (NEW.side = 'client_to_companion' AND j.value NOT IN ${sqlIn(REVIEW_TAGS.client_to_companion)})
      OR (NEW.side IS NOT 'client_to_companion' AND j.value NOT IN ${sqlIn(REVIEW_TAGS.companion_to_client)}))
    OR (SELECT count(*) FROM json_each(NEW.tags)) IS NOT (SELECT count(DISTINCT value) FROM json_each(NEW.tags))
    OR NOT (CASE NEW.author_role
      WHEN 'companion' THEN NEW.author_account_id = (SELECT companion_account_id FROM bookings WHERE id = NEW.booking_id)
      WHEN 'recipient_self' THEN NEW.author_account_id = (SELECT r.self_account_id FROM bookings b JOIN recipient_profiles r ON r.id = b.recipient_id WHERE b.id = NEW.booking_id)
      ELSE EXISTS (SELECT 1 FROM booking_authority ba JOIN manager_authorizations m ON m.id = ba.manager_auth_id
        WHERE ba.booking_id = NEW.booking_id AND ba.relation = 'manager' AND m.manager_account_id = NEW.author_account_id AND m.status = 'active') END), 1)
  BEGIN SELECT RAISE(ABORT, 'invalid review'); END;
CREATE TRIGGER IF NOT EXISTS rv_update_guard BEFORE UPDATE ON booking_reviews
  WHEN NOT coalesce(NEW.id = OLD.id AND NEW.booking_id = OLD.booking_id AND NEW.side = OLD.side AND NEW.author_account_id = OLD.author_account_id
    AND NEW.author_role = OLD.author_role AND NEW.stars = OLD.stars AND NEW.tags = OLD.tags AND NEW.text IS OLD.text
    AND NEW.outcome = OLD.outcome AND NEW.rule_ids = OLD.rule_ids AND NEW.rules_version = OLD.rules_version
    AND NEW.client_id = OLD.client_id AND NEW.created_at = OLD.created_at
    AND NEW.version = OLD.version + 1 AND NEW.updated_at >= OLD.updated_at
    AND (CASE
      WHEN OLD.status = 'held' AND NEW.status = 'sealed' THEN NEW.released_at IS NULL
        AND EXISTS (SELECT 1 FROM review_decisions d WHERE d.review_id = NEW.id AND d.target_version = OLD.version AND d.action = 'approve_held')
      WHEN OLD.status = 'held' AND NEW.status = 'removed' THEN NEW.released_at IS NULL
        AND EXISTS (SELECT 1 FROM review_decisions d WHERE d.review_id = NEW.id AND d.target_version = OLD.version AND d.action = 'reject_held')
      WHEN OLD.status = 'sealed' AND NEW.status = 'released' THEN NEW.released_at = NEW.updated_at AND NOT ${OPEN_DISPUTE('NEW.booking_id')}
      WHEN OLD.status = 'sealed' AND NEW.status = 'void' THEN NEW.released_at IS NULL AND NOT ${OPEN_DISPUTE('NEW.booking_id')}
        AND NOT ${REVIEW_ELIGIBLE_VISIT('NEW.booking_id')}
      WHEN OLD.status = 'released' AND NEW.status = 'removed' THEN NEW.released_at IS OLD.released_at
        AND EXISTS (SELECT 1 FROM review_decisions d WHERE d.review_id = NEW.id AND d.target_version = OLD.version AND d.action = 'remove')
      WHEN OLD.status = 'removed' AND NEW.status = 'released' THEN NEW.released_at IS NOT NULL AND (OLD.released_at IS NULL OR NEW.released_at = OLD.released_at)
        AND EXISTS (SELECT 1 FROM review_decisions d WHERE d.review_id = NEW.id AND d.target_version = OLD.version AND d.action = 'restore')
      ELSE 0 END), 0)
  BEGIN SELECT RAISE(ABORT, 'a review changes only by a legal versioned transition'); END;
CREATE TRIGGER IF NOT EXISTS rv_delete_guard BEFORE DELETE ON booking_reviews
  WHEN NOT ${RESET_LOCK_HELD}
  BEGIN SELECT RAISE(ABORT, 'booking_reviews is deleted only by the fixture reset'); END;

CREATE TRIGGER IF NOT EXISTS rd_insert_guard BEFORE INSERT ON review_decisions
  WHEN coalesce(EXISTS (SELECT 1 FROM review_decisions WHERE id = NEW.id)
    OR NOT ${MODERATOR_OK('NEW.moderator_account_id')}
    OR ${REVIEW_PARTY('NEW.review_id', 'NEW.moderator_account_id')}
    OR NEW.target_version IS NOT (SELECT version FROM booking_reviews WHERE id = NEW.review_id)
    OR NEW.created_at < (SELECT updated_at FROM booking_reviews WHERE id = NEW.review_id)
    OR NOT (CASE NEW.action
      WHEN 'approve_held' THEN (SELECT status FROM booking_reviews WHERE id = NEW.review_id) = 'held'
      WHEN 'reject_held' THEN (SELECT status FROM booking_reviews WHERE id = NEW.review_id) = 'held'
      WHEN 'keep' THEN (SELECT status FROM booking_reviews WHERE id = NEW.review_id) = 'released'
      WHEN 'remove' THEN (SELECT status FROM booking_reviews WHERE id = NEW.review_id) = 'released'
      ELSE (SELECT status FROM booking_reviews WHERE id = NEW.review_id) = 'removed'
        AND EXISTS (SELECT 1 FROM appeals a JOIN review_decisions r ON r.id = a.target_id
          WHERE a.target_kind = 'review_decision' AND a.outcome = 'reversed' AND a.decided_by = NEW.moderator_account_id
            AND r.review_id = NEW.review_id AND r.action IN ('reject_held', 'remove')
            AND NOT EXISTS (SELECT 1 FROM review_decisions r2 WHERE r2.review_id = NEW.review_id AND r2.created_at > r.created_at)) END), 1)
  BEGIN SELECT RAISE(ABORT, 'invalid review decision'); END;
CREATE TRIGGER IF NOT EXISTS rd_no_update BEFORE UPDATE ON review_decisions
  BEGIN SELECT RAISE(ABORT, 'review_decisions is append-only'); END;
CREATE TRIGGER IF NOT EXISTS rd_delete_guard BEFORE DELETE ON review_decisions
  WHEN NOT ${RESET_LOCK_HELD}
  BEGIN SELECT RAISE(ABORT, 'review_decisions is deleted only by the fixture reset'); END;

CREATE TRIGGER IF NOT EXISTS rr_insert_guard BEFORE INSERT ON review_reports
  WHEN coalesce(EXISTS (SELECT 1 FROM review_reports WHERE id = NEW.id OR (reporter_account_id = NEW.reporter_account_id AND client_id = NEW.client_id))
    OR NEW.status IS NOT 'open'
    OR NOT ${ACCOUNT('NEW.reporter_account_id')}
    OR (SELECT author_account_id FROM booking_reviews WHERE id = NEW.review_id) IS NEW.reporter_account_id
    OR (SELECT status FROM booking_reviews WHERE id = NEW.review_id) IS NOT 'released'
    OR NEW.created_at < (SELECT released_at FROM booking_reviews WHERE id = NEW.review_id), 1)
  BEGIN SELECT RAISE(ABORT, 'invalid review report'); END;
CREATE TRIGGER IF NOT EXISTS rr_update_guard BEFORE UPDATE ON review_reports
  WHEN NOT coalesce(NEW.id = OLD.id AND NEW.review_id = OLD.review_id AND NEW.reporter_account_id = OLD.reporter_account_id
    AND NEW.reason = OLD.reason AND NEW.client_id = OLD.client_id AND NEW.created_at = OLD.created_at
    AND OLD.status = 'open' AND NEW.status = 'closed'
    AND ${MODERATOR_OK('NEW.closed_by')} AND NEW.closed_by <> NEW.reporter_account_id
    AND NOT ${REVIEW_PARTY('NEW.review_id', 'NEW.closed_by')}
    AND EXISTS (SELECT 1 FROM review_decisions d WHERE d.review_id = NEW.review_id AND d.moderator_account_id = NEW.closed_by
      AND d.created_at = NEW.closed_at AND d.action = (CASE NEW.outcome WHEN 'removed' THEN 'remove' ELSE 'keep' END)), 0)
  BEGIN SELECT RAISE(ABORT, 'a review report is closed once, with a decision, by a moderator who is not a party'); END;
CREATE TRIGGER IF NOT EXISTS rr_delete_guard BEFORE DELETE ON review_reports
  WHEN NOT ${RESET_LOCK_HELD}
  BEGIN SELECT RAISE(ABORT, 'review_reports is deleted only by the fixture reset'); END;

CREATE TRIGGER IF NOT EXISTS rs_insert_guard BEFORE INSERT ON risk_signals
  WHEN coalesce(EXISTS (SELECT 1 FROM risk_signals WHERE id = NEW.id OR (source_kind = NEW.source_kind AND source_id = NEW.source_id))
    OR NOT ${ACCOUNT('NEW.subject_account_id')}
    OR NOT (CASE NEW.source_kind
      WHEN 'incident' THEN NEW.signal IN ('incident_urgent_blocking', 'incident_routine') AND EXISTS (SELECT 1 FROM incidents i
        WHERE i.id = NEW.source_id AND (NEW.signal = 'incident_urgent_blocking') = (i.severity = 'urgent' AND i.blocking = 1)
          AND NEW.reporter_account_id IS (CASE i.reporter_role WHEN 'operator_for_recipient' THEN NULL ELSE i.reporter_account_id END)
          AND NEW.subject_account_id <> i.reporter_account_id AND ${BOOKING_PARTY('i.booking_id', 'NEW.subject_account_id')})
      WHEN 'message_report' THEN NEW.signal = 'message_report' AND EXISTS (SELECT 1 FROM message_reports r JOIN messages m ON m.id = r.message_id
        WHERE r.id = NEW.source_id AND r.reporter_account_id = NEW.reporter_account_id AND m.sender_account_id = NEW.subject_account_id)
      WHEN 'content_report' THEN NEW.signal = 'content_report' AND EXISTS (SELECT 1 FROM content_reports r
        WHERE r.id = NEW.source_id AND r.reporter_account_id = NEW.reporter_account_id
          AND ${TARGET_AUTHOR('r.target_post_id', 'r.target_comment_id')} = NEW.subject_account_id)
      ELSE NEW.signal = 'reliability_pattern' AND NEW.reporter_account_id IS NULL AND NEW.qualified = 0 END)
    OR (NEW.counted = 1 AND EXISTS (SELECT 1 FROM risk_signals s WHERE s.counted = 1 AND s.reporter_account_id = NEW.reporter_account_id
      AND s.subject_account_id = NEW.subject_account_id AND s.created_at > ${ISO_PLUS('NEW.created_at', `-${SIGNAL_DEDUP_DAYS} days`)})), 1)
  BEGIN SELECT RAISE(ABORT, 'invalid risk signal'); END;
CREATE TRIGGER IF NOT EXISTS rs_no_update BEFORE UPDATE ON risk_signals
  BEGIN SELECT RAISE(ABORT, 'risk_signals is append-only'); END;
CREATE TRIGGER IF NOT EXISTS rs_delete_guard BEFORE DELETE ON risk_signals
  WHEN NOT ${RESET_LOCK_HELD}
  BEGIN SELECT RAISE(ABORT, 'risk_signals is deleted only by the fixture reset'); END;

CREATE TRIGGER IF NOT EXISTS ea_insert_guard BEFORE INSERT ON enforcement_actions
  WHEN coalesce(EXISTS (SELECT 1 FROM enforcement_actions WHERE id = NEW.id)
    OR NOT ${ACCOUNT('NEW.subject_account_id')}
    OR (NEW.origin <> 'migration' AND NEW.starts_at <> NEW.created_at)
    OR (NEW.origin = 'migration' AND (SELECT value FROM meta WHERE key = 'fixture_version') IS NOT 'fixture-v9')
    OR (NEW.kind = 'suspension' AND NOT (${MODERATOR_OK('NEW.decided_by')} AND (CASE NEW.evidence_kind
      WHEN 'incident' THEN EXISTS (SELECT 1 FROM incidents i WHERE i.id = NEW.evidence_id AND i.status <> 'open'
        AND ${BOOKING_PARTY('i.booking_id', 'NEW.subject_account_id')})
      WHEN 'content_decision' THEN EXISTS (SELECT 1 FROM content_decisions d WHERE d.id = NEW.evidence_id AND d.action = 'remove'
        AND ${TARGET_AUTHOR('d.target_post_id', 'd.target_comment_id')} = NEW.subject_account_id)
      WHEN 'message_report' THEN EXISTS (SELECT 1 FROM message_reports r JOIN messages m ON m.id = r.message_id
        WHERE r.id = NEW.evidence_id AND r.status = 'closed' AND r.outcome = 'reviewed_noted' AND m.sender_account_id = NEW.subject_account_id)
      ELSE EXISTS (SELECT 1 FROM booking_reviews v WHERE v.id = NEW.evidence_id AND v.author_account_id = NEW.subject_account_id
        AND v.status IN ('held', 'removed')) END)))
    OR (NEW.origin = 'emergency_trigger' AND (NEW.subject_account_id IS NOT (SELECT companion_account_id FROM bookings WHERE id = NEW.booking_id)
      OR EXISTS (SELECT 1 FROM enforcement_actions a WHERE a.subject_account_id = NEW.subject_account_id AND a.kind = 'temporary_risk'
        AND a.ends_at > NEW.starts_at AND NOT EXISTS (SELECT 1 FROM enforcement_lifts l WHERE l.action_id = a.id))))
    OR (NEW.origin = 'report_threshold' AND EXISTS (SELECT 1 FROM enforcement_actions a WHERE a.subject_account_id = NEW.subject_account_id
      AND a.kind = 'temporary_risk' AND a.starts_at > ${ISO_PLUS('NEW.starts_at', `-${AUTOMATION_COOLDOWN_DAYS} days`)})), 1)
  BEGIN SELECT RAISE(ABORT, 'invalid enforcement action'); END;
CREATE TRIGGER IF NOT EXISTS ea_no_update BEFORE UPDATE ON enforcement_actions
  BEGIN SELECT RAISE(ABORT, 'enforcement_actions is append-only'); END;
CREATE TRIGGER IF NOT EXISTS ea_delete_guard BEFORE DELETE ON enforcement_actions
  WHEN NOT ${RESET_LOCK_HELD}
  BEGIN SELECT RAISE(ABORT, 'enforcement_actions is deleted only by the fixture reset'); END;

CREATE TRIGGER IF NOT EXISTS er_insert_guard BEFORE INSERT ON enforcement_reviews
  WHEN coalesce(EXISTS (SELECT 1 FROM enforcement_reviews WHERE id = NEW.id)
    OR NEW.status IS NOT 'open' OR NEW.version IS NOT 1
    OR NOT ${ACCOUNT('NEW.subject_account_id')}
    OR (NEW.action_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM enforcement_actions a WHERE a.id = NEW.action_id
      AND a.subject_account_id = NEW.subject_account_id AND a.origin = (CASE NEW.trigger WHEN 'emergency' THEN 'emergency_trigger' ELSE 'report_threshold' END)))
    OR (NEW.incident_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM incidents i WHERE i.id = NEW.incident_id
      AND ${BOOKING_PARTY('i.booking_id', 'NEW.subject_account_id')})), 1)
  BEGIN SELECT RAISE(ABORT, 'invalid enforcement review item'); END;
CREATE TRIGGER IF NOT EXISTS er_update_guard BEFORE UPDATE ON enforcement_reviews
  WHEN NOT coalesce(NEW.id = OLD.id AND NEW.subject_account_id = OLD.subject_account_id AND NEW.trigger = OLD.trigger
    AND NEW.action_id IS OLD.action_id AND NEW.incident_id IS OLD.incident_id AND NEW.created_at = OLD.created_at
    AND NEW.version = OLD.version + 1 AND OLD.status = 'open'
    AND ((NEW.status = 'open' AND NEW.priority > OLD.priority)
      OR (NEW.status = 'decided' AND NEW.priority = OLD.priority AND ${MODERATOR_OK('NEW.decided_by')}
        AND (CASE NEW.decision
          WHEN 'confirm_suspension' THEN EXISTS (SELECT 1 FROM enforcement_actions s WHERE s.subject_account_id = NEW.subject_account_id
            AND s.kind = 'suspension' AND s.decided_by = NEW.decided_by AND s.created_at = NEW.decided_at)
          WHEN 'release_early' THEN EXISTS (SELECT 1 FROM enforcement_lifts l WHERE l.action_id = NEW.action_id
            AND l.basis = 'moderator_lift' AND l.actor_account_id = NEW.decided_by AND l.at = NEW.decided_at)
          ELSE 1 END))), 0)
  BEGIN SELECT RAISE(ABORT, 'a review item only rises in priority, or is decided once by a moderator'); END;
CREATE TRIGGER IF NOT EXISTS er_delete_guard BEFORE DELETE ON enforcement_reviews
  WHEN NOT ${RESET_LOCK_HELD}
  BEGIN SELECT RAISE(ABORT, 'enforcement_reviews is deleted only by the fixture reset'); END;

CREATE TRIGGER IF NOT EXISTS ap_insert_guard BEFORE INSERT ON appeals
  WHEN coalesce(EXISTS (SELECT 1 FROM appeals WHERE id = NEW.id OR (target_kind = NEW.target_kind AND target_id = NEW.target_id)
      OR (appellant_account_id = NEW.appellant_account_id AND client_id = NEW.client_id))
    OR NEW.status IS NOT 'pending' OR NEW.version IS NOT 1
    OR NOT ${ACCOUNT('NEW.appellant_account_id')}
    OR ${BAD_RULE_IDS('NEW.rule_ids')}
    OR NOT (CASE NEW.target_kind
      WHEN 'enforcement' THEN EXISTS (SELECT 1 FROM enforcement_actions a WHERE a.id = NEW.target_id
        AND a.subject_account_id = NEW.appellant_account_id AND a.kind IN ('temporary_risk', 'suspension')
        AND NEW.created_at >= a.created_at AND NEW.created_at <= a.appeal_deadline)
      WHEN 'content_decision' THEN EXISTS (SELECT 1 FROM content_decisions d WHERE d.id = NEW.target_id AND d.action = 'remove'
        AND ${TARGET_AUTHOR('d.target_post_id', 'd.target_comment_id')} = NEW.appellant_account_id
        AND NEW.created_at >= d.created_at AND NEW.created_at <= ${ISO_PLUS('d.created_at', `+${APPEAL_WINDOW_DAYS} days`)})
      ELSE EXISTS (SELECT 1 FROM review_decisions d JOIN booking_reviews v ON v.id = d.review_id WHERE d.id = NEW.target_id
        AND d.action IN ('reject_held', 'remove') AND v.author_account_id = NEW.appellant_account_id
        AND NEW.created_at >= d.created_at AND NEW.created_at <= d.appeal_deadline) END), 1)
  BEGIN SELECT RAISE(ABORT, 'invalid appeal'); END;
CREATE TRIGGER IF NOT EXISTS ap_update_guard BEFORE UPDATE ON appeals
  WHEN NOT coalesce(NEW.id = OLD.id AND NEW.target_kind = OLD.target_kind AND NEW.target_id = OLD.target_id
    AND NEW.appellant_account_id = OLD.appellant_account_id AND NEW.statement = OLD.statement AND NEW.rule_ids = OLD.rule_ids
    AND NEW.client_id = OLD.client_id AND NEW.created_at = OLD.created_at
    AND NEW.version = OLD.version + 1 AND OLD.status = 'pending' AND NEW.status = 'decided'
    AND ${MODERATOR_OK('NEW.decided_by')}
    AND (CASE NEW.target_kind
      WHEN 'enforcement' THEN (SELECT decided_by FROM enforcement_actions WHERE id = NEW.target_id) IS NOT NEW.decided_by
      WHEN 'content_decision' THEN (SELECT moderator_account_id FROM content_decisions WHERE id = NEW.target_id) IS NOT NEW.decided_by
        AND ${TARGET_AUTHOR(
          '(SELECT target_post_id FROM content_decisions WHERE id = NEW.target_id)',
          '(SELECT target_comment_id FROM content_decisions WHERE id = NEW.target_id)',
        )} IS NOT NEW.decided_by
      ELSE (SELECT moderator_account_id FROM review_decisions WHERE id = NEW.target_id) IS NOT NEW.decided_by
        AND NOT ${REVIEW_PARTY('(SELECT review_id FROM review_decisions WHERE id = NEW.target_id)', 'NEW.decided_by')} END), 0)
  BEGIN SELECT RAISE(ABORT, 'an appeal is decided once, by a moderator independent of the appealed decision'); END;
CREATE TRIGGER IF NOT EXISTS ap_delete_guard BEFORE DELETE ON appeals
  WHEN NOT ${RESET_LOCK_HELD}
  BEGIN SELECT RAISE(ABORT, 'appeals is deleted only by the fixture reset'); END;

CREATE TRIGGER IF NOT EXISTS el_insert_guard BEFORE INSERT ON enforcement_lifts
  WHEN coalesce(EXISTS (SELECT 1 FROM enforcement_lifts WHERE action_id = NEW.action_id)
    OR NOT EXISTS (SELECT 1 FROM enforcement_actions a WHERE a.id = NEW.action_id
      AND (a.ends_at IS NULL OR NEW.at < a.ends_at) AND (a.origin = 'migration' OR NEW.at >= a.starts_at))
    OR NOT (CASE NEW.basis
      WHEN 'ops_clear' THEN (SELECT kind FROM enforcement_actions WHERE id = NEW.action_id) = 'ops_simulated'
      WHEN 'moderator_lift' THEN (SELECT kind FROM enforcement_actions WHERE id = NEW.action_id) IN ('temporary_risk', 'suspension')
        AND ${MODERATOR_OK('NEW.actor_account_id')}
        AND NEW.actor_account_id IS NOT (SELECT subject_account_id FROM enforcement_actions WHERE id = NEW.action_id)
      ELSE (SELECT kind FROM enforcement_actions WHERE id = NEW.action_id) IN ('temporary_risk', 'suspension')
        AND EXISTS (SELECT 1 FROM appeals p WHERE p.target_kind = 'enforcement' AND p.target_id = NEW.action_id
          AND p.outcome = 'reversed' AND p.decided_by = NEW.actor_account_id) END), 1)
  BEGIN SELECT RAISE(ABORT, 'invalid lift: only an active action, once, on an allowed basis'); END;
CREATE TRIGGER IF NOT EXISTS el_no_update BEFORE UPDATE ON enforcement_lifts
  BEGIN SELECT RAISE(ABORT, 'enforcement_lifts is insert-once'); END;
CREATE TRIGGER IF NOT EXISTS el_delete_guard BEFORE DELETE ON enforcement_lifts
  WHEN NOT ${RESET_LOCK_HELD}
  BEGIN SELECT RAISE(ABORT, 'enforcement_lifts is deleted only by the fixture reset'); END;

CREATE TRIGGER IF NOT EXISTS an_insert_guard BEFORE INSERT ON account_notices
  WHEN coalesce(EXISTS (SELECT 1 FROM account_notices WHERE id = NEW.id OR dedup_key = NEW.dedup_key)
    OR NEW.read_at IS NOT NULL
    OR NOT ${ACCOUNT('NEW.recipient_account_id')}
    OR NOT (CASE
      WHEN NEW.kind = 'review_open' THEN ${BOOKING_PARTY('NEW.booking_id', 'NEW.recipient_account_id')} AND ${REVIEW_ELIGIBLE_VISIT('NEW.booking_id')}
      WHEN NEW.kind = 'review_released' THEN EXISTS (SELECT 1 FROM booking_reviews v WHERE v.id = NEW.review_id AND v.booking_id = NEW.booking_id
        AND v.status = 'released') AND ${BOOKING_PARTY('NEW.booking_id', 'NEW.recipient_account_id')}
      WHEN NEW.kind IN ('review_removed', 'review_restored') THEN EXISTS (SELECT 1 FROM booking_reviews v WHERE v.id = NEW.review_id
        AND v.booking_id = NEW.booking_id AND v.author_account_id = NEW.recipient_account_id
        AND v.status = (CASE NEW.kind WHEN 'review_removed' THEN 'removed' ELSE 'released' END))
      WHEN NEW.kind = 'recurring_offer' THEN EXISTS (SELECT 1 FROM recurring_plans r JOIN companion_profiles c ON c.id = r.profile_id
        WHERE r.id = NEW.plan_id AND c.persona_id = NEW.recipient_account_id)
      WHEN NEW.kind = 'recurring_plan_ended' THEN EXISTS (SELECT 1 FROM recurring_plans r WHERE r.id = NEW.plan_id
        AND r.owner_account_id = NEW.recipient_account_id AND r.status = 'ended')
      WHEN NEW.kind = 'recurring_companion_left' THEN EXISTS (SELECT 1 FROM recurring_plans r WHERE r.id = NEW.plan_id
        AND r.owner_account_id = NEW.recipient_account_id AND r.status = 'ended' AND r.ended_reason = 'companion_left')
      WHEN NEW.kind GLOB 'restriction_*' THEN (SELECT subject_account_id FROM enforcement_actions WHERE id = NEW.action_id) IS NEW.recipient_account_id
      WHEN NEW.kind = 'appeal_received' THEN (SELECT appellant_account_id FROM appeals WHERE id = NEW.appeal_id) IS NEW.recipient_account_id
      ELSE EXISTS (SELECT 1 FROM appeals p WHERE p.id = NEW.appeal_id AND p.appellant_account_id = NEW.recipient_account_id AND p.status = 'decided') END), 1)
  BEGIN SELECT RAISE(ABORT, 'invalid account notice'); END;
CREATE TRIGGER IF NOT EXISTS an_update_guard BEFORE UPDATE ON account_notices
  WHEN NOT coalesce(NEW.id = OLD.id AND NEW.recipient_account_id = OLD.recipient_account_id AND NEW.kind = OLD.kind
    AND NEW.booking_id IS OLD.booking_id AND NEW.review_id IS OLD.review_id AND NEW.plan_id IS OLD.plan_id
    AND NEW.action_id IS OLD.action_id AND NEW.appeal_id IS OLD.appeal_id
    AND NEW.dedup_key = OLD.dedup_key AND NEW.created_at = OLD.created_at
    AND OLD.read_at IS NULL AND NEW.read_at IS NOT NULL, 0)
  BEGIN SELECT RAISE(ABORT, 'an account notice is only marked read, once'); END;
CREATE TRIGGER IF NOT EXISTS an_delete_guard BEFORE DELETE ON account_notices
  WHEN NOT ${RESET_LOCK_HELD}
  BEGIN SELECT RAISE(ABORT, 'account_notices is deleted only by the fixture reset'); END;
`;

/** Names of every M10 index and trigger (all on M10 tables), in schema order. */
export const V10_OBJECTS: readonly string[] = [...V10_SCHEMA.matchAll(/CREATE (?:UNIQUE INDEX|TRIGGER) IF NOT EXISTS (\w+)/g)].map((m) => m[1]!);

/** Applies the fixture-v10 layer on top of an exact fixture-v9 schema (nothing earlier is replaced). */
export function applyV10Schema(db: DatabaseSync): void {
  db.exec(V10_SCHEMA);
}

/**
 * SQL: the demo-clock "now" as ISO text, for the coherence rule only: max(wall + offset, persisted high-water), the
 * same basis as the store's writes (db.ts demoNowMs), so an action the store saw as expired is never seen here as
 * still active (independent review L1).
 */
const DEMO_NOW_SQL = `strftime('%Y-%m-%dT%H:%M:%fZ', max(julianday('now') + coalesce((SELECT offset_ms FROM demo_clock WHERE id = 1), 0) / 86400000.0,
  2440587.5 + coalesce((SELECT high_water_ms FROM demo_clock WHERE id = 1), 0) / 86400000.0))`;
/** SQL: action `a` has no lift. */
const UNLIFTED = (a: string) => `NOT EXISTS (SELECT 1 FROM enforcement_lifts l WHERE l.action_id = ${a}.id)`;

/**
 * M10_COHERENCE_SQL (M10_PLAN.md §C.4, §E.3, §Q.2): cross-row M10 invariants, run on every open and after every
 * reset and migration. An account is restricted iff it has an active action (I-14), checked fail-closed: a
 * restricted account needs at least one unlifted action (an expired one is tolerated until recomputation,
 * L-M10-3), and an active account may have no unlifted, unexpired action.
 */
export const M10_COHERENCE_SQL: Readonly<Record<string, string>> = {
  restricted_without_action: `SELECT s.persona_id AS id FROM account_status s WHERE s.status = 'restricted'
     AND NOT EXISTS (SELECT 1 FROM enforcement_actions a WHERE a.subject_account_id = s.persona_id AND ${UNLIFTED('a')})`,
  active_with_active_action: `SELECT DISTINCT a.subject_account_id AS id FROM enforcement_actions a
     JOIN account_status s ON s.persona_id = a.subject_account_id
     WHERE s.status = 'active' AND ${UNLIFTED('a')} AND (a.ends_at IS NULL OR a.ends_at > ${DEMO_NOW_SQL})`,
  action_subject_without_status: `SELECT DISTINCT a.subject_account_id AS id FROM enforcement_actions a
     WHERE NOT EXISTS (SELECT 1 FROM account_status s WHERE s.persona_id = a.subject_account_id)`,
  plan_outstanding_instances: `SELECT r.id AS id FROM recurring_plans r WHERE (SELECT count(*) FROM recurring_instances s JOIN proposals p ON p.id = s.proposal_id
     WHERE s.plan_id = r.id AND (p.status = 'open' OR (p.status = 'agreed'
       AND NOT EXISTS (SELECT 1 FROM bookings b WHERE b.proposal_id = p.id AND b.status IN ('confirmed', 'void', 'cancelled'))))) > 1`,
  plan_instance_overflow: `SELECT r.id AS id FROM recurring_plans r WHERE (SELECT count(*) FROM recurring_instances s WHERE s.plan_id = r.id) > r.max_instances`,
  review_decision_unknown_review_party: `SELECT d.id AS id FROM review_decisions d WHERE ${REVIEW_PARTY('d.review_id', 'd.moderator_account_id')}`,
  lift_after_expiry: `SELECT l.action_id AS id FROM enforcement_lifts l JOIN enforcement_actions a ON a.id = l.action_id
     WHERE a.ends_at IS NOT NULL AND l.at >= a.ends_at`,
};

export function m10CoherenceProblems(db: DatabaseSync): string[] {
  const out: string[] = [];
  for (const [rule, sql] of Object.entries(M10_COHERENCE_SQL)) {
    for (const r of db.prepare(sql).all() as { id: string }[]) out.push(`${rule}:${r.id}`);
  }
  return out;
}

// ---- RW-B1 fixture-v11 (RW_B1_T0.md §3; AUTH-RW-B1) ---------------------------------------------------
const RW_ISO = (c: string) => `${c} GLOB ${ISO_MS}`;
/** Catalogue prices (Q7): cosmetic item → points; coupon face → points is face_fen / 2 (50 points = ¥1). */
const RW_ITEM_PRICE = `CASE NEW.item_id WHEN 'flower' THEN 200 WHEN 'scarf' THEN 300 WHEN 'cap' THEN 400 WHEN 'shell' THEN 600 END`;
const RW_GROWTH = (acct: string) => `(SELECT coalesce(sum(growth), 0) FROM rw_journal WHERE account_id = ${acct})`;
export const V11_SCHEMA = `
CREATE TABLE IF NOT EXISTS rw_policy (
  version      INTEGER NOT NULL PRIMARY KEY CHECK (version >= 1),
  effective_at TEXT NOT NULL CHECK (${RW_ISO('effective_at')}),
  post_rowid_mark       INTEGER NOT NULL CHECK (post_rowid_mark >= 0),
  comment_rowid_mark    INTEGER NOT NULL CHECK (comment_rowid_mark >= 0),
  settlement_rowid_mark INTEGER NOT NULL CHECK (settlement_rowid_mark >= 0),
  created_at   TEXT NOT NULL CHECK (${RW_ISO('created_at')})
) STRICT;
CREATE TRIGGER IF NOT EXISTS rwg_policy_no_update BEFORE UPDATE ON rw_policy
  BEGIN SELECT RAISE(ABORT, 'rw_policy is immutable'); END;
CREATE TRIGGER IF NOT EXISTS rwg_policy_delete_guard BEFORE DELETE ON rw_policy WHEN NOT ${RESET_LOCK_HELD}
  BEGIN SELECT RAISE(ABORT, 'rw_policy is deleted only by the fixture reset'); END;

CREATE TABLE IF NOT EXISTS rw_journal (
  seq            INTEGER NOT NULL PRIMARY KEY CHECK (seq >= 1),
  id             TEXT NOT NULL UNIQUE CHECK (id GLOB 'rj-${HEX16}'),
  account_id     TEXT NOT NULL REFERENCES personas(id),
  entry_type     TEXT NOT NULL CHECK (entry_type IN ('earn', 'spend')),
  source_kind    TEXT NOT NULL CHECK (source_kind IN ('first_post', 'post', 'comment', 'week', 'first_settled', 'settled', 'milestone', 'shop_coupon', 'shop_cosmetic')),
  source_ref     TEXT NOT NULL CHECK (length(source_ref) BETWEEN 1 AND 80),
  effect_key     TEXT NOT NULL UNIQUE CHECK (length(effect_key) BETWEEN 1 AND 120),
  points         INTEGER NOT NULL,
  growth         INTEGER NOT NULL,
  policy_version INTEGER NOT NULL REFERENCES rw_policy(version),
  source_at      TEXT NOT NULL CHECK (${RW_ISO('source_at')}),
  created_at     TEXT NOT NULL CHECK (${RW_ISO('created_at')}),
  CHECK (coalesce(CASE entry_type
    WHEN 'earn' THEN points > 0 AND growth = points AND source_kind NOT IN ('shop_coupon', 'shop_cosmetic')
    ELSE points < 0 AND growth = 0 AND source_kind IN ('shop_coupon', 'shop_cosmetic') END, 0))
) STRICT;
CREATE UNIQUE INDEX IF NOT EXISTS rw_journal_one_first_post ON rw_journal (account_id) WHERE source_kind = 'first_post';
CREATE UNIQUE INDEX IF NOT EXISTS rw_journal_one_first_settled ON rw_journal (account_id) WHERE source_kind = 'first_settled';
CREATE UNIQUE INDEX IF NOT EXISTS rw_journal_one_spend_per_target ON rw_journal (source_ref) WHERE entry_type = 'spend';
CREATE TRIGGER IF NOT EXISTS rwg_journal_insert_guard BEFORE INSERT ON rw_journal
  WHEN NOT coalesce((SELECT kind FROM personas WHERE id = NEW.account_id) = 'account'
    AND NEW.seq = coalesce((SELECT max(seq) FROM rw_journal), 0) + 1
    AND EXISTS (SELECT 1 FROM rw_policy WHERE version = NEW.policy_version)
    AND (NEW.entry_type = 'earn' OR (SELECT coalesce(sum(points), 0) FROM rw_journal WHERE account_id = NEW.account_id) + NEW.points >= 0), 0)
  BEGIN SELECT RAISE(ABORT, 'rw_journal insert refused (account, sequence, policy or balance)'); END;
CREATE TRIGGER IF NOT EXISTS rwg_journal_no_update BEFORE UPDATE ON rw_journal
  BEGIN SELECT RAISE(ABORT, 'rw_journal is append-only'); END;
CREATE TRIGGER IF NOT EXISTS rwg_journal_delete_guard BEFORE DELETE ON rw_journal WHEN NOT ${RESET_LOCK_HELD}
  BEGIN SELECT RAISE(ABORT, 'rw_journal is deleted only by the fixture reset'); END;

CREATE TABLE IF NOT EXISTS rw_coupons (
  id               TEXT NOT NULL PRIMARY KEY CHECK (id GLOB 'rc-${HEX16}'),
  owner_account_id TEXT NOT NULL REFERENCES personas(id),
  source           TEXT NOT NULL CHECK (source = 'points'),
  face_fen         INTEGER NOT NULL CHECK (face_fen IN (500, 1000, 2000, 5000)),
  min_spend_fen    INTEGER NOT NULL CHECK (min_spend_fen >= face_fen),
  journal_seq      INTEGER NOT NULL UNIQUE REFERENCES rw_journal(seq),
  issued_at        TEXT NOT NULL CHECK (${RW_ISO('issued_at')}),
  expires_at       TEXT NOT NULL CHECK (${RW_ISO('expires_at')}),
  CHECK (coalesce(expires_at > issued_at, 0))
) STRICT;
CREATE TRIGGER IF NOT EXISTS rwg_coupon_insert_guard BEFORE INSERT ON rw_coupons
  WHEN NOT EXISTS (SELECT 1 FROM rw_journal j WHERE j.seq = NEW.journal_seq AND j.entry_type = 'spend' AND j.source_kind = 'shop_coupon'
    AND j.source_ref = NEW.id AND j.account_id = NEW.owner_account_id AND j.points = -(NEW.face_fen / 2))
  BEGIN SELECT RAISE(ABORT, 'a coupon needs its own exact points debit'); END;
CREATE TRIGGER IF NOT EXISTS rwg_coupon_no_update BEFORE UPDATE ON rw_coupons
  BEGIN SELECT RAISE(ABORT, 'rw_coupons is append-only'); END;
CREATE TRIGGER IF NOT EXISTS rwg_coupon_delete_guard BEFORE DELETE ON rw_coupons WHEN NOT ${RESET_LOCK_HELD}
  BEGIN SELECT RAISE(ABORT, 'rw_coupons is deleted only by the fixture reset'); END;

CREATE TABLE IF NOT EXISTS rw_entitlements (
  id               TEXT NOT NULL PRIMARY KEY CHECK (id GLOB 're-${HEX16}'),
  owner_account_id TEXT NOT NULL REFERENCES personas(id),
  item_id          TEXT NOT NULL CHECK (item_id IN ('flower', 'scarf', 'cap', 'shell')),
  journal_seq      INTEGER NOT NULL UNIQUE REFERENCES rw_journal(seq),
  acquired_at      TEXT NOT NULL CHECK (${RW_ISO('acquired_at')}),
  UNIQUE (owner_account_id, item_id)
) STRICT;
CREATE TRIGGER IF NOT EXISTS rwg_entitlement_insert_guard BEFORE INSERT ON rw_entitlements
  WHEN NOT EXISTS (SELECT 1 FROM rw_journal j WHERE j.seq = NEW.journal_seq AND j.entry_type = 'spend' AND j.source_kind = 'shop_cosmetic'
    AND j.source_ref = NEW.id AND j.account_id = NEW.owner_account_id AND j.points = -(${RW_ITEM_PRICE}))
  BEGIN SELECT RAISE(ABORT, 'an entitlement needs its own exact points debit'); END;
CREATE TRIGGER IF NOT EXISTS rwg_entitlement_no_update BEFORE UPDATE ON rw_entitlements
  BEGIN SELECT RAISE(ABORT, 'rw_entitlements is append-only'); END;
CREATE TRIGGER IF NOT EXISTS rwg_entitlement_delete_guard BEFORE DELETE ON rw_entitlements WHEN NOT ${RESET_LOCK_HELD}
  BEGIN SELECT RAISE(ABORT, 'rw_entitlements is deleted only by the fixture reset'); END;

CREATE TABLE IF NOT EXISTS rw_equipped (
  account_id TEXT NOT NULL REFERENCES personas(id),
  slot       TEXT NOT NULL CHECK (slot IN ('head', 'neck', 'hand', 'shell')),
  item_id    TEXT NOT NULL CHECK (item_id IN ('flower', 'scarf', 'cap', 'shell', 'lv5_medal', 'lv7_hat')),
  updated_at TEXT NOT NULL CHECK (${RW_ISO('updated_at')}),
  PRIMARY KEY (account_id, slot),
  CHECK (coalesce(slot = CASE item_id WHEN 'flower' THEN 'hand' WHEN 'scarf' THEN 'neck' WHEN 'cap' THEN 'head' WHEN 'shell' THEN 'shell'
                                       WHEN 'lv5_medal' THEN 'neck' WHEN 'lv7_hat' THEN 'head' END, 0))
) STRICT;
CREATE TRIGGER IF NOT EXISTS rwg_equipped_insert_guard BEFORE INSERT ON rw_equipped
  WHEN NOT coalesce(CASE NEW.item_id WHEN 'lv5_medal' THEN ${RW_GROWTH('NEW.account_id')} >= 7500 WHEN 'lv7_hat' THEN ${RW_GROWTH('NEW.account_id')} >= 30000
    ELSE EXISTS (SELECT 1 FROM rw_entitlements e WHERE e.owner_account_id = NEW.account_id AND e.item_id = NEW.item_id) END, 0)
  BEGIN SELECT RAISE(ABORT, 'only an owned item or a reached level exclusive can be equipped'); END;
CREATE TRIGGER IF NOT EXISTS rwg_equipped_update_guard BEFORE UPDATE ON rw_equipped
  WHEN NOT coalesce(NEW.account_id = OLD.account_id AND NEW.slot = OLD.slot AND CASE NEW.item_id
    WHEN 'lv5_medal' THEN ${RW_GROWTH('NEW.account_id')} >= 7500 WHEN 'lv7_hat' THEN ${RW_GROWTH('NEW.account_id')} >= 30000
    ELSE EXISTS (SELECT 1 FROM rw_entitlements e WHERE e.owner_account_id = NEW.account_id AND e.item_id = NEW.item_id) END, 0)
  BEGIN SELECT RAISE(ABORT, 'only an owned item or a reached level exclusive can be equipped'); END;

CREATE TABLE IF NOT EXISTS rw_settings (
  account_id    TEXT NOT NULL PRIMARY KEY REFERENCES personas(id),
  badge_visible INTEGER NOT NULL CHECK (badge_visible IN (0, 1)),
  goal_item_id  TEXT CHECK (goal_item_id IS NULL OR goal_item_id IN ('flower', 'scarf', 'cap', 'shell', 'coupon_500', 'coupon_1000', 'coupon_2000', 'coupon_5000')),
  revision      INTEGER NOT NULL CHECK (revision >= 1),
  updated_at    TEXT NOT NULL CHECK (${RW_ISO('updated_at')})
) STRICT;
CREATE TRIGGER IF NOT EXISTS rwg_settings_update_guard BEFORE UPDATE ON rw_settings
  WHEN NOT coalesce(NEW.account_id = OLD.account_id AND NEW.revision = OLD.revision + 1 AND NEW.updated_at >= OLD.updated_at, 0)
  BEGIN SELECT RAISE(ABORT, 'rw_settings changes by exactly one revision'); END;
CREATE TRIGGER IF NOT EXISTS rwg_settings_delete_guard BEFORE DELETE ON rw_settings WHEN NOT ${RESET_LOCK_HELD}
  BEGIN SELECT RAISE(ABORT, 'rw_settings is deleted only by the fixture reset'); END;

CREATE TABLE IF NOT EXISTS rw_reads (
  account_id       TEXT NOT NULL PRIMARY KEY REFERENCES personas(id),
  read_through_seq INTEGER NOT NULL CHECK (read_through_seq >= 0),
  updated_at       TEXT NOT NULL CHECK (${RW_ISO('updated_at')})
) STRICT;
CREATE TRIGGER IF NOT EXISTS rwg_reads_insert_guard BEFORE INSERT ON rw_reads
  WHEN NOT coalesce(NEW.read_through_seq <= coalesce((SELECT max(seq) FROM rw_journal), 0), 0)
  BEGIN SELECT RAISE(ABORT, 'a read cursor cannot pass the journal'); END;
CREATE TRIGGER IF NOT EXISTS rwg_reads_update_guard BEFORE UPDATE ON rw_reads
  WHEN NOT coalesce(NEW.account_id = OLD.account_id AND NEW.read_through_seq >= OLD.read_through_seq
    AND NEW.read_through_seq <= coalesce((SELECT max(seq) FROM rw_journal), 0), 0)
  BEGIN SELECT RAISE(ABORT, 'a read cursor only moves forward, up to the journal'); END;
CREATE TRIGGER IF NOT EXISTS rwg_reads_delete_guard BEFORE DELETE ON rw_reads WHEN NOT ${RESET_LOCK_HELD}
  BEGIN SELECT RAISE(ABORT, 'rw_reads is deleted only by the fixture reset'); END;

CREATE TABLE IF NOT EXISTS rw_referral_codes (
  account_id TEXT NOT NULL PRIMARY KEY REFERENCES personas(id),
  code       TEXT NOT NULL UNIQUE CHECK (length(code) = 10 AND code NOT GLOB '*[^23456789ABCDEFGHJKMNPQRSTUVWXYZ]*'),
  created_at TEXT NOT NULL CHECK (${RW_ISO('created_at')})
) STRICT;
CREATE TRIGGER IF NOT EXISTS rwg_referral_insert_guard BEFORE INSERT ON rw_referral_codes
  WHEN NOT coalesce((SELECT kind FROM personas WHERE id = NEW.account_id) = 'account', 0)
  BEGIN SELECT RAISE(ABORT, 'a referral code belongs to a login account'); END;
CREATE TRIGGER IF NOT EXISTS rwg_referral_no_update BEFORE UPDATE ON rw_referral_codes
  BEGIN SELECT RAISE(ABORT, 'rw_referral_codes is immutable'); END;
CREATE TRIGGER IF NOT EXISTS rwg_referral_delete_guard BEFORE DELETE ON rw_referral_codes WHEN NOT ${RESET_LOCK_HELD}
  BEGIN SELECT RAISE(ABORT, 'rw_referral_codes is deleted only by the fixture reset'); END;
`;
export const V11_OBJECTS: readonly string[] = [...V11_SCHEMA.matchAll(/CREATE (?:UNIQUE INDEX|TRIGGER) IF NOT EXISTS (\w+)/g)].map((m) => m[1]!);
export function applyV11Schema(db: DatabaseSync): void {
  db.exec(V11_SCHEMA);
}
export const M11_COHERENCE_SQL: Readonly<Record<string, string>> = {
  policy_missing: "SELECT 'rw_policy' AS id WHERE NOT EXISTS (SELECT 1 FROM rw_policy)",
  negative_points: 'SELECT account_id AS id FROM rw_journal GROUP BY account_id HAVING sum(points) < 0',
  sequence_gap: "SELECT 'rw_journal' AS id WHERE (SELECT coalesce(max(seq), 0) FROM rw_journal) <> (SELECT count(*) FROM rw_journal)",
  spend_without_issue: `SELECT j.id FROM rw_journal j WHERE j.entry_type = 'spend' AND NOT EXISTS (SELECT 1 FROM rw_coupons c WHERE c.journal_seq = j.seq AND c.id = j.source_ref)
    AND NOT EXISTS (SELECT 1 FROM rw_entitlements e WHERE e.journal_seq = j.seq AND e.id = j.source_ref)`,
  issue_debit_mismatch: `SELECT c.id FROM rw_coupons c LEFT JOIN rw_journal j ON j.seq = c.journal_seq WHERE j.source_ref IS NOT c.id OR j.source_kind IS NOT 'shop_coupon'
    UNION ALL SELECT e.id FROM rw_entitlements e LEFT JOIN rw_journal j ON j.seq = e.journal_seq WHERE j.source_ref IS NOT e.id OR j.source_kind IS NOT 'shop_cosmetic'`,
  read_past_journal: 'SELECT account_id AS id FROM rw_reads WHERE read_through_seq > (SELECT coalesce(max(seq), 0) FROM rw_journal)',
};
/**
 * RW-B1 §3.1 policy_mark_mismatch: at activation (fresh install, reset, upgrade) the stored marks equal the current
 * maximum rowids of the three source tables. Checked only at those moments: later inserts legitimately pass the marks.
 */
export const M11_POLICY_MARK_SQL = `SELECT 'rw_policy:' || p.version AS id FROM rw_policy p
  WHERE p.post_rowid_mark <> (SELECT coalesce(max(rowid), 0) FROM community_posts)
     OR p.comment_rowid_mark <> (SELECT coalesce(max(rowid), 0) FROM post_comments)
     OR p.settlement_rowid_mark <> (SELECT coalesce(max(rowid), 0) FROM visit_settlements)`;
export function m11PolicyMarkProblems(db: DatabaseSync): string[] {
  return (db.prepare(M11_POLICY_MARK_SQL).all() as { id: string }[]).map((r) => `policy_mark_mismatch:${r.id}`);
}
export function m11CoherenceProblems(db: DatabaseSync): string[] {
  const out: string[] = [];
  for (const [rule, sql] of Object.entries(M11_COHERENCE_SQL)) for (const r of db.prepare(sql).all() as { id: string }[]) out.push(`${rule}:${r.id}`);
  return out;
}
/** fixture-v11 seeds only the policy row; any other stored rewards row has no replayable path. */
export function insertM11Rows(db: DatabaseSync, data: Partial<FixtureV11Data>): void {
  if (data.rw_policy) {
    for (const r of data.rw_policy) {
      db.prepare('INSERT INTO rw_policy (version, effective_at, post_rowid_mark, comment_rowid_mark, settlement_rowid_mark, created_at) VALUES (?, ?, ?, ?, ?, ?)')
        .run(r.version, r.effective_at, r.post_rowid_mark, r.comment_rowid_mark, r.settlement_rowid_mark, r.created_at);
    }
  }
  for (const t of V11_TABLES) if (t !== 'rw_policy' && ((data as Record<string, unknown[]>)[t] ?? []).length > 0) throw new Error(`insertM11Rows: stored ${t} rows have no replayable path`);
}
