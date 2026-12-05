// M10 Batch 2 (AUTH-M10-B2; M10_PLAN.md §C.1, §C.2, §Q.1, §Q.2, D-M10-B2-1): favorites, direct rebooking and
// recurring plans.
//
// - A favorite or a plan is an intention record, never a commitment (I-5). Every offer is an ordinary M05 profile
//   proposal created by the accepted `createFromProfile` (same rules, same one-live-direct-request index); the M10
//   link row is written in the SAME transaction through its optional `link` hook, so a refused link rolls the
//   proposal back. Consent, booking, payment and cancellation stay on their accepted paths (no inheritance).
// - D-M10-B2-1: the next recurring offer is available only once the preceding proposal is no longer live under the
//   accepted M05 rules. Expired live proposals are lapsed atomically by `createFromProfile` before the new one is
//   created; an instance's state is derived from the ACTUAL proposal, booking and visit records (never stored), and
//   a refusal names the actionable reason (`offer_not_yet_available` + reason).
// - Manager scope: readable and writable only while the manager may act for the recipient now; otherwise hidden,
//   never deleted.
import { randomBytes } from 'node:crypto';
import { canBrowseCompanions, isProfilePublic } from '../domain/companions.ts';
import { defaultProfilePrice, startInstant } from '../domain/negotiation.ts';
import { addDays, shanghaiDate } from '../domain/orders.ts';
import { type Actor, canActForRecipient, relationTo } from '../domain/recipients.ts';
import {
  type InstanceState,
  type RecurringInstanceRow,
  type RecurringPlanRow,
  autoEndReason,
  canOfferNext,
  deriveInstanceState,
  isOutstanding,
  nextSlotDate,
  validatePlanInput,
} from '../domain/repeat.ts';
import { capabilitiesOf } from '../domain/verification.ts';
import { insertNoticeInTx } from './account-notices.ts';
import { bookingViewFor } from './bookings.ts';
import { persistHighWaterInTx } from './clock.ts';
import type { Store } from './db.ts';
import { m10Time, type Refusal } from './enforcement.ts';
import { createFromProfile, endProposalBySystemInTx, loadProfile } from './proposals.ts';

const iso = (ms: number) => new Date(ms).toISOString();
const hex = () => randomBytes(8).toString('hex');
const refuse = (error: string, field?: string, reason?: string): Refusal & { reason?: string } => ({ ok: false, error, ...(field ? { field } : {}), ...(reason ? { reason } : {}) });
const plain = <T>(r: unknown): T => ({ ...(r as object) }) as T;
const UUID4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export type M10Refusal = Refusal & { reason?: string };

/** The public profile (listed, companion-capable owner) the viewer may browse and is not their own; else undefined. */
function browsableProfile(store: Store, viewer: Actor & { id: string }, profileId: string) {
  if (profileId.length === 0 || profileId.length > 80) return undefined;
  const profile = loadProfile(store, profileId);
  const owner = profile ? store.getAccountState(profile.persona_id) : undefined;
  if (!profile || !owner || !isProfilePublic(profile, owner) || profile.persona_id === viewer.id) return undefined;
  if (!canBrowseCompanions(viewer, store.listRecipients(), store.listManagerAuths())) return undefined;
  return profile;
}

/** Manager scope (§Q.1): the viewer may act for the recipient NOW as a manager (capability included). */
function managerMayAct(store: Store, viewer: Actor, recipientId: string): boolean {
  const r = store.getRecipient(recipientId);
  if (!r) return false;
  const auths = store.listManagerAuths();
  return relationTo(viewer, r, auths) === 'manager' && canActForRecipient(viewer, r, auths);
}

// ==== favorites (§C.1, §Q.1) ===================================================================================

export type FavoriteItem = { profile_id: string; public_alias: string; created_at: string };

export function listFavorites(store: Store, viewerId: string, recipientId: string | null): FavoriteItem[] | M10Refusal {
  const viewer = store.getAccountState(viewerId);
  if (!viewer) return refuse('no_persona');
  if (recipientId !== null && !managerMayAct(store, viewer, recipientId)) return refuse('not_found');
  const rows = (
    recipientId === null
      ? store.db.prepare('SELECT * FROM favorites WHERE owner_account_id = ? AND recipient_id IS NULL AND removed_at IS NULL ORDER BY created_at DESC, id').all(viewerId)
      : store.db.prepare('SELECT * FROM favorites WHERE owner_account_id = ? AND recipient_id = ? AND removed_at IS NULL ORDER BY created_at DESC, id').all(viewerId, recipientId)
  ) as { profile_id: string; created_at: string }[];
  const out: FavoriteItem[] = [];
  // A profile that is no longer public is hidden (the favorite row stays).
  for (const r of rows) {
    const p = browsableProfile(store, viewer, r.profile_id);
    if (p) out.push({ profile_id: r.profile_id, public_alias: p.public_alias, created_at: r.created_at });
  }
  return out;
}

