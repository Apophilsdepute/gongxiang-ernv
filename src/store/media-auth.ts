// M09 Batch 2 (AUTH-M09-B2; M09_PLAN.md §C.2, §C.2a, §D I-4/I-5, OD-M9-18…21, OD-M9-41): the trusted
// media-authorization store. A SIMULATED standing publication authorization for a fictional recipient
// (L-M9-1). Every write runs in `transactionStrict` (BEGIN IMMEDIATE) and re-reads the recipient, the
// caller's relation, the manager authorization and the record inside the transaction. A grant's pinned
// asset set is written and verified COMPLETE (pin count = asset_count) before COMMIT; the open-time
// coherence rule is only the second line. A revocation withdraws every affected post atomically and never
// changes a moderation status (OD-M9-20). A manager or a booking never creates an authorization.
import { randomBytes } from 'node:crypto';
import {
  type ActiveAuth,
  type AssetFacts,
  canonicalKinds,
  type GrantedVia,
  ineligibleAssets,
  MEDIA_KINDS,
  MEDIA_SCOPES,
  type MediaAuthorizationRow,
  type MediaKind,
  type MediaScope,
  MOCK_EVIDENCE_LABEL,
  pinnedAssets,
  revocationPlan,
  VISIBILITY_SCOPE,
} from '../domain/media-auth.ts';
import { catalogEntry } from '../domain/media-catalog.ts';
import { IDEMPOTENCY_KEY_RE } from '../domain/booking.ts';
import { HANDLE_RE } from '../domain/messaging.ts';
import { canActForRecipient } from '../domain/recipients.ts';
import { dedupKey } from '../domain/notification-center.ts';
import type { Store } from './db.ts';
import { accountOfHandle, handleOf, isModerator } from './messaging.ts';
import { appendAudit } from './schema.ts';

export type Refusal = { ok: false; error: string; field?: string; current?: unknown };
export const refuse = (error: string, extra: Omit<Refusal, 'ok' | 'error'> = {}): Refusal => ({ ok: false, error, ...extra });
export const newId = (prefix: 'pa' | 'tk' | 'po' | 'co' | 'cr' | 'cd' | 'sn') => `${prefix}-${randomBytes(8).toString('hex')}`;
/** Store writes need a strictly valid ISO-ms string. */
export const isoOf = (d: Date) => d.toISOString();

// ---- Asset facts and live eligibility (read-only) ----------------------------------------------------------

export function assetFacts(store: Store, id: string): (AssetFacts & { identifiable: boolean }) | undefined {
  const a = store.db.prepare('SELECT id, kind, depicts_identifiable FROM media_assets WHERE id = ?').get(id) as
    | { id: string; kind: MediaKind; depicts_identifiable: number }
    | undefined;
  if (!a || !catalogEntry(a.id)) return undefined;
  const subjects = (store.db.prepare('SELECT recipient_id FROM media_asset_subjects WHERE asset_id = ? ORDER BY recipient_id').all(id) as { recipient_id: string }[]).map(
    (r) => r.recipient_id,
  );
  return { id: a.id, kind: a.kind, subjects, identifiable: a.depicts_identifiable === 1 };
}

/** The ACTIVE authorizations naming `publisher`, with their pinned assets. */
export function activeAuthsFor(store: Store, publisher: string): ActiveAuth[] {
  const rows = store.db.prepare("SELECT id, recipient_id, kinds FROM media_authorizations WHERE publisher_account_id = ? AND status = 'active'").all(publisher) as {
    id: string;
    recipient_id: string;
    kinds: string;
  }[];
  const pins = store.db.prepare('SELECT asset_id FROM media_authorization_assets WHERE authorization_id = ?');
  return rows.map((r) => ({
    recipient_id: r.recipient_id,
    kinds: JSON.parse(r.kinds) as MediaKind[],
    assets: new Set((pins.all(r.id) as { asset_id: string }[]).map((x) => x.asset_id)),
  }));
}

/**
 * The live media rule (§C.2, §D I-4): every recipient the asset depicts has an ACTIVE authorization naming
 * `author`, of the asset's kind, whose pinned set contains the asset. Unknown assets fail; assets depicting
 * nobody pass. Used by every projection and by the media route (moderator evidence included).
 */
