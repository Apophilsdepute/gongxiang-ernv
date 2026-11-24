// SQLite schema and fixture row writers for the isolated demo database.
// BASE_SCHEMA is the M01 schema (unchanged). V2_SCHEMA adds the M02 tables (unchanged).
// V3_SCHEMA adds the M03 order tables (M03_PLAN.md §4). V4_SCHEMA adds the M04 opaque listing
// refs and read-only companion profiles (M04_PLAN.md §7).
// Every M02/M03 foreign key uses SQLite's default NO ACTION (no CASCADE / SET NULL):
// a reset that does not know these tables fails as a whole instead of half-succeeding
// (M02 plan §4.3, §9.1).
import type { DatabaseSync } from 'node:sqlite';
import type { FixtureData, OrderRow } from '../domain/fixture.ts';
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
}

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
