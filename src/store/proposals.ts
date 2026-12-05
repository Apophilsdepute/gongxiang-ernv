// Transactional negotiation engine (M05 T2; M05_PLAN.md §1.1, §3.3, §3.4, §9.2–§9.4;
// OD-M5-1…18; binding clarifications BC-1, BC-2).
//
// Every operation is ONE `store.transaction` (BEGIN IMMEDIATE). Inside it, in this order:
//   P1  the acting account, from trusted state             → no_persona
//   P2  the record and the actor's party/read right          → not_found (identical for non-parties)
//   P3/P4/P5  capability, body, revision, transition, actionability, expiry (pure domain checks)
//   P6  only then: the scoped expiry sweep and the write, with their audit events.
// Steps P1–P5 only READ. A refused operation therefore writes nothing (no row, no audit). The
// scoped sweep commits only together with a successful authorized write: if anything after it
// fails, the whole transaction rolls back (BC-1). The database invariants (V5_SCHEMA I1–I12)
// independently refuse anything the domain rules should already have refused.
//
// Privacy: audit `detail` holds ids, enums and revision numbers only. No free text exists.
// No HTTP here: the Batch 2 routes (not yet authorized) will call these functions.
import { randomBytes } from 'node:crypto';
import { type CompanionProfile, isProfilePublic, PROFILE_ID_RE, parseProfileRow } from '../domain/companions.ts';
import { canBrowseOrders, isDiscoverableTo, LISTING_REF_RE } from '../domain/discovery.ts';
import {
  type AcceptanceRow,
  type ActionContext,
  applyCounter,
  type CloseReason,
  checkAction,
  holdsLiveReservation,
  isExpired,
  isLive,
  nextAfterAccept,
  nextAfterCounter,
  nextAfterExit,
  nextAfterLapse,
  type Party,
  parseActionBody,
  parseCounterBody,
  parseOrderProposalBody,
  parseProfileProposalBody,
  PROPOSAL_ID_RE,
  type ProposalAction,
  type ProposalRow,
  type RevisionRow,
  type Terms,
  validateOrderTerms,
  validateProfileTerms,
} from '../domain/negotiation.ts';
import type { OrderFields } from '../domain/orders.ts';
import { type Actor, canActForRecipient, canReadRecipient, relationTo } from '../domain/recipients.ts';
import { capabilitiesOf } from '../domain/verification.ts';
import type { Store } from './db.ts';
import { ACCEPTANCE_COLUMNS, PROPOSAL_COLUMNS, REVISION_COLUMNS } from './schema.ts';

export type ProposalOpError = { ok: false; error: string; field?: string; existingId?: string };
export type ProposalOpResult = { ok: true; proposal: ProposalRow; noop: boolean } | ProposalOpError;

const iso = (d: Date) => d.toISOString();
const newProposalId = () => `ng-${randomBytes(8).toString('hex')}`;
const fail = (error: string, field?: string): ProposalOpError => (field === undefined ? { ok: false, error } : { ok: false, error, field });
const SYSTEM = 'system';

function audit(store: Store, actor: string, operation: string, detail: Record<string, unknown>): void {
  store.appendAudit({ actor, operation, detail: JSON.stringify(detail) });
}

// ---- Low-level writes (only ever called at P6) ---------------------------------------------

function insertRow<T extends Record<string, unknown>>(store: Store, table: string, cols: readonly string[], row: T): void {
  store.db
    .prepare(`INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`)
    .run(...cols.map((c) => row[c] as string | number | null));
}

type StatusUpdate = Pick<ProposalRow, 'status' | 'agreed_revision' | 'reserved'> & {
  close_reason?: CloseReason | null;
  current_revision?: number;
};

function updateProposal(store: Store, p: ProposalRow, u: StatusUpdate, now: Date): ProposalRow {
  const next: ProposalRow = {
    ...p,
    status: u.status,
    agreed_revision: u.agreed_revision,
    reserved: u.reserved,
    close_reason: u.close_reason === undefined ? p.close_reason : u.close_reason,
    current_revision: u.current_revision ?? p.current_revision,
    updated_at: iso(now),
  };
  // One statement: the NULL-safe CHECKs (I1, I3, I4) see the complete new row (§9.3).
  store.db
    .prepare(
      `UPDATE proposals SET status = ?, agreed_revision = ?, reserved = ?, close_reason = ?, current_revision = ?, updated_at = ?
       WHERE id = ?`,
    )
    .run(next.status, next.agreed_revision, next.reserved, next.close_reason, next.current_revision, next.updated_at, next.id);
  return next;
}

