// M09 Batch 1 T1 (AUTH-M09-B1; M09_PLAN.md §C.1, §C.3, §C.4, §E.1): pure community domain. No I/O.
// States and transitions of posts and comments, text validation, report and decision vocabularies, the
// feed cursor and the shared readability predicate. The trusted store (Batch 2) and the fixture-v9 guards
// (Batch 1 T2) enforce the same tables; the SQL guards are the structural second line.
import type { ScreeningOutcome } from './screening.ts';

export const POST_STATUSES = ['visible', 'held_review', 'removed', 'deleted'] as const;
export type PostStatus = (typeof POST_STATUSES)[number];
export const COMMENT_STATUSES = POST_STATUSES;
export type CommentStatus = PostStatus;
/** Stored screening outcomes: a prohibited text is refused and never stored (§C.1). */
export const STORED_OUTCOMES = ['pass', 'hold_review'] as const;
export type StoredOutcome = (typeof STORED_OUTCOMES)[number];

export const POST_BODY_MAX = 1000;
export const COMMENT_BODY_MAX = 300;
export const POST_MEDIA_MAX = 4;
export const POST_LINES_MAX = 40;
export const COMMENT_LINES_MAX = 10;
export const FEED_PAGE_SIZE = 20;

export const POST_ID_RE = /^po-[0-9a-f]{16}$/;
export const COMMENT_ID_RE = /^co-[0-9a-f]{16}$/;
export const CONTENT_REPORT_ID_RE = /^cr-[0-9a-f]{16}$/;
export const DECISION_ID_RE = /^cd-[0-9a-f]{16}$/;

/** M08 report categories plus the two M09 ones (OD-M9-23). */
export const CONTENT_REPORT_CATEGORIES = [
  'harassment',
  'spam',
  'scam_or_off_platform_payment',
  'safety_concern',
  'inappropriate',
  'other',
  'private_information',
  'unauthorized_media',
] as const;
export type ContentReportCategory = (typeof CONTENT_REPORT_CATEGORIES)[number];
/** Report categories whose closing with `keep` needs an explicit false-positive finding (§C.3). */
export const PROTECTED_REPORT_CATEGORIES: readonly ContentReportCategory[] = ['private_information', 'unauthorized_media', 'harassment', 'scam_or_off_platform_payment'];
export const CONTENT_REPORT_STATUSES = ['open', 'closed'] as const;
export const CONTENT_REPORT_OUTCOMES = ['actioned', 'no_action'] as const;

export const MOD_ACTIONS = ['approve', 'remove', 'keep', 'restore'] as const;
export type ModAction = (typeof MOD_ACTIONS)[number];
export const REMOVE_REASONS = ['prohibited_service', 'offplatform_payment', 'harassment', 'private_information', 'unauthorized_media', 'other'] as const;
export type RemoveReason = (typeof REMOVE_REASONS)[number];
export const FINDINGS = ['false_positive'] as const;

export type CommunityPostRow = {
  id: string;
  author_account_id: string;
  status: PostStatus;
  media_withdrawn_at: string | null;
  version: number;
  current_rev: number;
  client_id: string;
  created_at: string;
  published_at: string;
  updated_at: string;
};
export type PostRevisionRow = {
  post_id: string;
  rev: number;
  body: string;
  outcome: StoredOutcome;
  /** JSON array of rule ids only. */
  rule_ids: string;
  rules_version: string;
  /** The number of media items declared for this revision; post_media must match it exactly. */
  media_count: number;
  created_at: string;
};
export type PostMediaRow = { post_id: string; rev: number; position: number; asset_id: string };
export type PostCommentRow = {
  id: string;
  post_id: string;
  parent_id: string | null;
  author_account_id: string;
  body: string;
  status: CommentStatus;
  version: number;
  outcome: StoredOutcome;
  rule_ids: string;
  rules_version: string;
  client_id: string;
  created_at: string;
  updated_at: string;
};
export type PostLikeRow = { post_id: string; account_id: string; active: 0 | 1; updated_at: string };
export type MemberFollowRow = { follower_id: string; followee_id: string; active: 0 | 1; updated_at: string };
export type ContentReportRow = {
  id: string;
  target_post_id: string | null;
  target_comment_id: string | null;
  reporter_account_id: string;
  category: ContentReportCategory;
  status: (typeof CONTENT_REPORT_STATUSES)[number];
  client_id: string;
  created_at: string;
  closed_at: string | null;
  closed_by: string | null;
  outcome: (typeof CONTENT_REPORT_OUTCOMES)[number] | null;
};
export type ContentDecisionRow = {
  id: string;
  target_post_id: string | null;
  target_comment_id: string | null;
  target_version: number;
  moderator_account_id: string;
  action: ModAction;
  reason_code: RemoveReason | null;
  finding: (typeof FINDINGS)[number] | null;
  /** JSON array of acknowledgement codes (rule ids or report categories). */
  ack_codes: string;
  created_at: string;
};

