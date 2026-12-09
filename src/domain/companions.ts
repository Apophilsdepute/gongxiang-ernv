// Read-only companion profiles: catalogs, row validation, visibility and privacy-safe
// projections (M04 T1; PR-004, 006, 018, 033; M04_PLAN.md §5, §7, §8; OD-M4-7, 8, 11, 12).
// Pure functions over TRUSTED database state. There is no edit path in M04 (OD-M4-8).
//
// Privacy boundary (approved refinement a): a profile projection names the companion ONLY by
// the separately vetted fictional `public_alias`. It never contains the underlying persona id,
// `personas.display_name`, age, account status, verification evidence or contact details.
// Eligibility is never stored; it is derived from capabilitiesOf on every request.
import { AREA_CODES, containsContactInfo, type OrderCategory } from './orders.ts';
import { type Actor, type ManagerAuth, type RecipientRef, canActForRecipient } from './recipients.ts';
import { type AccountState, capabilitiesOf } from './verification.ts';
import type { AreaCode, FilterParse } from './discovery.ts';

/** OD-M4-11: the pass categories only; `errand` is excluded until an M05 review path exists. */
export const PROFILE_ACTIVITIES = ['chat', 'mahjong', 'park_walk', 'smartphone', 'reading'] as const satisfies readonly OrderCategory[];
export type ProfileActivity = (typeof PROFILE_ACTIVITIES)[number];
export const AVAILABILITY_SLOTS = ['weekday_morning', 'weekday_afternoon', 'weekend_morning', 'weekend_afternoon'] as const;
export type AvailabilitySlot = (typeof AVAILABILITY_SLOTS)[number];
/** OD-M4-12: illustrative whole-yuan reference rate per hour (stored in fen); not commercial policy (PR-037). */
export const RATE_UNITS = ['per_hour'] as const;
export const RATE_MIN_FEN = 2000;
export const RATE_MAX_FEN = 20000;
export const LISTING_STATUSES = ['listed', 'paused'] as const;
export type ListingStatus = (typeof LISTING_STATUSES)[number];
export const MAX_HEADLINE_CHARS = 80;
export const MAX_ALIAS_CHARS = 20;
/** Profile ids are opaque: `cp-` + 16 hex, for seeded and (future) runtime rows alike. */
export const PROFILE_ID_RE = /^cp-[0-9a-f]{16}$/;

/** The companion_profiles row as stored (JSON arrays as text, like order_screenings.rule_ids). */
export type CompanionProfileRow = {
  id: string;
  persona_id: string;
  public_alias: string;
  headline: string;
  activities: string;
  rate_fen: number;
  rate_unit: (typeof RATE_UNITS)[number];
  availability: string;
  service_areas: string;
  listing_status: ListingStatus;
  updated_at: string;
};

export type CompanionProfile = Omit<CompanionProfileRow, 'activities' | 'availability' | 'service_areas'> & {
  activities: ProfileActivity[];
  availability: AvailabilitySlot[];
  service_areas: AreaCode[];
};

const includes = <T>(list: readonly T[], x: unknown): x is T => list.includes(x as T);
const charCount = (s: string) => [...s].length;

/** A non-empty JSON array of unique catalog values, or null. */
function enumArray<T extends string>(text: string, allowed: readonly T[]): T[] | null {
  let v: unknown;
  try {
    v = JSON.parse(text);
  } catch {
    return null;
  }
  if (!Array.isArray(v) || v.length === 0 || new Set(v).size !== v.length) return null;
  return v.every((x) => includes(allowed, x)) ? (v as T[]) : null;
}

export type ProfileCheck = { ok: true; profile: CompanionProfile } | { ok: false; error: 'invalid_profile'; field: string };

/**
 * Validates a stored row (fixture integrity and fail-closed reads). `ownerDisplayName` is the
 * underlying personas.display_name: the public alias must be a DIFFERENT name that neither
 * contains nor is contained in it. Alias and headline must be free of contact data.
 */
export function parseProfileRow(row: CompanionProfileRow, ownerDisplayName: string): ProfileCheck {
  const bad = (field: string): ProfileCheck => ({ ok: false, error: 'invalid_profile', field });
  if (!PROFILE_ID_RE.test(row.id)) return bad('id');
  const alias = row.public_alias.trim();
  if (alias.length === 0 || alias !== row.public_alias || charCount(alias) > MAX_ALIAS_CHARS) return bad('public_alias');
  const owner = ownerDisplayName.trim();
  if (owner.length === 0 || alias === owner || alias.includes(owner) || owner.includes(alias)) return bad('public_alias');
  if (containsContactInfo(alias)) return bad('public_alias');
  if (charCount(row.headline) > MAX_HEADLINE_CHARS || containsContactInfo(row.headline)) return bad('headline');
  if (row.headline.includes(owner)) return bad('headline');
  const activities = enumArray(row.activities, PROFILE_ACTIVITIES);
  if (!activities) return bad('activities');
  if (
    !Number.isInteger(row.rate_fen) ||
    row.rate_fen % 100 !== 0 ||
    row.rate_fen < RATE_MIN_FEN ||
    row.rate_fen > RATE_MAX_FEN
  ) {
    return bad('rate_fen');
  }
  if (!includes(RATE_UNITS, row.rate_unit)) return bad('rate_unit');
  const availability = enumArray(row.availability, AVAILABILITY_SLOTS);
  if (!availability) return bad('availability');
  const service_areas = enumArray(row.service_areas, AREA_CODES);
  if (!service_areas) return bad('service_areas');
  if (!includes(LISTING_STATUSES, row.listing_status)) return bad('listing_status');
  // VI-4 (owner decision, unified public identity): the stored alias is still validated above (fail closed on
  // a malformed row; no migration), but the public name every projection shows is the owner's existing public
  // display name, the same one used in the community. No persona id, legal identity or verification data.
  return { ok: true, profile: { ...row, public_alias: owner, activities, availability, service_areas } };
}