function insertRevisionAndAcceptance(store: Store, p: ProposalRow, party: Party, accountId: string, terms: Terms, now: Date): void {
  const rev: RevisionRow = {
    proposal_id: p.id,
    revision_no: p.current_revision,
    proposed_by: party,
    proposed_by_account: accountId,
    start_local: terms.start_local,
    duration_min: terms.duration_min,
    price_fen: terms.price_fen,
    created_at: iso(now),
  };
  insertRow(store, 'proposal_revisions', REVISION_COLUMNS, rev);
  // OD-M5-4: submitting a revision (after an explicit confirmation in the UI) is the proposer's
  // acceptance of exactly that revision.
  insertAcceptance(store, p, party, accountId, now);
}

function insertAcceptance(store: Store, p: ProposalRow, party: Party, accountId: string, now: Date): void {
  const acc: AcceptanceRow = { proposal_id: p.id, revision_no: p.current_revision, party, account_id: accountId, accepted_at: iso(now) };
  insertRow(store, 'proposal_acceptances', ACCEPTANCE_COLUMNS, acc);
}

function currentRevision(store: Store, p: ProposalRow): RevisionRow | undefined {
  return store.listRevisions(p.id).find((r) => r.revision_no === p.current_revision);
}

/** T8/T9 for one proposal (system actor). */
function lapse(store: Store, p: ProposalRow, reason: CloseReason, now: Date): void {
  updateProposal(store, p, nextAfterLapse(reason), now);
  audit(store, SYSTEM, 'proposal_lapsed', { proposal_id: p.id, reason, revision: p.current_revision });
}

/** Live proposals whose current start has passed (derived expiry). */
function expiredLive(store: Store, proposals: readonly ProposalRow[], now: Date): ProposalRow[] {
  return proposals.filter((p) => {
    if (!isLive(p)) return false;
    const cur = currentRevision(store, p);
    return cur === undefined || isExpired(cur.start_local, now);
  });
}

// ---- Trusted context loading (read-only) ---------------------------------------------------

/** A stored profile parsed against its owner's persona name; invalid rows fail closed. */
/** Read-only (also used by the Batch 2 HTTP projections). */
export function loadProfile(store: Store, id: string | null): CompanionProfile | undefined {
  if (id === null) return undefined;
  const row = store.getCompanionProfile(id);
  if (!row) return undefined;
  const owner = store.getPersona(row.persona_id);
  if (!owner || owner.kind !== 'account') return undefined;
  const parsed = parseProfileRow(row, owner.display_name);
  return parsed.ok ? parsed.profile : undefined;
}

function companionHasProfile(store: Store, personaId: string): boolean {
  const row = store.getCompanionProfileByPersona(personaId);
  return row !== undefined && loadProfile(store, row.id) !== undefined;
}

/**
 * True while a live, unexpired proposal holds this order's reservation (§9.4, derived), OR (M06,
 * OD-M6-16) while any proposal on the order has a CONFIRMED booking: a booked order stays hidden
 * from discovery even after its proposal lapses at the start time. holdsLiveReservation itself
 * is unchanged.
 */
export function orderReservedLive(store: Store, orderId: string, now: Date): boolean {
  if (orderHasConfirmedBooking(store, orderId)) return true;
  return store.listProposalsForOrder(orderId).some((p) => {
    const cur = currentRevision(store, p);
    return cur !== undefined && holdsLiveReservation(p, cur.start_local, now);
  });
}

/** M06 (B16): an order with a confirmed booking on any of its proposals. */
export function orderHasConfirmedBooking(store: Store, orderId: string): boolean {
  return (
    store.db
      .prepare("SELECT 1 FROM bookings b JOIN proposals p ON p.id = b.proposal_id WHERE p.order_id = ? AND b.status = 'confirmed' LIMIT 1")
      .get(orderId) !== undefined
  );
}