export function setFavorite(store: Store, p: { viewerId: string; profileId: string; recipientId: string | null; on: boolean; now: Date }): { ok: true; favorite: boolean; noop: boolean } | M10Refusal {
  return store.transactionStrict(() => {
    const viewer = store.getAccountState(p.viewerId);
    if (!viewer) return refuse('no_persona');
    if (p.recipientId !== null && !managerMayAct(store, viewer, p.recipientId)) return refuse('not_found');
    const active = (
      p.recipientId === null
        ? store.db.prepare('SELECT id FROM favorites WHERE owner_account_id = ? AND profile_id = ? AND recipient_id IS NULL AND removed_at IS NULL').get(p.viewerId, p.profileId)
        : store.db.prepare('SELECT id FROM favorites WHERE owner_account_id = ? AND profile_id = ? AND recipient_id = ? AND removed_at IS NULL').get(p.viewerId, p.profileId, p.recipientId)
    ) as { id: string } | undefined;
    if (!p.on) {
      if (!active) return { ok: true as const, favorite: false, noop: true };
      const t = m10Time(store, p.now);
      store.db.prepare('UPDATE favorites SET removed_at = ? WHERE id = ?').run(iso(Math.max(t, Date.parse((store.db.prepare('SELECT created_at FROM favorites WHERE id = ?').get(active.id) as { created_at: string }).created_at))), active.id);
      persistHighWaterInTx(store, t);
      return { ok: true as const, favorite: false, noop: false };
    }
    if (!browsableProfile(store, viewer, p.profileId)) return refuse('not_found');
    if (active) return { ok: true as const, favorite: true, noop: true };
    const t = m10Time(store, p.now);
    // Reactivation inserts a new row; a tombstone is never updated (§Q.1).
    store.db.prepare('INSERT INTO favorites (id, owner_account_id, recipient_id, profile_id, created_at, removed_at) VALUES (?, ?, ?, ?, ?, NULL)').run(`fv-${hex()}`, p.viewerId, p.recipientId, p.profileId, iso(t));
    persistHighWaterInTx(store, t);
    return { ok: true as const, favorite: true, noop: false };
  });
}

// ==== rebook (§C.1) ================================================================================================

type SourceFacts = { booking_id: string; recipient_id: string; companion_account_id: string; category: string; place_type: string; area_code: string; duration_min: number; price_fen: number };

function rebookSource(store: Store, viewerId: string, bookingId: string, now: Date): { viewer: Actor & { id: string }; src: SourceFacts; profileId: string } | M10Refusal {
  const viewer = store.getAccountState(viewerId);
  if (!viewer || !bookingViewFor(store, viewer, bookingId, now)) return refuse('not_found');
  const src = store.db
    .prepare(
      `SELECT b.id AS booking_id, b.recipient_id, b.companion_account_id, p.category, p.place_type, p.area_code, b.duration_min, b.amount_fen AS price_fen
         FROM bookings b JOIN proposals p ON p.id = b.proposal_id WHERE b.id = ?`,
    )
    .get(bookingId) as SourceFacts | undefined;
  if (!src) return refuse('not_found');
  const r = store.getRecipient(src.recipient_id);
  // Only a party who may request for the recipient now (self or authorized manager) can rebook.
  if (!r || !canActForRecipient(viewer, r, store.listManagerAuths())) return refuse('not_found');
  const prof = store.db.prepare('SELECT id FROM companion_profiles WHERE persona_id = ?').get(src.companion_account_id) as { id: string } | undefined;
  if (!prof || !browsableProfile(store, viewer, prof.id)) return refuse('rebook_unavailable');
  return { viewer, src: { ...src }, profileId: prof.id };
}

export type RebookPrefill = { profile_id: string; recipient_id: string; category: string; place_type: string; area_code: string; duration_min: number; price_fen: number };

/** Structured terms only (no free text, no D3); the date is never prefilled. */
export function rebookPrefill(store: Store, viewerId: string, bookingId: string, now: Date): RebookPrefill | M10Refusal {
  const s = rebookSource(store, viewerId, bookingId, now);
  if ('ok' in s) return s;
  const { src } = s;
  return { profile_id: s.profileId, recipient_id: src.recipient_id, category: src.category, place_type: src.place_type, area_code: src.area_code, duration_min: src.duration_min, price_fen: src.price_fen };
}