export function servableFor(store: Store, assetId: string, author: string): boolean {
  const a = assetFacts(store, assetId);
  if (!a) return false;
  if (a.subjects.length === 0) return !a.identifiable;
  return ineligibleAssets([a], activeAuthsFor(store, author)).length === 0;
}

/** Publication eligibility for a whole media list: the ids that fail (unknown ids fail). */
export function ineligibleFor(store: Store, author: string, ids: readonly string[]): string[] {
  const auths = activeAuthsFor(store, author);
  return ids.filter((id) => {
    const a = assetFacts(store, id);
    return !a || (a.identifiable && a.subjects.length === 0) || ineligibleAssets([a], auths).length > 0;
  });
}

/** Assets `account` may attach now: every non-identifiable catalogue asset plus every identifiable one it is eligible for. */
export function mediaOptions(store: Store, account: string) {
  const ids = (store.db.prepare('SELECT id FROM media_assets ORDER BY id').all() as { id: string }[]).map((r) => r.id);
  const eligible = new Set(ids.filter((id) => ineligibleFor(store, account, [id]).length === 0));
  return ids
    .filter((id) => eligible.has(id))
    .map((id) => {
      const e = catalogEntry(id)!;
      return { asset_id: id, kind: e.kind, title: e.title, authorized: true as const };
    });
}

// ---- Relations ------------------------------------------------------------------------------------------------

type RecipientRow = { id: string; self_account_id: string | null; display_name: string };
const recipientOf = (store: Store, id: string) =>
  store.db.prepare('SELECT r.id, r.self_account_id, p.display_name FROM recipient_profiles r JOIN personas p ON p.id = r.persona_id WHERE r.id = ?').get(id) as
    | RecipientRow
    | undefined;

/** OD-M9-19: a manager with a CURRENTLY active manager authorization for the recipient who passes canActForRecipient. */
export function isActiveManager(store: Store, caller: string, recipientId: string): boolean {
  const actor = store.getAccountState(caller);
  const r = store.getRecipient(recipientId);
  if (!actor || !r) return false;
  const auths = store.listManagerAuths();
  const managing = auths.some((a) => a.recipient_id === recipientId && a.manager_account_id === caller && a.status === 'active');
  return managing && canActForRecipient(actor, r, auths);
}
const everManager = (store: Store, caller: string, recipientId: string) =>
  store.listManagerAuths().some((a) => a.recipient_id === recipientId && a.manager_account_id === caller);

// ---- Projections (I-5 allow-list, N127) -------------------------------------------------------------------------

const titlesOf = (store: Store, authId: string) =>
  (store.db.prepare('SELECT asset_id FROM media_authorization_assets WHERE authorization_id = ? ORDER BY asset_id').all(authId) as { asset_id: string }[]).map(
    (x) => catalogEntry(x.asset_id)?.title ?? { zh: '', en: '' },
  );
const pinsOf = (store: Store, id: string) =>
  (store.db.prepare('SELECT asset_id FROM media_authorization_assets WHERE authorization_id = ? ORDER BY asset_id').all(id) as { asset_id: string }[]).map((x) => x.asset_id);
const authRow = (store: Store, id: string) => store.db.prepare('SELECT * FROM media_authorizations WHERE id = ?').get(id) as MediaAuthorizationRow | undefined;