/** M06 (B15): this proposal has a confirmed booking. */
export function proposalHasConfirmedBooking(store: Store, proposalId: string): boolean {
  return store.db.prepare("SELECT 1 FROM bookings WHERE proposal_id = ? AND status = 'confirmed' LIMIT 1").get(proposalId) !== undefined;
}

/** Path A source: the order still exists, is published and has not changed since the proposal. */
function orderSourceAvailable(store: Store, p: ProposalRow): boolean {
  if (p.order_id === null) return false;
  const o = store.getOrder(p.order_id);
  return o !== undefined && o.status === 'published' && o.revision === p.order_revision;
}

function profileSourceAvailable(store: Store, p: ProposalRow): boolean {
  const prof = loadProfile(store, p.profile_id);
  return prof !== undefined && prof.persona_id === p.companion_account_id && isProfilePublic(prof, store.getAccountState(prof.persona_id));
}

/**
 * P2: the actor's party, or null. The requester party must still be able to READ the
 * recipient (a revoked manager gets not_found, as in M03); the companion party is the stored
 * companion account. Moderator and operator capabilities grant nothing here.
 */
/** Read-only (also used by the Batch 2 HTTP projections). */
export function partyOf(store: Store, actor: Actor, p: ProposalRow): Party | null {
  if (actor.id === p.requester_account_id) {
    const recipient = store.getRecipient(p.recipient_id);
    return recipient !== undefined && canReadRecipient(actor, recipient, store.listManagerAuths()) ? 'requester' : null;
  }
  return actor.id === p.companion_account_id ? 'companion' : null;
}

/** Everything checkAction needs, loaded inside the mutating transaction (BC-1). */
/** Read-only (also used by the Batch 2 HTTP projections). */
export function actionContext(store: Store, party: Party, p: ProposalRow, now: Date): ActionContext | undefined {
  const current = currentRevision(store, p);
  if (!current) return undefined;
  const recipient = store.getRecipient(p.recipient_id);
  const auths = store.listManagerAuths();
  const requester = store.getAccountState(p.requester_account_id);
  const companion = store.getAccountState(p.companion_account_id);
  const requesterOk = requester !== undefined && recipient !== undefined && canActForRecipient(requester, recipient, auths);
  const companionOk = companion !== undefined && capabilitiesOf(companion).companion;
  const me = party === 'requester' ? requesterOk : companionOk;
  const other = party === 'requester' ? companionOk : requesterOk;
  return {
    proposal: p,
    current,
    acceptances: store.listAcceptances(p.id),
    actorParty: party,
    actorCapable: me,
    counterpartyCapable: other,
    requesterAuthority: requesterOk,
    sourceAvailable: p.origin === 'order' ? orderSourceAvailable(store, p) : profileSourceAvailable(store, p),
    now,
    bookingConfirmed: proposalHasConfirmedBooking(store, p.id),
  };
}

function fieldsOfOrder(o: NonNullable<ReturnType<Store['getOrder']>>): OrderFields {
  return {
    category: o.category,
    description: o.description,
    duration_min: o.duration_min,
    price_fen: o.price_fen,
    schedule_kind: o.schedule_kind,
    fixed_start: o.fixed_start,
    window_from: o.window_from,
    window_to: o.window_to,
    window_band: o.window_band,
    place_type: o.place_type,
    city_code: o.city_code,
    area_code: o.area_code,
  };
}

// ---- Create (T1, T2) -----------------------------------------------------------------------

/**
 * Path A: an eligible companion applies to a listing by its opaque ref.
 * Refusals: 401 no_persona → 403 companion_not_eligible → 400 body → 404 not_found (unknown,
 * malformed, not discoverable, own-side, reserved by a live negotiation) → 403
 * companion_profile_required → 400 terms → 409 duplicate_proposal. All before any write.
 */