export function parseRebookBody(b: Record<string, unknown>): { ok: true; v: { startLocal: unknown; durationMin: unknown; priceFen: unknown; areaCode: unknown } } | M10Refusal {
  const allowed = ['expected_viewer', 'start_local', 'duration_min', 'price_fen', 'area_code'];
  if (Object.keys(b).some((k) => !allowed.includes(k))) return refuse('invalid_body', 'body');
  return { ok: true, v: { startLocal: b.start_local, durationMin: b.duration_min, priceFen: b.price_fen, areaCode: b.area_code } };
}

/** A new profile proposal to the same companion for the same recipient, linked to the source booking. */
export function rebook(store: Store, p: { viewerId: string; bookingId: string; body: Record<string, unknown>; now: Date }): { ok: true; proposalId: string } | M10Refusal {
  const s = rebookSource(store, p.viewerId, p.bookingId, p.now);
  if ('ok' in s) return s;
  const parsed = parseRebookBody(p.body);
  if (!parsed.ok) return parsed;
  const v = parsed.v;
  const r = createFromProfile(store, {
    actorId: p.viewerId,
    profileId: s.profileId,
    input: { recipientId: s.src.recipient_id, category: s.src.category, placeType: s.src.place_type, areaCode: v.areaCode, startLocal: v.startLocal, durationMin: v.durationMin, priceFen: v.priceFen },
    now: p.now,
    link: (proposal) => {
      store.db.prepare('INSERT INTO rebook_links (proposal_id, source_booking_id, created_at) VALUES (?, ?, ?)').run(proposal.id, p.bookingId, proposal.created_at);
      return null;
    },
  });
  if (!r.ok) return r.error === 'duplicate_proposal' ? refuse('offer_not_yet_available', undefined, 'live_request_exists') : (r as M10Refusal);
  return { ok: true, proposalId: r.proposal.id };
}

// ==== recurring plans (§C.2, §Q.2) =================================================================================

const loadPlan = (store: Store, id: string): RecurringPlanRow | undefined => {
  const r = store.db.prepare('SELECT * FROM recurring_plans WHERE id = ?').get(id);
  return r === undefined ? undefined : plain<RecurringPlanRow>(r);
};
const instancesOf = (store: Store, planId: string): RecurringInstanceRow[] =>
  (store.db.prepare('SELECT * FROM recurring_instances WHERE plan_id = ? ORDER BY seq').all(planId) as RecurringInstanceRow[]).map((r) => plain<RecurringInstanceRow>(r));

/** The owner reads and acts only while they may act for the recipient now (self or authorized manager). */
function ownerMayActNow(store: Store, viewer: Actor, plan: RecurringPlanRow): boolean {
  if (plan.owner_account_id !== viewer.id) return false;
  const r = store.getRecipient(plan.recipient_id);
  return r !== undefined && relationTo(viewer, r, store.listManagerAuths()) !== null;
}

/** Derived state of one instance from the ACTUAL proposal, booking and visit records (§Q.2, D-M10-B2-1). */
function instanceState(store: Store, plan: RecurringPlanRow, i: RecurringInstanceRow, nowMs: number): { state: InstanceState; bookingId: string | null } {
  const slotPassed = startInstant(`${i.slot_date}T${plan.start_hm}`) <= nowMs;
  const prop = i.proposal_id ? (store.db.prepare('SELECT status FROM proposals WHERE id = ?').get(i.proposal_id) as { status: 'open' | 'agreed' | 'rejected' | 'withdrawn' | 'lapsed' }) : undefined;
  const bk = i.proposal_id
    ? (store.db.prepare('SELECT id, status, end_reason FROM bookings WHERE proposal_id = ? ORDER BY created_at DESC, id DESC LIMIT 1').get(i.proposal_id) as
        | { id: string; status: 'pending' | 'confirmed' | 'void' | 'cancelled'; end_reason: string | null }
        | undefined)
    : undefined;
  const visit = bk ? (store.db.prepare("SELECT close_reason FROM visits WHERE booking_id = ? AND state = 'closed'").get(bk.id) as { close_reason: string } | undefined) : undefined;
  return {
    state: deriveInstanceState({
      skipped: i.skipped_at !== null,
      proposalStatus: prop?.status ?? null,
      booking: bk ? { status: bk.status, endReason: bk.end_reason } : null,
      visitCloseReason: visit?.close_reason ?? null,
      slotPassed,
    }),
    bookingId: bk?.id ?? null,
  };
}

/** The next slot date: the first plan weekday after the last instance's slot and strictly in the future. */
function nextSlot(plan: RecurringPlanRow, instances: readonly RecurringInstanceRow[], nowMs: number): string {
  const today = shanghaiDate(new Date(nowMs));
  const last = instances.at(-1)?.slot_date;
  const from = last !== undefined && addDays(last, 1) > today ? addDays(last, 1) : today;
  let d = nextSlotDate(from, plan.weekday);
  if (startInstant(`${d}T${plan.start_hm}`) <= nowMs) d = nextSlotDate(addDays(d, 1), plan.weekday);
  return d;
}