/** Recipient self, an active manager or the OPS simulation: the full allow-listed view. */
export function managerView(store: Store, a: MediaAuthorizationRow) {
  const pub = a.publisher_account_id;
  return {
    id: a.id,
    recipient_id: a.recipient_id,
    recipient_display_name: recipientOf(store, a.recipient_id)?.display_name ?? '',
    publisher: { handle: handleOf(store, pub) ?? null, display_name: store.getPersona(pub)?.display_name ?? '' },
    kinds: JSON.parse(a.kinds) as MediaKind[],
    media_scope: a.media_scope,
    asset_titles: titlesOf(store, a.id),
    status: a.status,
    granted_via: a.granted_via,
    revoked_via: a.revoked_via,
    granted_at: a.granted_at,
    revoked_at: a.revoked_at,
    version: a.version,
    label: MOCK_EVIDENCE_LABEL,
  };
}
/** The publisher's view: no revoked_via, no manager identity, no grantor account, no recipient id. */
export function publisherView(store: Store, a: MediaAuthorizationRow) {
  return {
    id: a.id,
    recipient_display_name: recipientOf(store, a.recipient_id)?.display_name ?? '',
    kinds: JSON.parse(a.kinds) as MediaKind[],
    asset_titles: titlesOf(store, a.id),
    status: a.status,
    granted_at: a.granted_at,
    revoked_at: a.revoked_at,
    version: a.version,
    label: MOCK_EVIDENCE_LABEL,
  };
}

/** GET /media-authorizations: recipient self or active manager → their recipients' records; publisher → grants naming them. */
export function listForAccount(store: Store, caller: string) {
  const recipients = store.listRecipients().filter((r) => r.self_account_id === caller || isActiveManager(store, caller, r.id));
  const all = store.db.prepare('SELECT * FROM media_authorizations ORDER BY granted_at DESC, id ASC').all() as MediaAuthorizationRow[];
  const mine = new Set(recipients.map((r) => r.id));
  return {
    // OD-M9-B3-T0 G1: only the recipient herself (who alone may grant) sees the assets that depict her.
    recipients: recipients.map((r) =>
      r.self_account_id === caller
        ? { id: r.id, display_name: recipientOf(store, r.id)?.display_name ?? '', relation: 'self' as const, assets: depictingAssets(store, r.id) }
        : { id: r.id, display_name: recipientOf(store, r.id)?.display_name ?? '', relation: 'manager' as const },
    ),
    for_my_recipients: all.filter((a) => mine.has(a.recipient_id)).map((a) => managerView(store, a)),
    granted_to_me: all.filter((a) => a.publisher_account_id === caller && !mine.has(a.recipient_id)).map((a) => publisherView(store, a)),
  };
}
/** The OPS simulation's view: accountless recipients only. */
export function listForOps(store: Store) {
  const recipients = store.listRecipients().filter((r) => r.self_account_id === null);
  const ids = new Set(recipients.map((r) => r.id));
  const all = store.db.prepare('SELECT * FROM media_authorizations ORDER BY granted_at DESC, id ASC').all() as MediaAuthorizationRow[];
  return {
    recipients: recipients.map((r) => ({ id: r.id, display_name: recipientOf(store, r.id)?.display_name ?? '', assets: depictingAssets(store, r.id) })),
    authorizations: all.filter((a) => ids.has(a.recipient_id)).map((a) => managerView(store, a)),
    publishers: publisherDirectory(store),
  };
}

/** OD-M9-B3-T0 G1: the catalogue assets that currently depict one recipient (ids, kinds and catalogue titles only). */
function depictingAssets(store: Store, recipientId: string) {
  const ids = (store.db.prepare('SELECT asset_id FROM media_asset_subjects WHERE recipient_id = ? ORDER BY asset_id').all(recipientId) as { asset_id: string }[]).map((x) => x.asset_id);
  return ids.flatMap((id) => {
    const e = catalogEntry(id);
    return e ? [{ asset_id: id, kind: e.kind, title: e.title }] : [];
  });
}

/**
 * OD-M9-B3-T0 G2: the OPS publisher choices — active accounts with a member handle, moderators excluded,
 * mirroring grant()'s publisher checks (which still revalidate inside the grant transaction). Handle and
 * display name only.
 */
function publisherDirectory(store: Store) {
  const rows = store.db
    .prepare("SELECT h.handle, h.account_id, p.display_name FROM member_handles h JOIN personas p ON p.id = h.account_id WHERE p.kind = 'account' ORDER BY h.handle")
    .all() as { handle: string; account_id: string; display_name: string }[];
  return rows
    .filter((r) => store.getAccountState(r.account_id)?.status === 'active' && !isModerator(store, r.account_id))
    .map((r) => ({ handle: r.handle, display_name: r.display_name }));
}

