# VI-2E report — Personal dashboard (我的) and secondary screens

Status: **implemented and verified locally under AUTH-VI-2E (2026-12-08, Beijing time). Committed locally, not pushed. Presented for ACC-VI-2E; not accepted.**

- **Baseline:**
  - remote checkpoint `c0bf0b3`;
  - local T0 commit `6946613`;
  - hosted CI `48143446158` accepted as recorded (Linux Vitest 2642/2642 and Playwright 790/790; Windows Vitest 2642/2642; audit 0; smoke skipped).
- **Implementation commit:** `41cbe5b`.
- **Documentation commit:** the one that adds this report.

## 1. Comparison with the historical reference (D-VI-2E-8)

The supplied `Design_Reference_v0.7.html` was read in place, outside the repository; nothing from it is committed. Its DESIGN-007F renderer (`me`) has:
- a student/customer view switch;
- a personal hero: a large avatar, the name, a "real-name and student verified" chip, the university or district, follower, fan and like counts, and "view my homepage";
- a 我的预约 card with four status tiles (to confirm, to serve, in progress, to complete);
- a student income card (¥680.00) or a family menu (我的家人 · 已授权管理, 我的需求);
- a 福利中心 card marked as a future feature (coupons, invite, growth rewards) with a rewards-demo link;
- a menu: favourites, follows, 认证中心, 长辈模式, help and support, settings and privacy.

**No material conflict with the approved T0**, so implementation went ahead (§B).

**Adopted direction:**
- a prominent profile header;
- capability-adaptive content;
- grouped booking and companionship shortcuts;
- a separate family area;
- a prominent, warm rewards card;
- an organized account and safety list.

**Not adopted, as instructed:**
- the sample statistics, the income figure, the verification chip, the university;
- the view switch (role switching);
- the four booking status tiles (no per-status counts or filters exist, so they would imply data the app does not have);
- coupons, invites and growth tiles; follows; 长辈模式; help and support; settings and privacy;
- the "view my homepage" button, and obsolete branding.

## 2. What changed

Client only, within the approved allowlist (`VI_2E_T0.md` §7).

| File | Change |
|---|---|
| `screens/Me.tsx` | Regrouped presentation; the same data reads (`/api/me`, `/api/me/recipients` twice as before, `/api/me/enforcement`). The bio flow is unchanged except for a spinner and `aria-busy` on the real pending save. |
| `screens/meViews.tsx` (new) | `ProfileHeader`, `Section`, `ShortcutTile`, `MenuRow`, `RewardsCard`: presentation only, reusable for VI-4R |
| `screens/Family.tsx` | A header with the recipient's first-character avatar; the same three served fields as facts (`Fact` from VI-2D); an icon on the authorization card. Same states, same texts, no buttons. |
| `screens/Policy.tsx` | A decorative line icon before each section title |
| `screens/Enforcement.tsx` | A static shield icon in the restriction banner and on the status card; text, link and behaviour unchanged |
| `components/Icon.tsx` | Four line icons: `gift`, `shield`, `image`, `repeat` |
| `i18n.ts` | New `vi2e.*` keys only (group titles, 我的陪伴主页 and its hint, the family facts label) |
| `styles.css` | A scoped VI-2E block: approved tokens only, 18 px primary text, 48 px or larger targets, reduced motion |
| `tests/e2e/vi2e-me.spec.ts` (new) | 9 tests × zh/en × mobile/desktop = 36 |

`Notices.tsx` is unchanged. It was already restyled in VI-2C and is consistent with this batch.

### 2.1 Dashboard order (D-VI-2E-5)

