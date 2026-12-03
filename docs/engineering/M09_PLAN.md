# M09 plan: community, media authorization, moderation and notifications

**Status (2026-12-03, Beijing time): DESIGN APPROVED (OD-M9-ALL, with the owner dispositions in §K.1 and the six final clarifications in §O); documentation checkpoint AUTH-M09-PLAN-DOC. NO M09 IMPLEMENTATION IS AUTHORIZED.** Each batch needs its own `AUTH-M09-Bx` and `ACC-M09-Bx`. The next gates are ACC-M09-PLAN-DOC and AUTH-M09-B1.

**INDEPENDENT HUMAN REVIEW NOT PERFORMED — OPTIONAL FOR THE M09 CLASSROOM PROTOTYPE UNDER CR-011 (OD-M9-40 Option B) — REQUIRED BEFORE REAL PUBLIC OPERATION.** CR-010 remains M08-only.

**Scope and sources**
- **Base:**
  - `main` = `614c7d159b7413500b6be8fc5b458038d6d249d3` (MERGE-M08 close-out). M08 merge `91b2210`; accepted M08 tested code `7640f50`. Fixture-v8.
  - Evidence: Vitest 2196/2196, Playwright 376/376, Windows smoke 30/30, owner W1–W10 PASS.
  - PR #11 and CI runs `47053718794`, `47055995813`, `47058223099` and `47060692873` were verified by the owner.
- **Requirements:** PR-009, PR-010, PR-025, PR-034, PR-035, PR-038, PR-039 and PR-042, plus a new owner requirement: in-app notifications (OD-M9-30).
- **Screens:** F01, F03, MOD, the notification inbox (wireframe §3.1, auxiliary) and the photo-consent withdrawal sheet.
- **Tests:** P-14, P-19 (§B.2), AT-08, AT-17 (social part), AT-19, AT-29; related AT-22 and negative pack #8 and #10.

**Guiding rules**
- **Separate authorities.** Publication authorization, family-manager authorization, visit consent, arrival consent and check-in are five separate records.
  - None of them implies another (guardrail §6.6; `10_CODING_AGENT_BRIEF.md:30`).
- **"Public" means guest-visible inside the isolated demo only.** No internet publishing, uploads or external fetches.
- **Notifications are in-app only.** They are local and simulated, and are never sent as SMS, email, push or WeChat.

**Still binding:**
- L-M8-15 (remediated within the M08 scope only); L-M8-16 unresolved; **L-M8-17 OPEN**; L-M8-18; L-M8-1…14;
- L-B3-1…4; L-B4-2; **L-B2-2 OPEN**; B1-L10/B1-L11 unresolved; B1-L3/B1-L4; A1; L-M7-1…12;
- all inherited M02–M06 limitations and deviations; O-05/O-06 OPEN; M01 AC8 PENDING; the 30 s Windows CI default.

---

## A. Current implementation audit (main `614c7d1`)

| Area | Present today | Consequence for M09 |
|---|---|---|
| Community UI | Tab 社区 is the default route (`router.ts:349-354`). It renders `Placeholder milestone="M09"` (`App.tsx:104-107`). | Replace the placeholder. The tab list stays unchanged (`client-shell.test.ts:24-25`). |
| Posts, comments, likes, follows, media | None in `src` (the only mention is the "No … photos" comment at `personas.ts:2`). | All new. |
| Image serving | Static serving covers `dist/client` only. CSP is `img-src 'self' data:`. `/api/*` has a 16 KB JSON-only body limit and `sameOriginJson`. There is no image library. | No uploads. A server-side catalogue of synthetic assets is served through an authorization-checked same-origin route (§E.4). The global middleware is unchanged. |
| Screening | `screening.ts` exports `normalizeForScreening`, `screenOrder` (order-bound), the rule-id lists and `RULES_VERSION`. **`PROHIBITED_RULES` and `MENTION_RULES` are module-private** (`:26`, `:65`). Used only by `orders.ts`. | One minimal **additive** export in `screening.ts`: `screenFreeText(text)`, which applies the same private prohibited and mention tables without the category rule (§C.3). `screenOrder`'s code and behaviour are unchanged, and this is proven by an equality test. `community-screening.ts` composes `screenFreeText` with the community rules. |
| Moderator | `canModerate`/`isModerator` (`role_grants` plus requester capability). M03 order cases, M07 `/api/mod` visits and M08 `/api/mod/message-reports` with the `involvedIn` conflict of interest. | Reuse the role check. A new conflict-of-interest function for content. |
| Restrictions | `account_status` active/restricted, read live. M08 action-specific `RESTRICTED_REFUSED`. | Define action-specific community restrictions (OD-M9-9). |
| Blocks | M08 `blocks`: directional, preserved and lifted once. Used for social read/send and multi-party booking send. | Read-only reuse in the community (OD-M9-12). No change to block writes or messaging policy. |
| Identity | M08 `member_handles` (`mb-` opaque) plus a display-name-only directory (OD-M8-10). M04 `companion_profiles.public_alias` is distinct from the display name. | The community author is shown as display name plus `mb-` handle. The companion alias is never linked to community content (OD-M9-11). |
| Notifications | M07 `mock_notifications`: `booking_id NOT NULL`, closed enum `NOTIFICATION_TYPES`, append-only, no read state. `GET /api/me/notifications` filters live. | The table cannot hold social events. A new table for social notices; read state for M07 notices kept in a side table (§F). `GET /api/me/notifications` stays unchanged. |
| Messaging counts | `GET /api/messages/summary` → `{unread_total, requests_incoming}`. The badge (`messaging.ts:349-401`) has generation, viewer and out-of-order guards. | The messaging category is derived from this summary as counts only, never per-message items (§F). |
| Generation binding | `liveIdentity()` is exported from `routes/messages.ts:125`: 401 on a replaced session; 409 `viewer_changed` on an account, epoch or generation change; mandatory `X-Expected-Generation` and `expected_viewer`. `who()` returns null without an acting account and a handle. The OPS recipient-simulation context deliberately has no acting persona. | Every **account** mutation in M09 imports `liveIdentity` unchanged. The OPS media-authorization routes use a new **operator-generation guard** (§D.1). `messages.ts` is not modified (OD-M9-35). |
| Session generation | `session.ts`: the `actingPersonaId` setter advances the generation; `clearActingPersonas()` (reset) advances every session; `generationToken()`; `GET /api/session` emits `X-Session-Generation`. | The operator guard binds to the same token. Switching persona, clearing it, resetting or logging out all invalidate a pending OPS operation. |
| Service notices | `listOwnNotifications` returns at most `NOTIFICATION_LIMIT = 100` **eligible** items, ordered `at DESC, id ASC`, after a live per-booking filter. | The services category is defined over exactly this bounded list (§F.2). The function and the endpoint are unchanged. |
| Migration | `upgradeFixtureV7ToV8` pattern: closed-world `v8SchemaProblems`, `writeVerifiedBackup`, fingerprint, snapshot checksums, seeds through guards, coherence, audit. | `upgradeFixtureV8ToV9` follows the same pattern (§E.3). |
| Reset | `resetToFixture`: one transaction, maintenance lock, `DELETE_ORDER`, `insertFixture`, per-milestone checksums, `reset_epoch`++, session generations advanced. | Add the V9 tables, `dumpM09Tables` and M09 coherence. |

---

## B. Requirement traceability and reconciliation

### B.1 Traceability

| Source | M09 element | Tests |
|---|---|---|
| PR-009 | Guest reads the feed; registered members publish, comment, like and follow | AT-08; N1–N12 |
| PR-010 | DM requests stay the M08 flow. **Included:** an entry from a community profile into the unchanged M08 request flow (OD-M9-13) | AT-09 (regression); N60 |
| PR-025 | Automatic screening of posts, edits and comments; human review of flagged or reported content; privacy takedown | AT-08, AT-17; N20–N39 |
| PR-034 | Scoped standing mock media authorization; revocation blocks new publication and starts takedown | AT-19, P-14; N40–N59 |
| PR-035 | Action-specific community restriction only. No sanctions, suspensions or appeals (M10) | N13–N15 |
| PR-038/039 | Synthetic catalogue media only; no uploads, external fetches or real notifications | AT-22; N90–N95 |
| PR-042 | Persisted interactions and the in-app notification centre | N70–N89 |
| Owner requirement (2026-12-03) | Four notification categories; social slice implemented in M09 | N70–N89 |
| F01 / F03 / MOD | Feed and detail; composer with media authorization check; community moderator queue | E2E E1–E14 |
| Journey D 1, 2, 5; Journey E 2; Scene E | Guest browsing; post, like and follow; revocation and takedown; reviewer hide or remove with reason | W2–W8 |

### B.2 Reconciliation

- **P-14** ("Post a recipient's photo after standing consent revoked → publishing blocked; controlled takedown handled"):
  - New publication, editing in media, and republication are refused after revocation (N44–N47).
  - Affected posts are withdrawn atomically, with a takedown record (N48–N52).
- **P-19** is "review privacy" (guest requests sensitive client review text), not media. There are no reviews before M10.
  - M09 satisfies the P-19 principle on its new projections: the guest, member-profile and feed projections expose no companion reputation, review, booking, order or recipient fields (N8–N10).
  - Full P-19 remains M10 (roadmap M10 negative tests P-19–20). **OD-M9-1** confirms this split.
- **AT-08:**
  - "guest cannot publish": N1–N3;
  - "registered account can post": N4;
  - "flagged comment review works": N25–N28.
- **AT-17 (social part):** screening runs on new and edited posts and on comments; the human decision is recorded; the takedown is reflected in the feed, detail, profile and media route (N20–N39).
- **AT-19:** a standing fake authorization enables the approved post; revocation stops later posts and opens the removal path (N40–N52).
- **AT-29:** feed, detail, profile and notification projections are allow-listed. There are no order, booking, recipient, address, manager or consent fields, and no depicted-recipient identifiers (N8–N10, N85).
- **Persona matrix defect.** `03_PERSONAS_JOURNEYS.md:20` has six value cells for five columns. M09 assumes Guest = No and every registered active account = Yes, "limited by policy" meaning the restriction rules. **OD-M9-2** confirms this.

### B.3 Out of scope and not authorized

- Not authorized: sanctions, suspensions, appeals, the AT-21 policy page and reviews (M10); rewards (points, levels, referrals, coupons); the comprehensive visual redesign; real media; uploads; deployment.
**Tracked downstream design requirements.** These are deferred, not cancelled. Each stays in the roadmap with an owner and a target, and none may be dropped without an explicit owner decision.

| ID | Requirement | Deferred to | M09 forward-compatibility |
|---|---|---|---|
| DR-M9-1 | Bookmarks (收藏) | Visual integration or M10 (owner to place) | Post ids are stable; `readablePost()` is reusable as the bookmark-list filter, so a bookmark never reveals hidden content |
| DR-M9-2 | Saved-posts list (我的收藏) | With DR-M9-1 | Same as DR-M9-1 |
| DR-M9-3 | Nearby feed (附近) | After a location-privacy design (district granularity only; O-18) | Feed `filter` is an enum that can be extended; posts carry no location in M09 |
| DR-M9-4 | Combined notification indicator on the 消息 tab | Visual integration | Summary endpoint already returns every category's count (§F.3) |
| DR-M9-5 | Notification preferences (mute per category or kind) | Visual integration or later | `kind` and `category` are closed enums; preferences would be a read-time filter |
| DR-M9-6 | Photographic asset bank replacing or supplementing the synthetic SVGs | Visual integration | Media contract in §C.2a |

Also not in M09, each recorded for an owner decision: comment likes (OD-M9-16), comment editing (OD-M9-17), reposts and shares, hashtags.

---

## C. Product and engineering decisions (approved under OD-M9-ALL)

### C.1 Community domain

**Post** (`po-`+hex16)
- Author: one active account.
- Content: body text of 1–1000 characters after NFC trim, plus 0–4 catalogue media items (OD-M9-6).
- **Two independent fields (REV1).** Moderation status and media withdrawal are kept apart, so a media event can never relax a moderation outcome.
  - `status` ∈ `visible` | `held_review` | `removed` | `deleted`. This is the moderation and author lifecycle.
  - `media_withdrawn_at` is nullable. It is an overlay that hides the post while it is set.
  - **Publicly readable** means `status = 'visible' AND media_withdrawn_at IS NULL`.
- **No `rejected` state (REV1).** A prohibited create, edit or comment is **refused** with 422 `content_prohibited` `{rule_category}`:
  - no post, revision or comment row is written;
  - an append-only audit event `community_content_refused` records the author, the target id (for an edit) and the rule ids, never the body.
  - This replaces the earlier draft's contradictory "rejected record". It matches M03's reject-only rule: nothing prohibited ever becomes publishable.