/** Whether the next offer is available now, and the actionable reason if not (D-M10-B2-1). */
function nextAvailability(store: Store, plan: RecurringPlanRow, nowMs: number): { available: boolean; reason: string | null; slot_date: string | null } {
  if (plan.status !== 'active') return { available: false, reason: 'plan_ended', slot_date: null };
  const inst = instancesOf(store, plan.id);
  const states = inst.map((i) => instanceState(store, plan, i, nowMs).state);
  const slot = nextSlot(plan, inst, nowMs);
  const end = autoEndReason(plan, inst.length, slot);
  if (end) return { available: false, reason: end, slot_date: null };
  if (!canOfferNext(states)) return { available: false, reason: 'previous_offer_live', slot_date: slot };
  // A preceding proposal stays live under the accepted M05 rule until its slot starts (e.g. agreed and booked).
  const live = inst.some((i) => {
    if (!i.proposal_id) return false;
    const p = store.db.prepare("SELECT 1 FROM proposals WHERE id = ? AND status IN ('open', 'agreed')").get(i.proposal_id);
    return p !== undefined && startInstant(`${i.slot_date}T${plan.start_hm}`) > nowMs;
  });
  if (live) return { available: false, reason: 'previous_offer_live', slot_date: slot };
  return { available: true, reason: null, slot_date: slot };
}

export type PlanView = {
  id: string;
  status: RecurringPlanRow['status'];
  ended_reason: RecurringPlanRow['ended_reason'];
  version: number;
  recipient_id: string;
  profile_id: string;
  category: string;
  weekday: number;
  start_hm: string;
  duration_min: number;
  place_type: string;
  max_instances: number;
  end_date: string | null;
  created_at: string;
  instances: { id: string; seq: number; slot_date: string; state: InstanceState; proposal_id: string | null; booking_id: string | null }[];
  next: { available: boolean; reason: string | null; slot_date: string | null };
};

function planView(store: Store, plan: RecurringPlanRow, nowMs: number): PlanView {
  return {
    id: plan.id,
    status: plan.status,
    ended_reason: plan.ended_reason,
    version: plan.version,
    recipient_id: plan.recipient_id,
    profile_id: plan.profile_id,
    category: plan.category,
    weekday: plan.weekday,
    start_hm: plan.start_hm,
    duration_min: plan.duration_min,
    place_type: plan.place_type,
    max_instances: plan.max_instances,
    end_date: plan.end_date,
    created_at: plan.created_at,
    instances: instancesOf(store, plan.id).map((i) => {
      const s = instanceState(store, plan, i, nowMs);
      return { id: i.id, seq: i.seq, slot_date: i.slot_date, state: s.state, proposal_id: i.proposal_id, booking_id: s.bookingId };
    }),
    next: nextAvailability(store, plan, nowMs),
  };
}

export function listPlans(store: Store, viewerId: string, now: Date): PlanView[] | M10Refusal {
  const viewer = store.getAccountState(viewerId);
  if (!viewer) return refuse('no_persona');
  const rows = (store.db.prepare('SELECT * FROM recurring_plans WHERE owner_account_id = ? ORDER BY created_at DESC, id').all(viewerId) as RecurringPlanRow[]).map((r) => plain<RecurringPlanRow>(r));
  return rows.filter((p) => ownerMayActNow(store, viewer, p)).map((p) => planView(store, p, now.getTime()));
}

export function getPlan(store: Store, viewerId: string, planId: string, now: Date): PlanView | M10Refusal {
  const viewer = store.getAccountState(viewerId);
  const plan = loadPlan(store, planId);
  if (!viewer || !plan || !ownerMayActNow(store, viewer, plan)) return refuse('not_found');
  return planView(store, plan, now.getTime());
}

