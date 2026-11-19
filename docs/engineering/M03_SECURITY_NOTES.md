# M03 security notes (2026-11-19)

These notes describe M03's security model, review results and known limits. The M01 and M02 notes still apply: `M01_SECURITY_NOTES.md` (Host allowlist, dev-only `picomatch` advisory) and `M02_SECURITY_NOTES.md` (recipient access, manager authorization, backups).

**Status:**
- Batch 1 and Batch 2 FORMALLY ACCEPTED.
- Batch 3 (T6–T8) FORMALLY ACCEPTED by the owner on 2026-11-19 (checkpoint `519886f`, tested code `4b0142d`), with the residual limits below accepted as documented (not resolved).
- M03 as a whole FORMALLY ACCEPTED by the project owner on 2026-11-19 (Beijing time) (ACC-M03; documentation checkpoint `98c370a`, tested code `4b0142d`). Merged into `main` via PR #6 (`0de9318`, MERGE-M03). This is **not** a security certification: the review limits and residual risks below still apply.

The reviews below were **AI-assisted** (Claude Code). **No independent human review has been performed**; CR-004 makes it optional for M03.

## 1. What M03 protects, and how

| Asset | Control | Tests |
|---|---|---|
| Orders: read | • `canReadOrder` runs on every request, from the database: the requester is the acting account **and** can still read the recipient (`canReadRecipient`, M02).<br>• Unrelated and nonexistent orders get byte-identical 404s. | `orders-api.test.ts`, `order-rules.test.ts`, `m03.spec.ts` (小林/小陈, malformed ids, revocation) |
| Orders: write | • `canModifyOrder` plus the revision check plus the transition table are re-checked inside the store transaction.<br>• The body is restricted to an allowlist of editable fields (`parseOrderPatch`). Status, requester, recipient, revision and city cannot be set from the request.<br>• Every edit of a submitted order is rescreened. | `orders-api.test.ts`, `store-v3.test.ts`, `orders.test.ts` |
| Who the actor is | • The actor comes only from the server session (`actingAccount`).<br>• Client-sent requester ids, roles, outcomes or statuses are ignored. | `orders-api.test.ts`, `mod-api.test.ts` (forged fields) |
| Moderator authority | • `canModerate`: a stored role grant plus an active, verified account.<br>• It is checked before any case lookup and again in the transaction.<br>• The operator flag never grants it.<br>• A moderator cannot decide an order they wrote (`conflict_of_interest`; see §3 R1). | `mod-api.test.ts`, `order-rules.test.ts` |
| Prohibited cases (OD-1–OD-3) | Approval is impossible at four layers:<br>• **domain:** `decideCase` reads severity only from the stored case.<br>• **API:** 409 `prohibited_not_approvable`, even with forged severity, force or override fields.<br>• **database:** table CHECK `NOT (severity='prohibited' AND decision='approve')`; a trigger makes severity match its screening and another makes it immutable.<br>• **UI:** `canShowApprove` requires `severity === 'review'`, independently of `allowed_decisions`. | `order-rules.test.ts`, `mod-api.test.ts`, `store-v3.test.ts`, `m03-client.test.ts`, `m03.spec.ts` (mutation-checked, §5 of the report) |
| Moderator data exposure | • `moderatorProjection` is an explicit field list.<br>• It contains no order, requester or recipient id or name, no `decided_by`, no screening id, no verification evidence, and the area only at district level.<br>• Order content is shown only for open cases.<br>• Recent decisions are filtered to the acting moderator. | `mod-api.test.ts` |
| Contact and private data (OD-5) | Phone numbers, WeChat ids, e-mail addresses and context-bound addresses are refused **before any write** (nothing is saved). | `screening.test.ts`, `orders-api.test.ts`, `m03.spec.ts` |
| Stale screens (T6) | • E01, order detail, **the E02 create/edit form** (owner review correction `cc5d808`), the MOD desk and case screens re-check every ~3 s and when the tab becomes visible (`useLive`).<br>• **401, 403 and 404 are final:** the data is dropped and polling stops. 403 was added by the `/code-review` fix `0a06629`.<br>• `liveGate` (`cc5d808`): an older answer never replaces a newer one, and nothing is applied after a final denial, so a late 200 cannot restore refused data.<br>• E02: `can_modify: false` → read-only; a no-longer-eligible recipient leaves the picker; the working draft is never overwritten by a refresh.<br>• The reset epoch clears stale state after an operator reset.<br>• The server refuses at once regardless. | `m03.spec.ts` (revoked manager on detail, edit form and new form; restricted requester on edit form; moderator restricted while a case is open; refresh and offline keep the draft); `m03-client.test.ts` (`liveGate`) |
| Client rendering | • No `dangerouslySetInnerHTML`, `innerHTML` or `eval`. User-entered descriptions are Preact text nodes; `<script>` stays inert.<br>• Links are built only from ids matching `/^[a-z0-9-]{1,64}$/i` (`hrefFor`); a malformed id shows the generic denied state.<br>• No localStorage or sessionStorage for sensitive data. All requests are same-origin. | `m03-client.test.ts`, `m03.spec.ts`, `repo-hygiene`/`no-network` |
| Test-only clock (T7) | • `startServer(config, store, deps)` accepts an optional `now` used only by the throwaway e2e server (`tests/e2e/server.ts`, starting 2026-12-01T10:00:00+08:00).<br>• The real entry point never passes it and uses the real Asia/Shanghai date. | `tests/e2e/server.ts`, `server.test.ts` |
| Network and dependencies | • No new dependencies and no new outbound code.<br>• The new routes inherit the Host allowlist, same-origin JSON, the 16 KB body limit (413 `payload_too_large`) and `no-store`. | `error-handling.test.ts`, `no-network` |

