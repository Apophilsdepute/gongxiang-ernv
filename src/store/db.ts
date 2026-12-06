// SQLite adapter (built-in node:sqlite). Holds fictional demo data only.
// Opening rules (M02 plan §8.1; M03_PLAN.md §10.1; M04_PLAN.md §7; M05_PLAN.md §3.1, §9.1):
//   brand-new empty file   → seed fixture-v10 in one transaction (no backup needed)
//   fixture-v10            → open as is (structure + M07–M10 coherence checked; a held reset lock is refused)
//   fixture-v9             → verified backup + atomic, data-preserving upgrade to fixture-v10 (M10)
//   fixture-v8             → v8→v9, then v9→v10 (one verified backup per step)
//   fixture-v7             → v7→v8, then v8→v9 (one verified backup per step)
//   fixture-v6             → v6→v7, v7→v8, v8→v9 (one verified backup per step)
//   fixture-v5             → v5→v6, v6→v7, v7→v8, v8→v9 (one verified backup per step)
//   fixture-v4 … fixture-v1 → every remaining step in order (one verified backup per step)
//   anything else          → refuse, unchanged
// An existing database is never silently replaced with a fresh fixture.
import { mkdirSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import {
  type AccountStatusRow,
  FIXTURE_V1_VERSION,
  FIXTURE_V2_VERSION,
  FIXTURE_V3_VERSION,
  FIXTURE_V4_VERSION,
  FIXTURE_V5_VERSION,
  FIXTURE_V6_VERSION,
  FIXTURE_V7_VERSION,
  FIXTURE_V8_VERSION,
  FIXTURE_V9_VERSION,
  FIXTURE_V10_VERSION,
  FIXTURE_VERSION,
  type FixtureData,
  type FixtureV6Data,
  type FixtureV7Data,
  type FixtureV8Data,
  type FixtureV9Data,
  fixtureV10,
  fixtureV11,
  type OrderRefRow,
  type ManagerAuthorizationRow,
  type MockVerificationRow,
  type ModerationCaseRow,
  type OrderRow,
  type OrderScreeningRow,
  type RecipientProfileRow,
  type RoleGrantRow,
  V2_TABLES,
  V3_TABLES,
  V4_TABLES,
  V5_TABLES,
  V6_TABLES,
  V7_TABLES,
  V8_TABLES,
  V9_TABLES,
  V10_TABLES,
  V11_TABLES,
} from '../domain/fixture.ts';
import { type AccountNoticeRow, type AppealRow, deriveAccountStatus, type EnforcementActionRow, type EnforcementLiftRow,
  type EnforcementReviewRow, type RiskSignalRow } from '../domain/enforcement.ts';
import type { FavoriteRow, RebookLinkRow, RecurringInstanceRow, RecurringPlanRow } from '../domain/repeat.ts';
import type { BookingReviewRow, ReviewDecisionRow, ReviewReportRow } from '../domain/reviews.ts';
import type {
  CommunityPostRow,
  ContentDecisionRow,
  ContentReportRow,
  MemberFollowRow,
  PostCommentRow,
  PostLikeRow,
  PostMediaRow,
  PostRevisionRow,
} from '../domain/community.ts';
import type {
  MediaAssetRow,
  MediaAssetSubjectRow,
  MediaAuthorizationAssetRow,
  MediaAuthorizationRow,
  MediaTakedownRow,
} from '../domain/media-auth.ts';
import type { NoticeReadRow, SocialNotificationRow } from '../domain/notification-center.ts';
import type { BlockRow, MemberHandleRow, MessageReportRow, MessageRow, ThreadReadRow, ThreadRow } from '../domain/messaging.ts';
import type {
  ArrivalConsentRow,
  BookingAuthorityRow,
  BookingClosureRow,
  DemoClockRow,
  DisputeRow,
  IncidentRow,
  LateRecordRow,
  NotificationRow,
  PayoutRow,
  SettlementRow,
  VisitRow,
} from '../domain/visits.ts';
import type { BookingRow, ConsentRow, LedgerRow, MeetingPlaceRow } from '../domain/booking.ts';
import type { AcceptanceRow, ProposalRow, RevisionRow } from '../domain/negotiation.ts';
import type { CompanionProfileRow } from '../domain/companions.ts';
import type { Persona } from '../domain/personas.ts';
import type { AuthStatus } from '../domain/recipients.ts';
import type { AccountState, AccountStatus, CheckResult, CheckType } from '../domain/verification.ts';
import {
  type AuditInput,
  appendAudit,
  applyV7Schema,
  applyV8Schema,
  applyV9Schema,
  applyV10Schema,
  applyV11Schema,
  m11CoherenceProblems,
  m11PolicyMarkProblems,
  V11_OBJECTS,
  BASE_SCHEMA,
  coherenceProblems,
  foreignKeyViolations,
  insertFixture,
  m08CoherenceProblems,
  m09CoherenceProblems,
  m10CoherenceProblems,
  V2_SCHEMA,
  V3_OBJECTS,
  V3_SCHEMA,
  V4_OBJECTS,
  V4_SCHEMA,
  V5_OBJECTS,
  V5_SCHEMA,
  V6_OBJECTS,
  V6_SCHEMA,
  V7_OBJECTS,
  V8_OBJECTS,
  V9_OBJECTS,
  V10_OBJECTS,
} from './schema.ts';
import {
  type UpgradeHooks,
  upgradeFixtureV1ToV2,
  upgradeFixtureV2ToV3,
  upgradeFixtureV3ToV4,
  upgradeFixtureV4ToV5,
  upgradeFixtureV5ToV6,
  upgradeFixtureV6ToV7,
  upgradeFixtureV7ToV8,
  upgradeFixtureV8ToV9,
  upgradeFixtureV9ToV10,
  upgradeFixtureV10ToV11,
  v11SchemaProblems,
  v5SchemaProblems,
  v6SchemaProblems,
  v7SchemaProblems,
  v8SchemaProblems,
  v9SchemaProblems,
  v10SchemaProblems,
} from './upgrade.ts';

export { appendAudit, type AuditInput, insertFixture } from './schema.ts';

/**
 * Tables deliberately NOT restored by reset. Anything else must be in FIXTURE_TABLES.
 * maintenance_lock (M05 §9.1) is transaction-scoped and always empty outside a reset.
 */
export const EXCLUDED_TABLES = ['meta', 'audit_events', 'sqlite_sequence', 'maintenance_lock'] as const;

export const DB_FILE_NAME = 'demo.sqlite';

type PersonaRow = Omit<Persona, 'switchable'> & { switchable: number };

export type AuditEvent = AuditInput & { seq: number; at: string };
export type Store = ReturnType<typeof openStore>;
/**
 * Test-only fault-injection hooks: `upgradeHooks` for v1→v2 (M02), `upgradeV3Hooks` for v2→v3,
 * `upgradeV4Hooks` for v3→v4 (M04), `upgradeV5Hooks` for v4→v5 (M05).
 */
export type OpenOptions = {
  upgradeHooks?: UpgradeHooks;
  upgradeV3Hooks?: UpgradeHooks;
  upgradeV4Hooks?: UpgradeHooks;
  upgradeV5Hooks?: UpgradeHooks;
  /** M06: v5→v6. */
  upgradeV6Hooks?: UpgradeHooks;
  /** M07: v6→v7. */
  upgradeV7Hooks?: UpgradeHooks;
  /** M08: v7→v8. */
  upgradeV8Hooks?: UpgradeHooks;
  /** M09: v8→v9. */
  upgradeV9Hooks?: UpgradeHooks;
  /** M10: v9→v10. */
  upgradeV10Hooks?: UpgradeHooks;
  upgradeV11Hooks?: UpgradeHooks;
};

/** The fixture versions this build can open, oldest first (an index is a position in the upgrade chain). */
const VERSION_ORDER = [
  FIXTURE_V1_VERSION,
  FIXTURE_V2_VERSION,
  FIXTURE_V3_VERSION,
  FIXTURE_V4_VERSION,
  FIXTURE_V5_VERSION,
  FIXTURE_V6_VERSION,
  FIXTURE_V7_VERSION,
  FIXTURE_V8_VERSION,
  FIXTURE_V9_VERSION,
  FIXTURE_V10_VERSION,
  FIXTURE_VERSION,
];

/** Opens `<dataDir>/demo.sqlite`. The store never opens any other database path. */
export function openStore(dataDir: string, opts: OpenOptions = {}) {
  if (!isAbsolute(dataDir)) throw new Error('Data directory must be an absolute path');
  mkdirSync(dataDir, { recursive: true });
  const db = new DatabaseSync(join(dataDir, DB_FILE_NAME), {
    timeout: 2000,
    enableForeignKeyConstraints: true,
  });

  try {
    const fresh = assertEmptyOrDemo(db);
    if (fresh) {
      seedFresh(db);
    } else {
      const version = readMeta(db, 'fixture_version');
      const rank = VERSION_ORDER.indexOf(version as (typeof VERSION_ORDER)[number]);
      if (version === undefined || rank < 0) {
        throw new Error(`Refusing to open: unknown fixture version ${JSON.stringify(version ?? null)}`);
      }
      // As in M01: re-create any missing base objects (e.g. the audit append-only triggers).
      // Idempotent (CREATE ... IF NOT EXISTS); it never touches existing data.
      db.exec(BASE_SCHEMA);
      if (version === FIXTURE_V1_VERSION) {
        upgradeFixtureV1ToV2(db, dataDir, opts.upgradeHooks);
      }
      if (version === FIXTURE_V1_VERSION || version === FIXTURE_V2_VERSION) {
        assertV2Structure(db);
        upgradeFixtureV2ToV3(db, dataDir, opts.upgradeV3Hooks);
      }
      if (rank < VERSION_ORDER.indexOf(FIXTURE_V4_VERSION)) {
        assertV2Structure(db);
        assertV3Structure(db);
        upgradeFixtureV3ToV4(db, dataDir, opts.upgradeV4Hooks);
      }
      if (rank < VERSION_ORDER.indexOf(FIXTURE_V5_VERSION)) {
        assertV2Structure(db);
        assertV3Structure(db);
        assertV4Structure(db);
        upgradeFixtureV4ToV5(db, dataDir, opts.upgradeV5Hooks);
      }
      if (rank < VERSION_ORDER.indexOf(FIXTURE_V6_VERSION)) {
        assertV2Structure(db);
        assertV3Structure(db);
        assertV4Structure(db);
        assertV5Structure(db);
        upgradeFixtureV5ToV6(db, dataDir, opts.upgradeV6Hooks);
      }
      if (rank < VERSION_ORDER.indexOf(FIXTURE_V7_VERSION)) {
        assertV2Structure(db);
        assertV3Structure(db);
        assertV4Structure(db);
        assertV6Structure(db);
        upgradeFixtureV6ToV7(db, dataDir, opts.upgradeV7Hooks);
      }
      if (rank < VERSION_ORDER.indexOf(FIXTURE_V8_VERSION)) {
        assertV2Structure(db);
        assertV3Structure(db);
        assertV4Structure(db);
        assertV7Structure(db);
        // OD-M7-26: a fixture-v7 database is only upgraded when it is coherent (M07 rules only: the M08
        // tables do not exist yet, and a same-name leftover is handled by the upgrade's own refusal).
        assertCoherent(db, false);
        upgradeFixtureV7ToV8(db, dataDir, opts.upgradeV8Hooks);
      }
      if (rank < VERSION_ORDER.indexOf(FIXTURE_V9_VERSION)) {
        assertV2Structure(db);
        assertV3Structure(db);
        assertV4Structure(db);
        // The unchanged v8 structure check (and its error) comes first; the v9 check follows.
        assertV8Structure(db);
        // A fixture-v8 database is only upgraded when it is coherent (M07 + M08 rules; the M09 tables do
        // not exist yet, and a same-name leftover is handled by the upgrade's own refusal).
        assertCoherent(db, true);
        upgradeFixtureV8ToV9(db, dataDir, opts.upgradeV9Hooks);
      }
      if (rank < VERSION_ORDER.indexOf(FIXTURE_V10_VERSION)) {
        assertV2Structure(db);
        assertV3Structure(db);
        assertV4Structure(db);
        // The unchanged v8 and v9 structure checks (and their errors) come first; the v10 check follows.
        assertV8Structure(db);
        assertV9Structure(db);
        // A fixture-v9 database is only upgraded when it is coherent (M07–M09 rules; the M10 tables do not
        // exist yet, and a same-name leftover is handled by the upgrade's own refusal).
        assertCoherent(db, true, true);
        upgradeFixtureV9ToV10(db, dataDir, opts.upgradeV10Hooks);
      }
      if (rank < VERSION_ORDER.indexOf(FIXTURE_VERSION)) {
        assertV2Structure(db);
        assertV3Structure(db);
        assertV4Structure(db);
        assertV8Structure(db);
        assertV9Structure(db);
        assertV10Structure(db);
        assertCoherent(db, true, true, true);
        upgradeFixtureV10ToV11(db, dataDir, opts.upgradeV11Hooks);
      }
      assertV2Structure(db);
      assertV3Structure(db);
      assertV4Structure(db);
      assertV8Structure(db);
      assertV9Structure(db);
      assertV10Structure(db);
      assertV11Structure(db);
    }
    assertNoMaintenanceLock(db);
    assertCoherent(db, true, true, true, true);
  } catch (e) {
    db.close();
    throw e;
  }

  const meta = (key: string): string | undefined => readMeta(db, key);
  const isAccount = (id: string) =>
    (db.prepare('SELECT kind FROM personas WHERE id = ?').get(id) as { kind: string } | undefined)?.kind === 'account';
  const requireAccount = (id: string) => {
    if (!isAccount(id)) throw new Error(`invalid_persona: ${id} is not a login-capable account`);
  };

  return {
    db,
    meta,
    close: () => db.close(),

    getPersona(id: string): Persona | undefined {
      const row = db.prepare('SELECT * FROM personas WHERE id = ?').get(id) as PersonaRow | undefined;
      return row && toPersona(row);
    },

    updateBio(id: string, bio: string): void {
      db.prepare('UPDATE personas SET bio = ? WHERE id = ?').run(bio, id);
    },

    /** Trusted state of a login-capable account; undefined for recipient-only or unknown ids. */
    getAccountState(id: string): (AccountState & { id: string }) | undefined {
      const p = db.prepare("SELECT age FROM personas WHERE id = ? AND kind = 'account'").get(id) as
        | { age: number }
        | undefined;
      if (!p) return undefined;
      const status = (db.prepare('SELECT status FROM account_status WHERE persona_id = ?').get(id) as
        | { status: AccountStatus }
        | undefined)?.status;
      const checks = db
        .prepare('SELECT check_type, result FROM mock_verifications WHERE persona_id = ? ORDER BY check_type')
        .all(id) as { check_type: CheckType; result: CheckResult }[];
      return {
        id,
        age: p.age,
        // A missing status row is treated as restricted: deny marketplace by default.
        status: status ?? 'restricted',
        checks: Object.fromEntries(checks.map((c) => [c.check_type, c.result])),
      };
    },

    /** Operator projection only (includes evidence references; never sent to personas). */
    listVerifications(personaId: string): MockVerificationRow[] {
      return db
        .prepare('SELECT * FROM mock_verifications WHERE persona_id = ? ORDER BY check_type')
        .all(personaId)
        .map(plain) as MockVerificationRow[];
    },

    getRecipient(id: string): RecipientProfileRow | undefined {
      return plain(db.prepare('SELECT * FROM recipient_profiles WHERE id = ?').get(id)) as RecipientProfileRow | undefined;
    },

    listRecipients(): RecipientProfileRow[] {
      return db.prepare('SELECT * FROM recipient_profiles ORDER BY id').all().map(plain) as RecipientProfileRow[];
    },

    listManagerAuths(): ManagerAuthorizationRow[] {
      return db.prepare('SELECT * FROM manager_authorizations ORDER BY id').all().map(plain) as ManagerAuthorizationRow[];
    },

    /** Records a SIMULATED verification result (operator tooling only; approved decision Q2). */
    setCheck(r: { personaId: string; checkType: CheckType; result: CheckResult; decidedAt: string; evidenceRef: string }): void {
      requireAccount(r.personaId);
      db.prepare(
        `INSERT INTO mock_verifications (persona_id, check_type, result, decided_at, evidence_ref_mock)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT (persona_id, check_type) DO UPDATE SET
           result = excluded.result, decided_at = excluded.decided_at, evidence_ref_mock = excluded.evidence_ref_mock`,
      ).run(r.personaId, r.checkType, r.result, r.decidedAt, r.evidenceRef);
    },

    /**
     * Sets the SIMULATED risk restriction (approved decision Q4). Signature unchanged. From fixture-v10 it is
     * ledger-backed (AUTH-M10-B1 T0-Q5; M10_PLAN.md §Q.5): `restricted` appends an `ops_simulated` action,
     * `active` lifts only the subject's active `ops_simulated` actions (basis `ops_clear`), and the stored
     * status is then DERIVED from every active action, so clearing an OPS restriction never lifts another
     * one. Atomic (a savepoint, so it also nests inside a caller's transaction); demo-clock time basis. When no
     * other restriction is active the stored row is exactly the inherited upsert (status, reason code, since).
     * The store only ever runs on fixture-v10 (every older file is upgraded first), so there is no legacy path.
     */
    /**
     * M10 Batch 2 (AUTH-M10-B2; M10_PLAN.md §C.4, I-14): THE recomputation of one account's stored status from
     * the enforcement ledger, at `nowMs` (default: the demo-clock basis). Restricted iff any action is active;
     * the stored reason is that of the highest-precedence active action (suspension > temporary_risk >
     * ops_simulated, latest first). Writes ONLY when the stored status or reason differs, so a repeated read
     * writes nothing. When an expired action is what makes the account active again, the persisted high-water
     * is raised to `nowMs` in the same statement group, so a later open never sees that action as active
     * (time reconciliation, Batch 2 T0 item 2). Never a trigger: raw `account_status` writes in accepted tests
     * keep their meaning. Must run inside the caller's transaction or savepoint when combined with a ledger write.
     */
    recomputeAccountStatus(personaId: string, nowMs?: number): { status: AccountStatus; reasonCode: string | null; changed: boolean } {
      requireAccount(personaId);
      const n = nowMs ?? demoNowMs(db);
      const { actions, lifted } = ledgerOf(db, personaId);
      const derived = deriveAccountStatus(actions, lifted, n);
      const stored = db.prepare('SELECT status, reason_code FROM account_status WHERE persona_id = ?').get(personaId) as
        | { status: AccountStatus; reason_code: string | null }
        | undefined;
      const want = derived.status === 'restricted' ? { status: 'restricted' as const, reason: derived.action.reason_code, since: derived.action.starts_at } : { status: 'active' as const, reason: null, since: new Date(n).toISOString() };
      if (stored && stored.status === want.status && stored.reason_code === want.reason) return { status: want.status, reasonCode: want.reason, changed: false };
      db.prepare(
        `INSERT INTO account_status (persona_id, status, reason_code, since) VALUES (?, ?, ?, ?)
         ON CONFLICT (persona_id) DO UPDATE SET status = excluded.status, reason_code = excluded.reason_code, since = excluded.since`,
      ).run(personaId, want.status, want.reason, want.since);
      const expiredUnlifted = actions.some((a) => !lifted.has(a.id) && a.ends_at !== null && Date.parse(a.ends_at) <= n);
      if (want.status === 'active' && expiredUnlifted) db.prepare('UPDATE demo_clock SET high_water_ms = ? WHERE id = 1 AND high_water_ms < ?').run(n, n);
      return { status: want.status, reasonCode: want.reason, changed: true };
    },

    setAccountStatus(r: { personaId: string; status: AccountStatus; reasonCode: string | null; since: string }): void {
      requireAccount(r.personaId);
      const upsert = (status: AccountStatus, reasonCode: string | null, since: string) =>
        db.prepare(
          `INSERT INTO account_status (persona_id, status, reason_code, since) VALUES (?, ?, ?, ?)
           ON CONFLICT (persona_id) DO UPDATE SET
             status = excluded.status, reason_code = excluded.reason_code, since = excluded.since`,
        ).run(r.personaId, status, reasonCode, since);
      db.exec('SAVEPOINT set_account_status');
      try {
        const nowMs = demoNowMs(db);
        const actions = () =>
          (db.prepare('SELECT * FROM enforcement_actions WHERE subject_account_id = ?').all(r.personaId) as EnforcementActionRow[]).map(plain);
        const liftedIds = () =>
          new Set(
            (db.prepare(
              'SELECT l.action_id AS id FROM enforcement_lifts l JOIN enforcement_actions a ON a.id = l.action_id WHERE a.subject_account_id = ?',
            ).all(r.personaId) as { id: string }[]).map((x) => x.id),
          );
        if (r.status === 'restricted') {
          const at = new Date(nowMs).toISOString();
          db.prepare(
            `INSERT INTO enforcement_actions (id, subject_account_id, kind, origin, scope, reason_code, starts_at, ends_at, decided_by,
               booking_id, evidence_kind, evidence_id, appeal_deadline, created_at)
             VALUES (?, ?, 'ops_simulated', 'ops', 'marketplace', ?, ?, NULL, NULL, NULL, NULL, NULL, NULL, ?)`,
          ).run(`ea-${randomBytes(8).toString('hex')}`, r.personaId, r.reasonCode, at, at);
        } else {
          const lifted = liftedIds();
          const lift = db.prepare("INSERT INTO enforcement_lifts (action_id, basis, actor_account_id, at) VALUES (?, 'ops_clear', NULL, ?)");
          for (const a of actions()) {
            if (a.kind !== 'ops_simulated' || lifted.has(a.id)) continue;
            // The lift is never earlier than the action it lifts (el_insert_guard). An inherited migration action is
            // exempt from that rule and may carry any historical `since`, so its lift is simply dated now
            // (independent review L3: never a future-dated lift).
            const atMs = a.origin === 'migration' ? nowMs : Math.max(nowMs, Date.parse(a.starts_at) || 0);
            lift.run(a.id, new Date(atMs).toISOString());
          }
        }
        // The same derivation as recomputeAccountStatus (one rule); when the result is what OPS asked for, the
        // stored row is exactly the inherited M02 upsert (status, reason code, since), so the accepted contract holds.
        const ledger = ledgerOf(db, r.personaId);
        const derived = deriveAccountStatus(ledger.actions, ledger.lifted, nowMs);
        if (derived.status === r.status && (derived.status === 'active' || derived.action.kind === 'ops_simulated')) upsert(r.status, r.reasonCode, r.since);
        else if (derived.status === 'restricted') upsert('restricted', derived.action.reason_code, derived.action.starts_at);
        else upsert('active', null, r.since);
        db.exec('RELEASE set_account_status');
      } catch (e) {
        // If SQLite already rolled the whole transaction back (I/O error, full disk), the savepoint is gone: never
        // let the cleanup hide the original error (independent review L5).
        if (db.isTransaction) {
          try {
            db.exec('ROLLBACK TO set_account_status');
            db.exec('RELEASE set_account_status');
          } catch {
            /* the original error is rethrown below */
          }
        }
        throw e;
      }
    },

    /** Inserts a manager authorization row; the manager must be a login-capable account. */
    insertManagerAuth(row: ManagerAuthorizationRow): void {
      requireAccount(row.manager_account_id);
      insertFixture(db, { manager_authorizations: [row] });
    },

    /** Raw status change; transition rules live in src/domain/recipients.ts. The DB index blocks a 2nd active. */
    setManagerAuthStatus(id: string, status: AuthStatus, at: string): void {
      db.prepare(
        `UPDATE manager_authorizations SET status = ?,
           effective_at = CASE WHEN ? = 'active' THEN ? ELSE effective_at END,
           revoked_at   = CASE WHEN ? = 'revoked' THEN ? ELSE revoked_at END
         WHERE id = ?`,
      ).run(status, status, at, status, at, id);
    },

    // ---- M03 (T3): role grants, orders, screenings and moderation cases -------------------

    listRoleGrants(): RoleGrantRow[] {
      return db.prepare('SELECT * FROM role_grants ORDER BY persona_id, role').all().map(plain) as RoleGrantRow[];
    },

    getOrder(id: string): OrderRow | undefined {
      return plain(db.prepare('SELECT * FROM orders WHERE id = ?').get(id)) as OrderRow | undefined;
    },

    /** Orders requested by this account (callers still filter with canReadOrder). */
    listOrdersByRequester(accountId: string): OrderRow[] {
      return db
        .prepare('SELECT * FROM orders WHERE requester_account_id = ? ORDER BY created_at, id')
        .all(accountId)
        .map(plain) as OrderRow[];
    },

    getScreening(id: string): OrderScreeningRow | undefined {
      return plain(db.prepare('SELECT * FROM order_screenings WHERE id = ?').get(id)) as OrderScreeningRow | undefined;
    },

    listScreenings(orderId: string): OrderScreeningRow[] {
      return db
        .prepare('SELECT * FROM order_screenings WHERE order_id = ? ORDER BY order_revision')
        .all(orderId)
        .map(plain) as OrderScreeningRow[];
    },

    getCase(id: string): ModerationCaseRow | undefined {
      return plain(db.prepare('SELECT * FROM moderation_cases WHERE id = ?').get(id)) as ModerationCaseRow | undefined;
    },

    openCaseForOrder(orderId: string): ModerationCaseRow | undefined {
      return plain(
        db.prepare("SELECT * FROM moderation_cases WHERE order_id = ? AND status = 'open'").get(orderId),
      ) as ModerationCaseRow | undefined;
    },

    listCases(status?: ModerationCaseRow['status']): ModerationCaseRow[] {
      const rows = status
        ? db.prepare('SELECT * FROM moderation_cases WHERE status = ? ORDER BY id').all(status)
        : db.prepare('SELECT * FROM moderation_cases ORDER BY id').all();
      return rows.map(plain) as ModerationCaseRow[];
    },

    // ---- M04 (T2): opaque listing refs and read-only companion profiles ------------------

    /** The opaque listing ref of an order (undefined if it has none). */
    getOrderRef(orderId: string): string | undefined {
      return (db.prepare('SELECT ref FROM order_refs WHERE order_id = ?').get(orderId) as { ref: string } | undefined)?.ref;
    },

    /** Resolves an opaque ref to its order id. Callers must still apply the discovery rules. */
    orderIdForRef(ref: string): string | undefined {
      return (db.prepare('SELECT order_id FROM order_refs WHERE ref = ?').get(ref) as { order_id: string } | undefined)
        ?.order_id;
    },

    /** Published orders only (callers still apply the full discovery rule per request). */
    listPublishedOrders(): OrderRow[] {
      return db.prepare("SELECT * FROM orders WHERE status = 'published' ORDER BY id").all().map(plain) as OrderRow[];
    },

    listCompanionProfiles(): CompanionProfileRow[] {
      return db.prepare('SELECT * FROM companion_profiles ORDER BY id').all().map(plain) as CompanionProfileRow[];
    },

    getCompanionProfile(id: string): CompanionProfileRow | undefined {
      return plain(db.prepare('SELECT * FROM companion_profiles WHERE id = ?').get(id)) as CompanionProfileRow | undefined;
    },

    getCompanionProfileByPersona(personaId: string): CompanionProfileRow | undefined {
      return plain(db.prepare('SELECT * FROM companion_profiles WHERE persona_id = ?').get(personaId)) as
        | CompanionProfileRow
        | undefined;
    },

    // ---- M05 negotiation reads (trusted state; authorization is the caller's job) ----
    getProposal(id: string): ProposalRow | undefined {
      return plain(db.prepare('SELECT * FROM proposals WHERE id = ?').get(id) as ProposalRow | undefined);
    },
    listProposalsForOrder(orderId: string): ProposalRow[] {
      return db.prepare('SELECT * FROM proposals WHERE order_id = ? ORDER BY created_at, id').all(orderId).map(plain) as ProposalRow[];
    },
    listProposalsForAccount(accountId: string): ProposalRow[] {
      return db
        .prepare('SELECT * FROM proposals WHERE requester_account_id = ? OR companion_account_id = ? ORDER BY created_at, id')
        .all(accountId, accountId)
        .map(plain) as ProposalRow[];
    },
    listProposalsForProfileRecipient(profileId: string, recipientId: string): ProposalRow[] {
      return db
        .prepare("SELECT * FROM proposals WHERE origin = 'profile' AND profile_id = ? AND recipient_id = ? ORDER BY created_at, id")
        .all(profileId, recipientId)
        .map(plain) as ProposalRow[];
    },
    listRevisions(proposalId: string): RevisionRow[] {
      return db.prepare('SELECT * FROM proposal_revisions WHERE proposal_id = ? ORDER BY revision_no').all(proposalId).map(plain) as RevisionRow[];
    },
    listAcceptances(proposalId: string): AcceptanceRow[] {
      return db
        .prepare('SELECT * FROM proposal_acceptances WHERE proposal_id = ? ORDER BY revision_no, party')
        .all(proposalId)
        .map(plain) as AcceptanceRow[];
    },

    /**
     * The fixture-v6 table set (accepted M01–M06 shape, unchanged in M07 so existing callers keep their
     * meaning). The M07 tables are dumped separately by dumpM07Tables(); reset verifies both.
     */
    dumpFixtureTables(): FixtureV6Data {
      const all = (sql: string) => db.prepare(sql).all().map(plain);
      return {
        personas: (all('SELECT * FROM personas ORDER BY id') as PersonaRow[]).map(toPersona),
        account_status: all('SELECT * FROM account_status ORDER BY persona_id') as AccountStatusRow[],
        mock_verifications: all(
          'SELECT * FROM mock_verifications ORDER BY persona_id, check_type',
        ) as MockVerificationRow[],
        recipient_profiles: all('SELECT * FROM recipient_profiles ORDER BY id') as RecipientProfileRow[],
        manager_authorizations: all('SELECT * FROM manager_authorizations ORDER BY id') as ManagerAuthorizationRow[],
        role_grants: all('SELECT * FROM role_grants ORDER BY persona_id, role') as RoleGrantRow[],
        orders: all('SELECT * FROM orders ORDER BY id') as OrderRow[],
        order_screenings: all('SELECT * FROM order_screenings ORDER BY id') as OrderScreeningRow[],
        moderation_cases: all('SELECT * FROM moderation_cases ORDER BY id') as ModerationCaseRow[],
        order_refs: all('SELECT * FROM order_refs ORDER BY order_id') as OrderRefRow[],
        companion_profiles: all('SELECT * FROM companion_profiles ORDER BY id') as CompanionProfileRow[],
        proposals: all('SELECT * FROM proposals ORDER BY id') as ProposalRow[],
        proposal_revisions: all('SELECT * FROM proposal_revisions ORDER BY proposal_id, revision_no') as RevisionRow[],
        proposal_acceptances: all(
          'SELECT * FROM proposal_acceptances ORDER BY proposal_id, revision_no, party',
        ) as AcceptanceRow[],
        meeting_places: all('SELECT * FROM meeting_places ORDER BY id') as MeetingPlaceRow[],
        bookings: all('SELECT * FROM bookings ORDER BY id') as BookingRow[],
        visit_consents: all('SELECT * FROM visit_consents ORDER BY booking_id, seq') as ConsentRow[],
        mock_ledger_entries: all('SELECT * FROM mock_ledger_entries ORDER BY id') as LedgerRow[],
      };
    },

    /** The eleven M07 (fixture-v7) tables, in the FixtureData shape. */
    dumpM07Tables(): Omit<FixtureV7Data, keyof FixtureV6Data> {
      const all = (sql: string) => db.prepare(sql).all().map(plain);
      return {
        booking_authority: all('SELECT * FROM booking_authority ORDER BY booking_id') as BookingAuthorityRow[],
        visits: all('SELECT * FROM visits ORDER BY booking_id') as VisitRow[],
        arrival_consents: all('SELECT * FROM arrival_consents ORDER BY booking_id, seq') as ArrivalConsentRow[],
        visit_settlements: all('SELECT * FROM visit_settlements ORDER BY booking_id') as SettlementRow[],
        mock_payouts: all('SELECT * FROM mock_payouts ORDER BY booking_id') as PayoutRow[],
        booking_closures: all('SELECT * FROM booking_closures ORDER BY booking_id') as BookingClosureRow[],
        disputes: all('SELECT * FROM disputes ORDER BY booking_id') as DisputeRow[],
        incidents: all('SELECT * FROM incidents ORDER BY id') as IncidentRow[],
        visit_late_records: all('SELECT * FROM visit_late_records ORDER BY id') as LateRecordRow[],
        mock_notifications: all('SELECT * FROM mock_notifications ORDER BY id') as NotificationRow[],
        demo_clock: all('SELECT * FROM demo_clock ORDER BY id') as DemoClockRow[],
      };
    },

    /** The six M08 (fixture-v8) tables, in the FixtureData shape (dumped separately, like the M07 tables). */
    dumpM08Tables(): Omit<FixtureV8Data, keyof FixtureV7Data> {
      const all = (sql: string) => db.prepare(sql).all().map(plain);
      return {
        member_handles: all('SELECT * FROM member_handles ORDER BY account_id') as MemberHandleRow[],
        threads: all('SELECT * FROM threads ORDER BY id') as ThreadRow[],
        messages: all('SELECT * FROM messages ORDER BY thread_id, seq') as MessageRow[],
        thread_reads: all('SELECT * FROM thread_reads ORDER BY thread_id, account_id') as ThreadReadRow[],
        blocks: all('SELECT * FROM blocks ORDER BY id') as BlockRow[],
        message_reports: all('SELECT * FROM message_reports ORDER BY id') as MessageReportRow[],
      };
    },

    /** The fifteen M09 (fixture-v9) tables, in the FixtureData shape (dumped separately, like M07 and M08). */
    dumpM09Tables(): Omit<FixtureV9Data, keyof FixtureV8Data> {
      const all = (sql: string) => db.prepare(sql).all().map(plain);
      return {
        media_assets: all('SELECT * FROM media_assets ORDER BY id') as MediaAssetRow[],
        media_asset_subjects: all('SELECT * FROM media_asset_subjects ORDER BY asset_id, recipient_id') as MediaAssetSubjectRow[],
        media_authorizations: all('SELECT * FROM media_authorizations ORDER BY id') as MediaAuthorizationRow[],
        media_authorization_assets: all(
          'SELECT * FROM media_authorization_assets ORDER BY authorization_id, asset_id',
        ) as MediaAuthorizationAssetRow[],
        community_posts: all('SELECT * FROM community_posts ORDER BY id') as CommunityPostRow[],
        post_revisions: all('SELECT * FROM post_revisions ORDER BY post_id, rev') as PostRevisionRow[],
        post_media: all('SELECT * FROM post_media ORDER BY post_id, rev, position') as PostMediaRow[],
        post_comments: all('SELECT * FROM post_comments ORDER BY id') as PostCommentRow[],
        post_likes: all('SELECT * FROM post_likes ORDER BY post_id, account_id') as PostLikeRow[],
        member_follows: all('SELECT * FROM member_follows ORDER BY follower_id, followee_id') as MemberFollowRow[],
        content_reports: all('SELECT * FROM content_reports ORDER BY id') as ContentReportRow[],
        content_decisions: all('SELECT * FROM content_decisions ORDER BY id') as ContentDecisionRow[],
        media_takedowns: all('SELECT * FROM media_takedowns ORDER BY id') as MediaTakedownRow[],
        social_notifications: all('SELECT * FROM social_notifications ORDER BY id') as SocialNotificationRow[],
        notice_reads: all('SELECT * FROM notice_reads ORDER BY notification_id, account_id') as NoticeReadRow[],
      };
    },

    /** The thirteen M10 (fixture-v10) tables, in the FixtureData shape (dumped separately, like M07–M09). */
    dumpM10Tables(): Omit<FixtureData, keyof FixtureV9Data> {
      const all = (sql: string) => db.prepare(sql).all().map(plain);
      return {
        favorites: all('SELECT * FROM favorites ORDER BY id') as FavoriteRow[],
        rebook_links: all('SELECT * FROM rebook_links ORDER BY proposal_id') as RebookLinkRow[],
        recurring_plans: all('SELECT * FROM recurring_plans ORDER BY id') as RecurringPlanRow[],
        recurring_instances: all('SELECT * FROM recurring_instances ORDER BY id') as RecurringInstanceRow[],
        booking_reviews: all('SELECT * FROM booking_reviews ORDER BY id') as BookingReviewRow[],
        review_decisions: all('SELECT * FROM review_decisions ORDER BY id') as ReviewDecisionRow[],
        review_reports: all('SELECT * FROM review_reports ORDER BY id') as ReviewReportRow[],
        risk_signals: all('SELECT * FROM risk_signals ORDER BY id') as RiskSignalRow[],
        enforcement_actions: all('SELECT * FROM enforcement_actions ORDER BY id') as EnforcementActionRow[],
        enforcement_reviews: all('SELECT * FROM enforcement_reviews ORDER BY id') as EnforcementReviewRow[],
        appeals: all('SELECT * FROM appeals ORDER BY id') as AppealRow[],
        enforcement_lifts: all('SELECT * FROM enforcement_lifts ORDER BY action_id') as EnforcementLiftRow[],
        account_notices: all('SELECT * FROM account_notices ORDER BY id') as AccountNoticeRow[],
      };
    },
    /** The eight rewards (fixture-v11) tables, dumped separately like M07–M10. */
    dumpM11Tables(): Record<string, Record<string, unknown>[]> {
      const all = (sql: string) => db.prepare(sql).all().map(plain) as Record<string, unknown>[];
      return {
        rw_policy: all('SELECT * FROM rw_policy ORDER BY version'),
        rw_journal: all('SELECT * FROM rw_journal ORDER BY seq'),
        rw_coupons: all('SELECT * FROM rw_coupons ORDER BY id'),
        rw_entitlements: all('SELECT * FROM rw_entitlements ORDER BY id'),
        rw_equipped: all('SELECT * FROM rw_equipped ORDER BY account_id, slot'),
        rw_settings: all('SELECT * FROM rw_settings ORDER BY account_id'),
        rw_reads: all('SELECT * FROM rw_reads ORDER BY account_id'),
        rw_referral_codes: all('SELECT * FROM rw_referral_codes ORDER BY account_id'),
      };
    },

    tableNames(): string[] {
      return (db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[]).map(
        (r) => r.name,
      );
    },

    appendAudit(e: AuditInput): void {
      appendAudit(db, e);
    },

    /**
     * Runs fn in one BEGIN IMMEDIATE transaction: a state change and its audit record
     * commit together or not at all. fn must be synchronous (no await inside), so
     * concurrent requests are serialized.
     */
    transaction<T>(fn: () => T): T {
      db.exec('BEGIN IMMEDIATE');
      try {
        const result = fn();
        db.exec('COMMIT');
        return result;
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
    },

    /**
     * M06 (M06_PLAN.md §8, B19): like `transaction`, but a returned refusal ({ok: false}) is
     * ROLLED BACK instead of committed, so no refusal can ever persist a write (BC-2). It
     * refuses to nest: calling it while a transaction is open throws before doing anything.
     * Used by every M06 entry point; `transaction` itself is unchanged for M02–M05.
     */
    transactionStrict<T extends { ok: boolean }>(fn: () => T): T {
      if (db.isTransaction) throw new Error('transactionStrict: refusing to nest inside an open transaction');
      db.exec('BEGIN IMMEDIATE');
      try {
        const result = fn();
        db.exec(result.ok ? 'COMMIT' : 'ROLLBACK');
        return result;
      } catch (e) {
        if (db.isTransaction) db.exec('ROLLBACK');
        throw e;
      }
    },

    auditEvents(): AuditEvent[] {
      return db.prepare('SELECT * FROM audit_events ORDER BY seq').all() as AuditEvent[];
    },
  };
}

function readMeta(db: DatabaseSync, key: string): string | undefined {
  return (db.prepare('SELECT value FROM meta WHERE key = ?').get(key) as { value: string } | undefined)?.value;
}

/**
 * A database labelled fixture-v2 must have every M02 table and the one-active-manager
 * index. If not, refuse to start (nothing is created or changed): an empty re-created
 * table would silently lose the fixture data.
 */
function assertV2Structure(db: DatabaseSync): void {
  const names = new Set(
    (db.prepare("SELECT name FROM sqlite_master WHERE type IN ('table', 'index')").all() as { name: string }[]).map(
      (r) => r.name,
    ),
  );
  const missing = [...V2_TABLES, 'one_active_manager_per_recipient'].filter((n) => !names.has(n));
  if (missing.length > 0) {
    throw new Error(`Refusing to open: fixture-v2 database is missing ${missing.join(', ')}`);
  }
}

/**
 * A database labelled fixture-v3 must have every M03 table, index and trigger. If not,
 * refuse to start without creating or changing anything (as for fixture-v2).
 */
function assertV3Structure(db: DatabaseSync): void {
  const names = new Set(
    (db.prepare("SELECT name FROM sqlite_master WHERE type IN ('table', 'index', 'trigger')").all() as { name: string }[]).map(
      (r) => r.name,
    ),
  );
  const missing = [...V3_TABLES, ...V3_OBJECTS].filter((n) => !names.has(n));
  if (missing.length > 0) {
    throw new Error(`Refusing to open: fixture-v3 database is missing ${missing.join(', ')}`);
  }
}

/**
 * A database labelled fixture-v4 must have every M04 table, index and trigger. If not,
 * refuse to start without creating or changing anything.
 */
function assertV4Structure(db: DatabaseSync): void {
  const names = new Set(
    (db.prepare("SELECT name FROM sqlite_master WHERE type IN ('table', 'index', 'trigger')").all() as { name: string }[]).map(
      (r) => r.name,
    ),
  );
  const missing = [...V4_TABLES, ...V4_OBJECTS].filter((n) => !names.has(n));
  if (missing.length > 0) {
    throw new Error(`Refusing to open: fixture-v4 database is missing ${missing.join(', ')}`);
  }
}

/**
 * A database labelled fixture-v5 must have every M05 table, index and trigger (including the
 * maintenance_lock table). If not, refuse to start without creating or changing anything.
 */
function assertV5Structure(db: DatabaseSync): void {
  assertV5Names(db);
  // Names alone are not enough (CR-006 review): every M05 object must match V5_SCHEMA exactly,
  // and no extra trigger or index may sit on (or reach into) an M05 table.
  const problems = v5SchemaProblems(db);
  if (problems.length > 0) throw new Error(`Refusing to open: fixture-v5 schema mismatch (${problems.join('; ')})`);
}

function assertV5Names(db: DatabaseSync): void {
  const names = new Set(
    (db.prepare("SELECT name FROM sqlite_master WHERE type IN ('table', 'index', 'trigger')").all() as { name: string }[]).map(
      (r) => r.name,
    ),
  );
  const missing = [...V5_TABLES, ...V5_OBJECTS].filter((n) => !names.has(n));
  if (missing.length > 0) {
    throw new Error(`Refusing to open: fixture-v5 database is missing ${missing.join(', ')}`);
  }
}

/**
 * M06 §8: a database labelled fixture-v6 must have every M05 and M06 object by name, and the
 * combined M05+M06 schema must match V5_SCHEMA + V6_SCHEMA exactly (v6SchemaProblems; the V5
 * objects are still compared byte-for-byte). Otherwise refuse without changing anything.
 */
function assertV6Structure(db: DatabaseSync): void {
  assertV5Names(db);
  const names = new Set(
    (db.prepare("SELECT name FROM sqlite_master WHERE type IN ('table', 'index', 'trigger')").all() as { name: string }[]).map(
      (r) => r.name,
    ),
  );
  const missing = [...V6_TABLES, ...V6_OBJECTS].filter((n) => !names.has(n));
  if (missing.length > 0) {
    throw new Error(`Refusing to open: fixture-v6 database is missing ${missing.join(', ')}`);
  }
  const problems = v6SchemaProblems(db);
  if (problems.length > 0) throw new Error(`Refusing to open: fixture-v6 schema mismatch (${problems.join('; ')})`);
}

/**
 * M07 §D.7: a database labelled fixture-v7 must have every M05, M06 and M07 object by name, and the
 * combined schema must match V5 + V6 (four triggers replaced) + V7 exactly (v7SchemaProblems).
 */
function assertV7Structure(db: DatabaseSync): void {
  assertV5Names(db);
  const names = new Set(
    (db.prepare("SELECT name FROM sqlite_master WHERE type IN ('table', 'index', 'trigger')").all() as { name: string }[]).map(
      (r) => r.name,
    ),
  );
  const missing = [...V6_TABLES, ...V6_OBJECTS, ...V7_TABLES, ...V7_OBJECTS].filter((n) => !names.has(n));
  if (missing.length > 0) {
    throw new Error(`Refusing to open: fixture-v7 database is missing ${missing.join(', ')}`);
  }
  const problems = v7SchemaProblems(db);
  if (problems.length > 0) throw new Error(`Refusing to open: fixture-v7 schema mismatch (${problems.join('; ')})`);
}

/**
 * M08 (IC-M8-5): a database labelled fixture-v8 must have every M05–M08 object by name, the M05–M07
 * objects must match the unchanged v7 reference exactly, and the M08 objects must match V8_SCHEMA
 * exactly (closed world, v8SchemaProblems). Otherwise refuse without changing anything.
 */
function assertV8Structure(db: DatabaseSync): void {
  assertV5Names(db);
  const names = new Set(
    (db.prepare("SELECT name FROM sqlite_master WHERE type IN ('table', 'index', 'trigger')").all() as { name: string }[]).map(
      (r) => r.name,
    ),
  );
  const missing = [...V6_TABLES, ...V6_OBJECTS, ...V7_TABLES, ...V7_OBJECTS, ...V8_TABLES, ...V8_OBJECTS].filter((n) => !names.has(n));
  if (missing.length > 0) {
    throw new Error(`Refusing to open: fixture-v8 database is missing ${missing.join(', ')}`);
  }
  const problems = [...v7SchemaProblems(db), ...v8SchemaProblems(db)];
  if (problems.length > 0) throw new Error(`Refusing to open: fixture-v8 schema mismatch (${problems.join('; ')})`);
}

/**
 * M09: a database labelled fixture-v9 must first pass the unchanged v8 structure check (run separately,
 * before this one), then have every M09 object by name and match V9_SCHEMA exactly (closed world,
 * v9SchemaProblems). Otherwise refuse without changing anything.
 */
function assertV9Structure(db: DatabaseSync): void {
  const names = new Set(
    (db.prepare("SELECT name FROM sqlite_master WHERE type IN ('table', 'index', 'trigger')").all() as { name: string }[]).map(
      (r) => r.name,
    ),
  );
  const missing = [...V9_TABLES, ...V9_OBJECTS].filter((n) => !names.has(n));
  if (missing.length > 0) {
    throw new Error(`Refusing to open: fixture-v9 database is missing ${missing.join(', ')}`);
  }
  const problems = v9SchemaProblems(db);
  if (problems.length > 0) throw new Error(`Refusing to open: fixture-v9 schema mismatch (${problems.join('; ')})`);
}

/**
 * M10: a database labelled fixture-v10 must first pass the unchanged v8 and v9 structure checks (run separately,
 * before this one), then have every M10 object by name and match V10_SCHEMA exactly (closed world,
 * v10SchemaProblems). Otherwise refuse without changing anything.
 */
function assertV10Structure(db: DatabaseSync): void {
  const names = new Set(
    (db.prepare("SELECT name FROM sqlite_master WHERE type IN ('table', 'index', 'trigger')").all() as { name: string }[]).map(
      (r) => r.name,
    ),
  );
  const missing = [...V10_TABLES, ...V10_OBJECTS].filter((n) => !names.has(n));
  if (missing.length > 0) {
    throw new Error(`Refusing to open: fixture-v10 database is missing ${missing.join(', ')}`);
  }
  const problems = v10SchemaProblems(db);
  if (problems.length > 0) throw new Error(`Refusing to open: fixture-v10 schema mismatch (${problems.join('; ')})`);
}

/**
 * OD-M7-26: cross-table M07 invariants SQLite cannot check at COMMIT (orphan settlement markers,
 * money without a settlement, a booking without its binding, …). A violation refuses to open,
 * shows the reason and changes nothing (never auto-repaired).
 */
function assertV11Structure(db: DatabaseSync): void {
  const names = new Set((db.prepare("SELECT name FROM sqlite_master WHERE type IN ('table', 'index', 'trigger')").all() as { name: string }[]).map((r) => r.name));
  const missing = [...V11_TABLES, ...V11_OBJECTS].filter((n) => !names.has(n));
  if (missing.length > 0) throw new Error(`Refusing to open: fixture-v11 database is missing ${missing.join(', ')}`);
  const problems = v11SchemaProblems(db);
  if (problems.length > 0) throw new Error(`Refusing to open: fixture-v11 schema mismatch (${problems.join('; ')})`);
}

function assertCoherent(db: DatabaseSync, withM08: boolean, withM09 = false, withM10 = false, withM11 = false): void {
  // PRAGMA integrity_check also verifies every CHECK constraint, so rows committed by a connection that
  // bypassed them (PRAGMA ignore_check_constraints) are refused here, not trusted (M07 adversarial review).
  const integrity = (db.prepare('PRAGMA integrity_check').all() as { integrity_check: string }[]).map((r) => r.integrity_check);
  if (integrity.length !== 1 || integrity[0] !== 'ok') throw new Error(`Refusing to open: integrity check failed (${integrity.slice(0, 5).join('; ')})`);
  const problems = coherenceProblems(db);
  if (problems.length > 0) throw new Error(`Refusing to open: M07 coherence check failed (${problems.join('; ')})`);
  // M08 (IC-M8-5): checked on every fixture-v8 open (never on a fixture-v7 database before its upgrade).
  const m08 = withM08 ? m08CoherenceProblems(db) : [];
  if (m08.length > 0) throw new Error(`Refusing to open: M08 coherence check failed (${m08.join('; ')})`);
  // M09: checked on every fixture-v9 open (never on a fixture-v8 database before its upgrade).
  const m09 = withM09 ? m09CoherenceProblems(db) : [];
  if (m09.length > 0) throw new Error(`Refusing to open: M09 coherence check failed (${m09.join('; ')})`);
  // M10: checked on every fixture-v10 open (never on a fixture-v9 database before its upgrade).
  const m10 = withM10 ? m10CoherenceProblems(db) : [];
  if (m10.length > 0) throw new Error(`Refusing to open: M10 coherence check failed (${m10.join('; ')})`);
  const m11 = withM11 ? m11CoherenceProblems(db) : [];
  if (m11.length > 0) throw new Error(`Refusing to open: rewards coherence check failed (${m11.join('; ')})`);
}

/**
 * The demo-clock "now" (G2 basis: wall + offset, never below the persisted high-water), read inside the
 * caller's write. The per-process read floor of src/store/clock.ts is not needed here: a stored timestamp is
 * never compared with a reader's floor.
 */
/** One account's enforcement ledger: every action and the set of lifted action ids. */
function ledgerOf(db: DatabaseSync, personaId: string): { actions: EnforcementActionRow[]; lifted: Set<string> } {
  const actions = (db.prepare('SELECT * FROM enforcement_actions WHERE subject_account_id = ?').all(personaId) as EnforcementActionRow[]).map(plain);
  const lifted = new Set(
    (db.prepare('SELECT l.action_id AS id FROM enforcement_lifts l JOIN enforcement_actions a ON a.id = l.action_id WHERE a.subject_account_id = ?').all(personaId) as {
      id: string;
    }[]).map((x) => x.id),
  );
  return { actions, lifted };
}

function demoNowMs(db: DatabaseSync): number {
  const c = db.prepare('SELECT offset_ms, high_water_ms FROM demo_clock WHERE id = 1').get() as
    | { offset_ms: number; high_water_ms: number }
    | undefined;
  return c ? Math.max(Date.now() + Number(c.offset_ms), Number(c.high_water_ms)) : Date.now();
}

/**
 * M05 §9.1: the fixture-reset lock only ever exists inside the reset transaction. A committed
 * lock row means a tampered or foreign file: refuse to start (never auto-cleared).
 */
function assertNoMaintenanceLock(db: DatabaseSync): void {
  const n = (db.prepare('SELECT count(*) AS n FROM maintenance_lock').get() as { n: number }).n;
  if (n !== 0) throw new Error('Refusing to open: unexpected maintenance lock');
}

/** A brand-new empty database: create the full schema and seed fixture-v10 atomically. */
function seedFresh(db: DatabaseSync): void {
  db.exec('BEGIN IMMEDIATE');
  try {
    db.exec(BASE_SCHEMA);
    db.exec(V2_SCHEMA);
    db.exec(V3_SCHEMA);
    db.exec(V4_SCHEMA);
    db.exec(V5_SCHEMA);
    db.exec(V6_SCHEMA);
    applyV7Schema(db);
    applyV8Schema(db);
    applyV9Schema(db);
    applyV10Schema(db);
    applyV11Schema(db);
    const setMeta = db.prepare('INSERT INTO meta (key, value) VALUES (?, ?)');
    setMeta.run('environment', 'isolated-demo');
    setMeta.run('fixture_version', FIXTURE_VERSION);
    setMeta.run('reset_epoch', '0');
    insertFixture(db, fixtureV11());
    if (foreignKeyViolations(db).length > 0) throw new Error('Seed aborted: foreign key check failed');
    if (m11PolicyMarkProblems(db).length > 0) throw new Error('Seed aborted: rewards activation marks do not match the seeded rows');
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

/**
 * Accept only a brand-new empty file or a database already marked isolated-demo.
 * Never modify anything else. Returns true for a brand-new empty file.
 */
function assertEmptyOrDemo(db: DatabaseSync): boolean {
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[];
  if (tables.length === 0) return true;
  const hasMeta = tables.some((t) => t.name === 'meta');
  const env = hasMeta ? readMeta(db, 'environment') : undefined;
  if (env !== 'isolated-demo') {
    throw new Error('Refusing to open: database is not an isolated-demo database');
  }
  return false;
}

/** node:sqlite rows have a null prototype; copy into plain objects for comparisons and JSON. */
function plain<T>(row: T): T {
  return row === undefined ? row : ({ ...(row as object) } as T);
}

function toPersona(row: PersonaRow): Persona {
  return { ...row, switchable: row.switchable === 1 };
}