| `status` | Meaning | Who sees it |
|---|---|---|
| `visible` | Published | Everyone, unless media is withdrawn |
| `held_review` | Screening `hold_review` on create or edit. `hold_rule_ids` are stored on the revision | The author (labelled 审核中) and an eligible moderator |
| `removed` | A moderator decision with a reason code. **Terminal for the author**; only `delete` remains | The author (reason category only) and an eligible moderator |
| `deleted` | Deleted by the author. Terminal | Nobody. The moderator audit keeps ids only |

**Transitions** (all in one transaction, `version`++ each time)

| From | Event | To | Condition |
|---|---|---|---|
| — | Create | `visible` or `held_review` | Screening `pass` or `hold_review`; media eligible now |
| `visible` / `held_review` | Author edit | `visible` or `held_review` | Re-screen plus live media eligibility. A post already in `held_review` **stays** `held_review` even if the new text passes; only a moderator releases a hold |
| `visible` / `held_review` with withdrawal set | Author edit that removes every withdrawn asset | Clears `media_withdrawn_at`; status follows the row above | The hold rule still applies; a re-grant never clears the withdrawal |
| `removed` | Author edit | **Refused** (409 `invalid_transition`) | — |
| `deleted` | Anything | Refused | — |
| `held_review` | Moderator `approve` | `visible` | The §C.3 approval preconditions |
| `visible` / `held_review` | Moderator `remove` | `removed` | Reason code required |
| `removed` | Moderator `restore` | `visible` | The §C.3 restore preconditions |
| Any not `deleted` | Author delete | `deleted` | — |
| `visible` / `held_review` / `removed` | Authorization revoked | `media_withdrawn_at` set; **status unchanged** | A removed post records the takedown but never becomes author-editable |

- Versioning: edit, delete and moderator decisions require `expected_version`. A mismatch gives 409 `version_conflict` with the caller's permitted projection.
- Revisions (`post_revisions`) are append-only. Each revision stores the body, its media list, the screening outcome, `rule_ids` and `rules_version`. `rules_version` is the composite `community-rules-v1+screening-rules-v1`, and comments store the same. The public sees only the current revision. There is no public edit history; an "已编辑" marker is shown.

**Comment** (`co-`)
- Belongs to a post. `parent_comment_id` allows one level of replies; a reply to a reply attaches to the top-level parent (OD-M9-7).
- Body of 1–300 characters, screened.
- States: `visible`, `held_review`, `removed`, `deleted`. A prohibited comment is refused with 422; no row is written, and the refusal is audited.
- **Versioning (final clarification 1).** Every comment carries `version` (starting at 1; incremented on each transition). These transitions all require `expected_version`; a mismatch gives 409 `version_conflict` with the caller's permitted projection:

| From | Event | To | Who |
|---|---|---|---|
| `visible` / `held_review` | Delete | `deleted` | Author |
| `held_review` | `approve` | `visible` | Moderator (§C.3 preconditions) |
| `visible` / `held_review` | `remove` | `removed` | Moderator (reason code) |
| `removed` | `restore` | `visible` | Moderator (§C.3 preconditions) |
| `removed` | Delete | `deleted` | Author |
| `deleted` | Anything | Refused | — |

  - The database transition guard enforces this table and `version = old.version + 1`.
  - A repeated author delete with the old version on an already deleted comment returns 200 with the unchanged state, not 409.
  - Decisions on comments store `target_version`.
  - Tests N115–N119: a stale author delete, stale approve, remove and restore on comments, a delete racing a moderator decision, and the guard rejecting a version skip.
- Allowed only on a publicly readable post. Comments are unreadable whenever their post is.
- **Neutral placeholder (precise):**
  - A top-level comment that is not readable, and has at least one reply the viewer can read, is returned as `{id, placeholder: true}`. It has no author, body, time, state, reason or count, and the UI shows 「该评论不可见」/"This comment is unavailable".
  - Every other unreadable comment is **omitted**.
  - The same shape is used for every cause: held, removed, deleted, the author is blocked, or the author is not visible.
  - The author of a held or removed comment sees their own comment with its status label. Everyone else sees the placeholder or nothing.

**Likes and follows**
- Like: one row per (post, account) with `active` 0/1 and `updated_at`. Like and unlike are state-setting and idempotent.
- You can like only a post you can see, including your own (OD-M9-8). The count shown is the number of active likes, from accounts that are not blocked relative to the viewer (OD-M9-12b, approved).
- Follow: one row per (follower, followee) with `active` 0/1. A self-follow is refused. Following needs no approval.
- Follower and following counts appear on profiles; lists of followers are not shown publicly (OD-M9-10).

**Public community profile** (`#/member/<mb-handle>`)
- Shows the display name, an optional role badge only where already public (none proposed), the author's visible posts, follower and following counts, and the follow button.
- Never shows the companion `public_alias`, a link to the companion profile, the age, verification status, recipient links or orders.

**Feed**
- `all` is reverse chronological by `published_at`. `following` contains posts by followed accounts.
- Cursor pagination with a page size of 20. Opaque cursor: `(published_at, id)`, base64url.
- Guests see `all` only.

**Times**
- Community records use the existing store clock `clock()` (demo-clock aware, as M08 does). No new clock control.

### C.2a Media catalogue and asset-bank compatibility (REV1)

**The contract is separated from the bytes.**
- The database holds only stable, **immutable** asset identities and their authorization facts: `media_assets(id 'ma-', kind, depicts_identifiable)` and `media_asset_subjects`. These are exactly the facts an authorization binds to.
- **Licence and provenance are variant metadata, not catalogue facts** (final clarification 3). They live in the server-side manifest, `src/domain/media-catalog.ts`, which maps each asset id to its current variant: `{mime, source, licence_class, provenance_ref, depiction_note}`.
  - `licence_class` ∈ {`synthetic_original`, `approved_asset_bank`}.
  - The immutable database row therefore never contradicts a later variant swap.
  - `source` is either an inline synthetic SVG string (M09), or a **bundled local file** under a server-only directory `assets/media/`. That directory is never under `dist/client`, and the files are read only by the `/api/media` route.
  - Bilingual titles also live in the manifest.

**M09**
- About 10 original synthetic SVG illustrations, manifest `licence_class='synthetic_original'`, labelled 「虚构示意图」.
- `kind`: `photo` | `video`. A video is a poster plus the label 「模拟视频 · 无真实播放」, with no playback (OD-M9-5).

**Replacement during visual integration**
- Swap the manifest variant of an existing asset id for an approved bundled photograph: manifest `licence_class='approved_asset_bank'` with `mime` `image/jpeg` or `image/webp`.
- **Replacement is permitted only when it preserves the authorized depiction and scope** (final clarification 3). All of these must hold:
  - the same `kind`;
  - the same `depicts_identifiable` value;
  - the same set of depicted fictional recipients;
  - a substantively equivalent depiction (`depiction_note`: the same activity or scene, and the same recipient shown as the identifiable subject).
  - A recipient who authorized "a photo of her at the tea table" has not authorized a different scene, so a materially different depiction **requires a new asset id** and a **fresh authorization** (pinned scope, OD-M9-41). The old id is left in place, unused.
- When replacement is permitted, there is no database, API or authorization change. The id, kind and subjects stay the same, so every authorization, post and takedown stays valid.
- Each replacement is recorded in the manifest change log with its `provenance_ref`, and reviewed under the visual-integration authorization.
- Test N110 (stub manifest) checks that a swap violating any invariant fails a catalogue consistency test.
- Photographic use stays subject to the unresolved OD-M9-42. No photographic usage rights or model consent are assumed.

**Supplementing during visual integration**
- Adding new asset ids is a **data-only**, separately authorized fixture revision. It inserts new `media_assets` and `media_asset_subjects` rows through the same guards; there is no schema change.
- Authorization semantics are unchanged.
  - Question: should a scope of "every asset depicting this recipient" automatically cover a newly added asset? This is an owner decision, **OD-M9-41**. Recommendation: no.
  - Instead, the scope is pinned at grant time to the asset ids that existed then (`media_authorization_assets` is always written). A new asset therefore needs a new grant. This avoids silently widening consent.

**Media route behaviour (all sources)**
- Authorization check on every request (§D I-4).
- `Content-Type` comes from the manifest's closed MIME list: `image/svg+xml`, `image/jpeg`, `image/webp`.
- Headers: `X-Content-Type-Options: nosniff`, `Cache-Control: no-store, private`, `Vary: Cookie`, and `Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'`.
- No `Content-Disposition` filename that leaks the source.
- Bytes are read from a fixed allowlisted path; there is no path parameter.
- A file over 2 MB is refused at build or test time.

**Asset-bank rules (binding on visual integration)**
- Every bundled file has a manifest entry with a `provenance_ref`: the licence or approval record id, checked in under `docs/design/` by the visual-integration authorization.
- Assets that show identifiable people may be bound to **fictional recipients only**. They are never presented as real persons, and the UI keeps the 「虚构演示」 label.
- No external URLs, hotlinks, CDNs or uploads. A static test scans the manifest for `http`.
- Whether the approved bank's model and photo rights cover depiction as a fictional *care recipient* is an **unresolved owner confirmation**, **OD-M9-42**. Until it is confirmed, photographic assets are bound only to scenery and activity contexts (`depicts_identifiable = 0`).

**Unchanged:** no uploads, no URLs and no external fetches (OD-M9-4).

### C.2 Media authorization (simulated standing consent)

**Authorization record** (`media_authorizations`, `pa-`+hex16)

| Field | Content |
|---|---|
| `recipient_id` | The fictional recipient depicted |
| `publisher_account_id` | Exactly one permitted publisher |
| `kinds` | Subset of {photo, video} |
| `visibility_scope` | Fixed `community_demo` (guest-visible inside the demo; no external sharing) |
| `media_scope` | `all_depicting_at_grant` or `selected`. Either way the covered asset ids are **written** to `media_authorization_assets` at grant time, so the scope never widens silently (OD-M9-41) |
| `status` | `active` → `revoked`. Terminal; a re-grant creates a new record |
| `granted_via` | `recipient_self` or `ops_simulated_recipient` |
| `revoked_via` | `recipient_self`, `manager_withdrawal` or `ops_simulated_recipient` |
| Other | `granted_at`, `revoked_at`, `version`; `mock_evidence` = a fixed label string, never a signature |

- A partial unique index allows one active authorization per (recipient, publisher).
- Expiry: none in M09. It is held open with O-09 (OD-M9-21).

**Who may authorize (OD-M9-18)**
- **Recipient with an account** (`r-wang` via `p-wang`): grants and revokes herself.
- **Accountless recipient** (`r-li`): grant only through a labelled OPS simulation, 「模拟受助老人本人确认」.
  - This is the approved M06 O-04 demo method (own-account or labelled OPS simulation, mutually exclusive per recipient).
- **Family manager** (`p-li-daughter` for `r-li`):
  - **cannot grant** — publication permission is never inferred from family membership (guardrail §6.6);
  - **may withdraw** (OD-M9-19), but only while they **currently** hold an `active` manager authorization for that recipient and pass `canActForRecipient` (the M02 rule: requester capability).
    - A pending, revoked or replaced manager gets 403 `not_authorized_for_recipient`.
    - Withdrawal is purely protective: it never grants, widens or restores publication authority, and it is audited as `revoked_via='manager_withdrawal'`.
  - may be named as a publisher, like anyone else, by a grant from the recipient or the OPS simulation.
- A booking, a visit consent, an arrival consent, a check-in or a manager authorization **never** creates, implies or extends a media authorization. A structural test asserts that no M06/M07 code path writes `media_authorizations` (N56).

**Publication eligibility**
- Checked inside the write transaction (`BEGIN IMMEDIATE`) on create, edit and any republication.
- For every attached asset and every recipient it depicts, there must be an `active` authorization for (that recipient, the author) whose `kinds` include the asset kind and whose `media_scope` covers the asset.
- Otherwise the result is 403 `media_not_authorized`. Assets depicting no one always pass.
- A database insert guard on `post_media` repeats the check as a second line of defence. It checks the full check, not only "an authorization is active": for each depicted recipient there must exist an active authorization for (recipient, author) whose `kinds` include the asset kind **and** whose `media_authorization_assets` contain the asset (N126).

**Revocation (one transaction)**
1. Set `status=revoked`, `revoked_at` and `revoked_via`.
2. For every non-deleted post by that publisher whose **current** revision contains an asset covered by this authorization:
   - set `media_withdrawn_at` (version++);
   - **leave `status` untouched**, so a removed post stays removed and a held post stays held;
   - write one `media_takedowns` row per post.
3. A social notice `post_media_withdrawn` goes to the author, only for posts whose status is `visible` or `held_review`. It has no recipient name and no grantor.
4. Audit `media_authorization_revoked`, with ids only.