// ---- Body parsers (strict key sets; N103/N104) ---------------------------------------------------------------------

type BodyFail = { ok: false; error: 'invalid_body'; field: string };
const bad = (field: string): BodyFail => ({ ok: false, error: 'invalid_body', field });
const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
export const onlyKeys = (x: Record<string, unknown>, required: readonly string[], optional: readonly string[] = []) =>
  required.every((k) => k in x) && Object.keys(x).every((k) => required.includes(k) || optional.includes(k));
export const isVersion = (x: unknown): x is number => typeof x === 'number' && Number.isInteger(x) && x >= 1 && x <= 1_000_000;

export type GrantInput = { clientId: string; recipientId: string; publisherHandle: string; kinds: string; scope: MediaScope; assetIds: string[] | undefined };
/** `contextKey` is `expected_viewer` (account routes) or `expected_context` (OPS routes); the other is refused. */
export function parseGrantBody(input: unknown, contextKey: 'expected_viewer' | 'expected_context'): { ok: true; v: GrantInput } | BodyFail {
  if (!isRecord(input) || !onlyKeys(input, ['client_id', 'recipient_id', 'publisher_handle', 'kinds', 'media_scope', contextKey], ['asset_ids'])) return bad('body');
  const { client_id, recipient_id, publisher_handle, kinds, media_scope, asset_ids } = input;
  if (typeof client_id !== 'string' || !IDEMPOTENCY_KEY_RE.test(client_id)) return bad('client_id');
  if (typeof recipient_id !== 'string' || !/^r-[a-z0-9-]{1,40}$/.test(recipient_id)) return bad('recipient_id');
  if (typeof publisher_handle !== 'string' || !HANDLE_RE.test(publisher_handle)) return bad('publisher_handle');
  const k = canonicalKinds(kinds);
  if (k === null) return bad('kinds');
  if (typeof media_scope !== 'string' || !(MEDIA_SCOPES as readonly string[]).includes(media_scope)) return bad('media_scope');
  let ids: string[] | undefined;
  if (asset_ids !== undefined) {
    if (!Array.isArray(asset_ids) || asset_ids.length === 0 || asset_ids.length > 10 || !asset_ids.every((x) => typeof x === 'string' && /^ma-[0-9a-f]{16}$/.test(x))) return bad('asset_ids');
    ids = asset_ids as string[];
  }
  if ((media_scope === 'selected') !== (ids !== undefined)) return bad('asset_ids');
  return { ok: true, v: { clientId: client_id, recipientId: recipient_id, publisherHandle: publisher_handle, kinds: k, scope: media_scope as MediaScope, assetIds: ids } };
}
export function parseRevokeBody(input: unknown, contextKey: 'expected_viewer' | 'expected_context'): { ok: true; expectedVersion: number } | BodyFail {
  if (!isRecord(input) || !onlyKeys(input, ['expected_version', contextKey])) return bad('body');
  return isVersion(input.expected_version) ? { ok: true, expectedVersion: input.expected_version } : bad('expected_version');
}

// ---- Grant --------------------------------------------------------------------------------------------------------

/** `caller` = the acting account (recipient_self) or null (the labelled OPS simulation). */
export type AuthWriter = { store: Store; caller: string | null; now: Date };
export type GrantResult = { ok: true; replay: boolean; authorization: MediaAuthorizationRow } | Refusal;

