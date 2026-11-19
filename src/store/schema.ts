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

/** Rows of these tables are deleted children-first; insertion is the reverse. */
const DELETE_ORDER = [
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
}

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

export type AuditInput = { actor: string; operation: string; detail: string };

export function appendAudit(db: DatabaseSync, e: AuditInput): void {
  db.prepare('INSERT INTO audit_events (at, actor, operation, detail) VALUES (?, ?, ?, ?)').run(
    new Date().toISOString(),
    e.actor,
    e.operation,
    e.detail,
  );
}