**Effect of revocation**
- From the commit onward, affected media stop being served by every route: feed, detail, profile, notification projection and the media route (§E.4).
- **Live check as well:** every media read re-verifies authorization. A post that predates a race still never serves revoked media.
- `Cache-Control: no-store, private` on every media response (already on `/api/*`) and `Vary: Cookie`.
- **Not promised:** erasing screenshots or copies a browser already displayed (`04_WORKFLOWS_STATES.md:85`). This is limitation L-M9-3.

**Multiple depicted recipients**
- Every depicted recipient needs an active authorization.
- Revoking any one of them withdraws the post.

**After a takedown**
- If the status is `visible` or `held_review`, the author may edit out every withdrawn asset. The edit is re-screened, the hold rule is kept (§C.1), and `media_withdrawn_at` clears.
- The author may delete the post in any case.
- A `removed` post stays removed. A re-grant, an edit or a republication never restores it; only a moderator `restore` can, under the §C.3 preconditions.
- A later re-grant does **not** clear `media_withdrawn_at` on any post (OD-M9-20).
- An edit that **keeps** an asset recorded in the post's takedowns is allowed by eligibility if re-authorized, but the overlay stays set. The overlay clears only when every asset recorded in that post's takedowns has been removed from the current revision. A re-authorized author who wants that photo shown publishes a new post (N125).
- "Republication" means a new post, which passes every create check.

**Stale operations**
- **Grant (create):** there is no prior version. It carries a `client_id` (UUIDv4) for an exact replay (200). If an active authorization already exists for the pair, a different `client_id` gets 409 `authorization_exists` with the current record.
- **Revoke:** carries `expected_version` (409 `version_conflict`). Repeating a revoke on an already revoked record returns 200 with the record unchanged.
- Both are generation-bound: account routes use `liveIdentity`; OPS routes use the §D.1 guard.
- A publish racing a revoke is serialized by `BEGIN IMMEDIATE`. Either the publish commits first and is then withdrawn by the revoke, or the revoke commits first and the publish is refused. Tested with the M08 race-worker pattern (N57–N59).

**Classroom simulation versus a production consent protocol**
- The UI labels every grant 「模拟授权 · 非真实同意书」.
- A real protocol needs informed, person-level, possibly granular consent, identity assurance, legal review under Chinese requirements, retention rules and evidence. It stays open under O-09 and guardrail §6.6 (L-M9-1).

### C.3 Moderation

**Deterministic screening** (`community-screening.ts`, `community-rules-v1`)
- **Reuse (REV1).** The rule tables are module-private, so M09 adds **one additive export** to `src/domain/screening.ts`:
  - `export function screenFreeText(text: string): ScreeningResult` — normalize, consume the prohibited spans, then the mention rules. This is the same algorithm as `screenOrder` without the category rule.
  - `screenOrder` is refactored only if that is behaviour-neutral. Preferred: no refactor; the new function shares the private helpers in place.
  - New unit test: on the full accepted order corpus, `screenOrder` output is identical before and after. Every accepted M03 screening test passes unchanged.
  - Rule ids and `RULES_VERSION` are unchanged.
- `screening.ts` is on the Batch 1 allowlist as "additive export only".
- Adds community rules:

| Rule | Outcome | Matches |
|---|---|---|
| R-PRIVATE-PHONE | `hold_review` | Mainland mobile number pattern, also when digits are spaced |
| R-PRIVATE-ID | `hold_review` | 18-character resident ID pattern |
| R-PRIVATE-ADDRESS | `hold_review` | 门牌/号楼/单元/室 patterns with digits |
| R-HARASS | `hold_review` | A short, transparent fixture word list (zh/en) |
| R-CONTACT-OFFPLATFORM | `hold_review` | 加微信/微信号/VX patterns, aligned with PR-036: a mention is reviewed, not prohibited |

- Prohibited services and explicit off-platform payment stay `hold_prohibited`, reject-only, via the reused M03 rules.
- No AI, no claims of production-grade moderation and no surveillance of messages (OD-M8-19 unchanged).

**Unauthorized media**
- Prevented at write time by the eligibility check, so it cannot reach the feed.
- Reports in category `unauthorized_media` are still possible, for example for an asset that depicts nobody but is disputed.

**Reports** (`content_reports`, `cr-`)
- **Target integrity (REV1).** Two nullable foreign keys, `target_post_id` (→ `community_posts`) and `target_comment_id` (→ `post_comments`), with `CHECK ((target_post_id IS NULL) <> (target_comment_id IS NULL))`.
  - The same two-key pattern is used by `content_decisions`, `social_notifications` and `media_takedowns` (post only).
  - There is no free-text `target_kind`/`target_id` polymorphism. The API's `target_kind` is mapped to the column server-side.
- Categories: the M08 set plus `private_information` and `unauthorized_media` (OD-M9-23).
- One open report per (reporter, target), replayable. You cannot report your own content.
- **Reports never auto-hide content** (P-20: a raw count is not proof).

**Queue** (`/api/mod/community`)
- Held posts and comments, and open reports.
- Ordered: prohibited-category reports first, then oldest.
- Paginated, 20 per page. This addresses the L-M8-18 lesson.

**Decisions** (`content_decisions`, append-only)

| Action | Applies to | Result |
|---|---|---|
| `approve` | `held_review` | → `visible`, only if every approval precondition holds |
| `remove` | `visible` / `held_review` | → `removed`; needs a reason code from a closed list: prohibited_service, offplatform_payment, harassment, private_information, unauthorized_media, other |
| `keep` | Open reports on a `visible` target | Closes the reports with no change; same live checks as `approve` |
| `restore` | `removed` | → `visible`, only if every approval precondition holds (OD-M9-24) |

**Approval preconditions** for `approve`, `keep` and `restore` (REV1), all re-checked inside the decision transaction:
1. **Live re-screen** of the current revision with the current rules.
   - `hold_prohibited` → refused with 422 `content_prohibited`; the moderator can only `remove`.
2. **Live media check.** Every current asset passes publication eligibility for the author right now, and `media_withdrawn_at IS NULL`.
   - Otherwise 409 `media_not_authorized`; the moderator can only `remove` or leave the item held.
3. **Explicit finding.** Approving a hold or closing a report whose category is in the protected set requires the body to carry `finding: 'false_positive'` and an acknowledgement code for each rule id or report category:
   - protected rules: R-PRIVATE-*, R-HARASS, R-CONTACT-OFFPLATFORM;
   - protected report categories: `private_information`, `unauthorized_media`, `harassment`, `scam_or_off_platform_payment`.
   - Without them the answer is 400 `finding_required`.
   - A genuine violation therefore cannot be approved merely because it was a review-level hold; the moderator must affirm that it is not one, and that affirmation is recorded in `content_decisions`.