export function createFromOrder(store: Store, p: { actorId: string | null; ref: string; input: unknown; now: Date }): ProposalOpResult {
  return store.transaction(() => {
    const actor = p.actorId ? store.getAccountState(p.actorId) : undefined;
    if (!actor) return fail('no_persona');
    if (!canBrowseOrders(actor)) return fail('companion_not_eligible');
    const body = parseOrderProposalBody(p.input);
    if (!body.ok) return body;

    if (!LISTING_REF_RE.test(p.ref)) return fail('not_found');
    const orderId = store.orderIdForRef(p.ref);
    const order = orderId === undefined ? undefined : store.getOrder(orderId);
    if (!order) return fail('not_found');
    const ctx = {
      order,
      requester: store.getAccountState(order.requester_account_id),
      recipient: store.getRecipient(order.recipient_id),
      auths: store.listManagerAuths(),
      now: p.now,
      reserved: orderReservedLive(store, order.id, p.now),
    };
    if (!isDiscoverableTo(actor, ctx)) return fail('not_found');
    if (!companionHasProfile(store, actor.id)) return fail('companion_profile_required');
    const terms = validateOrderTerms(fieldsOfOrder(order), body.terms, p.now);
    if (!terms.ok) return terms;

    const forOrder = store.listProposalsForOrder(order.id);
    const expired = expiredLive(store, forOrder, p.now);
    const dup = forOrder.find((x) => x.companion_account_id === actor.id && isLive(x) && !expired.includes(x));
    if (dup) return { ok: false, error: 'duplicate_proposal', existingId: dup.id };

    // P6: scoped sweep (only rows the insert's invariants I5–I7 depend on), then the insert.
    for (const x of expired) lapse(store, x, 'expired', p.now);
    const at = iso(p.now);
    const row: ProposalRow = {
      id: newProposalId(),
      origin: 'order',
      order_id: order.id,
      order_revision: order.revision,
      profile_id: null,
      requester_account_id: order.requester_account_id,
      recipient_id: order.recipient_id,
      companion_account_id: actor.id,
      category: order.category,
      place_type: order.place_type!,
      city_code: order.city_code,
      area_code: order.area_code!,
      status: 'open',
      close_reason: null,
      current_revision: 1,
      agreed_revision: null,
      reserved: 0,
      created_at: at,
      updated_at: at,
    };
    insertRow(store, 'proposals', PROPOSAL_COLUMNS, row);
    insertRevisionAndAcceptance(store, row, 'companion', actor.id, body.terms, p.now);
    audit(store, actor.id, 'proposal_created', { proposal_id: row.id, origin: 'order', order_id: order.id, revision: 1 });
    return { ok: true, proposal: row, noop: false };
  });
}

/**
 * Path B: an eligible requester asks a public companion profile directly, for a recipient they
 * may act for. Refusals: 401 → 403 requester_not_eligible → 400 body → 404 (recipient not
 * actable, profile unknown/not public, own profile or companion on the recipient's side) → 400
 * terms (profile constraints binding, OD-M5-17) → 409 duplicate_proposal. All before any write.
 */
/** M10 (AUTH-M10-B2, §Q.7): a refusal raised by an optional same-transaction link; rolls the whole creation back. */
class LinkRefusal extends Error {
  readonly refusal: ProposalOpError;
  constructor(refusal: ProposalOpError) {
    super(refusal.error);
    this.refusal = refusal;
  }
}

/**
 * `link` (M10 rebook and recurrence only; optional, no rule change): runs inside the SAME transaction right after the
 * proposal row exists, to write the M10 link row. A refusal it returns rolls the whole creation back.
 */
export function createFromProfile(
  store: Store,
  p: { actorId: string | null; profileId: string; input: unknown; now: Date; link?: (proposal: ProposalRow) => ProposalOpError | null },
): ProposalOpResult {
  try {
    return createFromProfileTx(store, p);
  } catch (e) {
    if (e instanceof LinkRefusal) return e.refusal;
    throw e;
  }
}