export function parsePlanBody(b: Record<string, unknown>) {
  const allowed = ['expected_viewer', 'client_id', 'recipient_id', 'profile_id', 'category', 'weekday', 'start_hm', 'duration_min', 'place_type', 'max_instances', 'end_date'];
  if (Object.keys(b).some((k) => !allowed.includes(k))) return refuse('invalid_body', 'body');
  if (typeof b.client_id !== 'string' || !UUID4.test(b.client_id)) return refuse('invalid_body', 'client_id');
  if (typeof b.recipient_id !== 'string') return refuse('invalid_body', 'recipient_id');
  if (typeof b.profile_id !== 'string') return refuse('invalid_body', 'profile_id');
  const v = validatePlanInput({ category: b.category, weekday: b.weekday, start_hm: b.start_hm, duration_min: b.duration_min, place_type: b.place_type, max_instances: b.max_instances, end_date: b.end_date });
  if (!v.ok) return refuse('invalid_body', v.field);
  return {
    ok: true as const,
    v: {
      clientId: b.client_id,
      recipientId: b.recipient_id,
      profileId: b.profile_id,
      category: b.category as string,
      weekday: b.weekday as number,
      startHm: b.start_hm as string,
      durationMin: b.duration_min as number,
      placeType: b.place_type as string,
      maxInstances: b.max_instances as number,
      endDate: (b.end_date as string | null | undefined) ?? null,
    },
  };
}

const WINDOW: Record<string, [number, number]> = { morning: [8 * 60, 12 * 60], afternoon: [13 * 60, 18 * 60] };
const minutes = (hm: string) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5));

export function createPlan(store: Store, p: { viewerId: string; body: Record<string, unknown>; now: Date }): { ok: true; planId: string; replay?: true } | M10Refusal {
  return store.transactionStrict(() => {
    const viewer = store.getAccountState(p.viewerId);
    if (!viewer) return refuse('no_persona');
    const parsed = parsePlanBody(p.body);
    if (!parsed.ok) return parsed;
    const v = parsed.v;
    const prior = store.db.prepare('SELECT * FROM recurring_plans WHERE owner_account_id = ? AND client_id = ?').get(p.viewerId, v.clientId);
    if (prior !== undefined) {
      const x = plain<RecurringPlanRow>(prior);
      const same =
        x.recipient_id === v.recipientId && x.profile_id === v.profileId && x.category === v.category && x.weekday === v.weekday && x.start_hm === v.startHm &&
        x.duration_min === v.durationMin && x.place_type === v.placeType && x.max_instances === v.maxInstances && x.end_date === v.endDate;
      return same ? { ok: true as const, planId: x.id, replay: true as const } : refuse('idempotency_key_reused');
    }
    if (!capabilitiesOf(viewer).requester) return refuse('requester_not_eligible');
    const r = store.getRecipient(v.recipientId);
    const auths = store.listManagerAuths();
    if (!r || !canActForRecipient(viewer, r, auths)) return refuse('not_found');
    const profile = browsableProfile(store, viewer, v.profileId);
    if (!profile || relationTo({ id: profile.persona_id }, r, auths) !== null) return refuse('not_found');
    // The plan's pattern must fit the profile (the accepted Path B rules are re-applied to every offer).
    if (!(profile.activities as readonly string[]).includes(v.category)) return refuse('invalid_body', 'category');
    if (v.category === 'park_walk' && v.placeType !== 'public') return refuse('invalid_body', 'place_type');
    const band = Object.entries(WINDOW).find(([, [s, e]]) => minutes(v.startHm) >= s && minutes(v.startHm) + v.durationMin <= e)?.[0];
    const kind = v.weekday === 0 || v.weekday === 6 ? 'weekend' : 'weekday';
    if (!band || !(profile.availability as readonly string[]).includes(`${kind}_${band}`)) return refuse('schedule_out_of_range', 'start_hm');
    const t = m10Time(store, p.now);
    const id = `rp-${hex()}`;
    store.db
      .prepare(
        `INSERT INTO recurring_plans (id, owner_account_id, recipient_id, profile_id, category, weekday, start_hm, duration_min, place_type, max_instances, end_date, status, ended_by, ended_reason, version, client_id, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', NULL, NULL, 1, ?, ?, ?)`,
      )
      .run(id, p.viewerId, v.recipientId, v.profileId, v.category, v.weekday, v.startHm, v.durationMin, v.placeType, v.maxInstances, v.endDate, v.clientId, iso(t), iso(t));
    store.appendAudit({ actor: p.viewerId, operation: 'recurring_plan_created', detail: JSON.stringify({ plan_id: id }), at: iso(t) });
    persistHighWaterInTx(store, t);
    return { ok: true as const, planId: id };
  });
}

