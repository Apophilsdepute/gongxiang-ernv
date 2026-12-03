// M09 Batch 1 T1 (AUTH-M09-B1; M09_PLAN.md §C.2; OD-M9-18…21, OD-M9-41): pure media-authorization domain.
// A SIMULATED standing publication authorization for a fictional recipient (L-M9-1: not a legally valid
// consent protocol). Publication authorization is separate from manager authorization, visit consent,
// arrival consent and check-in; none implies another (guardrail §6.6).

export const MEDIA_KINDS = ['photo', 'video'] as const;
export type MediaKind = (typeof MEDIA_KINDS)[number];
export const MEDIA_SCOPES = ['all_depicting_at_grant', 'selected'] as const;
export type MediaScope = (typeof MEDIA_SCOPES)[number];
export const AUTH_STATUSES = ['active', 'revoked'] as const;
export const GRANTED_VIA = ['recipient_self', 'ops_simulated_recipient'] as const;
export type GrantedVia = (typeof GRANTED_VIA)[number];
export const REVOKED_VIA = ['recipient_self', 'manager_withdrawal', 'ops_simulated_recipient'] as const;
export type RevokedVia = (typeof REVOKED_VIA)[number];
export const VISIBILITY_SCOPE = 'community_demo';
export const MOCK_EVIDENCE_LABEL = '模拟授权 · 非真实同意书';

export const MEDIA_ASSET_ID_RE = /^ma-[0-9a-f]{16}$/;
export const MEDIA_AUTH_ID_RE = /^pa-[0-9a-f]{16}$/;
export const TAKEDOWN_ID_RE = /^tk-[0-9a-f]{16}$/;

export type MediaAssetRow = { id: string; kind: MediaKind; depicts_identifiable: 0 | 1 };
export type MediaAssetSubjectRow = { asset_id: string; recipient_id: string };
export type MediaAuthorizationRow = {
  id: string;
  recipient_id: string;
  publisher_account_id: string;
  /** JSON array, a non-empty subset of MEDIA_KINDS in canonical order. */
  kinds: string;
  visibility_scope: typeof VISIBILITY_SCOPE;
  media_scope: MediaScope;
  /** The number of assets pinned at grant (OD-M9-41): the pin set can never grow afterwards. */
  asset_count: number;
  status: (typeof AUTH_STATUSES)[number];
  granted_via: GrantedVia;
  grantor_account_id: string | null;
  client_id: string;
  revoked_via: RevokedVia | null;
  revoked_by_account_id: string | null;
  granted_at: string;
  revoked_at: string | null;
  version: number;
  mock_evidence: string;
};
export type MediaAuthorizationAssetRow = { authorization_id: string; asset_id: string };
export type MediaTakedownRow = { id: string; authorization_id: string; post_id: string; status_at_takedown: string; created_at: string };

/** Canonical JSON for a kinds subset (sorted by MEDIA_KINDS order, no duplicates), or null if invalid. */
export function canonicalKinds(input: unknown): string | null {
  if (!Array.isArray(input) || input.length === 0 || input.length > MEDIA_KINDS.length) return null;
  if (!input.every((k) => (MEDIA_KINDS as readonly unknown[]).includes(k))) return null;
  if (new Set(input).size !== input.length) return null;
  return JSON.stringify(MEDIA_KINDS.filter((k) => input.includes(k)));
}

/**
 * Who may grant (OD-M9-18): a recipient with an account grants only herself (`recipient_self`, grantor =
 * her self-account); an accountless recipient only through the labelled OPS simulation (no grantor). A
 * family manager can never grant. Mutually exclusive per recipient, as in M06.
 */
export function grantRouteAllowed(x: { via: GrantedVia; recipientSelfAccount: string | null; caller: string | null }): boolean {
  if (x.via === 'recipient_self') return x.recipientSelfAccount !== null && x.caller === x.recipientSelfAccount;
  return x.recipientSelfAccount === null && x.caller === null;
}

/**
 * Who may revoke: the recipient herself, the OPS simulation for an accountless recipient, or a family
 * manager who CURRENTLY holds an active manager authorization for that recipient (OD-M9-19; protective
 * only, never grants or widens).
 */
export function revokeRouteAllowed(x: {
  via: RevokedVia;
  recipientSelfAccount: string | null;
  caller: string | null;
  callerIsActiveManager: boolean;
}): boolean {
  if (x.via === 'recipient_self') return x.recipientSelfAccount !== null && x.caller === x.recipientSelfAccount;
  if (x.via === 'ops_simulated_recipient') return x.recipientSelfAccount === null && x.caller === null;
  return x.caller !== null && x.callerIsActiveManager;
}

/**
 * The asset ids pinned at grant time (OD-M9-41): `all_depicting_at_grant` = every asset depicting the
 * recipient now (the caller passes only assets of the granted kinds; the store refuses any other pin); `selected` = the requested ids, each of which must depict the recipient. Null = invalid.
 */
export function pinnedAssets(scope: MediaScope, depictingNow: readonly string[], selected: readonly string[] | undefined): string[] | null {
  if (scope === 'all_depicting_at_grant') return selected === undefined && depictingNow.length > 0 ? [...depictingNow].sort() : null;
  if (!selected || selected.length === 0 || new Set(selected).size !== selected.length) return null;
  if (!selected.every((a) => depictingNow.includes(a))) return null;
  return [...selected].sort();
}

export type ActiveAuth = { recipient_id: string; kinds: readonly MediaKind[]; assets: ReadonlySet<string> };
export type AssetFacts = { id: string; kind: MediaKind; subjects: readonly string[] };

/**
 * Publication eligibility (§C.2): for every asset and every recipient it depicts there must be an active
 * authorization for (recipient, author) whose kinds include the asset kind and whose pinned assets include
 * the asset. Returns the asset ids that fail (empty = eligible). Assets depicting no one always pass.
 */
export function ineligibleAssets(assets: readonly AssetFacts[], activeForAuthor: readonly ActiveAuth[]): string[] {
  const bad: string[] = [];
  for (const a of assets) {
    const ok = a.subjects.every((r) => activeForAuthor.some((au) => au.recipient_id === r && au.kinds.includes(a.kind) && au.assets.has(a.id)));
    if (!ok) bad.push(a.id);
  }
  return bad;
}

/**
 * Revocation effect (§C.2, OD-M9-20): every non-deleted post of the publisher whose CURRENT media contains a
 * covered asset gets the withdrawal overlay and one takedown; its status never changes. Authors are notified
 * only for posts that are visible or held.
 */
export function revocationPlan(
  covered: ReadonlySet<string>,
  posts: readonly { id: string; status: string; media: readonly string[] }[],
): { withdraw: string[]; notify: string[] } {
  const affected = posts.filter((p) => p.status !== 'deleted' && p.media.some((a) => covered.has(a)));
  return {
    withdraw: affected.map((p) => p.id),
    notify: affected.filter((p) => p.status === 'visible' || p.status === 'held_review').map((p) => p.id),
  };
}
