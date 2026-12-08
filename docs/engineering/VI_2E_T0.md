# VI-2E T0 — Personal dashboard (我的) and secondary screens

Status: **T0 only (AUTH-VI-2E-T0, 2026-12-08, Beijing time). No implementation. STOP for AUTH-VI-2E.**

- References: the approved brand system (VI-1 tokens) and `VI_INTERACTION_GUIDELINES.md`.
- **Gap:** the private `Design_Reference_v0.7.html` (DESIGN-007F) is not available in this session, so this T0 was **not** compared with it. The layout in §4 follows the owner's stated priorities and the existing VI-2 patterns. A private comparison is needed before implementation, or under AUTH-VI-2E (D-VI-2E-8).
- Nothing from the private reference is committed: no photographs, sample identities, balances, levels, counts or mascot.

## 1. Consolidated push and hosted CI (ACC-VI-2D)

- **Push (the one authorized):** `26e0b27..c0bf0b3` on `claude/nice-wright-j9l9zl`, containing:
  - `4e89284`, `82bcc8e`, `3e09147`, `3d94a7f`, `6af4ea1`;
  - `c0bf0b3`, the ACC-VI-2D record.
- **Checked before the push:**
  - ancestry: `origin` `26e0b27` is an ancestor of HEAD;
  - a clean tree;
  - the changed-file inventory: client screens, `i18n.ts`, `styles.css`, two new e2e specs and documentation only. No server, store, domain, schema, fixture, package or CI file.
- **Hosted CI `48143446158`** (push, head `c0bf0b3`, attempt 1): **success** (§1.1).

### 1.1 Result

**Success** (push, head `c0bf0b3532f10bd853430cbc578b8263b0112e2b`, attempt 1):

| Job | ID | Result |
|---|---|---|
| linux | `147750965595` | **Success:** audit 0; Vitest 2642/2642 (148 files, 134.53 s); Playwright **790/790** (740 + 50 VI-2D), 17.0 min |
| windows-unit | `147750964974` | **Success:** Vitest 2642/2642 (148 files, 667.81 s) |
| windows-e2e-smoke | `147750968297` | Skipped on push, as configured |

- No rerun or dispatch.
- This passing run resolves none of the thirteen hosted Windows failures or the unresolved concurrency findings; they stay as recorded.

## 2. Current inventory

### 2.1 我的 (`#/me`, `Me.tsx`) today

There is no persona-specific layout. The cards are stacked in this order:

1. **Profile card:** `display_name`, then `role_label · age · area_label`, then the fictional-content note.
2. **个人简介:** view, edit, save and cancel (`PATCH /api/me/bio`).
3. **M03 entries** (`m03-entries`), shown only when the server allows:
   - 订单 (`entry-orders`), when a recipient in `/api/me/recipients` has `can_act`;
   - 审核 (`entry-mod`) and 社区审核 (`entry-mod-community`), when `/api/me` `roles` includes `moderator`.
4. **Entries for every persona** (`m05-entries`):
   - 我的协商, 我的预约 and 通知 (simulated notices);
   - 我的帖子 and 媒体授权;
   - 消息.
5. **The restriction banner** (`restriction-banner`, only when restricted), then the M10 entries (`m10-entries`): 收藏, 定期计划, 账号状态, 申诉 and 平台规则.
6. **我的奖励** (`rw-entries` / `entry-rewards`).
7. **验证状态** (`verification`):
   - the simulated badge and account status;
   - four checks (`data-check`);
   - three capabilities (`data-cap`) with the server note.
8. **服务对象** (`recipients`): links to `#/family/<id>` with relation, account, authorization and can-act lines.

- **No persona:** a guest card links to 演示入口; an operator without a persona gets an "act as a person" card.
- Every status and capability comes from the server.

### 2.2 Destinations reachable from 我的 (all existing routes)