function createFromProfileTx(
  store: Store,
  p: { actorId: string | null; profileId: string; input: unknown; now: Date; link?: (proposal: ProposalRow) => ProposalOpError | null },
): ProposalOpResult {
  return store.transaction(() => {
    const actor = p.actorId ? store.getAccountState(p.actorId) : undefined;
    if (!actor) return fail('no_persona');
    const auths = store.listManagerAuths();
    if (!capabilitiesOf(actor).requester || !store.listRecipients().some((r) => canActForRecipient(actor, r, auths))) {
      return fail('requester_not_eligible');
    }
    const body = parseProfileProposalBody(p.input);
    if (!body.ok) return body;

    const recipient = store.getRecipient(body.recipientId);
    if (!recipient || !canActForRecipient(actor, recipient, auths)) return fail('not_found');
    if (!PROFILE_ID_RE.test(p.profileId)) return fail('not_found');
    const profile = loadProfile(store, p.profileId);
    const owner = profile ? store.getAccountState(profile.persona_id) : undefined;
    if (!profile || !owner || !isProfilePublic(profile, owner)) return fail('not_found');
    if (profile.persona_id === actor.id || relationTo({ id: profile.persona_id }, recipient, auths) !== null) return fail('not_found');
    const terms = validateProfileTerms(profile, body.choice, body.terms, p.now);
    if (!terms.ok) return terms;

    // I7 is keyed on (profile, recipient) whatever the requesting account (a recipient may have
    // both a self account and an active manager), so look at every such proposal.
    const same = store.listProposalsForProfileRecipient(profile.id, recipient.id);
    const expired = expiredLive(store, same, p.now);
    const dup = same.find((x) => isLive(x) && !expired.includes(x));
    // B1 review correction (B1-L7): only the requester's OWN existing proposal is identified. A
    // live proposal of another authorized requester for the same recipient gets a generic
    // duplicate refusal without its id or any other metadata.
    if (dup) return dup.requester_account_id === actor.id ? { ok: false, error: 'duplicate_proposal', existingId: dup.id } : fail('duplicate_proposal');

    for (const x of expired) lapse(store, x, 'expired', p.now);
    const at = iso(p.now);
    const row: ProposalRow = {
      id: newProposalId(),
      origin: 'profile',
      order_id: null,
      order_revision: null,
      profile_id: profile.id,
      requester_account_id: actor.id,
      recipient_id: recipient.id,
      companion_account_id: profile.persona_id,
      category: body.choice.category,
      place_type: body.choice.place_type,
      city_code: 'beijing',
      area_code: body.choice.area_code,
      status: 'open',
      close_reason: null,
      current_revision: 1,
      agreed_revision: null,
      reserved: 0,
      created_at: at,
      updated_at: at,
    };
    insertRow(store, 'proposals', PROPOSAL_COLUMNS, row);
    insertRevisionAndAcceptance(store, row, 'requester', actor.id, body.terms, p.now);
    audit(store, actor.id, 'proposal_created', { proposal_id: row.id, origin: 'profile', profile_id: profile.id, revision: 1 });
    if (p.link) {
      const refusal = p.link(row);
      if (refusal) throw new LinkRefusal(refusal);
    }
    return { ok: true, proposal: row, noop: false };
  });
}

// ---- Party actions (T3–T7) ------------------------------------------------------------------

type Loaded = { actor: Actor; party: Party; proposal: ProposalRow; ctx: ActionContext };

/** P1–P2 (+ context). Non-parties, unknown and malformed ids all take the same not_found path. */
function loadForParty(store: Store, actorId: string | null, proposalId: string, now: Date): Loaded | ProposalOpError {
  const actor = actorId ? store.getAccountState(actorId) : undefined;
  if (!actor) return fail('no_persona');
  if (!PROPOSAL_ID_RE.test(proposalId)) return fail('not_found');
  const proposal = store.getProposal(proposalId);
  if (!proposal) return fail('not_found');
  const party = partyOf(store, actor, proposal);
  if (party === null) return fail('not_found');
  const ctx = actionContext(store, party, proposal, now);
  if (!ctx) return fail('not_found');
  return { actor, party, proposal, ctx };
}

/** P3–P5: body (400), revision (409 stale_revision), transition/capability/actionability/expiry. */
function precheck(l: Loaded, action: ProposalAction, expectedRevision: number): ProposalOpError | { noop: boolean } {
  if (expectedRevision !== l.proposal.current_revision) return fail('stale_revision');
  const r = checkAction(l.ctx, action);
  if (!r.ok) return fail(r.error);
  return { noop: r.noop };
}