## 2. Review results (AI-assisted)

### `/code-review`
- Claude Code `code-review` skill, high effort, run in the session.
- **Scope:** Batch 3 diff `b5dc670..cc782e6` (T6 and T7).
- **Findings:**
  1. **Important, FIXED in `0a06629`.** `useLive` treated 403 as transient. A moderator who was restricted or unverified while a case was open kept seeing the cached case content. 403 is now final. A regression browser test was added; it failed before the fix and passes after.
  2. **Nit, FIXED in `0a06629`.** The order-detail error was shown twice while the close dialog was open.
  3. **Nit, NOT FIXED.** After a 409 `stale_revision`, the form/detail keeps its old revision. See §3 R2.
  4. **Nit, NOT FIXED.** Non-numeric budget input is reported as "missing" rather than "invalid". See §3 R3.

### Owner review (Batch 3), after the AI reviews
- **Finding:** E02 (`OrderForm.tsx`) loaded the order or the eligible recipients only once on mount. A revoked manager or ineligible requester could keep a visible edit form, with the order content, or a recipient picker indefinitely. The server already refused every write.
- **Severity:** privacy issue, required to be corrected before acceptance.
- **Outcome: CORRECTED** (fix `cc5d808`, tests `4b0142d`). See `M03_IMPLEMENTATION_REPORT.md` §4.1.
- **Why the AI reviews missed it:** `/code-review` checked the detail and moderator screens' refresh but not E02's one-time load. `/security-review` excludes issues where only the client is stale and the server enforces.

### `/security-review`
- Claude Code `security-review` skill, carried out by one read-only general-purpose subagent.
- **Scope:** `git diff origin/main...HEAD -- src` (all of M03).
- **Result:** **no findings at confidence ≥ 8.**
- **Candidates examined and ruled out:** SQL parameterization; the order field allowlist; order IDOR; creating an order for another manager's recipient; moderator authority; the prohibited-approval layers; both response projections; middleware inheritance; error sanitization; id randomness; XSS sinks; upgrade/reset paths taking no HTTP input.
- **Limit of this result:** a confidence ≥ 8 threshold filters out lower-confidence candidates by design. The review covered only the listed areas. It is **not a guarantee** that no lower-confidence or unexamined risks exist.

## 3. Residual limits (for this local classroom demo)

| # | Limit | Status / why |
|---|---|---|
| R1 | **Conflict of interest is author-only.** `conflict_of_interest` blocks a moderator only from deciding orders they wrote themselves (`order.requester_account_id === actor.id`). A moderator who is *also* an authorized manager of the same recipient could still decide **another** manager's order for that recipient. | **Identified policy limitation, not changed in T8.** The approved M03 rule is author-only. It does not arise in the seeded fixture-v3 data, where 赵老师 manages no recipient. It **can** arise if operator tooling (受助老人确认（模拟）) makes a moderator the manager of a recipient whose orders were written by someone else, such as the recipient's own account or a former manager. Broader recipient-relationship conflicts need a **separate owner policy decision** if the authorization model is expanded. |
| R2 | After a 409 `stale_revision`, the open form/detail keeps its stale revision. Every retry fails with the same message until the user reloads or navigates. | **Unresolved** (review nit 3). No data is lost or overwritten; the message says the request changed elsewhere and to refresh. Not fixed, because an automatic re-read could silently replace a user's unsaved edits with another tab's version. |
| R3 | A non-numeric budget (e.g. `abc`) is sent as −1 fen and reported as "please fill in". | **Unresolved** (review nit 4). Cosmetic: the server still refuses it and nothing is saved. |
| R4 | Screening and the contact guard are deterministic keyword/pattern heuristics. | Accepted in Batch 1. Not production-grade; false negatives and false positives are possible. |
| R5 | An open screen, now including E02, may show already-received data for up to ~3 s after access is lost. | The server refuses immediately (same as M02 R1). |
| R7 | E02 new-request form after a draft was already created: after revocation the screen keeps only the user's own typed fields (the recipient name is hidden) until the next write, which is refused (404 → denied state). | No server-provided protected data is shown, and nothing can be saved. Report L10. |
| R6 | M02 R2–R6 still apply (NTFS hard links, in-memory sessions, unaudited persona switches, dev-only advisory). | Unchanged. `npm audit --omit=dev`: 0 vulnerabilities. |

The owner's review found an issue both AI reviews missed (above). This is a reminder that these AI reviews are not exhaustive.

This is a demo-level review. It does not claim that the app is secure, compliant or production-ready.