| Group | Routes |
|---|---|
| Companionship and bookings | `orders`, `negotiations`, `bookings`, `favorites`, `plans` / `plan` |
| Messages and notices | `messages`, `notices` (simulated); the 通知 centre is reached from 消息 |
| Social | `me-posts`, `media-auth` |
| Rewards | `rewards`; `rewards-notices` is reached from the notification centre |
| Account and safety | `enforcement`, `appeals` / `appeal`, `policy` |
| Family | `family/<id>` |
| Moderation | `mod`, `mod-community`; others reached from those |
| Console | `demo` |

- `companion-profile` (the companion's own read-only profile) is currently reached only from 发现 (`own-profile-link`).
- Operator screens (`ops*`) are reached from 演示控制台, never from 我的.

### 2.3 Data available to the dashboard (existing endpoints only)

| Source | Fields usable for presentation |
|---|---|
| `GET /api/me` | `display_name`, `age`, `area_label`, `role_label`, `bio`, `status`, `verification`, `capabilities`, `roles`, `discovery` |
| `GET /api/me/recipients` | per recipient: `display_name`, `relation`, `has_account`, `can_act`, `authorization_label` |
| `GET /api/me/enforcement` (`useOwnEnforcement`) | the restriction banner state |
| `GET /api/rewards/me` | the viewer's own `level`, points, growth, `unread` (read-only; the sync stays on opening 我的奖励, D-RW-B2-3) |

- There is **no** server field for an avatar image, a public alias of the persona itself, an aggregated unread total, or a booking or order count.
- The community public name is `display_name` (`memberProfile`). A companion's public alias exists only on the companion profile.

## 3. Role and capability mapping

Every entry is gated by the condition the server provides today. Nothing is inferred from the persona name.

| State | Server facts (examples) | Dashboard content |
|---|---|---|
| Guest (no session) | none | The guest card linking to 演示入口. No profile, rewards or shortcuts. Unchanged semantics. |
| Operator, no persona | `session.operator` | The "act as a person" card. Unchanged. |
| Elderly requester (王阿姨) | `capabilities.requester`; `can_act` on a self recipient where the server says so | Header; companionship group (订单 when `can_act`, 协商, 预约, 收藏, 定期计划); messages; rewards; account. |
| Family manager (李女士) | `recipients` with `relation` manager and `can_act` per authorization | As above, plus a **家人 / Family** group: the existing 服务对象 rows. Authority stays per recipient; the recipient's own consent is never shown as the manager's. |
| Verified companion (小陈) | `capabilities.companion` | Header; bookings, negotiations and plans; **the companion's own profile entry** (D-VI-2E-3); rewards; account. No 订单 entry unless the server's `can_act` says so. |
| Unselected student (小周), community member (小林) | `capabilities.social` only (or as the server says) | Header; social and messages; rewards; account. Shortcuts with no capability stay available only where the destination is already server-scoped for every persona (as today). |
| Moderators (赵老师, 孙老师) | `roles` includes `moderator` | A separate **审核 / Moderation** group (`entry-mod`, `entry-mod-community`), visually distinct from personal shortcuts. |
| Restricted | `status: restricted`; enforcement data | The existing restriction banner, placed directly below the header, above every shortcut. The status badge in 验证状态 is unchanged. |

**Invariant:** each entry keeps its current visibility condition exactly. Only grouping, order and presentation change.

## 4. Proposed dashboard layout (mobile-first, 375 px; the 430 px frame on desktop)

1. **Profile header** (`vi2e-head`):
   - a temporary first-character avatar of `display_name` (D-VI-2E-1);
   - the name, `role_label`, and `area_label · age`;
   - the account status badge exactly as served (`status`: active or restricted, the existing `status.*` labels), with no derived verification mark (D-VI-2E-2);
   - an edit-bio affordance that scrolls to 个人简介; it is not a new route.
   - The fictional-content note stays visible.
2. **Restriction banner** (restricted only).
3. **Rewards entry card** (`entry-rewards`), with a reserved visual slot for the VI-3 mascot (an empty decorative area; no art, animation or wardrobe). Its content follows D-VI-2E-4.
4. **陪伴与预约** (companionship and bookings): a 2- or 3-column icon grid of the existing entries, each shown under its current condition: 订单, 协商, 预约, 收藏, 定期计划, and for companions 我的陪伴主页.
5. **消息与社区** (messages and community): 消息, 通知 (simulated), 我的帖子, 媒体授权.
6. **家人** (family; only when `/api/me/recipients` is non-empty): the existing `recipients` card, restyled rows.
7. **个人简介**: unchanged behaviour.
8. **账号与安全** (account and safety), a list group: 账号状态, 申诉, 平台规则, and **验证状态** (the existing `verification` card, collapsed into the group as a card, not hidden).
9. **审核** (moderators only): `entry-mod`, `entry-mod-community`.

Notes:
- Help and safety (平台规则, 账号状态, 申诉) are separated from family management and from personal shortcuts, as asked.
- The order is proposed, not fixed (D-VI-2E-5).
- No settings, password, logout, language or notification-preference rows are invented. The language switch and 演示入口 stay where they are today.
- Container test ids `m03-entries`, `m05-entries`, `m10-entries` and `rw-entries` stay on the element that holds those entries.
  - `m10-entries` is asserted visible by an accepted test; its four or five rows may sit in one titled group.
  - Every `entry-*` id, `verification` (with `data-check` / `data-cap`), `recipients` (with `data-recipient`) and `restriction-banner` is kept, as are the `me.bio.*` accessible names.
- Reusable pieces go in a new `meViews.tsx` (`ProfileHeader`, `ShortcutGrid`, `ShortcutItem`, `MenuGroup`), so VI-4R can place them in desktop columns.

## 5. Secondary screens — scope recommendation

| Screen | Recommendation | Reason |
|---|---|---|
| `Family.tsx` (`#/family/<id>`) | **VI-2E**: header and fact rows with the VI-2D `Fact` pattern | Small; part of the family group; read-only |
| `Policy.tsx`, `Notices.tsx` | **VI-2E**: typography and list-row restyle only | Small; reached only from 我的 |
| `Enforcement.tsx` (status and banner) | **VI-2E, presentation only** | The banner sits on the dashboard; the wording and categories stay as stored (D-M10-B3-2) |
| `Appeal.tsx` | VI-5 | Form semantics and eligibility; little visual gain now |
| `RecurringPlan.tsx` (563 lines) | **VI-5** (D-VI-2D-2 kept) | Multi-instance consent and payment flows; large regression surface |
| `Review.tsx` | **VI-5** (D-VI-2D-2 kept) | Double-blind semantics |
| `MediaAuth.tsx` | VI-5 | Protective withdrawal semantics |
| `Rewards.tsx` | **VI-3** | The mascot and wardrobe composition belongs with VI-3 |
| Operator and moderator screens (`OPS*`, `Mod*`) | VI-5 (operator-specific ordering with VI5-2D-5) | Operator-only; not part of the personal experience |

`Favorites.tsx` was already restyled in VI-2B and is not touched.

## 6. Micro-interactions (`VI_INTERACTION_GUIDELINES.md`)

| Place | Pattern |
|---|---|
| Shortcut tiles and rows | Press feedback only (a colour or scale change of 180 ms or less); removed under reduced motion; no navigation delay |
| Bio save | The existing pending text, plus a spinner with `aria-busy`. Saved only after the server confirms; failure shows the existing error. |
| Rewards entry | Static. No count-up, sparkle or celebration; the mascot slot stays empty until VI-3. |
| Restriction banner | Static, no animation |

No optimistic state anywhere.

## 7. Allowlist (proposed for AUTH-VI-2E)

- `src/client/screens/Me.tsx`;
- new `src/client/screens/meViews.tsx`;
- `src/client/screens/Family.tsx`, `Policy.tsx`, `Notices.tsx`;
- `src/client/screens/Enforcement.tsx` (presentation only);
- `src/client/components/Icon.tsx` (new line icons for shortcuts);
- `src/client/i18n.ts` (new `vi2e.*` keys only; existing strings unchanged);
- `src/client/styles.css`;
- new `tests/e2e/vi2e-me.spec.ts`;
- documentation: `docs/engineering/VI_2E_REPORT.md`, `docs/engineering/vi2e-screenshots/`, the status files and the decision log.

**Excluded:**
- the server, store, domain, schema, migrations, fixture and the presentation dataset;
- `App.tsx`, `router.ts`, `TabBar.tsx`, `api.ts`, `identity.ts`, `messaging.ts`;
- every other screen;
- dependencies, CI and accepted tests.

## 8. Functional invariants

1. Every shortcut keeps its exact existing visibility condition and destination; no new route.
2. Capabilities, verification, status and roles are only displayed, never computed or combined into a new mark.
3. **Family:** per-recipient authority as served; no manager action on behalf of the recipient's consent; 404 still means "no access".
4. **Rewards:**
   - opening 我的 never calls `POST /api/rewards/sync`;
   - any figure shown is the viewer's own GET result;
   - nothing is shown to a guest;
   - the badge preference and privacy are unchanged.
5. Identity: the screen stays keyed on identity. A stale response after a persona switch is never shown, as today.
6. Operator-only functions are never reachable from a persona's 我的.
7. The bio flow, its limits and its error codes are unchanged.
8. Accepted test ids and accessible names are preserved (§4).

## 9. Verification criteria

- Typecheck, build and audit 0.
- Vitest 2642/2642.
- Full Playwright: 790 plus the new tests, with no accepted test modified.
- Focused runs before the full run: the new spec, `m02`, `m03`, `m05`, `m06`, `m08`, `m09`, `m10`, `rw`, `demo`, `vi1-foundation` and `vi2a-community`.
- **New spec, zh/en × mobile/desktop.** It checks:
  - the guest and operator cards;
  - for each persona: the shortcut set equals the server-gated set, with the `can_act`, `moderator`, `companion` and restricted paths;
  - every shortcut's `href` is an existing route;
  - no `POST /api/rewards/sync` on opening 我的;
  - no horizontal overflow; keyboard order and focus ring; reduced motion;
  - identity switch: no stale header.
- **Screenshots** of the real app on a throwaway fixture server, zh/en × 375/1280, before and after: guest, operator, 王阿姨, 李女士 (plus family detail), 小陈, 小林, a moderator, a restricted persona, policy and notices. Contact sheets for the Chinese mobile and English desktop sets.

## 10. Owner decisions

| ID | Question | Recommendation |
|---|---|---|
| D-VI-2E-1 | Avatar source | The first character of `display_name`, which is already the persona's community-public name. A companion's distinct public alias stays on the companion profile. |
| D-VI-2E-2 | Header verification mark | No derived mark. The VI-2B mark rests on a server `eligibility` field that `/api/me` does not provide, so combining checks on the client would be a computation. The header shows only the served `status` badge; the full list stays in 验证状态. |
| D-VI-2E-3 | Add a 我的陪伴主页 entry (`#/companion-profile`) for `capabilities.companion` | Yes: an existing authorized destination, currently reachable only from 发现 |
| D-VI-2E-4 | Rewards entry content | **A:** a static entry with no figures (recommended for VI-2E). **B:** the level name and points from a read-only `GET /api/rewards/me`, with no sync. |
| D-VI-2E-5 | Group order | As §4: header, restriction, rewards, companionship, messages and community, family, bio, account and safety, moderation |
| D-VI-2E-6 | Secondary-screen scope | As §5: `Family`, `Policy`, `Notices` and the `Enforcement` presentation in VI-2E; recurring plans, reviews, appeals, media authorization and operator screens in VI-5; rewards in VI-3 |
| D-VI-2E-8 | DESIGN-007F comparison | Supply the private reference in the implementation session; a material conflict with §4 is reported before coding |
| D-VI-2E-7 | Split | One authorization, one implementation group, one full suite, one acceptance |

**Still binding:**
- OD-VI-ASSETS closed;
- the thirteen hosted Windows failures and every unresolved concurrency finding;
- FC-B2-1, N51, L-M8-16, L-B2-2 and the M05 exception;
- CR-012 open;
- VI5-2D-1…5.

**Not authorized:** VI-2E implementation; VI-3 to VI-5 and VI-4R; a further push; reruns or dispatches; a merge or any change to `main`; deployment. **STOP for AUTH-VI-2E.**