export function grant(w: AuthWriter, v: GrantInput, rateOk: boolean): GrantResult {
  const { store, caller } = w;
  const via: GrantedVia = caller === null ? 'ops_simulated_recipient' : 'recipient_self';
  return store.transactionStrict((): GrantResult => {
    const at = isoOf(w.now);
    if (caller !== null) {
      const acct = store.getAccountState(caller);
      if (!acct) return refuse('no_persona');
      if (acct.status !== 'active') return refuse('account_restricted');
    }
    // Exact replay by client_id (any party's key is unique table-wide).
    const prior = store.db.prepare('SELECT * FROM media_authorizations WHERE client_id = ?').get(v.clientId) as MediaAuthorizationRow | undefined;
    const publisher = accountOfHandle(store, v.publisherHandle);
    if (prior) {
      const same =
        prior.granted_via === via &&
        prior.grantor_account_id === caller &&
        prior.recipient_id === v.recipientId &&
        prior.publisher_account_id === publisher &&
        prior.kinds === v.kinds &&
        prior.media_scope === v.scope &&
        (v.scope !== 'selected' || JSON.stringify(pinsOf(store, prior.id)) === JSON.stringify([...new Set(v.assetIds)].sort()));
      return same ? { ok: true, replay: true, authorization: prior } : refuse('idempotency_key_reused');
    }
    const r = recipientOf(store, v.recipientId);
    if (via === 'recipient_self') {
      // A manager, or anyone but the recipient herself, can never grant (OD-M9-18; guardrail §6.6).
      if (!r || r.self_account_id === null || r.self_account_id !== caller) return refuse('not_recipient_self');
    } else {
      if (!r) return refuse('not_found');
      if (r.self_account_id !== null) return refuse('recipient_has_account');
    }
    const pubState = publisher ? store.getAccountState(publisher) : undefined;
    if (!publisher || !pubState || pubState.status !== 'active') return refuse('publisher_not_found');
    if (isModerator(store, publisher)) return refuse('publisher_not_eligible'); // L-M9-9
    const existing = store.db
      .prepare("SELECT * FROM media_authorizations WHERE recipient_id = ? AND publisher_account_id = ? AND status = 'active'")
      .get(r.id, publisher) as MediaAuthorizationRow | undefined;
    if (existing) return refuse('authorization_exists', { current: existing.id });
    const kinds = JSON.parse(v.kinds) as MediaKind[];
    const depicting = (
      store.db
        .prepare('SELECT a.id, a.kind FROM media_assets a JOIN media_asset_subjects s ON s.asset_id = a.id WHERE s.recipient_id = ? ORDER BY a.id')
        .all(r.id) as { id: string; kind: MediaKind }[]
    )
      .filter((a) => kinds.includes(a.kind) && catalogEntry(a.id) !== undefined)
      .map((a) => a.id);
    const pins = pinnedAssets(v.scope, depicting, v.assetIds);
    if (pins === null) return refuse('invalid_body', { field: 'asset_ids' });
    if (!rateOk) return refuse('rate_limited');
    const id = newId('pa');
    store.db
      .prepare(
        `INSERT INTO media_authorizations (id, recipient_id, publisher_account_id, kinds, visibility_scope, media_scope, asset_count, status, granted_via,
           grantor_account_id, client_id, revoked_via, revoked_by_account_id, granted_at, revoked_at, version, mock_evidence)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, NULL, NULL, ?, NULL, 1, ?)`,
      )
      .run(id, r.id, publisher, v.kinds, VISIBILITY_SCOPE, v.scope, pins.length, via, caller, v.clientId, at, MOCK_EVIDENCE_LABEL);
    const pin = store.db.prepare('INSERT INTO media_authorization_assets (authorization_id, asset_id) VALUES (?, ?)');
    for (const a of pins) pin.run(id, a);
    // Creation-transaction completeness (AUTH-M09-B2): the declared pin set is complete before COMMIT.
    const n = (store.db.prepare('SELECT count(*) AS n FROM media_authorization_assets WHERE authorization_id = ?').get(id) as { n: number }).n;
    if (n !== pins.length) throw new Error('media authorization pin set incomplete');
    appendAudit(store.db, { actor: caller ?? 'operator', operation: 'media_authorization_granted', detail: JSON.stringify({ id, via, assets: pins.length }), at });
    return { ok: true, replay: false, authorization: authRow(store, id)! };
  });
}

// ---- Revoke (one transaction, §C.2) ----------------------------------------------------------------------------------

export type RevokeResult = { ok: true; replay: boolean; authorization: MediaAuthorizationRow; withdrawn: number } | Refusal;