/** Ends a plan (caller's transaction). An `open` offer is withdrawn; an agreed proposal or a booking is never touched. */
function endPlanInTx(store: Store, plan: RecurringPlanRow, by: 'owner' | 'companion' | 'system', reason: RecurringPlanRow['ended_reason'] & string, t: number): void {
  const at = iso(Math.max(t, Date.parse(plan.updated_at)));
  store.db.prepare("UPDATE recurring_plans SET status = 'ended', ended_by = ?, ended_reason = ?, version = version + 1, updated_at = ? WHERE id = ?").run(by, reason, at, plan.id);
  if (by !== 'system') {
    for (const i of instancesOf(store, plan.id)) {
      if (!i.proposal_id) continue;
      const st = store.db.prepare('SELECT status FROM proposals WHERE id = ?').get(i.proposal_id) as { status: string };
      // Verified against the ACTUAL proposal state in this transaction: only `open` is ended (§Q.2).
      if (st.status === 'open') endProposalBySystemInTx(store, i.proposal_id, 'recurring_plan_ended' as 'booking_cancelled', new Date(Date.parse(at)));
    }
  }
  if (reason === 'companion_left') {
    insertNoticeInTx(store, { recipient: plan.owner_account_id, kind: 'recurring_companion_left', refs: { planId: plan.id }, dedupKey: `recurring_companion_left:${plan.id}`, t: Date.parse(at) });
  } else if (by === 'system') {
    insertNoticeInTx(store, { recipient: plan.owner_account_id, kind: 'recurring_plan_ended', refs: { planId: plan.id }, dedupKey: `recurring_plan_ended:${plan.id}`, t: Date.parse(at) });
  }
}

const parseVersioned = (b: Record<string, unknown>, extra: readonly string[] = []) => {
  if (Object.keys(b).some((k) => !['expected_viewer', 'expected_version', ...extra].includes(k))) return refuse('invalid_body', 'body');
  if (!Number.isSafeInteger(b.expected_version) || (b.expected_version as number) < 1) return refuse('invalid_body', 'expected_version');
  return { ok: true as const, expectedVersion: b.expected_version as number };
};

/** Shared preamble of the owner plan mutations: 404 → body. The caller checks its replay, then `planState`. */
function ownerPlan(store: Store, viewerId: string, planId: string, body: Record<string, unknown>, extra: readonly string[] = []): { viewer: Actor; plan: RecurringPlanRow; expectedVersion: number } | M10Refusal {
  const viewer = store.getAccountState(viewerId);
  const plan = loadPlan(store, planId);
  if (!viewer || !plan || !ownerMayActNow(store, viewer, plan)) return refuse('not_found');
  const b = parseVersioned(body, extra);
  if (!b.ok) return b;
  if (extra.includes('client_id') && (typeof body.client_id !== 'string' || !UUID4.test(body.client_id))) return refuse('invalid_body', 'client_id');
  return { viewer, plan, expectedVersion: b.expectedVersion };
}

/** plan_ended → stale_version (after any replay). */
const planState = (plan: RecurringPlanRow, expectedVersion: number): M10Refusal | null =>
  plan.status !== 'active' ? refuse('plan_ended') : expectedVersion !== plan.version ? refuse('stale_version') : null;

/** Automatic end on count or end date (system; its own committed transaction). Returns the reason if it ended. */
function autoEndIfDue(store: Store, planId: string, now: Date): string | null {
  return store.transaction(() => {
    const plan = loadPlan(store, planId);
    if (!plan || plan.status !== 'active') return null;
    const t = m10Time(store, now, [plan.updated_at]);
    const inst = instancesOf(store, plan.id);
    const reason = autoEndReason(plan, inst.length, nextSlot(plan, inst, t));
    if (!reason) return null;
    endPlanInTx(store, plan, 'system', reason, t);
    persistHighWaterInTx(store, t);
    return reason;
  });
}