// ---- Text ------------------------------------------------------------------------------------------------

const CONTROL = /[\p{Cc}]/u;
const FORMAT = /[\p{Cf}]/u;
const SEPARATORS = /[\u2028\u2029]/u;
const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;
const INVISIBLE = /^[\s\u200d\p{M}\u115f\u1160\u3164\uffa0\u2800]$/u;
const PRIVATE_USE = /^\p{Co}$/u;
const isNoncharacter = (cp: number) => (cp >= 0xfdd0 && cp <= 0xfdef) || (cp & 0xfffe) === 0xfffe;

export type CommunityText = { ok: true; body: string } | { ok: false };

/**
 * Validates and normalizes community text (§C.1): NFC, CRLF → LF, trim; 1…max code points, at most
 * `maxLines` lines; well-formed UTF-16; no control character except LF, no format character except ZWJ,
 * no line/paragraph separator, no noncharacter, no private-use character; not invisible-only. Every
 * character is checked BEFORE trimming, so a smuggled leading or trailing character is refused.
 */
export function normalizeCommunityText(input: unknown, max: number, maxLines: number): CommunityText {
  if (typeof input !== 'string' || LONE_SURROGATE.test(input)) return { ok: false };
  const normalized = input.normalize('NFC').replace(/\r\n/g, '\n');
  for (const ch of normalized) {
    if (ch === '\n') continue;
    if (CONTROL.test(ch) || (FORMAT.test(ch) && ch !== '\u200d') || SEPARATORS.test(ch)) return { ok: false };
    if (isNoncharacter(ch.codePointAt(0)!) || PRIVATE_USE.test(ch)) return { ok: false };
  }
  const body = normalized.trim();
  const cps = [...body];
  if (cps.length === 0 || cps.length > max || body.split('\n').length > maxLines) return { ok: false };
  if (cps.every((ch) => INVISIBLE.test(ch))) return { ok: false };
  return { ok: true, body };
}
export const normalizePostBody = (input: unknown) => normalizeCommunityText(input, POST_BODY_MAX, POST_LINES_MAX);
export const normalizeCommentBody = (input: unknown) => normalizeCommunityText(input, COMMENT_BODY_MAX, COMMENT_LINES_MAX);

// ---- Readability -----------------------------------------------------------------------------------------

/** §C.1: publicly readable = visible and not media-withdrawn. Used by every projection. */
export const isPubliclyReadable = (p: Pick<CommunityPostRow, 'status' | 'media_withdrawn_at'>) => p.status === 'visible' && p.media_withdrawn_at === null;

// ---- Post transitions (§C.1) -------------------------------------------------------------------------------

export type PostEvent = 'author_edit' | 'author_delete' | 'mod_approve' | 'mod_remove' | 'mod_restore' | 'mod_keep';
export type TransitionResult<S> = { ok: true; to: S } | { ok: false; error: 'invalid_transition' };

/** The status a create takes from its screening (a prohibited text never reaches this point). */
export function statusOnCreate(outcome: ScreeningOutcome): PostStatus | null {
  return outcome === 'pass' ? 'visible' : outcome === 'hold_review' ? 'held_review' : null;
}

/**
 * The post status after `event`. For an author edit, `outcome` is the re-screening of the new text: a held
 * post stays held even if the new text passes (only a moderator releases a hold). Media withdrawal is an
 * overlay handled separately (`media_withdrawn_at`) and never changes the status.
 */