4. **For `unauthorized_media` reports**, `keep` additionally requires that every depicted-recipient asset has an active, covering authorization (it is never approvable on a moderator's opinion alone).

- Each decision stores `target_version`; a stale one gives 409.
- Every open report on the target closes with the decision, with outcome `actioned` or `no_action`.
- Media withdrawal, re-grant, author edit and republication never alter a `removed` status.

**Conflict of interest (`contentInvolved`)** — evaluated **historically**, over every record, not only the current state, as M08 `involvedIn` does. A moderator may not list, view the detail of, or decide a target when they are or ever were:
- the target's author (any revision);
- a reporter of the target (open or closed);
- for a comment: the post's author, or the parent comment's author;
- for a post: an author of any comment on it;
- for any asset that depicts a recipient in any revision of the post:
  - the recipient's self-account;
  - any account that ever held an `active` manager authorization for that recipient;
  - the self-account grantor of any authorization for that recipient;
  - the publisher of an authorization that **covers an asset in this post** (not of any unrelated authorization for the same recipient).
  - This narrowing (review M1) means a member cannot remove posts from the only moderator's queue simply by naming the moderator as the publisher of an unrelated grant.
  - Additionally, the grant API refuses a moderator-role account as a publisher, with 403 `publisher_not_eligible`, in the classroom fixture (L-M9-9).

Conflicted items are left out of the list, and refused on detail and decision with 403 `conflict_of_interest`, which is checked before 404. This mirrors M08 L-B3-1 scope; recusal and reassignment are future work. **OD-M9-25** decides whether it is enough for the classroom.

**Evidence (exact projection)**
- The current revision's body and its media, served to the moderator via `/api/media?mod=<target>` under the I-4 (c) check. Revoked identifiable media is **not** served; only its title, kind and `authorization: revoked` appear.
- For a held edit, the last revision that was `visible`.
- For a comment, the parent post's excerpt (200 characters, no media) and the parent comment's excerpt.
- Screening `rule_ids` (current and stored).
- Report categories with **counts**; never reporter identities.
- Per asset: `depicts_fictional_recipient: bool` and `authorization: active | revoked | none`, without recipient names or ids.
- The author's **role label only** (社区会员, 学生, 长者); never a name, handle or account id.
- Prior decisions: action, reason code and time, with no moderator identity.
- Excluded: messages, bookings, other posts, profile history.

**Neutral public projection**
- A post that is not readable answers 404 `post_not_found`, identical to a post id that does not exist.
- Held, removed, withdrawn and deleted posts are absent from the feed, profiles and counts.
- Comment placeholders follow §C.1 exactly.
- Only the author sees their own content's status and reason category.

**Content versus account**
- No account sanction, suspension, strike count or ban in M09.
- `account_status` is never written by M09 code (N39). Sanctions are M10 (OD-M9-26).

### C.4 Interaction rules

Columns: G = guest, M = active member, R = restricted account, A = author, Mod = moderator acting as moderator.

| Action | G | M | R (OD-M9-9) | Visibility precondition | Blocks (OD-M9-12) | Idempotency | Rate limit (illustrative, OD-M9-27) |
|---|---|---|---|---|---|---|---|
| Read feed / detail / comments | yes (`all`) | yes | yes | `visible` post | Hide content authored by an account the viewer blocked, or that blocked the viewer | — | — |
| Read member profile | yes | yes | yes | — | Mutual hide → neutral 404 `member_not_found` | — | — |
| Create post | no (401) | yes | **no** (403 `account_restricted`) | — | — | `client_id` UUIDv4, unique per author; exact replay → 200 | 3 per 10 min, 10 per hour |
| Edit post | no | A only | **no** (an edit that only removes withdrawn media is allowed, OD-M9-9) | `visible` or `held_review` | — | `expected_version` | 10 per 10 min |
| Delete post | no | A only | yes | any non-deleted | — | repeat → 200 with the same state | — |
| Comment / reply | no | yes | **no** | post `visible` | A post by a blocked or blocking author is already unreadable (404 `post_not_found`). A reply is refused with neutral 403 `interaction_not_allowed` if a block exists in either direction with the **parent-comment author** | `client_id` | 10 per min, 60 per hour |
| Delete comment | no | A only | yes | — | — | repeat → 200 | — |
| Like / unlike | no | yes | yes | post `visible` | Refused like a comment | state-setting | 30 per min |
| Follow / unfollow | no | yes (not self) | yes | — | Follow refused across a block; unfollow always allowed | state-setting | 20 per min |
| Report | no | yes | yes | target visible to the reporter | — | one open per target | 10 per hour |
| Grant authorization | no | recipient self (OPS: §D.1) | **no** | — | — | `client_id` replay; one active per pair | 10 per hour |
| Revoke authorization | no | self; a manager with a currently active authorization (OPS: §D.1) | yes | — | — | `expected_version`; repeat → 200 | — |
| Notification read | no | own only | yes | — | — | state-setting | — |
| Moderate | no | Mod with no conflict | Mod must be active (`canModerate`) | — | — | `expected_version` | — |

**Restrictions**
- Restriction is read inside each transaction.
- The protective and self-cleanup actions (delete, unlike, unfollow, revoke, report, mark-read) are always allowed.

**Block semantics (OD-M9-12, option A, approved)**
- The accepted M08 `blocks` table is **read only**. Block creation and lifting stay in M08 messaging; M09 adds no community block writes.
- Effects:
  - the blocker does not see the blocked account's posts or comments;
  - the blocked account does not see the blocker's posts or comments;
  - neither may comment, reply, like or follow across the block;
  - existing likes and follows stay stored but are not counted while blocked (OD-M9-12b);
  - lifting restores everything.
- Neutral errors (`interaction_not_allowed`, `post_not_found`) avoid naming the block.
- **Correlation and inference risk (REV1: no claim of zero added leakage).** The community **adds new block-inference channels** beyond M08. They are recorded as new limitation **L-M9-5** (Medium, OPEN, classroom-only), alongside L-M8-17, which stays OPEN and unchanged.
  1. **Guest comparison.** A blocked member can compare the guest feed (logged out, or another tab without a persona) with their own feed. A post visible to guests but missing for them reveals the block. This cannot be prevented while guests can read and blocked members are hidden.
  2. **Interaction refusal.** `interaction_not_allowed` on a reply (block with the parent-comment author) or a follow, and the 404 on a post visible to guests, distinguish "blocked" from "allowed".
  3. **Count deltas.** Like and follower counts that exclude blocked accounts (OD-M9-12b) can differ between viewers.
  4. **Reach.** M08 probing needed a message-request attempt. Community probing works against **any author with a public post**, with no request and no rate-limited request quota. It is therefore cheaper and more widely applicable.
  5. **Cross-context linkage.** Because display names and `mb-` handles are shared, a block made in messaging is observable on community surfaces, which links the two contexts.
- **Mitigations in M09:** the same neutral error for every cause; no block indicator in any projection; the same rate limits as interactions; no new identifiers; the companion alias is never linked.
- **Not mitigated:** items 1, 4 and 5. They are accepted under **OD-M9-12** with **L-M9-5 OPEN**, classroom only.
- Evidence: N67–N69 test that errors and projections are neutral. They do **not** prove the absence of inference.
- Nothing in M08 messaging policy is weakened or extended.
- **Option B:** blocks affect messaging only. Community content is not hidden; only interactions are refused. This removes channels 1 and 3, but keeps channel 2, and the blocker would still see the blocked person's posts. Not recommended for user safety.
- **Option C:** separate community blocks. Not recommended: duplicated state and a new UI.

---

## D. Permissions matrix (server-side invariants)

Every rule is enforced in the store or domain layer inside the transaction, never only in the UI.

- **I-1:** guests (no acting account) can only read `visible` posts, visible comments, profiles and media of visible posts. Every mutation answers 401 `login_required`.
- **I-2:** the actor is always `actingAccount(session)`. Request bodies never carry an actor or author id.
- **I-3:** **every authenticated M09 mutation is generation-bound.**
  - Account mutations use the imported, unchanged `liveIdentity().writeBody()`:
    - mandatory `X-Expected-Generation` and `expected_viewer`;
    - 401 when the session was replaced;
    - 409 `viewer_changed` when the account, epoch or generation changed.
  - The OPS media-authorization mutations use the operator guard in §D.1.
  - No M09 mutation is unbound.
- **I-4:** media is served only when one of these holds:
  - (a) `?post=<id>`: the asset is in the current revision of a post the viewer may read, and its authorization is live;
  - (b) `?compose=1`: the viewer is an account that is currently eligible to attach that asset;
  - (c) `?mod=<target>`: an eligible, non-conflicted moderator viewing that target's evidence, **and** the asset belongs to one of the target's revisions shown as evidence, **and** for an identifiable asset every depicted recipient's authorization for the author is active right now.
    - **No moderator bypass of revocation** (final clarification 4). Once revoked, identifiable media is not served through any route, moderation evidence included.
    - In place of the image, the evidence carries text and authorization metadata only: the asset title, its kind, `depicts_fictional_recipient: true` and `authorization: revoked`.
    - Test N111;
  - (d) the asset depicts nobody (`depicts_identifiable = 0`) and is in the catalogue.
  - Otherwise a neutral 404.

### D.1 Operator-generation guard (REV1; new file `src/server/operator-generation.ts`)

`liveIdentity()` cannot serve the OPS recipient-simulation context, because `who()` requires an acting account. A separate, narrow guard is added. `messages.ts` and M08 semantics are untouched.

**`opsWho(c)`**
1. Read `reset_epoch`.
2. Take `session` from the context, and `generation = sessions.generationToken(session)`; stamp `X-Session-Generation`.
3. Require `canOperate(session, config)`: `DEMO_MODE` on and `session.operator` true. Otherwise 403 `forbidden` (the routes are also mounted only in demo mode).
4. Require `session.actingPersonaId == null`. Otherwise 409 `context_requires_no_persona`; the client must clear the persona first.
5. Return `{epoch, generation}`.

**`opsWriteBody(c, start)`**
1. Read the body.
2. If `sessions.get(sid)` is no longer the same object → 401 (logout or replaced session).
3. Re-run `opsWho`. Return 409 `operator_context_changed` if the epoch or generation differs from `start`, if the session became a persona context, or if operator authority was lost.
4. Require a well-formed `X-Expected-Generation` equal to the current generation; otherwise 400 `generation_required` or 409 `operator_context_changed`.
5. Require the body field `expected_context: 'ops_recipient_simulation'`, so a request built for another context can never be replayed here.

**Inside the transaction**
- The recipient must exist and have **no** `self_account_id` (409 `recipient_has_account`). Accountless recipients only.
- The publisher handle must resolve to an active account.

**What invalidates a pending OPS operation**
- `/api/ops/switch` (sets a persona → generation++), clearing the persona (generation++), reset (`clearActingPersonas()` → every generation++, and epoch++), logout or a replaced session.

**Client binding**
- The OPS media panel reads `GET /api/session` through the existing `beginSync`/`applySync` path to obtain the generation.
- It sends mutations with the existing `postBound(path, body, generation)`.
- On 401, 409 `operator_context_changed` or an epoch change, it discards the result, re-syncs and shows 「操作环境已变化，请重试」.
- No change to `identity.ts`. The panel is keyed by generation like the messaging screens.
- **Contract reconciliation** (final clarification 6):
  - The panel's capture holds `{generation, context:'ops_recipient_simulation'}` and **no viewer**.
  - It never sends `expected_viewer`.
  - It accepts a response only if `context` equals `'ops_recipient_simulation'` and the capture is still current. A response carrying a `viewer` field is treated as a context mismatch and discarded.
  - Account-side screens never send `expected_context`.
  - Tests N103 (an `expected_viewer` sent to an OPS route → 400) and N104 (`expected_context` sent to an account route → 400 through the existing `onlyKeys` body validation of each M09 parser).

**Tests (N96–N104)**
- Non-operator → 403; demo mode off → 404; operator with a persona → 409; missing or malformed header → 400; stale header → 409.
- A persona switch, a reset or a logout during the body read → 409 / 401.
- A recipient with an account → 409; `expected_context` missing → 400.
- An exact replay is idempotent.
- The accepted M08 `m08-session-generation` suite passes unchanged.

### D.2 Guest versus authenticated projections (REV1)

| Aspect | Guest (no acting account) | Authenticated account |
|---|---|---|
| `viewer` | `null` | Own `mb-` handle |
| Feed filters | `all` only (`following` → 401) | `all`, `following` |
| Post fields | `PostCard` without `liked_by_me` or `own_status` | Adds `liked_by_me`, plus `own_status` and `withdrawn` on **own** posts only |
| Own non-public content | Never | Own held, removed and withdrawn posts, on `#/me/posts` and post detail |
| Block filtering | None (guests have no blocks) | Hides both block directions |
| Counts | Raw active counts | Excludes accounts blocked relative to the viewer (OD-M9-12b) |
| Profile | No `followed_by_me` | `followed_by_me`, the follow control, the DM-request entry (OD-M9-13) |
| Generation header | Stamped if a session exists; not needed | Required for every mutation |
| Caching | `no-store` (existing `/api/*` hook) | Same |

- The client never reuses a guest response after an identity change, or an authenticated response after logout. Responses are discarded by `capture`/`isCurrent`.
- **I-5:** **community, moderator and notification projections** contain no recipient id or name, manager, consent, booking, order, visit, ledger or companion-profile reference, verification status or age.
  - **Media-authorization projections** (`/media-authorizations`, OPS panel) are the only place recipients appear. Their allow-list:
    - for the recipient self or an active manager: `{id, recipient_id, recipient display name, publisher handle and display name, kinds, scope asset titles, status, granted_via, revoked_via, granted_at, revoked_at, version}`;
    - for the publisher: `{id, recipient display name, kinds, scope asset titles, status, granted_at, revoked_at, version}`, with **no** `revoked_via`, no manager identity and no grantor account.
  - Tested by N127.
- **I-6:** moderators act only through `/api/mod/community`, with role and conflict checks. Moderator status gives no extra visibility on member routes.
- **I-7:** OPS may run only the simulated grant or revoke for accountless recipients and must label it. OPS is never a moderator.
- **I-8:** notifications are written only inside the transaction of the event that causes them, and read only by their recipient with live visibility filtering (§F).

Error precedence: 401 → 400 body or generation → 409 `viewer_changed` → 403 restriction → 404 target not visible → 403 role, block or authorization → 409 version or idempotency → 422 screening → 429 rate.

---

## E. Data, migration and API

### E.1 Fixture-v9: new STRICT tables (M08 guard conventions)

Guard conventions throughout: insert guards reject unique conflicts, NULL-safe `coalesce`, update guards for state transitions only, deletion only under `RESET_LOCK_HELD`.

| Table | Key columns | Guards |
|---|---|---|
| `media_assets` | `id 'ma-'`, kind, `depicts_identifiable` 0/1. Licence, provenance, titles and bytes live in the manifest (§C.2a) | Fixture-only: no update; insert only under the reset lock or migration |
| `media_asset_subjects` | `asset_id`, `recipient_id` | Same as `media_assets` |
| `media_authorizations` | `id 'pa-'`, `recipient_id`, `publisher_account_id` (`ACCOUNT`), kinds, `media_scope`, status, `granted_via`, `grantor_account_id` (nullable; NULL for OPS), `client_id`, `revoked_via`, `revoked_by_account_id` (nullable), `granted_at`, `revoked_at`, version | Partial unique active index; update only active→revoked; `granted_via='recipient_self'` requires the recipient to have a `self_account_id`, and `ops_simulated_recipient` requires that it has none (mutually exclusive, as in M06) |
| `media_authorization_assets` | `authorization_id`, `asset_id` | Asset must depict the recipient |
| `community_posts` | `id 'po-'`, `author_account_id`, status ∈ {visible, held_review, removed, deleted}, `media_withdrawn_at`, version, `current_rev`, `client_id`, `created_at`, `published_at`, `updated_at` | `UNIQUE(author, client_id)`; a transition guard enforces the §C.1 table (for example removed → only deleted or a moderator restore) |
| `post_revisions` | `post_id`, `rev`, body, outcome ∈ {pass, hold_review}, `rule_ids`, `rules_version`, `created_at` | Append-only. Prohibited text is never stored (§C.1) |
| `post_media` | `post_id`, `rev`, `position`, `asset_id` | Insert guard: every depicted recipient has an active authorization for the author (structural second line) |
| `post_comments` | `id 'co-'`, `post_id`, `parent_id`, `author_account_id`, body, status, **version**, outcome, `rule_ids`, `client_id`, `created_at`, `updated_at` | Parent on the same post with depth 1; transition and `version` guard (§C.1) |
| `post_likes` | `post_id`, `account_id`, active, `updated_at` | `PRIMARY KEY(post_id, account_id)` |
| `member_follows` | `follower_id`, `followee_id`, active, `updated_at` | `CHECK(follower ≠ followee)` |
| `content_reports` | `id 'cr-'`, `target_post_id` / `target_comment_id` (FKs; exactly one non-NULL), `reporter_account_id`, category, status, `client_id`, `created_at`, `closed_at`, `closed_by`, outcome | One open per (reporter, target); the closer must be a moderator and not the reporter or author |
| `content_decisions` | `id 'cd-'`, `target_post_id` / `target_comment_id` (exactly one), `target_version`, `moderator_account_id`, action, `reason_code`, `finding`, `ack_codes`, `created_at` | Append-only; moderator grant required |
| `media_takedowns` | `id 'tk-'`, `authorization_id`, `post_id`, `status_at_takedown`, `created_at` | Append-only |
| `social_notifications` | `id 'sn-'`, `recipient_account_id`, kind, `actor_account_id` (NULL exactly for the actorless kinds), `post_id` / `comment_id` (nullable FKs; the per-kind shape is enforced by CHECK, §F.2), `dedup_key` UNIQUE, `created_at`, `read_at` | Only update allowed: `read_at` NULL → value. The recipient must be an account |
| `notice_reads` | `notification_id` (→ `mock_notifications`), `account_id`, `read_at` | The account must equal the notification's account; insert-once |

- **Exact count (REV1).** `FIXTURE_TABLES` has 35 entries today (`fixture.ts:60-95`; asserted at `store-v3.test.ts:31` and `store-v4.test.ts:61`).
  - M09 adds **15** tables, all reset-restored, giving **50**.
  - The 15: `media_assets`, `media_asset_subjects`, `media_authorizations`, `media_authorization_assets`, `community_posts`, `post_revisions`, `post_media`, `post_comments`, `post_likes`, `member_follows`, `content_reports`, `content_decisions`, `media_takedowns`, `social_notifications`, `notice_reads`.
  - New constants `V9_TABLES` (15) and `FIXTURE_V9_VERSION`.
  - The table-coverage test (`store.test.ts:48`) is satisfied by listing all 15 in `FIXTURE_TABLES`.
- `mock_notifications` and all M01–M08 tables are **unchanged**.

### E.2 Seeds (all fictional)

- About 8 posts:
  - 王阿姨's mahjong story (text);
  - 小陈's park-walk post with the `r-wang` illustration (authorized by `p-wang` herself);
  - 小陈's tea post with the `r-li` illustration (OPS-simulated authorization, active, for the Scene E revocation demo);
  - 小林's scenery and cooking-class posts;
  - two `held_review` posts for the moderator queue: one genuinely private (to be removed) and one benign public-venue false positive (see the W4 fixtures below);
  - one deleted post.
- About 6 comments, including one reply, one held comment and one open report on a comment.
- **Two moderation fixtures for W4** (final clarification 5):
  - a genuinely private held post (a fictional personal phone number and home address) that must be **removed**;
  - a genuinely benign held post (a public community-centre venue) that is a legitimate false-positive **approval**.
  - The approval path is never demonstrated on content that actually contains private information.
- Likes and follows.
- About 6 social notifications, some read.
- One revoked historical authorization, with its takedown and a withdrawn post, to show the state. **Seed order** (through the ordinary guards): grant → insert the post and its media → revoke (the revocation sets `media_withdrawn_at` and writes the takedown).

### E.3 Migration v8→v9, backup, rollback and reset

**`upgradeFixtureV8ToV9`** mirrors v7→v8:
1. Check `v8SchemaProblems`, take the fingerprint and run `writeVerifiedBackup` (`demo-fixture-v8-<stamp>.sqlite`).
2. `BEGIN IMMEDIATE`; re-check the version and fingerprint; abort if leftover V9 tables hold rows.
3. Snapshot the checksums of all v8 tables.
4. `applyV9Schema`; early `v8SchemaProblems` and `v9SchemaProblems`.
5. `insertFixture(v9CommunitySeeds())` through the guards.
6. Verify:
   - v8 and v9 schema; foreign keys;
   - v8 checksums unchanged;
   - seed counts;
   - M07, M08 and M09 coherence.
7. Set `fixture_version=fixture-v9`, `V9_BACKUP_META`, audit `fixture_upgrade`, COMMIT.

Any failure rolls back, and the database stays fixture-v8 ("database is unchanged (still fixture-v8)").

**Closed world**
- `v9SchemaProblems` covers M09-owned objects, views naming M09 tables, and triggers matching `V9_RELEVANT_SQL`.
- `v7SchemaProblems` and `v8SchemaProblems` must exclude M09-owned objects, as v7 excludes `M08_OWNED`. Because `notice_reads` references `mock_notifications`, its trigger must be classified as M09-owned (exact change in §I.4).

**Rollback**
- The verified backup is restored with the documented runbook procedure. The v8 code runs against it unchanged.
- `rollback-compat` test: v8 code refuses a v9 database cleanly, without modifying it.

**Reset**
- `DELETE_ORDER`, `insertFixture` and `fixtureV9()` gain the V9 tables. `dumpM09Tables` checksums are added to the `demo_reset` audit.
- Reset clears community rate counters on the epoch change, as M08 does.
- The reset strings in `i18n.ts` move from `fixture-v8` to `fixture-v9`.

### E.4 API contracts

All paths are under `/api`.

**Two mutation contracts** (final clarification 6). Every account-mutation body in the table below additionally carries `expected_viewer`, even where it is shown as `{}`:
- **Account routes:** responses carry `viewer` (the caller's `mb-` handle, or null for a guest); errors use `{error, viewer[, field][, current]}`; mutations need `X-Expected-Generation` plus body `expected_viewer`.
- **OPS routes** (`/api/ops/media-authorizations*`): there is no account viewer. Mutations need `X-Expected-Generation` plus body `expected_context: 'ops_recipient_simulation'`, and **must not** carry `expected_viewer` (400 `field` if present). Responses and errors carry `context: 'ops_recipient_simulation'` in place of `viewer`.

| Method and path | Request | Response | Main errors |
|---|---|---|---|
| GET `/community/feed?filter=all\|following&cursor=` | — | `{viewer, items:[PostCard], next_cursor}` | 400 `invalid_filter`; 401 for `following` as a guest |
| GET `/community/posts/:id` | — | `{viewer, post:PostDetail}` | 404 `post_not_found` (neutral for hidden, deleted or blocked) |
| GET `/community/posts/:id/comments?cursor=` | — | `{viewer, items:[CommentView], next_cursor}` | 404 |
| POST `/community/posts` | `{client_id, body, media:[assetId]}` | 201 / 200 replay `{viewer, post:OwnPost}` | 403 `account_restricted`, `media_not_authorized`; 422 `content_prohibited` `{rule_category}` (no row written); 409 `idempotency_key_reused` |
| POST `/community/posts/:id/edit` | `{expected_version, body, media}` | 200 `{post:OwnPost}` | 409 `version_conflict` / `invalid_transition`, 403, 422 |
| POST `/community/posts/:id/delete` | `{expected_version}` | 200 | 409 |
| POST `/community/posts/:id/like` and `/unlike` | `{}` (plus `expected_viewer`, as every account mutation) | 200 `{liked, like_count}` | 404, 403 `interaction_not_allowed` |
| POST `/community/posts/:id/comments` | `{client_id, body, parent_id?}` | 201 / 200 `{comment}` | 403, 404, 422 |
| POST `/community/comments/:id/delete` | `{expected_version}` | 200 | 404, 409 `version_conflict` |
| GET `/community/members/:handle` | — | `{viewer, member:{handle, display_name, follower_count, following_count, followed_by_me}, posts:[PostCard], next_cursor}` | 404 `member_not_found` |
| POST `/community/members/:handle/follow` and `/unfollow` | `{}` (plus `expected_viewer`) | 200 `{following}` | 400 `self_follow`, 403, 404 |
| POST `/community/reports` | `{client_id, target_kind, target_id, category}` | 201 / 200 | 400 `self_report`, 404, 409 `report_exists` |
| GET `/community/media-options` | — | `{items:[{asset_id, kind, title, authorized:true}]}` (only assets the caller may attach now) | 401 |
| GET `/media/:assetId?post=:postId` \| `?compose=1` \| `?mod=<kind>:<id>` | — | Bytes with the manifest MIME type (`image/svg+xml`, `image/jpeg` or `image/webp`); headers as in §C.2a | 404 (neutral) |
| GET `/media-authorizations` | — | Recipient self, or a manager with a **currently active** manager authorization plus `canActForRecipient` (the same check as OD-M9-19; others see nothing for that recipient): authorizations for their recipients. Publisher: grants to them, projected per the I-5 allow-list | 401 |
| POST `/media-authorizations` | `{client_id, recipient_id, publisher_handle, kinds, media_scope, asset_ids?}` (no `expected_version`: creation) | 201 / 200 replay | 403 `not_recipient_self` (a manager gets this too), 409 `authorization_exists`, `idempotency_key_reused` |
| POST `/media-authorizations/:id/revoke` | `{expected_version}` | 200 `{authorization, withdrawn_post_count}` | 403 `not_authorized_for_recipient`, 409 |
| POST `/ops/media-authorizations` and `/:id/revoke` | Same bodies plus `expected_context:'ops_recipient_simulation'`. Operator-generation guard (§D.1); accountless recipients only | 201 / 200 | 403 `forbidden`, 409 `context_requires_no_persona`, `operator_context_changed`, `recipient_has_account`; 400 `generation_required` |
| GET `/mod/community?cursor=` | — | `{items:[QueueItem]}` | 401, 403 `not_moderator` |
| GET `/mod/community/:kind/:id` | — | `{item:Evidence}` | 403 `conflict_of_interest`, 404 |
| POST `/mod/community/:kind/:id/decide` | `{expected_version, action, reason_code?, finding?, ack_codes?}` | 200 | 409 `version_conflict` / `media_not_authorized` / `invalid_transition`, 403, 400 `finding_required`, 422 `content_prohibited` |
| GET `/community/me/posts?cursor=` | — | `{viewer, items:[OwnPost]}` (own posts, all non-deleted states) | 401 |
| GET `/me/notification-center?category=social\|services&cursor=` | — | `{viewer, items:[NoticeItem], next_cursor}` | 400, 401 |
| GET `/me/notification-center/summary` | — | `{viewer, social_unread, services_unread, messaging:{unread_total, requests_incoming}, rewards_unread:0}` | 401 |
| POST `/me/notification-center/read` | `{category, ids?:[], through?:iso}` | 200 `{updated}` | 400 |

- `PostCard` = `{id, author:{handle, display_name}, excerpt, media:[{asset_id, kind, title}], like_count, comment_count, liked_by_me, published_at, edited}`.
- Route mounts in `app.ts`: `/api/community`, `/api/media`, `/api/media-authorizations`, `/api/mod/community`, `/api/me/notification-center` and the OPS sub-router — mount lines only.
- The CSP is unchanged; same-origin `img-src 'self'` already allows `/api/media`.

### E.5 Transactions and concurrency

- Every mutation runs in `store.transactionStrict` (`BEGIN IMMEDIATE`). Visibility, restriction, block, authorization and version are re-read inside the transaction.
- A notification insert shares its event's transaction.
- Race tests (worker pattern from `m08-race-worker.ts`), each with an explicit per-test budget and no change to defaults:
  - publish vs revoke;
  - edit vs moderator decision;
  - like vs delete;
  - comment vs post removal;
  - two grants.

---

## F. Notification architecture

### F.1 Categories

| Category | M09 status | Source of truth | Item content |
|---|---|---|---|
| Social | **Implemented** | New `social_notifications` | Kinds: `post_liked`, `post_commented`, `comment_replied`, `new_follower`, `post_media_withdrawn`, `content_held`, `content_removed`, `content_approved`, `content_restored` |
| Messaging | **Counts only** | Existing `GET /api/messages/summary` logic, called in process | `unread_total` and `requests_incoming`, linking to the M08 消息 conversations. No per-message items or previews (OD-M8-21) |
| Services | **Projected and read-only**, plus read state | Existing `mock_notifications` via the unchanged `listOwnNotifications` live filter (at most 100 eligible items) | Read state in `notice_reads`. No new M07 event types and no duplicate rows (OD-M9-31). Bounded semantics in §F.2a |
| Rewards | **Contract only** | None in M09 | `rewards_unread: 0`. Reserved kinds documented for a later milestone (points, level, referral, coupon, expiry) |

### F.2 Rules

- **Kind-specific identity, targets and deduplication (final clarification 2).** `dedup_key` is UNIQUE, so repeats are idempotent at the database level. A database CHECK enforces each kind's target shape.

| Kind | Recipient | Actor | Target columns | `dedup_key` | Projected only while |
|---|---|---|---|---|---|
| `post_liked` | Post author | Liker | `post_id` | `like:<post>:<actor>` (a re-like after an unlike does not notify again) | The target post is not deleted; the like is still active; the actor is visible to the recipient |
| `post_commented` | Post author | Commenter | `post_id`, `comment_id` | `comment:<co>` | The comment is readable by the recipient; the actor is visible |
| `comment_replied` | Parent-comment author (if not the post author or the actor) | Replier | `post_id`, `comment_id` | `reply:<co>` | Same as `post_commented` |
| `new_follower` | Followee | Follower | **none** (`post_id` and `comment_id` both NULL) | `follow:<follower>:<followee>` | The follow is still active; the actor is visible. Navigation goes to the follower's profile `#/member/<handle>` |
| `post_media_withdrawn` | Post author | **none** (actorless system event) | `post_id` | `withdrawn:<takedown id>` | The recipient is still the author and the target is not deleted |
| `content_held` | Author | none | `post_id` or `comment_id` | `held:<target>:<version>` | Same as above |
| `content_removed` | Author | none | `post_id` or `comment_id` | `removed:<decision id>` | Same as above |
| `content_approved` / `content_restored` | Author | none | `post_id` or `comment_id` | `<kind>:<decision id>` | Same as above, and the target is readable |

- **Actorless system events** (media withdrawal, moderation outcomes) are visible to the target's **current author** only.
  - `actor_account_id` is NULL by CHECK for these kinds.
  - The projection carries a neutral template (for example 「你的帖子因媒体授权撤回已暂停展示」), the target's own excerpt and, for removals, the reason **category**.
  - It **never** carries a moderator, grantor, revoker, depicted recipient or authorization id. Authorship is checked live.
  - The block rule does not apply to them, because there is no actor.
- **Who is notified.** Never the actor. Never a guest or an accountless recipient. Moderators receive no notice of moderation actions; authors receive neutral notices of their own content state.
- **Live visibility at read time.** An item is projected only when all of these hold:
  - the referenced post or comment is still readable by the recipient (or the item is about the recipient's own content);
  - the actor is not blocked in either direction (otherwise the item is hidden; it is never deleted);
  - the actor's display name is shown only if a profile would be shown.
- **Hidden items are left out entirely** (REV1). A hidden item is never shown in redacted form, never counted, never excerpted, never names its actor and never offers a navigation target.
  - An item is projected only if **all four** of these hold for the recipient now:
    1. the target (if the kind has one) is readable by the recipient, or is the recipient's own content;
    2. the actor (if the kind has one) is visible: not blocked in either direction, with an existing handle;
    3. the excerpt source is the recipient's own current revision;
    4. the navigation target passes the same check as (1).
  - Deleted content hides its notices. Lifting a block restores them.
  - The unread count is computed by the **same function** as the list, then counted. N85 asserts that count equals list length for every fixture persona.
- **Read and unread.** `read_at` is set once. Mark-read takes ids or `through` a timestamp, per category, and is generation-bound. Unread counts use the same live filter as the list, so a count never reveals hidden events.
- **Navigation.** Each item carries `target: {route:'post', id}`, `{route:'member', handle}` or `{route:'booking', id}` (services, existing route). The client checks the route against the router's closed list.
- **No private data.** Social items carry no body text beyond a 40-character excerpt of the viewer's *own* post. Services items keep the M07 fields `{booking_id, type, at}` only.
- **Restrictions.** A restricted account still receives and reads notices.
- **Reset.** Notices return to the fixture state. Migration seeds them.
- **Cross-tab identity.** The client uses `badgeApi`-style isolated reads with `capture`/`isCurrent`. The same viewer-match rule as D-B3-2 applies: a count is applied only for the established generation and viewer. Out-of-order answers are dropped.

### F.2a Services category within `NOTIFICATION_LIMIT` (REV1)

The services category is defined over exactly the list `S` returned by the **unchanged** `listOwnNotifications(store, actor, now)`: at most 100 eligible items, ordered `at DESC, id ASC`, after the live booking filter. `GET /api/me/notifications` and its contract are unchanged.

- **Pagination:** cursor-based, 20 items per page, over `S` in memory. The cursor is an opaque `(at, id)`; a cursor not present in `S` restarts from the top.
- **Unread total:** `|{n ∈ S : no notice_reads row for (n.id, actor)}|`. It is therefore bounded by 100 and never counts ineligible or older notices.
- **Mark read by `ids`:** only ids currently in `S` are recorded. Others are ignored silently (`updated` counts only the recorded ones), so the response never confirms the existence of an ineligible notice.
- **Mark all read** (`through` a time): records exactly the members of `S` at or before that time.
- **Beyond the 100th eligible notice:** neither listed nor counted, exactly like the accepted endpoint. This is limitation **L-M9-8**; classroom fixtures hold far fewer.
- The alternative, an additive bounded projection that re-implements the filter with SQL paging, is **not** proposed. It would duplicate accepted eligibility logic.

**Notification preferences** (mute per category or kind; quiet hours) are **downstream** (DR-M9-5). M09 has no preference state; every eligible event is listed.

### F.3 Placement

- The 消息 tab gains a segment control, 「对话 | 通知」. The 通知 screen has category chips: 社交, 服务, 消息 (counts link to conversations) and 奖励 (disabled, 「即将推出」).
- The `#/notices` M07 screen stays reachable from 我的, as accepted.
- **Tab badge:** the 消息 tab badge stays **exactly** the accepted M08 count throughout M09 (`messaging.ts` unchanged). The 通知 segment shows its own unread count, `social_unread + services_unread`.
  - The combined indicator is tracked as **DR-M9-4** for visual integration.
  - OD-M9-32 records this.
- **M09 versus later:**
  - Implemented in M09: social notices; services read state; the summary.
  - Visual integration: badge styling and grouping.
  - Rewards: the producer for the reserved category.
  - M10: sanction and appeal notices.
  - M11: rehearsal only.

---

## G. Threat model

| Threat | Mitigation | Tests |
|---|---|---|
| Guest or restricted account writes | Session-derived actor; restriction read in the transaction | N1–N3, N13–N15 |
| Unauthorized visibility of held, removed, withdrawn or deleted content via feed, detail, comments, profile, notifications or media | One shared `readablePost()` predicate used by every projection, plus a live media check | N8–N12, N48–N52, N85 |
| AT-29 leakage of order or recipient data | Allow-listed projections; a schema-level test that projections have no forbidden keys; depicted-recipient ids never leave the server | N8–N10 |
| Media revocation race | `BEGIN IMMEDIATE`, an atomic withdrawal, a live check and a database guard | N57–N59 |
| Direct media URL guessing, thumbnails or caching | Opaque ids; authorization on every request; `no-store`; no static path; a single variant (no separate thumbnail files) | N53–N55 |
| SVG script injection | The catalogue is built in, fixed and server-authored, with no user SVG. Restrictive CSP on the media response. A unit test that assets contain no `<script>`, `on*=`, `href` or external references | N54 |
| Stale identity (A→B, A→B→A, logout, reset) | Account routes: `liveIdentity`, `expected_viewer`. OPS routes: operator guard, `expected_context`, generation token. Client capture and stale discard | N61–N66, N96–N104 |
| Notification leakage across accounts or blocks | Recipient from the session; live filter; counts use the same filter | N80–N86 |
| Moderator conflict of interest or role spoofing (P-15) | Role grant plus `contentInvolved`; OPS is not a moderator; database guard on the closer | N30–N36 |
| Report abuse (P-20) | No auto-hide; one open report per reporter and target; rate limit | N37–N38 |
| Identity correlation (L-M8-17) | No new identifiers; the companion alias is never linked; neutral errors | N67–N69 |
| Spam | In-memory limits (L-M8-2 pattern) | N124 |
| Network side effects | Static scan of M09 files; no-network setup | N90–N95 |

---

## H. Bilingual functional UI (no redesign)

Uses the existing components, styles and i18n conventions, at 375 and 1280 px, in zh and en.

- **社区** (replaces the placeholder): a feed with 全部/关注 chips; post cards; a compose button (members only; guests see a sign-in hint).
- `#/post/<id>`: post detail with comments, replies, like, report, and edit or delete for the author.
- `#/compose` and `#/post/<id>/edit` (F03): text, a media picker listing only authorized assets with the label 「已获模拟授权」, and a screening result message.
- `#/member/<handle>`: profile and follow, plus **「发起私信请求」**, which opens the **unchanged** M08 request flow (OD-M9-13).
  - It only navigates to the existing request composer with the handle prefilled. Every M08 rule applies unchanged: request rules, R2-S, blocks, restriction and rate limits.
  - There is no community-side shortcut, auto-accept or bypass. Hidden for guests, for your own profile and across a block.
  - This does not contradict OD-M8-10, which forbids DM entry from **companion** profiles only.
- `#/me/posts`: your own posts with their status labels (审核中, 已移除, 媒体授权已撤回).
- `#/media-auth` (from 我的): grant and revoke for self-recipients; withdraw for managers; publishers see grants to them.
- **OPS:** a simulated-consent panel for 李奶奶, labelled 「模拟」.
- **消息 → 通知** segment, as in §F.3.
- **审核 → 社区内容审核** (`#/mod-community`), reached from 我的 like the existing moderator screens.

Every new route is added to `Route`, `SIMPLE_ROUTES`/`PARAM_ROUTES`, `TITLES`, `BACK` and `TAB_OF`.

**Client identity safeguards (REV1).** M09 extends the accepted M08 safeguards to its own screens only.
- **Which screens.** A new constant `M09_IDENTITY_ROUTES` = {community, post, compose, post-edit, member, me-posts, media-auth, ops-media, mod-community, notifications}. In `App.tsx`, the existing checks on `MESSAGING_ROUTES` become `MESSAGING_ROUTES ∪ M09_IDENTITY_ROUTES` for exactly three behaviours:
  1. route-entry session synchronization (the FIX-1 behaviour);
  2. the identity-keyed `Screen` key;
  3. the 2 s unsynced retry and the focus refresh **while such a route is open**.
- **What is not changed.**
  - `MESSAGING_ROUTES` keeps its accepted members.
  - The other accepted screens (发现, orders, bookings, visits, OPS consoles, 我的) get **no** proactive refresh, as accepted (D-B3 and the `demo.spec.ts:129` cross-tab reset behaviour).
  - `identity.ts` and `messaging.ts` are unchanged.
- **Reads.** All M09 reads use a `useMsgLive`-equivalent wrapper in `src/client/community.ts`: a sequence counter, a capture per request, discard when `!isCurrent`, and a check that the `viewer` field matches the established viewer (D-B3-2 semantics), where `viewer = null` is accepted only for guest captures.
- **Writes.** All M09 mutations go through a `mutate()` equivalent: refused locally unless `canMutate(cap)` holds and the viewer is known; sent with `postBound`; `stale` on 401 or 409 `viewer_changed`.
- **Tests.**
  - Unit: stale discard, the guest/viewer switch, out-of-order responses.
  - Playwright (cross-tab): A→B, A→B→A, logout and reset on the post, compose, notifications and media-auth screens.
  - Regression: `demo.spec.ts:129` passes unchanged.
- **Allowlist:** `App.tsx` route-set wiring only.

---

## I. Batches, file allowlists and tests

### I.1 Batches

**Batch 1 — data foundations** (effort L)
- Scope:
  - pure domain: `src/domain/community.ts` (state machine, validation, projections), `media-auth.ts`, `community-screening.ts`, `notification-center.ts`;
  - the media catalogue `src/domain/media-catalog.ts` (inline SVG strings);
  - fixture-v9 schema, seeds, migration, reset and coherence;
  - unit and migration tests.
- New files: the five domain files above; `src/store/community-schema.ts` (optional split; otherwise in `schema.ts`); `tests/unit/m09-*.test.ts`; `tests/integration/m09-migration.test.ts`, `m09-reset.test.ts`, `m09-sql-guards.test.ts`; `tests/support/m09.ts`, `m09-fixture-v8.ts`.
- Modified files:
  - `src/domain/screening.ts` (**additive `screenFreeText` export only**; `screenOrder` unchanged; equality test);
  - `src/domain/fixture.ts` (v9 constants, tables, seeds);
  - `src/store/schema.ts` (V9 schema, objects, `DELETE_ORDER`, `insertFixture`, coherence);
  - `src/store/upgrade.ts` (v8→v9 step; M09 exclusion in v7 and v8 checks);
  - `src/store/db.ts` (`VERSION_ORDER`, `assertV9Structure`, seed);
  - `src/store/reset.ts` (`dumpM09Tables`);
  - `src/client/i18n.ts` (reset strings only);
  - the accepted tests in §I.4.

**Batch 2 — server** (effort XL)
- Scope: the community store and API, the media route, media authorization (self, manager withdrawal, OPS simulation), moderation queue and decisions, the notification centre, rate limits, and integration, security and race tests.
- New files: `src/store/community.ts`, `media-auth.ts`, `notification-center.ts`; `src/server/operator-generation.ts` (§D.1); `src/server/routes/community.ts`, `media.ts`, `media-auth.ts`, `mod-community.ts`, `notification-center.ts`, `ops-media.ts`; `tests/integration/m09-*.test.ts`; `tests/support/m09-race-worker.ts`.
- `assets/media/` is **not** created in M09. It belongs to the visual-integration authorization (§C.2a).
- Modified files: `src/server/app.ts` (mount lines only); `src/server/routes/ops.ts` (sub-router mount only, if needed).
- Not modified: `routes/messages.ts` (`liveIdentity` imported), `store/messaging.ts`, `store/notifications.ts`, `store/visits.ts`.

**Batch 3 — client** (effort L)
- Scope: the bilingual UI in §H, client identity safeguards, Playwright zh/en × 375/1280, two or three `@smoke` scenarios, the owner runbook and reports.
- New files: `src/client/community.ts`, `notification-center.ts`; screens `Community.tsx`, `PostDetail.tsx`, `Compose.tsx`, `Member.tsx`, `MediaAuth.tsx`, `ModCommunity.tsx`, `NotificationCenter.tsx`, `OpsMediaAuth.tsx`; `tests/unit/m09-client.test.ts`; `tests/e2e/m09.spec.ts`, `m09-support.ts`; `docs/engineering/M09_WINDOWS_RUNBOOK.md`.
- Modified files:
  - `App.tsx` (routes, titles, back, screen switch; the placeholder is removed);
  - `router.ts`, `components/TabBar.tsx` (`TAB_OF` only);
  - `screens/Messages.tsx` (segment control only);
  - `screens/Me.tsx` (entry links only);
  - `i18n.ts` (new keys);
  - `styles.css` (scoped classes only);
  - `api.ts` (only if a new helper is unavoidable; `postBound` is reused).
- Not modified: `messaging.ts` and `identity.ts`.

**T0 per batch:** governance record, test dry run and exact accepted-test edits. **Every batch** ends with fresh AI code and security reviews, push CI, and a report.

### I.2 Automated acceptance matrix (N-ids, all additive)

- **N1–N15:** guest and member access, restrictions, the AT-08 core.
- **N16–N19:** pagination and cursor tampering.
- **N20–N29:** screening on create, edit and comment (AT-17); prohibited is reject-only; held review flow.
- **N30–N39:** moderator role, conflict of interest, decisions, versioning, neutral projection, no account writes.
- **N40–N59:** authorization grant and revoke matrix; a manager cannot grant; OPS only for accountless recipients; eligibility; multiple recipients; atomic takedown; media route; SVG safety; no implicit authorization; races (AT-19, P-14).
- **N60–N69:** blocks, the M08 regression and DM entry, identity and generation, correlation.
- **N70–N89:** notifications (dedup, live filter, counts, read state, services projection unchanged, cross-tab).
- **N90–N95:** no network; no uploads; synthetic-only assets; the `/api/me/notifications` contract unchanged.
- **N96–N104:** operator-generation guard (§D.1).
- **N115–N119:** comment versioning (§C.1).
- **N120–N123:** notification kind shapes (CHECK), actorless notices that reveal no moderator, grantor or recipient, actorless notices hidden after authorship loss or deletion, and `new_follower` with no post target.
- **N105–N114 (REV1), fixed slots:**

| ID | Test |
|---|---|
| N105 | Revocation never changes a `removed`, held or deleted status |
| N106 | Approve and restore refused on a live media failure or a prohibited re-screen |
| N107 | `finding_required` for protected rules and categories |
| N108 | Historical conflict of interest (past manager, past reporter, past commenter); covered-asset publisher only |
| N109 | `screenOrder` equality corpus |
| N110 | Manifest swap: a preserving swap keeps authorizations and posts valid; a swap violating an invariant fails the catalogue consistency test |
| N111 | No moderator bypass: revoked identifiable media gives 404 on `?mod=`; evidence shows text and metadata only |
| N112 | Comment placeholder shape identical across causes |
| N113 | Manager withdrawal and manager listing refused when not currently active |
| N114 | Report-target CHECK; services pagination, unread and mark-read stay within `S` |
| N124 | Rate limits per §C.4 (one test per limited action) |
| N125 | Re-grant behaviour (§C.1): an edit keeping a re-authorized asset is allowed by eligibility but does **not** clear the overlay; only removing every asset recorded in that post's takedowns clears it |
| N126 | `post_media` guard rejects kind or scope not covered by `media_authorization_assets` |
| N127 | I-5 allow-list on media-authorization projections |

- **E1–E14:** Playwright flows. `@smoke` tests: guest feed; member post-like-comment; revoke-takedown.

**Expected totals:** about 2196 + 230 Vitest and 376 + about 60 Playwright, all additive.

### I.3 Gates and CI

As M08 (OD-M8-29):
- push CI for each batch;
- one manual dispatch at Batch 3 (Windows smoke);
- documentation CI as evidence;
- no failure ignored, no test weakened, no timeout or SQLite change; new races carry explicit per-test budgets.

### I.4 Accepted-test modifications (inventory from the static audit; exact lines confirmed by the Batch 1 T0 dry run; NOT approved here)

**Method (REV1).**
- At T0 the fixture bump is applied on a scratch branch; the full suite is run, and **every** failing accepted assertion is listed with file:line and its category below.
- Anything outside categories (a)–(g) is reported and **not** edited.
- The inventory below is the expected set. It is not a blanket permission.

- (a) **Version strings `fixture-v8` → `fixture-v9`** in current-version assertions only:

| File | Lines |
|---|---|
| `domain.test.ts` | 30 |
| `server.test.ts` | 37 |
| `store.test.ts` | 27 |
| `store-v2.test.ts` | 30, 188 |
| `store-v3.test.ts` | 33, 185 |
| `store-v4.test.ts` | 63, 310 |
| `reset.test.ts` | 35, 41 |
| `ops.test.ts` | 70, 148 |
| `migration*.test.ts` | Current-version lines only, not historical ones |
| `rollback-compat.test.ts` | 116 |
| `m07-migration.test.ts` | 85 |
| `m08-reset.test.ts` | 45, 54 |
| `m08-migration.test.ts` | 91, 111, 123, 128, 140, 154, 169 (final-version assertions only) |
| `m04-client.test.ts` | 83–84 (reset string) |

- (b) **Upgrade-chain lists** gain a final `'fixture-v9'`: `migration-v3.test.ts:232`, `migration-v4.test.ts:307`, `migration-v5.test.ts:209`, `m08-migration.test.ts:152`.
- (c) **Table count 35 → 50:** `store-v3.test.ts:31`, `store-v4.test.ts:61`.
- (d) **Schema-mismatch regexes** `/fixture-v8 schema mismatch/`: kept where the v8 check is still the one reached; otherwise widened to v9. Decided per line at T0, in `m07-sql-guards`, `proposals-sql-guards`, `migration-v6`, `m08-sql-guards` and `m08-migration`.
- (e) **Earlier-table exclusions:** `m08-isolation.test.ts:24-26`, `m08-migration.test.ts:58-60`, `m07-migration.test.ts:54`, `migration.test.ts:43` and `migration-v4.test.ts:51` exclude `V9_TABLES` alongside `V8_TABLES`.
- (f) **Older-fixture support helpers:** `tests/support/fixture-v6.ts`, `m08-fixture-v7.ts` also strip M09 tables.
- (g) **The client-shell placeholder expectation**, if any test asserts the M09 placeholder text. Only `i18n.test.ts:61` was found, and it tests interpolation, so no edit is expected.

No other accepted test is edited. Any further need is reported, not edited.

---

## J. Owner Windows W1–W10 (`C:\gx-m09-sandbox`, port 8799)

| Check | What is verified |
|---|---|
| W1 | Upgrade from `main` `614c7d1` (fixture-v8) to the M09 tested code. A backup is created; the data is preserved. |
| W2 | Guest browses the feed and a post detail. No compose, like or comment controls work, and no order or recipient data is shown. |
| W3 | 小林 posts text and a scenery image, likes, comments and replies, follows, and uses the 关注 filter. |
| W4 | (a) The seeded **genuinely private** held post contains a fictional personal mobile number and home address (for example 「我家住幸福里 7 号楼 2 单元 301 室，电话 139…」). The moderator (赵老师) **removes** it with `private_information`; it never reaches the feed, and the author sees 已移除. (b) The seeded **benign** held post names a public venue, which trips R-PRIVATE-ADDRESS (「今天在社区活动中心 2 号楼 1 单元活动室打麻将」, a public community centre, not a home). The moderator approves it with `finding: false_positive`, and it appears in the feed. (c) An edit with a prohibited payment phrase is refused. |
| W5 | 小陈 publishes the authorized 李奶奶 illustration. 李女士 (manager) cannot grant but can withdraw. After withdrawal the post disappears from feed, profile and direct media URL, and 小陈 gets a notice. |
| W6 | OPS simulated grant for 李奶奶, re-grant, and a new post. The old withdrawn post stays withdrawn. |
| W7 | Report a comment. The moderator closes it; the reporter's view stays neutral. Conflict of interest: the moderator cannot see their own content in the queue. |
| W8 | Notifications: likes, comments, follows and the withdrawal appear under 消息 → 通知. Mark read and the counts update. Services notices (M07) list with read state. The 消息 badge is unchanged. |
| W9 | Two tabs, switching persona: no stale mutation, no cross-account notification or count. |
| W10 | Reset restores fixture-v9 and the demo clock. Loopback only; no outbound traffic observed. Previous installations are untouched. |

---

## K. Owner decision register (OD-M9)

### K.1 Owner dispositions (OD-M9-ALL, 2026-12-03, Beijing time)

OD-M9-1 to OD-M9-46 are **accepted according to the recommendations below**, with these explicit dispositions:

| ID | Disposition |
|---|---|
| OD-M9-12 | Option A and 12b accepted. **L-M9-5 stays OPEN**, temporarily accepted for the isolated classroom prototype only |
| OD-M9-13 | Community-profile entry into the unchanged M08 request flow: **included** |
| OD-M9-14 | Bookmarks and saved posts **deferred to visual integration** (DR-M9-1/2) |
| OD-M9-15–17 | Deferred, **not cancelled** (DR-M9-3; comment likes; comment editing) |
| OD-M9-37 | The exact accepted-test modifications require approval at the **Batch 1 T0** gate |
| OD-M9-38 | **12-09 is a provisional M09 acceptance target**, not a guaranteed deadline |
| OD-M9-39 | L-M9-1…9 accepted within classroom scope; **L-M9-5 stays OPEN** |
| OD-M9-40 | **Option B, recorded as CR-011.** Independent human review is optional for M09 classroom acceptance only, and mandatory before real public operation. Every automated, AI-review, adversarial, migration, regression, CI and owner-acceptance gate stays mandatory |
| OD-M9-41 | Pinned media-authorization scope approved |
| OD-M9-42 | **Unresolved.** No photographic usage rights or model consent are assumed |
| OD-M9-46 | **Open until 12-08.** No M10 or rewards requirement is cancelled |

- DR-M9-1…6 are retained.
- The six final clarifications (§O) are incorporated as planning corrections. They are not implementation authorization.

### K.2 Register

| ID | Decision | Recommendation |
|---|---|---|
| OD-M9-1 | P-19 split: the M09 projection principle now, full review privacy in M10 | Approve |
| OD-M9-2 | Interpretation of the persona-matrix row (guest no; all active accounts yes) | Approve |
| OD-M9-3 | Post states and transitions (§C.1) | Approve |
| OD-M9-4 | No uploads; built-in synthetic SVG catalogue only | Approve |
| OD-M9-5 | Video represented as a poster plus label only | Approve |
| OD-M9-6 | Limits: 1000 characters per post, 300 per comment, 4 media | Approve (illustrative) |
| OD-M9-7 | One reply level | Approve |
| OD-M9-8 | Self-like allowed | Approve (either is fine) |
| OD-M9-9 | Restricted accounts: no post, comment, edit or grant; protective actions allowed | Approve |
| OD-M9-10 | Counts only; no public follower lists | Approve |
| OD-M9-11 | Community identity = display name + `mb-` handle; the companion alias is never linked | Approve |
| OD-M9-12 | Read-only reuse of M08 blocks (option A), **with explicit acceptance of new limitation L-M9-5** (the additional community inference channels, §C.4); 12b: blocked accounts' likes are excluded from the viewer's count | Approve A, accepting L-M9-5; 12b approve |
| OD-M9-13 | DM-request entry from a community profile into the unchanged M08 flow | **Included** (supervisor direction); approve |
| OD-M9-14 | Bookmarks and saved posts: deferred as tracked requirements DR-M9-1/2, not cancelled | Approve the deferral and choose a target milestone |
| OD-M9-15 | Nearby feed: deferred as tracked requirement DR-M9-3 (after a location-privacy design), not cancelled | Approve the deferral |
| OD-M9-16 | Comment likes | Defer |
| OD-M9-17 | Comment editing | Defer (delete only) |
| OD-M9-18 | Grantors: recipient self; OPS simulation for accountless recipients; the manager cannot grant | Approve |
| OD-M9-19 | The manager may withdraw, only while holding a **currently active** manager authorization; withdrawal never grants authority | Approve |
| OD-M9-20 | Revocation sets the withdrawal overlay atomically and **never changes the moderation status**; a re-grant does not restore anything | Approve |
| OD-M9-21 | No expiry in M09; O-09 stays open | Approve |
| OD-M9-22 | Community screening rules (§C.3), with mentions reviewed and prohibited items refused (422, no row) | Approve |
| OD-M9-23 | Report categories (M08 set + 2) | Approve |
| OD-M9-24 | Moderator `restore` action, under the approval preconditions (live re-screen, live media, explicit finding) | Approve |
| OD-M9-25 | Historical conflict-of-interest scope (§C.3) is sufficient for the classroom | Approve (classroom) |
| OD-M9-26 | No account sanctions in M09 (M10) | Approve |
| OD-M9-27 | Illustrative in-memory rate limits | Approve |
| OD-M9-28 | Seeds as in §E.2 | Approve |
| OD-M9-29 | Fixture-v9 tables and migration (§E.1, §E.3) | Approve |
| OD-M9-30 | Notifications: four categories; M09 = social implemented, services read state, messaging counts, rewards contract only | Approve |
| OD-M9-31 | M07 notices: no new types or rows; read state in a side table | Approve |
| OD-M9-32 | The 消息 tab badge is unchanged in M09; the combined indicator is tracked as DR-M9-4 for visual integration | Approve (supervisor direction) |
| OD-M9-33 | Notifications live in 消息 → 通知; `#/notices` kept | Approve |
| OD-M9-34 | API contracts (§E.4) | Approve |
| OD-M9-35 | Every authenticated M09 mutation is generation-bound: account routes via the imported, unchanged `liveIdentity`; OPS media routes via the new operator-generation guard (§D.1). M01–M08 routes are unchanged | Approve |
| OD-M9-36 | Three batches with the file allowlists in §I.1 | Approve |
| OD-M9-37 | Accepted-test edit categories (a)–(g), with exact lines approved at T0 | Approve at T0 |
| OD-M9-38 | Schedule target (§L) | 12-09 provisional (§K.1) |
| OD-M9-39 | New limitations L-M9-1…9 | Accepted (§K.1); L-M9-5 OPEN |
| OD-M9-40 | **Independent human review policy for M09:** **A** mandatory targeted human review (media authorization, takedown, notifications) before final ACC-M09; **B** a new CR-011 making it optional for the M09 classroom prototype only, with all other gates mandatory and mandatory before real launch; **C** mandatory before ACC-M09-B2 only. CR-010 does not apply. **Owner selected B = CR-011 (§K.1).** | B (CR-011) |
| OD-M9-41 | Media scope is pinned to the asset ids at grant time; new asset-bank items need a new grant | Approve |
| OD-M9-42 | Confirm that the approved photographic asset bank's rights cover depicting **fictional care recipients**. Until confirmed, photographs are bound only to non-identifiable contexts | Owner confirmation |
| OD-M9-43 | `screening.ts` additive export (`screenFreeText`) with the `screenOrder` equality proof | Approve |
| OD-M9-44 | Approval preconditions and `finding_required` for protected categories (§C.3) | Approve |
| OD-M9-45 | Services notifications bounded by `NOTIFICATION_LIMIT` (§F.2a) and limitation L-M9-8 | Approve |
| OD-M9-46 | Post-M09 sequencing and the M10 scope decision (§L) | Owner decision by 12-08 |

No permanent product requirement is removed by any recommendation. The deferred items stay open in the roadmap.

---

## L. Schedule and feasibility (Beijing time; REV1, realistic critical path)

**Constraints**
- The presentation is on 12-17.
- The weekly Claude usage allowance is about 65% consumed and resets on **12-08**. The remaining ~35% must cover M09 Batches 1 and 2 at minimum.
- Every gate stays mandatory: per-batch AUTH and ACC, CI, reviews, migration and owner W1–W10.

**Token-economy rules for execution**
- One focused review pass per batch (code and security combined into one agent), not separate fan-outs.
- Reports are concise and reference the plan instead of restating it.
- No full-repository re-audits.
- Run the full Vitest suite once per batch locally. Run Playwright fully only in Batch 3; Batches 1 and 2 rely on CI for Playwright regression.

| Date | Activity | Budget |
|---|---|---|
| 12-03 | This plan (REV1) | pre-reset |
| 12-04 | Final plan approval; OD-M9 decisions; AUTH-M09-PLAN-DOC and ACC; AUTH-M09-B1; Batch 1 T0 dry run and implementation | pre-reset |
| 12-05 | Batch 1 CI; ACC-M09-B1; AUTH-M09-B2; Batch 2 | pre-reset |
| 12-06 | Batch 2 completion and CI; ACC-M09-B2 | pre-reset (highest risk of exhaustion) |
| 12-07 | AUTH-M09-B3; Batch 3 begins (if budget remains); visual-integration planning (separately authorized) | pre-reset / at risk |
| 12-08 | Allowance resets. Batch 3 completion; CI and dispatch; ACC-M09-B3 | post-reset |
| 12-09 | Owner W1–W10; final ACC-M09; merge authorization | post-reset |
| 12-09→12 | Visual integration: 青助助 design, photographic asset bank (§C.2a), combined indicator (DR-M9-4) | post-reset |
| 12-10→13 | M10: minimum slice per OD-M9-46, in parallel with visual integration only where the file sets are disjoint | post-reset |
| 12-13→14 | Rewards: only if separately authorized and time remains (OD-M9-46) | post-reset |
| 12-14→15 | M11 integrated readiness: full regression, projector check (M01 AC8), reset rehearsal, fallback artifacts | post-reset |
| 12-15 | Freeze | — |
| 12-16 | Classroom rehearsal; buffer | — |
| 12-17 | Presentation | — |

**Feasibility**
- **M09 completion by 12-07 is not realistic** under the usage constraint. The realistic engineering completion is **12-08**, with final ACC-M09 on **12-09**.
- Batches 1 and 2 by 12-06 are feasible if decisions arrive on 12-04.
- After 12-09 there are about five working days for visual integration, M10, rewards and M11. That is **not enough for all four at full scope**.

**Recommendation (OD-M9-46, owner decision by 12-08; nothing is silently deferred)**
1. **Fixed priority:** M09 → visual integration → M11 readiness and rehearsal. These are the presentation-critical items.
2. **M10:** the owner chooses one of these.
   - **(a)** A minimum M10 slice, chosen from the approved requirements: temporary restriction plus human decision plus appeal (PR-035); one review with selective visibility (P-19); favorite and rebook. Planned on 12-09, built 12-10→13.
   - **(b)** M10 recorded as **not delivered by 12-17**. The presentation states it as planned work.
   - Either way, every M10 requirement stays in the roadmap.
3. **Rewards:** not part of the approved PR baseline. Build only under a separate authorization after the higher priorities; otherwise present them as designed, not built.
4. **If M09 slips beyond 12-09:** shorten visual integration scope, never M09 safety gates.

**Critical path:** OD decisions (12-04) → B1 schema and migration → B2 authorization, media route and operator guard → B3 UI and identity safeguards → owner W1–W10 → visual integration → M11 rehearsal.

**Safe parallel work** (no shared files):
- the SVG catalogue and domain tests within B1;
- the M09 runbook draft during B2;
- visual-integration planning, which is documentation only, after AUTH;
- M10 planning, documentation only, after AUTH.

**Minimum complete classroom scope:** everything in §C–§H, **including OD-M9-13**. **Tracked deferred requirements:** DR-M9-1…6. **Optional M09 extras:** OD-M9-16 and OD-M9-17 only.

**Downstream impact**
- **M10:** sanctions consume `content_decisions` and reports; P-19 reviews.
- **Visual integration:** restyles F01, F03 and notifications (Xiaohongshu-inspired cards); swaps in asset-bank bytes (§C.2a); combined indicator. No API or authorization change.
- **Rewards:** producer for the reserved notification category.
- **M11:** rehearsal and full regression.

---

## M. Risks and limitations

| Risk | Severity | Mitigation |
|---|---|---|
| Schedule | High | Decisions on 12-04; three batches; contingency days |
| Closed-world and fixture bump regressions | Medium | §I.4 dry run at T0 |
| Windows timing (L-B2-2, L-M8-16) | Medium | Explicit per-test budgets; report every recurrence |
| Media leakage through caching | Medium | `no-store`, live check, L-M9-3 |
| Notification leakage | Medium | Shared live filter; count = list |

**New limitations (classroom only; accepted under OD-M9-39, L-M9-5 OPEN):**
- **L-M9-1:** the mock authorization is not a legally valid consent protocol (O-09).
- **L-M9-2:** synthetic illustrations only; "identifiable" is simulated through metadata.
- **L-M9-3:** revocation cannot recall copies already rendered or screenshotted.
- **L-M9-4:** deterministic keyword screening is easily evaded and not production moderation.
- **L-M9-5 (Medium, OPEN):** additional community block-inference channels: guest-feed comparison, interaction refusal, count deltas, wider reach, cross-context linkage (§C.4). L-M8-17 stays OPEN.
- **L-M9-6:** rate limits are in memory.
- **L-M9-7:** notifications are polled, with no push; operators can read any account's notices by switching persona.
- **L-M9-8:** the services category covers at most the 100 newest eligible M07 notices (the accepted `NOTIFICATION_LIMIT`).
- **L-M9-9:** the conflict of interest is historical but has no recusal or reassignment. With a single fixture moderator, conflicted items are undecidable in the demo.

---

## Appendix: REV1 change log (AUTH-M09-PLAN-REV1)

| # | Supervisor point | Resolution |
|---|---|---|
| 1 | Asset-bank compatibility; deferred items; OD-M9-13 | §C.2a (manifest/identity split, pinned scope, OD-M9-41/42); DR-M9-1…6; OD-M9-13 included |
| 2 | OPS context incompatible with `liveIdentity` | §D.1 operator-generation guard; N96–N104 |
| 3 | Withdrawal versus moderation | §C.1 `status` plus `media_withdrawn_at` overlay; §C.3 approval preconditions, `finding_required`, historical conflict of interest, exact evidence and placeholders; manager withdrawal needs a currently active authorization |
| 4 | Implementation assumptions | `screenFreeText` additive export; prohibited content is refused with no row; grant uses `client_id`, not a version; two-FK report targets; exact counts 35 → 50 (+15); the T0 inventory method |
| 5 | Notifications | Badge unchanged plus DR-M9-4; §F.2a bounded services semantics; preferences DR-M9-5; hidden items excluded entirely |
| 6 | Identity and privacy | §D.2 guest versus authenticated projections; I-3 covers every mutation; §H client safeguards limited to M09 routes; L-M9-5 documents the added inference |
| 7 | Schedule | §L realistic plan: M09 final ACC 12-09; OD-M9-46 for M10 and rewards; token-economy rules |

## O. Final bounded clarifications (OD-M9-ALL)

| # | Clarification | Where |
|---|---|---|
| 1 | Comment versioning; `expected_version` on comment delete and on every moderator decision on a comment; transition and version guard; N115–N119 | §C.1 Comment, §E.1, §E.4 |
| 2 | Kind-specific notification targets and dedup; actorless system events reach the current author only, without a moderator, grantor or depicted recipient; `new_follower` has no post target | §F.2, §E.1 |
| 3 | Replacement under an existing asset id only if kind, identifiability, the depicted-recipient set and the depiction are preserved; otherwise a new id plus a fresh authorization. Licence and provenance moved from the immutable table to the manifest variant | §C.2a, §E.1 |
| 4 | No moderator bypass of revocation: revoked identifiable media is not served through evidence routes; text and authorization metadata only; N111 | §D I-4 (c), §C.3 Evidence |
| 5 | W4 removes genuinely private information; the false-positive approval uses a genuinely benign public-venue fixture | §J W4, §E.2 |
| 6 | The OPS mutation contract uses `expected_context` and the generation token, with no account viewer; reconciled in the API, client and threat model; N103–N104 | §E.4, §D.1, §G |

**Checkpoint review (AUTH-M09-PLAN-DOC).** One focused, independent AI review covered design quality and adversarial security in a single pass.
- Result: no Critical or High findings.
- Four Medium findings were fixed in this document:
  - the conflict-of-interest rule could be used to clear the only moderator's queue → narrowed to covered-asset publishers, plus a moderator-as-publisher refusal;
  - test-number slots conflicted → fixed table N105–N127;
  - the manager listing check was missing → now requires a currently active authorization;
  - the I-5 scope contradicted the media-authorization API → explicit allow-list.
- Twelve Low findings (status codes, notification kinds, stale wording, `post_media` guard coverage, seed order, re-grant edits, `rules_version`) were fixed.
- No independent human review was performed (CR-011).

## P. Batch 1 T0 procedure (to run only after AUTH-M09-B1)

1. **Preflight.**
   - Confirm `main` = `614c7d1`, the branch head equals the accepted ACC-M09-PLAN-DOC checkpoint, and the working tree is clean.
   - Run `npm ci` (no lockfile change), then typecheck, the full Vitest suite (2196 expected) and the build, and record the results.
2. **Governance record.** Record AUTH-M09-B1 in the decision log, `CLAUDE.md` and the roadmap: the Batch 1 allowlist from §I.1 and the rollback point (the T0 commit).
3. **Fixture-bump dry run** (local only, never committed).
   - Apply the minimal v9 skeleton: constants, the 15 table definitions, `VERSION_ORDER`, the upgrade step stub, the reset additions.
   - Run the **full** Vitest suite.
   - Capture **every** failing accepted assertion with file:line, the exact proposed diff and its category (§I.4 a–g).
4. **Classify.** Anything outside categories (a)–(g), or any failure not explained by the version bump, is reported as a finding, not edited.
5. **Screening proof setup.** Extract the accepted order-screening corpus for the `screenOrder` equality test (N109). No behaviour change.
6. **T0 report and stop gate.**
   - Write a concise report section in `docs/engineering/M09_BATCH1_REPORT.md` (§0): preflight evidence, the exact accepted-test adaptation list, open questions.
   - Make one documentation-only T0 commit and push, and verify push CI.
   - **STOP** for the owner's approval of the exact accepted-test modifications (OD-M9-37) before T1.
7. **After approval:** T1 domain, then T2 schema, migration, reset and seeds, then T3 tests, reviews, CI and the Batch 1 report. Then ACC-M09-B1.

## N. Stop gate

This is a documentation checkpoint (AUTH-M09-PLAN-DOC) only.
- **No** application, test, schema, fixture, dependency, workflow, timeout or SQLite change.
- **No** M09 or M10 implementation, PR, merge, `main` change, redesign, rewards, deployment, real data, external integration or access to the owner's Windows installations, databases or backups.
- **Next gates:** ACC-M09-PLAN-DOC, then AUTH-M09-B1 (T0 procedure in §P).