/** Counter (T4) or reopen an agreement (T5). Path A terms keep the order's rules; Path B the profile's. */
export function counterProposal(store: Store, p: { actorId: string | null; proposalId: string; input: unknown; now: Date }): ProposalOpResult {
  return store.transaction(() => {
    const l = loadForParty(store, p.actorId, p.proposalId, p.now);
    if ('ok' in l) return l;
    const body = parseCounterBody(p.input);
    if (!body.ok) return body;
    const pre = precheck(l, 'counter', body.expectedRevision);
    if ('ok' in pre) return pre;
    const cur = l.ctx.current;
    const merged = applyCounter({ start_local: cur.start_local, duration_min: cur.duration_min, price_fen: cur.price_fen }, body.patch);
    if (!merged.ok) return merged;
    const valid = validateTermsFor(store, l.proposal, merged.terms, p.now);
    if (!valid.ok) return valid;

    // P6: advance the revision first (I12 is deferred), then the revision row and the
    // proposer's acceptance. Earlier acceptances stop counting because they are not current.
    const n = nextAfterCounter(l.proposal);
    const next = updateProposal(store, l.proposal, { status: n.status, agreed_revision: n.agreed_revision, reserved: n.reserved, current_revision: n.current_revision }, p.now);
    insertRevisionAndAcceptance(store, next, l.party, l.actor.id, merged.terms, p.now);
    if (n.reopened) {
      audit(store, l.actor.id, 'agreement_invalidated', { proposal_id: next.id, previous_revision: l.proposal.current_revision });
    }
    audit(store, l.actor.id, 'proposal_countered', { proposal_id: next.id, revision: next.current_revision, by: l.party });
    return { ok: true, proposal: next, noop: false };
  });
}

function validateTermsFor(store: Store, p: ProposalRow, t: Terms, now: Date) {
  if (p.origin === 'order') {
    const o = p.order_id === null ? undefined : store.getOrder(p.order_id);
    if (!o) return fail('proposal_unavailable');
    return validateOrderTerms(fieldsOfOrder(o), t, now);
  }
  const prof = loadProfile(store, p.profile_id);
  if (!prof) return fail('proposal_unavailable');
  return validateProfileTerms(prof, { category: p.category, place_type: p.place_type, area_code: p.area_code }, t, now);
}

/**
 * Accept (T3). A repeat by the same party of the current revision is an idempotent no-op (no
 * row, no audit). When both parties hold the current revision, the proposal becomes agreed;
 * a Path A agreement takes (or keeps) the order reservation and lapses every other live
 * proposal on that order in the same transaction.
 */
export function acceptProposal(store: Store, p: { actorId: string | null; proposalId: string; input: unknown; now: Date }): ProposalOpResult {
  return store.transaction(() => {
    const l = loadForParty(store, p.actorId, p.proposalId, p.now);
    if ('ok' in l) return l;
    const body = parseActionBody(p.input);
    if (!body.ok) return body;
    const pre = precheck(l, 'accept', body.expectedRevision);
    if ('ok' in pre) return pre;
    if (pre.noop) return { ok: true, proposal: l.proposal, noop: true };

    insertAcceptance(store, l.proposal, l.party, l.actor.id, p.now);
    audit(store, l.actor.id, 'proposal_accepted', { proposal_id: l.proposal.id, revision: l.proposal.current_revision, by: l.party });
    const agreed = nextAfterAccept(l.proposal, store.listAcceptances(l.proposal.id));
    if (!agreed) return { ok: true, proposal: l.proposal, noop: false };

    let competitors: ProposalRow[] = [];
    if (l.proposal.origin === 'order' && l.proposal.order_id !== null) {
      competitors = store.listProposalsForOrder(l.proposal.order_id).filter((x) => x.id !== l.proposal.id && isLive(x));
      const expired = expiredLive(store, competitors, p.now);
      // Lapse competitors first so no other row can hold the reservation (I5 also guarantees it).
      for (const x of competitors) lapse(store, x, expired.includes(x) ? 'expired' : 'order_matched', p.now);
    }
    const next = updateProposal(store, l.proposal, agreed, p.now);
    audit(store, SYSTEM, 'proposal_agreed', {
      proposal_id: next.id,
      agreed_revision: next.agreed_revision,
      origin: next.origin,
      ...(next.order_id !== null ? { order_id: next.order_id } : {}),
    });
    return { ok: true, proposal: next, noop: false };
  });
}