export function postTransition(from: PostStatus, event: PostEvent, outcome?: ScreeningOutcome): TransitionResult<PostStatus> {
  const bad = { ok: false, error: 'invalid_transition' } as const;
  switch (event) {
    case 'author_edit':
      if (from !== 'visible' && from !== 'held_review') return bad;
      if (outcome !== 'pass' && outcome !== 'hold_review') return bad;
      return { ok: true, to: from === 'held_review' || outcome === 'hold_review' ? 'held_review' : 'visible' };
    case 'author_delete':
      return from === 'deleted' ? bad : { ok: true, to: 'deleted' };
    case 'mod_approve':
      return from === 'held_review' ? { ok: true, to: 'visible' } : bad;
    case 'mod_remove':
      return from === 'visible' || from === 'held_review' ? { ok: true, to: 'removed' } : bad;
    case 'mod_restore':
      return from === 'removed' ? { ok: true, to: 'visible' } : bad;
    case 'mod_keep':
      return from === 'visible' ? { ok: true, to: 'visible' } : bad;
  }
}

/**
 * Comment transitions (final clarification 1): delete from visible/held/removed; approve held → visible;
 * remove visible/held → removed; restore removed → visible; nothing from deleted.
 */
export function commentTransition(from: CommentStatus, event: Exclude<PostEvent, 'author_edit'>): TransitionResult<CommentStatus> {
  if (event === 'author_delete') return from === 'deleted' ? { ok: false, error: 'invalid_transition' } : { ok: true, to: 'deleted' };
  return postTransition(from, event);
}

/**
 * §C.1 overlay rule: an author edit clears `media_withdrawn_at` only when the new media list contains none of
 * the assets recorded in that post's takedowns (a re-grant never clears it; N125).
 */
export function clearsWithdrawal(newMedia: readonly string[], withdrawnAssets: ReadonlySet<string>): boolean {
  return newMedia.every((a) => !withdrawnAssets.has(a));
}

// ---- Feed cursor (§C.1) ----------------------------------------------------------------------------------

const ISO_MS_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
export type FeedCursor = { published_at: string; id: string };

export function encodeFeedCursor(c: FeedCursor): string {
  return Buffer.from(JSON.stringify([c.published_at, c.id]), 'utf8').toString('base64url');
}

/** Strict decode: canonical base64url of exactly [ISO-ms timestamp, post id]; anything else is null. */
export function decodeFeedCursor(value: string): FeedCursor | null {
  if (!/^[A-Za-z0-9_-]{1,200}$/.test(value)) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  if (!Array.isArray(parsed) || parsed.length !== 2) return null;
  const [at, id] = parsed as unknown[];
  if (typeof at !== 'string' || typeof id !== 'string' || !ISO_MS_RE.test(at) || !POST_ID_RE.test(id)) return null;
  // A real instant only: Date.parse rolls impossible dates over (2026-02-30 → 03-02), so require a round trip.
  if (Number.isNaN(Date.parse(at)) || new Date(at).toISOString() !== at) return null;
  const c = { published_at: at, id };
  return encodeFeedCursor(c) === value ? c : null;
}

// ---- Moderation (§C.3) -----------------------------------------------------------------------------------

/**
 * Approval precondition 3: approving a hold, restoring, or keeping with protected reports needs
 * `finding: 'false_positive'` and an acknowledgement for every protected rule id and report category.
 */
export function missingAcknowledgements(x: {
  ruleIds: readonly string[];
  reportCategories: readonly string[];
  protectedRuleIds: readonly string[];
  finding: string | null;
  ackCodes: readonly string[];
}): string[] {
  const needed = [
    ...x.ruleIds.filter((r) => x.protectedRuleIds.includes(r)),
    ...x.reportCategories.filter((c) => (PROTECTED_REPORT_CATEGORIES as readonly string[]).includes(c)),
  ];
  const unique = [...new Set(needed)];
  if (unique.length === 0) return [];
  if (x.finding !== 'false_positive') return unique;
  return unique.filter((c) => !x.ackCodes.includes(c));
}

/** Decision → the target transition event. */
export const eventOf = (a: ModAction): Exclude<PostEvent, 'author_edit' | 'author_delete'> =>
  a === 'approve' ? 'mod_approve' : a === 'remove' ? 'mod_remove' : a === 'restore' ? 'mod_restore' : 'mod_keep';