export function offerNext(store: Store, p: { viewerId: string; planId: string; body: Record<string, unknown>; now: Date }): { ok: true; instanceId: string; proposalId: string; replay?: true } | M10Refusal {
  const pre = ownerPlan(store, p.viewerId, p.planId, p.body, ['client_id', 'area_code', 'price_fen']);
  if ('ok' in pre) return pre;
  const { plan } = pre;
  const clientId = p.body.client_id as string;
  const prior = store.db.prepare('SELECT * FROM recurring_instances WHERE plan_id = ? AND client_id = ?').get(plan.id, clientId);
  if (prior !== undefined) {
    const x = plain<RecurringInstanceRow>(prior);
    return x.proposal_id ? { ok: true, instanceId: x.id, proposalId: x.proposal_id, replay: true } : refuse('idempotency_key_reused');
  }
  const st = planState(plan, pre.expectedVersion);
  if (st) return st;
  const ended = autoEndIfDue(store, plan.id, p.now);
  if (ended) return refuse('plan_ended', undefined, ended);
  const nowMs = p.now.getTime();
  const slot = nextSlot(plan, instancesOf(store, plan.id), nowMs);
  const profile = loadProfile(store, plan.profile_id);
  // OD-M5-11 default price when the owner does not state one; the accepted Path B validation applies either way.
  const price = p.body.price_fen ?? (profile ? defaultProfilePrice(profile.rate_fen, plan.duration_min) : undefined);
  let refusal: M10Refusal | null = null;
  let instanceId = '';
  const r = createFromProfile(store, {
    actorId: p.viewerId,
    profileId: plan.profile_id,
    input: { recipientId: plan.recipient_id, category: plan.category, placeType: plan.place_type, areaCode: p.body.area_code, startLocal: `${slot}T${plan.start_hm}`, durationMin: plan.duration_min, priceFen: price },
    now: p.now,
    link: (proposal) => {
      // Re-read inside the creation transaction: plan state and version, and the siblings' ACTUAL states (the
      // expired live proposals of this (profile, recipient) were lapsed just before this proposal was created).
      const cur = loadPlan(store, plan.id)!;
      if (cur.status !== 'active') return (refusal = refuse('plan_ended'));
      if (cur.version !== plan.version) return (refusal = refuse('stale_version'));
      const inst = instancesOf(store, cur.id);
      const t = Date.parse(proposal.created_at);
      if (!canOfferNext(inst.map((i) => instanceState(store, cur, i, t).state))) return (refusal = refuse('offer_not_yet_available', undefined, 'previous_offer_live'));
      if (nextSlot(cur, inst, t) !== slot) return (refusal = refuse('stale_version'));
      instanceId = `ri-${hex()}`;
      const at = proposal.created_at;
      store.db
        .prepare('INSERT INTO recurring_instances (id, plan_id, seq, slot_date, proposal_id, skipped_at, version, client_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, NULL, 1, ?, ?, ?)')
        .run(instanceId, cur.id, inst.length + 1, slot, proposal.id, clientId, at, at);
      const pat = at > cur.updated_at ? at : cur.updated_at;
      store.db.prepare('UPDATE recurring_plans SET version = version + 1, updated_at = ? WHERE id = ?').run(pat, cur.id);
      // The companion is told an offer exists; the notice carries no plan pattern, count or recipient data.
      insertNoticeInTx(store, { recipient: proposal.companion_account_id, kind: 'recurring_offer', refs: { planId: cur.id }, dedupKey: `recurring_offer:${instanceId}`, t: Date.parse(at) });
      store.appendAudit({ actor: p.viewerId, operation: 'recurring_offer_created', detail: JSON.stringify({ plan_id: cur.id, instance_id: instanceId, proposal_id: proposal.id }), at });
      return null;
    },
  });
  if (refusal) return refusal;
  if (!r.ok) {
    // D-M10-B2-1: the accepted one-live-direct-request rule; the reason says what to wait for.
    if (r.error === 'duplicate_proposal') {
      const own = r.existingId !== undefined && store.db.prepare('SELECT 1 FROM recurring_instances WHERE plan_id = ? AND proposal_id = ?').get(plan.id, r.existingId) !== undefined;
      return refuse('offer_not_yet_available', undefined, own ? 'previous_offer_live' : 'live_request_exists');
    }
    return r as M10Refusal;
  }
  return { ok: true, instanceId, proposalId: r.proposal.id };
}

export function skipNext(store: Store, p: { viewerId: string; planId: string; body: Record<string, unknown>; now: Date }): { ok: true; instanceId: string; slotDate: string; replay?: true } | M10Refusal {
  const auto = (() => {
    const pre = ownerPlan(store, p.viewerId, p.planId, p.body, ['client_id']);
    return 'ok' in pre ? null : autoEndIfDue(store, p.planId, p.now);
  })();
  return store.transactionStrict(() => {
    const pre = ownerPlan(store, p.viewerId, p.planId, p.body, ['client_id']);
    if ('ok' in pre) return pre;
    const { plan } = pre;
    const clientId = p.body.client_id as string;
    const prior = store.db.prepare('SELECT * FROM recurring_instances WHERE plan_id = ? AND client_id = ?').get(plan.id, clientId);
    if (prior !== undefined) {
      const x = plain<RecurringInstanceRow>(prior);
      return x.skipped_at ? { ok: true as const, instanceId: x.id, slotDate: x.slot_date, replay: true as const } : refuse('idempotency_key_reused');
    }
    if (auto) return refuse('plan_ended', undefined, auto);
    const st = planState(plan, pre.expectedVersion);
    if (st) return st;
    const t = m10Time(store, p.now, [plan.updated_at]);
    const inst = instancesOf(store, plan.id);
    const slot = nextSlot(plan, inst, t);
    const id = `ri-${hex()}`;
    const at = iso(t);
    store.db.prepare('INSERT INTO recurring_instances (id, plan_id, seq, slot_date, proposal_id, skipped_at, version, client_id, created_at, updated_at) VALUES (?, ?, ?, ?, NULL, NULL, 1, ?, ?, ?)').run(id, plan.id, inst.length + 1, slot, clientId, at, at);
    store.db.prepare('UPDATE recurring_instances SET skipped_at = ?, version = version + 1, updated_at = ? WHERE id = ?').run(at, at, id);
    store.db.prepare('UPDATE recurring_plans SET version = version + 1, updated_at = ? WHERE id = ?').run(at, plan.id);
    store.appendAudit({ actor: p.viewerId, operation: 'recurring_instance_skipped', detail: JSON.stringify({ plan_id: plan.id, instance_id: id }), at });
    persistHighWaterInTx(store, t);
    return { ok: true as const, instanceId: id, slotDate: slot };
  });
}