/** Reject (T6, awaiting party) or withdraw (T7, either party): terminal; releases everything. */
function exitProposal(
  store: Store,
  kind: 'reject' | 'withdraw',
  p: { actorId: string | null; proposalId: string; input: unknown; now: Date },
): ProposalOpResult {
  return store.transaction(() => {
    const l = loadForParty(store, p.actorId, p.proposalId, p.now);
    if ('ok' in l) return l;
    const body = parseActionBody(p.input);
    if (!body.ok) return body;
    const pre = precheck(l, kind, body.expectedRevision);
    if ('ok' in pre) return pre;
    const next = updateProposal(store, l.proposal, nextAfterExit(kind), p.now);
    audit(store, l.actor.id, kind === 'reject' ? 'proposal_rejected' : 'proposal_withdrawn', {
      proposal_id: next.id,
      revision: next.current_revision,
      by: l.party,
      from: l.proposal.status,
    });
    return { ok: true, proposal: next, noop: false };
  });
}

export const rejectProposal = (store: Store, p: { actorId: string | null; proposalId: string; input: unknown; now: Date }) =>
  exitProposal(store, 'reject', p);
export const withdrawProposal = (store: Store, p: { actorId: string | null; proposalId: string; input: unknown; now: Date }) =>
  exitProposal(store, 'withdraw', p);

// ---- M06 hook (OD-M6-9 Option B, OD-M6-4 Option D, §6, §7) --------------------------------

/**
 * Ends a live proposal on behalf of the SYSTEM, inside the caller's transaction (never opens one):
 * withdrawn if its current start is still in the future (releases any reservation), lapsed
 * `expired` if it has passed, and NO write at all if it is already terminal (no second
 * transition). Throws on any failure so the caller's transaction rolls back as a whole.
 */
export function endProposalBySystemInTx(
  store: Store,
  proposalId: string,
  reason: 'manager_authority_revoked' | 'recipient_declined_twice' | 'booking_cancelled',
  now: Date,
): 'withdraw' | 'lapse_expired' | 'none' {
  if (!store.db.isTransaction) throw new Error("endProposalBySystemInTx must run inside the caller's transaction");
  const p = store.getProposal(proposalId);
  if (!p) throw new Error('endProposalBySystemInTx: unknown proposal');
  if (!isLive(p)) return 'none';
  const cur = currentRevision(store, p);
  if (cur === undefined || isExpired(cur.start_local, now)) {
    lapse(store, p, 'expired', now);
    return 'lapse_expired';
  }
  const next = updateProposal(store, p, nextAfterExit('withdraw'), now);
  audit(store, SYSTEM, 'proposal_withdrawn', { proposal_id: next.id, revision: next.current_revision, by: 'system', from: p.status, reason });
  return 'withdraw';
}

// ---- M03 hook (OD-M5-7) ---------------------------------------------------------------------

/**
 * Called INSIDE the M03 editOrder/closeOrder transaction after the order changed: every live
 * proposal on the order lapses (expired ones as `expired`), which also releases the
 * reservation. Writes nothing when the order has no live proposal.
 */
export function lapseLiveProposalsForOrder(store: Store, orderId: string, reason: 'order_changed' | 'order_closed', now: Date): number {
  if (!store.db.isTransaction) throw new Error('lapseLiveProposalsForOrder must run inside the caller\'s transaction');
  const live = store.listProposalsForOrder(orderId).filter(isLive);
  const expired = expiredLive(store, live, now);
  for (const x of live) lapse(store, x, expired.includes(x) ? 'expired' : reason, now);
  return live.length;
}

/**
 * M07 (§D.6; AUTH-M07-B2): the system close of an order-origin order lapses its OTHER live
 * proposals through the accepted order-closed mechanism. Proposals that carry a confirmed booking
 * (the booked proposal) are EXCLUDED and stay frozen and unchanged (bk_freeze_proposal). Must run
 * inside the caller's transaction; writes nothing when there is nothing to lapse.
 */
export function lapseUnbookedLiveProposalsForOrderInTx(store: Store, orderId: string, now: Date): number {
  if (!store.db.isTransaction) throw new Error('lapseUnbookedLiveProposalsForOrderInTx must run inside the caller\'s transaction');
  const live = store.listProposalsForOrder(orderId).filter((x) => isLive(x) && !proposalHasConfirmedBooking(store, x.id));
  const expired = expiredLive(store, live, now);
  for (const x of live) lapse(store, x, expired.includes(x) ? 'expired' : 'order_closed', now);
  return live.length;
}