1. **Identity header:**
   - a first-character avatar of `display_name` (D-VI-2E-1);
   - the name (the page's only name heading), `role_label`, then age and area;
   - the served account status badge (D-VI-2E-2; no verification mark);
   - the fictional-person note.
2. **Restriction banner** (restricted accounts only), directly below the header.
3. **Rewards card** (D-VI-2E-4, option A): title and the existing hint, no figures, no rewards request, and an empty decorative slot (`vi2e-mascot-slot`) for the VI-3 mascot.
4. **陪伴与预约** (tiles, `m05-entries`):
   - 我的陪伴需求, only when a served recipient has `can_act`;
   - 我的协商, 我的预约, 我的收藏, 定期陪伴;
   - **我的陪伴主页** (D-VI-2E-3), only when `discovery.orders` is true. This is the same server flag under which 发现 already shows its own-profile link, and it leads to the existing read-only `#/companion-profile`.
5. **消息与社区** (`vi2e-social`): messages and the block list, simulated notices, my posts, media authorization.
6. **服务对象** (`recipients`): always shown, with its accepted empty state; the rows link to `#/family/<id>`.
7. **个人简介.**
8. **账号与安全** (`m10-entries`): account status, my appeals, platform rules.
9. **认证状态（模拟）** (`verification`): unchanged content.
10. **审核工作** (`m03-entries`): moderators only.

- Every entry keeps its accepted condition, `href`, `data-testid` and visible title.
- Guests and operators without a persona keep their accepted cards.

## 3. Verification (local, final code `41cbe5b`)

| Check | Result |
|---|---|
| Typecheck | Pass |
| Production build | Pass |
| `npm audit` | 0 vulnerabilities |
| Vitest | **2642/2642** (148 files, 115.26 s) |
| New spec, final run | 36/36 |
| Focused Playwright (the new spec plus `m02`, `m03`, `m05`, `m06`, `m08`, `m09`, `m10`, `rw`, `demo`, `vi1-foundation`, `vi2a-community`) | **538/538** (14.5 min) |
| Full Playwright | **826/826** (790 accepted + 36 new; 19.5 min), one run |
| Accepted tests | Unchanged: no file under `tests/` was modified; one file was added |

- The screenshot servers (port 8824) were stopped during every regression run.
- **Mutation checks** (temporary, reverted; logs in the scratchpad), run together:
  - the 订单 entry rendered without its `can_act` condition;
  - the restriction banner moved below the rewards card.
  - Result: **8 of 8** targeted tests failed (the shortcut test and the restricted test, zh/en × mobile/desktop). With the code restored, all pass.

### 3.1 Failed run, preserved

- **First run of the new spec: 34 passed, 2 failed.** The failures were `bio save` [en], mobile and desktop.
- Cause: a test-design error, not an application fault. `getByText('Saved')` is a case-insensitive substring match, and it also matched the English favourites hint "Companions you saved", which is visible on the dashboard. The Chinese runs passed.
- Correction: that locator uses `{ exact: true }` (two lines). There was no application change.
- Second run: 36/36.

### 3.2 What the new spec checks

- **Guest and operator without a persona:** the accepted cards only; no header, entries or rewards card.
- **Each persona** (王阿姨, 李女士, 小陈, 小周, 小林, 赵老师):
  - the rendered entries equal the set computed from that persona's own `/api/me` and `/api/me/recipients`;
  - each `href` is the accepted route;
  - no other dashboard link leaves the authorized set;
  - no horizontal overflow;
  - the fixture facts are stated explicitly.
- **Restricted (小周, through the OPS account-status route):**
  - the header shows the served restricted status;
  - the banner is the header's next sibling and links to `#/enforcement`;
  - an active account shows no banner.
- **我的陪伴主页:**
  - opens the existing own profile, with its read-only notice;
  - no input and no write request;
  - not offered to 小林.
- **Family:**
  - 李女士's row opens the detail, with the served authorization label and the 家属授权 ≠ 来访同意 note, and no buttons;
  - 王阿姨 has no row for 李奶奶 and is refused the detail.
- **Identity change** (王阿姨 → 赵老师 in the same browser): only the new name and avatar, and the new persona's entry set.
- **Rewards:**
  - no request to `/api/rewards/*` during at least one poll cycle;
  - no digit in the card;
  - the slot is decorative.
- **Keyboard and layout:**
  - Tab reaches 我的预约 with a visible focus outline, and Enter opens it;
  - every entry and family row is at least 48 px tall;
  - no transition under reduced motion.
- **Bio save:**
  - while the request is held before it reaches the server, the button shows "saving", is disabled and has `aria-busy`, and "Saved" is absent;
  - after release, "Saved" and the new text appear;
  - exactly one request.

## 4. Screenshots (§H)

- **Location:** `docs/engineering/vi2e-screenshots/`. It contains `index.html`, `before/` (`6946613`, built in a temporary worktree), `after/` (`41cbe5b`) and `contact/` (8 sheets: before and after × mobile-zh, desktop-en, mobile-en, desktop-zh).
- **Data:** the real app on a throwaway e2e fixture server (port 8824), reset first. 小周 was restricted through the OPS account-status route for states 08 and 13. The presentation dataset was not used or changed.
- **Capture:** each shot uses a viewport as tall as the page, so the docked bars sit at the end rather than over the content.

| # | State |
|---|---|
| 01 | Guest |
| 02 | Operator, no persona |
| 03 | Self-requester (王阿姨) |
| 04 | Family manager (李女士) |
| 05 | Verified companion (小陈) |
| 06 | Unselected student (小周) |
| 07 | Community member (小林) |
| 08 | Restricted account (小周) |
| 09 | Moderator (赵老师) |
| 10 | Family management (`#/family/r-li`) |
| 11 | Platform rules |
| 12 | Simulated notices |
| 13 | Account status, restricted |

## 5. Deviations and observations

| ID | Item |
|---|---|
| D-VI-2E-R1 | **Container ids:** `m03-entries`, `m05-entries`, `m10-entries` and `rw-entries` are kept, but now sit on the regrouped sections (moderation, companionship, account and safety, rewards), so their membership changed. Only the visibility of `m10-entries` is asserted by an accepted test (`m10.spec.ts:271`), and it holds. The other three are asserted by no test (checked with grep). |
| D-VI-2E-R2 | **服务对象 always shown:** the T0 proposed the family group only when there are recipients. It stays always visible because its empty state is accepted behaviour (`m02.spec.ts` asserts `rcp.empty`). |
| D-VI-2E-R3 | **No edit-bio shortcut in the header:** the T0 proposed one; it was left out because the bio card sits directly below the shortcuts and the extra control added nothing. |
| O-1 | **小周 gets 我的陪伴主页:** the server reports `discovery.orders` true for 小周 (an active account with the companion capability), and `GET /api/me/companion-profile` returns 200 with an existing profile. The same entry already appears on 小周's 发现. When restricted, the capability is false and the entry disappears. |
| O-2 | **Stale accepted copy, left unchanged:** existing strings still describe features "opening in M03" or "a later stage", for example `rcp.canAct` and `family.distinct`. Changing their wording is outside this batch, so they are proposed as a VI-5 copy review. |

## 6. Deferred to VI-5 (D-VI-2E-6)

These are recorded in the VI-5 checklist (`08_ROADMAP_OPEN_ITEMS.md` §8.10). They are not authorization.

| ID | Item |
|---|---|
| VI5-2E-1 | Recurring plans (`RecurringPlan.tsx`) |
| VI5-2E-2 | Reviews (`Review.tsx`) |
| VI5-2E-3 | Appeals (`Appeal.tsx`) |
| VI5-2E-4 | Media authorization (`MediaAuth.tsx`) |
| VI5-2E-5 | Operator and moderator interfaces (with VI5-2D-5) |
| VI5-2E-6 | The stale milestone wording in accepted copy (O-2) |

The dedicated rewards screen stays with VI-3.

## 7. Remaining decisions

- ACC-VI-2E, including D-VI-2E-R1, R2 and R3.
- **Still binding:**
  - OD-VI-ASSETS closed;
  - VI5-2D-1…5;
  - the thirteen hosted Windows failures and every unresolved concurrency finding;
  - FC-B2-1, N51, L-M8-16, L-B2-2 and the M05 exception;
  - CR-012 open.
- **Not authorized:** a push; VI-3 to VI-5 and VI-4R; reruns or dispatches; a merge or any change to `main`; deployment. **STOP for ACC-VI-2E.**

## 8. Preliminary engineering review (owner, 2026-12-08, Beijing time)

- **Assessment:** the local engineering verification is satisfactory, pending the owner's visual review.
- **Commits preserved:** `6946613` (T0), `41cbe5b` (implementation), `3153e27` (report, screenshots and status records).
- **D-VI-2E-R1 approved:** the existing test ids stay on the regrouped sections.
- **D-VI-2E-R2 approved:** the existing empty-state presentation of the care-recipient list is kept.
- **D-VI-2E-R3 approved:** no separate bio-edit shortcut in the profile header.
- **O-1 approved:** 小周 keeps the own-companion-profile shortcut, under the existing authoritative capability condition (`discovery.orders`).
  - Access to an own profile does not mean eligibility to accept paid companionship requests, and the dashboard does not suggest it.
  - The shortcut's hint says only that the page is read-only and cannot be edited there. Every request and proposal route re-checks eligibility on the server.
- **Notices.tsx:** approved as unchanged.
- **VI5-2E-1…6 preserved,** including the removal of obsolete milestone references from user-facing copy, during the authorized VI-5 review.
- **Evidence preserved:**
  - Vitest 2642/2642; full Playwright 826/826; focused 538/538; all 36 new browser tests; the 8 successful mutation detections;
  - the two failed English bio-save tests of the first run and their exact locator correction (§3.1);
  - the thirteen historical hosted Windows failures and every unresolved concurrency finding.
- OD-VI-ASSETS stays closed. No further implementation or regression run.
- **Visual review material:**
  - the contact sheets `vi2e-screenshots/contact/after-mobile-zh.png` and `after-desktop-en.png`;
  - priority states: the role-adaptive dashboards (03–09), the restriction banner (08, 13), the rewards entry, family management (04, 10) and the account and safety sections.
- **Not authorized:** a push; VI-3; a merge; deployment. **STOP for ACC-VI-2E.**

## 9. ACC-VI-2E — formal acceptance (owner, 2026-12-08, Beijing time)

- **VI-2E accepted** for the fictional classroom prototype.
- **Commits preserved:**
  - `6946613` (T0), `41cbe5b` (implementation) and `3153e27` (report, screenshots and status records);
  - `9f31cbd` (the preliminary-review record, documentation only).
- **Visual review:** the Chinese mobile and English desktop review is satisfactory.
- **Approved:** D-VI-2E-R1, R2 and R3; the role-adaptive dashboard, the profile header, the rewards entry, the family-management section, the restriction warning and the secondary-screen presentation.
- The approved capability conditions and VI5-2E-1…6 are preserved.
- No further VI-2E implementation or local regression cycle.

**Evidence preserved:**
- Vitest 2642/2642; Playwright 826/826; focused 538/538; all 36 new browser tests; 8 mutation detections;
- the original two failed tests and their locator correction (§3.1);
- the thirteen hosted Windows failures and every unresolved concurrency finding.

OD-VI-ASSETS stays closed.

**Consolidated push (authorized once):**
- Contents: the local commits above plus this record.
- Before pushing: ancestry, the changed-file inventory and a clean tree are checked.
- Expected: Vitest 2642, Playwright 826, audit 0. Normal hosted CI runs once.
- No rerun, dispatch, timeout, worker or database-policy change; no merge or deployment.
- The result is recorded in `VI_3_T0.md` §1.

## 10. Hosted CI after acceptance — run `48159033740` (2026-12-08, Beijing time)

The one authorized consolidated push (`c0bf0b3..5e3efc6`) ran normal hosted CI once (push, head `5e3efc6`, attempt 1). **Result: failure.** It is recorded as it is; there was no rerun or dispatch and no change to timeouts, workers or the database policy.

- **linux** (job `147806224260`): failure.
  - audit 0; typecheck and build pass; Vitest **2642/2642** (148 files, 142.87 s).
  - Playwright **824/826** (17.8 min). The two failures are English mobile tests, both from the shared `expectNoOverflow` check, "horizontal overflow 400 > 375":
    - the accepted `m10.spec.ts:252` E8 (the restricted 小陈 on 我的);
    - the new `vi2e-me.spec.ts:99` (the restricted 小周 on 我的).
- **windows-unit** (job `147806224805`): failure, 2640/2642. These are two timeouts in accepted server tests; they are recorded as the fourteenth hosted Windows failure (`WINDOWS_CI_STABILIZATION_1.md` §6.3 item 14) and are unrelated to the client.
- **windows-e2e-smoke:** skipped on push.

### 10.1 Diagnosis of the Linux overflow (read-only; nothing changed)

- **Cause: a genuine VI-2E layout defect, which depends on the font.**
  - In the VI-2E profile header, the status badge (`vi2e-status`, class `badge warn`) keeps the global badge's no-wrap behaviour.
  - With the English served status "Account restricted (simulated)", it needs 279 px. Next to the avatar, that pushes the page to 400 px at 375 px.
- **Reproduction:** on a throwaway server (port 8824) the result depends on the forced font:

  | Forced font | Page width at 375 px | Notes |
  |---|---|---|
  | **DejaVu Sans** (the probable fallback on the hosted Ubuntu runner) | **400** | the only element past 375 px is the badge |
  | Liberation Sans | 375 | |
  | the local default (Inter) | 375 | |

- **Why the local runs missed it:** the 826/826 local evidence and the screenshots used this container's default sans-serif (Inter), which is narrower. The earlier accepted E8 passed on hosted CI before VI-2E (`48143446158`). So this is a VI-2E regression that the local font environment hid. The local evidence is kept as recorded.
- **Not fixed.** VI-2E is accepted, and no further VI-2E implementation is authorized.
- **Proposed correction, for a separate owner decision (AUTH-VI-2E-FIX-1):**
  - one scoped CSS rule in `styles.css`: `.vi2e-head .badge { white-space: normal; max-width: 100%; }`, which lets the badge wrap inside the header text column;
  - plus a narrow-font check in the new spec (forcing DejaVu Sans on the restricted header);
  - verified with the focused specs and the accepted E8;
  - no accepted test changed.
- **Verification-method finding:** overflow checks that depend on local fonts can pass where hosted fonts fail. A later VI batch could add a forced-wide-font overflow pass to its own new tests (proposal only).

## 11. AUTH-VI-2E-FIX-1 — the header status badge (owner, 2026-12-09, Beijing time)

**Authorization:** AUTH-VI-2E-FIX-1 approved the one-rule correction proposed in §10.1, the new focused regression coverage and this record. Accepted assertions are unchanged.

### 11.1 Correction

`src/client/styles.css`, one scoped rule, directly after `.vi2e-head-status`:

```css
.vi2e-head .badge { white-space: normal; max-width: 100%; }
```

The status badge may now wrap inside the header text column, which is a flex item with `min-width: 0`.
- Nothing is clipped, hidden or ellipsized.
- The text, `badge warn` / `badge ok` classes, colours, border, semantics and visibility conditions are unchanged.
- The banner stays directly below the header.
- Other badges in the application keep the global no-wrap rule.

### 11.2 Wide-font strategy (deterministic) and detection

- **New spec `tests/e2e/vi2e-fix1-badge.spec.ts`**: 5 tests × zh/en × mobile/desktop = 20.
  - Covers restricted 小周, 小陈 and 李女士; active 王阿姨; and the moderator header.
  - **The stress:** the app's own font variable is set through the CSSOM (allowed by the CSP) to `"DejaVu Sans", sans-serif`, with body letter spacing `0.06em`. The spacing widens text even on a machine without DejaVu Sans.
  - **A probe checks the stress is effective:** for English at 375 px it requires the served status, measured on one line, to be wider than the header text column.
  - **What it asserts:**
    - the whole served status is visible: `overflow: visible`, no ellipsis, no clipped content, and the badge inside the text column and the header;
    - the `badge` and `warn` / `ok` classes;
    - the banner is the header's next sibling;
    - no page-level horizontal overflow.
- **Detection:**
  - On the uncorrected code, **6 of 20 fail**: every English restricted case on both projects. Mobile: badge right edge 432.7 px against a 375 px viewport. Desktop: 857.7 px against an 822.5 px column.
  - With the correction, **20/20 pass**.
- **Reproduction of the hosted failure with the unchanged accepted tests:** a scratch fontconfig file, outside the repository, maps `sans-serif` and `system-ui` to DejaVu Sans and rejects Inter, matching the hosted Ubuntu runner.
  - On the uncorrected code, the accepted `m10.spec.ts:252` E8 and `vi2e-me.spec.ts:99` fail exactly as on CI ("horizontal overflow 400 > 375"; 2 failed, 6 passed).
  - With the correction, `m10.spec.ts`, `vi2e-me.spec.ts` and the new spec pass **100/100** under DejaVu Sans.

### 11.3 Verification (local)

- Typecheck and build pass; audit 0.
- Focused Playwright, default fonts: `vi2e-me`, `vi2e-fix1-badge`, `m10`, `vi1-foundation` and `rw`, **156/156**.
- Focused Playwright, DejaVu Sans: `m10`, `vi2e-me` and `vi2e-fix1-badge`, **100/100**.
- No accepted test edited. No server, store, domain, schema, fixture, dependency or CI change.
- No local full-suite run; the consolidated push's hosted CI runs it.

**Screenshots:** `docs/engineering/vi2e-screenshots/fix1/`, restricted 小周 rendered with DejaVu Sans before and after the correction, at zh 375, en 375 and en 1280 px. Before: en 375 page width 400, with the badge cut off at the right edge. After: 375, with the status on two lines inside the header.

### 11.4 Hosted CI for the consolidated push

Run `48241046093` (push, head `73944a1`, attempt 1): **success**.
- linux: audit 0; Vitest 2642/2642 (148 files, 139.33 s); Playwright 846/846 (826 + the 20 FIX-1 tests), 17.8 min. The accepted `m10.spec.ts:252` and `vi2e-me.spec.ts:99` passed.
- windows-unit: Vitest 2642/2642 (148 files, 697.42 s).
- windows-e2e-smoke: skipped on push.

No rerun or dispatch. This resolves none of the fourteen hosted Windows failures.