export function endPlan(store: Store, p: { viewerId: string; planId: string; body: Record<string, unknown>; now: Date }): { ok: true; status: 'ended' } | M10Refusal {
  return store.transactionStrict(() => {
    const pre = ownerPlan(store, p.viewerId, p.planId, p.body);
    if ('ok' in pre) return pre;
    const st = planState(pre.plan, pre.expectedVersion);
    if (st) return st;
    const t = m10Time(store, p.now, [pre.plan.updated_at]);
    endPlanInTx(store, pre.plan, 'owner', 'owner_end', t);
    store.appendAudit({ actor: p.viewerId, operation: 'recurring_plan_ended', detail: JSON.stringify({ plan_id: pre.plan.id, by: 'owner' }), at: iso(t) });
    persistHighWaterInTx(store, t);
    return { ok: true as const, status: 'ended' as const };
  });
}

/**
 * Companion leave (§Q.2): only the plan's companion, through a plan that has offered them an instance; anyone else
 * (and a plan with no offer to them) gets 404. The response carries no plan data.
 */
export function leavePlan(store: Store, p: { viewerId: string; planId: string; body: Record<string, unknown>; now: Date }): { ok: true } | M10Refusal {
  return store.transactionStrict(() => {
    const plan = loadPlan(store, p.planId);
    const offered =
      plan !== undefined &&
      store.db
        .prepare('SELECT 1 FROM recurring_instances i JOIN proposals x ON x.id = i.proposal_id WHERE i.plan_id = ? AND x.companion_account_id = ? LIMIT 1')
        .get(plan.id, p.viewerId) !== undefined;
    if (!plan || !offered) return refuse('not_found');
    if (Object.keys(p.body).some((k) => k !== 'expected_viewer')) return refuse('invalid_body', 'body');
    if (plan.status !== 'active') return { ok: true as const }; // nothing to leave; no plan state disclosed
    const t = m10Time(store, p.now, [plan.updated_at]);
    endPlanInTx(store, plan, 'companion', 'companion_left', t);
    store.appendAudit({ actor: p.viewerId, operation: 'recurring_plan_ended', detail: JSON.stringify({ plan_id: plan.id, by: 'companion' }), at: iso(t) });
    persistHighWaterInTx(store, t);
    return { ok: true as const };
  });
}

/**
 * Q2 (AUTH-M10-B3): `GET /api/recurring-plans/offers`, companion-only. For each ACTIVE plan that offered the caller
 * an instance, the caller's own proposal ids with the opaque plan reference, so the proposal view can show Leave
 * from any entry point. Nothing else: no schedule, recipient, owner, pattern, count or other companion. An ended
 * plan produces no entry (no misleading Leave). Leave itself revalidates on the server (`leavePlan`).
 */
export function companionOffers(store: Store, viewerId: string): { proposal_id: string; plan_ref: string }[] {
  return (
    store.db
      .prepare(
        `SELECT i.proposal_id, i.plan_id FROM recurring_instances i JOIN recurring_plans r ON r.id = i.plan_id JOIN proposals x ON x.id = i.proposal_id
          WHERE x.companion_account_id = ? AND r.status = 'active' ORDER BY i.created_at DESC, i.id DESC`,
      )
      .all(viewerId) as { proposal_id: string; plan_id: string }[]
  ).map((r) => ({ proposal_id: r.proposal_id, plan_ref: r.plan_id }));
}

/** Sweep hook: plans whose owner can no longer act for the recipient end (`authority_lost`, system). */
export function endOrphanPlansInTx(store: Store, t: number): number {
  const rows = (store.db.prepare("SELECT * FROM recurring_plans WHERE status = 'active' ORDER BY id").all() as RecurringPlanRow[]).map((r) => plain<RecurringPlanRow>(r));
  let n = 0;
  for (const plan of rows) {
    const owner = store.getAccountState(plan.owner_account_id);
    if (owner && ownerMayActNow(store, owner, plan)) continue;
    endPlanInTx(store, plan, 'system', 'authority_lost', t);
    n++;
  }
  return n;
}

export { isOutstanding };