export function revoke(w: AuthWriter, id: string, expectedVersion: number): RevokeResult {
  const { store, caller } = w;
  return store.transactionStrict((): RevokeResult => {
    const a = /^pa-[0-9a-f]{16}$/.test(id) ? authRow(store, id) : undefined;
    if (!a) return refuse('not_found');
    // Floored like every other write: never before the grant or before any of the publisher's post updates.
    const latest = (store.db.prepare("SELECT max(updated_at) AS m FROM community_posts WHERE author_account_id = ? AND status <> 'deleted'").get(a.publisher_account_id) as { m: string | null }).m ?? '';
    const at = [isoOf(w.now), a.granted_at, latest].reduce((m, x) => (x > m ? x : m));
    const r = recipientOf(store, a.recipient_id)!;
    let via: 'recipient_self' | 'manager_withdrawal' | 'ops_simulated_recipient';
    if (caller === null) {
      if (r.self_account_id !== null) return refuse('recipient_has_account');
      via = 'ops_simulated_recipient';
    } else if (r.self_account_id === caller) {
      via = 'recipient_self';
    } else if (isActiveManager(store, caller, r.id)) {
      via = 'manager_withdrawal'; // protective only: never grants or widens
    } else if (everManager(store, caller, r.id) || a.publisher_account_id === caller) {
      return refuse('not_authorized_for_recipient');
    } else {
      return refuse('not_found');
    }
    if (a.status === 'revoked') return { ok: true, replay: true, authorization: a, withdrawn: 0 };
    if (a.version !== expectedVersion) return refuse('version_conflict', { current: a.version });
    store.db
      .prepare("UPDATE media_authorizations SET status = 'revoked', revoked_via = ?, revoked_by_account_id = ?, revoked_at = ?, version = version + 1 WHERE id = ?")
      .run(via, via === 'ops_simulated_recipient' ? null : caller, at, a.id);
    const covered = new Set((store.db.prepare('SELECT asset_id FROM media_authorization_assets WHERE authorization_id = ?').all(a.id) as { asset_id: string }[]).map((x) => x.asset_id));
    const posts = (
      store.db.prepare("SELECT id, status, media_withdrawn_at, current_rev FROM community_posts WHERE author_account_id = ? AND status <> 'deleted'").all(a.publisher_account_id) as {
        id: string;
        status: string;
        media_withdrawn_at: string | null;
        current_rev: number;
      }[]
    ).map((p) => ({
      ...p,
      media: (store.db.prepare('SELECT asset_id FROM post_media WHERE post_id = ? AND rev = ?').all(p.id, p.current_rev) as { asset_id: string }[]).map((m) => m.asset_id),
    }));
    const plan = revocationPlan(covered, posts);
    let withdrawn = 0;
    for (const pid of plan.withdraw) {
      const p = posts.find((x) => x.id === pid)!;
      const tk = newId('tk');
      store.db.prepare('INSERT INTO media_takedowns (id, authorization_id, post_id, status_at_takedown, created_at) VALUES (?, ?, ?, ?, ?)').run(tk, a.id, p.id, p.status, at);
      if (p.media_withdrawn_at !== null) continue; // already withdrawn: the takedown is recorded, the overlay stays
      // Status untouched (OD-M9-20): a removed post stays removed, a held post stays held.
      store.db.prepare('UPDATE community_posts SET media_withdrawn_at = ?, version = version + 1, updated_at = ? WHERE id = ?').run(at, at, p.id);
      withdrawn += 1;
      // Target-state check: only a visible or held post's author is told (actorless; no recipient, grantor or revoker).
      if (plan.notify.includes(p.id)) {
        store.db
          .prepare("INSERT INTO social_notifications (id, recipient_account_id, kind, actor_account_id, post_id, comment_id, dedup_key, created_at, read_at) VALUES (?, ?, 'post_media_withdrawn', NULL, ?, NULL, ?, ?, NULL)")
          .run(newId('sn'), a.publisher_account_id, p.id, dedupKey.withdrawn(tk), at);
      }
    }
    appendAudit(store.db, { actor: caller ?? 'operator', operation: 'media_authorization_revoked', detail: JSON.stringify({ id: a.id, via, withdrawn }), at });
    return { ok: true, replay: false, authorization: authRow(store, a.id)!, withdrawn };
  });
}

export { MEDIA_KINDS };
