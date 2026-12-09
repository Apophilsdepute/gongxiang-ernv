// AUTH-AUDIENCE-MVP: provisioning of temporary FICTIONAL visitor accounts in the audience database.
//
// An account is the same set of rows the fixture uses for its own personas (no schema change). Every id is generated
// here; nothing from the client chooses one. Every verification and authorization row is marked simulated
// (`evidence_ref_mock = 'audience-simulated'`, manager `origin = 'demo_simulation'`). No row in `role_grants` is
// ever written (its CHECK allows only `fixture_seed` anyway), so a visitor can never hold a moderator role.
import { randomBytes } from 'node:crypto';
import { AREA_LABELS, type Candidate, ROLE_LABELS } from '../domain/audience-names.ts';
import { parseProfileRow } from '../domain/companions.ts';
import type { Store } from './db.ts';

/** Every visitor account id: `p-v-<16 hex>` (seeded personas never use this prefix). */
export const VISITOR_ID_RE = /^p-v-[0-9a-f]{16}$/;
export const isVisitorId = (id: string | null | undefined): id is string => typeof id === 'string' && VISITOR_ID_RE.test(id);
export const SIMULATED_EVIDENCE = 'audience-simulated';
export const ADMISSION_KEY = 'audience_admission';

const hex16 = () => randomBytes(8).toString('hex');
/**
 * The internal alias the M04 table requires (never shown: every public surface uses the display name). A fixed
 * neutral label: random tokens can trip the contact-information screening (digit runs, "wx", "qq"…). Visitor
 * names never contain it and it never contains a visitor name (小X, X阿姨, X女士…).
 */
export const VISITOR_ALIAS = '体验陪伴者';

export function admissionOpen(store: Store): boolean {
  return store.meta(ADMISSION_KEY) === 'open';
}

export function setAdmission(store: Store, state: 'open' | 'closed'): void {
  store.transaction(() => {
    store.db.prepare('INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value').run(ADMISSION_KEY, state);
    store.appendAudit({ actor: 'owner-cli', operation: 'audience_admission', detail: state });
  });
}

export function countVisitors(store: Store): number {
  return (store.db.prepare("SELECT count(*) AS n FROM personas WHERE id GLOB 'p-v-*' AND kind = 'account'").get() as { n: number }).n;
}

/** Display names in use (seeded and visitor), so a candidate avoids duplicates. */
export function namesInUse(store: Store): Set<string> {
  return new Set((store.db.prepare('SELECT display_name FROM personas').all() as { display_name: string }[]).map((r) => r.display_name));
}

/** True only for a visitor account that exists, is a login account and holds no role grant (defence in depth). */
export function isPlainVisitor(store: Store, id: string | null | undefined): boolean {
  if (!isVisitorId(id)) return false;
  const row = store.db
    .prepare("SELECT 1 FROM personas p WHERE p.id = ? AND p.kind = 'account' AND NOT EXISTS (SELECT 1 FROM role_grants g WHERE g.persona_id = p.id)")
    .get(id);
  return row !== undefined;
}

export type ProvisionResult = { ok: true; personaId: string } | { ok: false; error: 'audience_full' };

/**
 * Creates the visitor's rows in ONE transaction (all or nothing), after re-checking the global cap inside it.
 * `nowIso` is the demo-clock time (same basis as every other domain write).
 */
export function provisionVisitor(store: Store, c: Candidate, nowIso: string, maxAccounts: number): ProvisionResult {
  return store.transaction((): ProvisionResult => {
    if (countVisitors(store) >= maxAccounts) return { ok: false, error: 'audience_full' };
    const db = store.db;
    const id = `p-v-${hex16()}`;
    const insertPersona = db.prepare(
      'INSERT INTO personas (id, display_name, age, area_label, role_label, kind, switchable, bio) VALUES (?, ?, ?, ?, ?, ?, 0, ?)',
    );
    insertPersona.run(id, c.displayName, c.age, AREA_LABELS[c.areaCode], ROLE_LABELS[c.role], 'account', c.bio);
    db.prepare("INSERT INTO account_status (persona_id, status, reason_code, since) VALUES (?, 'active', NULL, ?)").run(id, nowIso);
    const checks = c.role === 'student' ? ['phone', 'identity', 'student', 'orientation'] : ['phone', 'identity'];
    const check = db.prepare("INSERT INTO mock_verifications (persona_id, check_type, result, decided_at, evidence_ref_mock) VALUES (?, ?, 'passed', ?, ?)");
    for (const t of checks) check.run(id, t, nowIso, SIMULATED_EVIDENCE);
    db.prepare('INSERT INTO member_handles (account_id, handle) VALUES (?, ?)').run(id, `mb-${hex16()}`);

    if (c.role === 'student' && c.profile) {
      // The public alias exists only because the M04 table requires one; it is internal and never shown (VI-4:
      // every public surface shows the display name). A neutral token that can never contain the name.
      db.prepare(
        `INSERT INTO companion_profiles (id, persona_id, public_alias, headline, activities, rate_fen, rate_unit, availability, service_areas, listing_status, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 'per_hour', ?, ?, 'listed', ?)`,
      ).run(
        `cp-${hex16()}`,
        id,
        VISITOR_ALIAS,
        c.profile.headline,
        JSON.stringify(c.profile.activities),
        c.profile.rateFen,
        JSON.stringify(c.profile.availability),
        JSON.stringify(c.profile.serviceAreas),
        nowIso,
      );
      // Defence in depth: the stored profile must pass the same validation every reader applies (else roll back).
      const row = db.prepare('SELECT * FROM companion_profiles WHERE persona_id = ?').get(id) as Parameters<typeof parseProfileRow>[0];
      if (!parseProfileRow({ ...row }, c.displayName).ok) throw new Error('audience: generated companion profile failed validation');
    }
    if (c.role === 'elder') {
      db.prepare('INSERT INTO recipient_profiles (id, persona_id, self_account_id, approx_area) VALUES (?, ?, ?, ?)').run(`r-v-${hex16()}`, id, id, AREA_LABELS[c.areaCode]);
    }
    if (c.role === 'family') {
      const rp = `p-vr-${hex16()}`;
      insertPersona.run(rp, c.recipientName!, c.recipientAge!, AREA_LABELS[c.areaCode], '受助老人 · 无账号（虚构）', 'recipient_profile', `由家属协助安排陪伴，不使用本应用。（体验账号 · 虚构人物）`);
      const rid = `r-v-${hex16()}`;
      db.prepare('INSERT INTO recipient_profiles (id, persona_id, self_account_id, approx_area) VALUES (?, ?, NULL, ?)').run(rid, rp, AREA_LABELS[c.areaCode]);
      db.prepare(
        "INSERT INTO manager_authorizations (id, recipient_id, manager_account_id, status, origin, created_at, effective_at, revoked_at) VALUES (?, ?, ?, 'active', 'demo_simulation', ?, ?, NULL)",
      ).run(`ma-v-${hex16()}`, rid, id, nowIso, nowIso);
    }
    store.appendAudit({ actor: id, operation: 'audience_join', detail: c.role });
    return { ok: true, personaId: id };
  });
}