/**
 * OD-M4-7: browsing companion profiles needs requester capability AND at least one recipient
 * the viewer may currently act for (self or active manager). Companions or moderators with no
 * recipient, basic members and revoked managers are refused.
 */
export function canBrowseCompanions(viewer: Actor, recipients: readonly RecipientRef[], auths: readonly ManagerAuth[]): boolean {
  return capabilitiesOf(viewer).requester && recipients.some((r) => canActForRecipient(viewer, r, auths));
}

/** A profile is public only while listed AND its owner is currently companion-eligible. */
export function isProfilePublic(p: Pick<CompanionProfile, 'listing_status'>, owner: AccountState | undefined): boolean {
  return p.listing_status === 'listed' && owner !== undefined && capabilitiesOf(owner).companion;
}

export function isProfileOwner(viewer: { id: string }, p: Pick<CompanionProfile, 'persona_id'>): boolean {
  return viewer.id === p.persona_id;
}

/** Requester view (C05): an eligible browser and a public profile. The owner uses ownProfile. */
export function canViewPublicProfile(
  viewer: Actor,
  p: Pick<CompanionProfile, 'listing_status'>,
  owner: AccountState | undefined,
  recipients: readonly RecipientRef[],
  auths: readonly ManagerAuth[],
): boolean {
  return canBrowseCompanions(viewer, recipients, auths) && isProfilePublic(p, owner);
}

// ---- Filters (GET /api/companions?activity=&area=) ------------------------------------------

export const COMPANION_FILTER_KEYS = ['activity', 'area'] as const;
export type CompanionFilter = { activity?: ProfileActivity; area?: AreaCode };

export function parseCompanionFilter(pairs: Iterable<readonly [string, string]>): FilterParse<CompanionFilter> {
  const seen = new Set<string>();
  const filter: CompanionFilter = {};
  for (const [key, value] of pairs) {
    if (!includes(COMPANION_FILTER_KEYS, key) || seen.has(key)) return { ok: false, error: 'invalid_filter', field: key };
    seen.add(key);
    if (key === 'activity') {
      if (!includes(PROFILE_ACTIVITIES, value)) return { ok: false, error: 'invalid_filter', field: key };
      filter.activity = value;
    } else {
      if (!includes(AREA_CODES, value)) return { ok: false, error: 'invalid_filter', field: key };
      filter.area = value;
    }
  }
  return { ok: true, filter };
}

export function matchesCompanionFilter(p: CompanionProfile, f: CompanionFilter): boolean {
  if (f.activity !== undefined && !p.activities.includes(f.activity)) return false;
  if (f.area !== undefined && !p.service_areas.includes(f.area)) return false;
  return true;
}

// ---- Projections (explicit allowlists; AC5) ------------------------------------------------

export const PROFILE_KEYS = [
  'profile_id',
  'display_name',
  'headline',
  'activities',
  'rate_fen',
  'rate_unit',
  'price_kind',
  'availability',
  'service_areas',
  'eligibility',
] as const;
export const OWN_PROFILE_KEYS = [...PROFILE_KEYS, 'listing_status', 'visible_to_requesters'] as const;

export type Eligibility = 'simulated_verified' | 'not_currently_eligible';
export type ProfileView = {
  profile_id: string;
  /** The vetted public alias — never personas.display_name. */
  display_name: string;
  headline: string;
  activities: ProfileActivity[];
  rate_fen: number;
  rate_unit: (typeof RATE_UNITS)[number];
  /** PR-018: the companion's illustrative reference rate; not a booking or confirmed price. */
  price_kind: 'companion_reference';
  availability: AvailabilitySlot[];
  service_areas: AreaCode[];
  eligibility: Eligibility;
};
export type OwnProfileView = ProfileView & { listing_status: ListingStatus; visible_to_requesters: boolean };

const eligibilityOf = (owner: AccountState | undefined): Eligibility =>
  owner !== undefined && capabilitiesOf(owner).companion ? 'simulated_verified' : 'not_currently_eligible';

/** C05 card/detail for requesters (structured, built field by field). */
export function profileView(p: CompanionProfile, owner: AccountState | undefined): ProfileView {
  return {
    profile_id: p.id,
    display_name: p.public_alias,
    headline: p.headline,
    activities: [...p.activities],
    rate_fen: p.rate_fen,
    rate_unit: p.rate_unit,
    price_kind: 'companion_reference',
    availability: [...p.availability],
    service_areas: [...p.service_areas],
    eligibility: eligibilityOf(owner),
  };
}

/** The owner's read-only view: adds the seeded listing status and the derived visibility. */
export function ownProfileView(p: CompanionProfile, owner: AccountState | undefined): OwnProfileView {
  return { ...profileView(p, owner), listing_status: p.listing_status, visible_to_requesters: isProfilePublic(p, owner) };
}
