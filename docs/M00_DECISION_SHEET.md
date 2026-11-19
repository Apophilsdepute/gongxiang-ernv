# M00 Decision Sheet — 共享儿女 classroom demo

**Date:** 17 November 2026
**Status:** **M00 COMPLETE** — final documentation sign-off given by the project owner on 17 November 2026 (after merge of PR #1, commit 1c66957). No application code, dependency installation, infrastructure or M01 work is authorized by this sheet.
**Change record:** CR-001 in `docs/master/09_DECISION_LOG.md`.

Labels: **CONFIRMED** = PR-001..049 or a user-confirmed clarification. **APPROVED (M00)** = M00 decision approved by the project owner. **PROPOSED** = recommendation not yet explicitly approved.

## 1. Platform and distribution

- **CONFIRMED:** The classroom demo is a mobile-first **browser web application** with a WeChat-Mini-Program-inspired interface and adequate desktop/projection support.
- **CONFIRMED:** A **WeChat Mini Program is the intended first commercial distribution channel** in China (PR-027). The open **hypothesis** is whether that distribution channel increases consumer trust; this belongs to the marketing research workstream (PR-046–049).
- The classroom web prototype is kept separate from the future WeChat Mini Program. Business/authorization rules are kept portable in concept; no source-level portability is promised and no parallel WeChat client is built.

## 2. Approved M00 decisions (D1–D5)

| # | Decision | Status and clarification |
|---|---|---|
| D1 | Stack | **APPROVED.** Lightweight TypeScript: framework-independent domain module, Hono server, Preact client, SQLite store. Verify version compatibility before implementation; avoid unnecessary dependencies. |
| D2 | Hosting | **APPROVED.** Runs locally on the owner's Windows laptop (localhost). Phone access over the local network is optional, off by default, and requires explicit owner approval. See §6. |
| D3 | Operator access | **APPROVED.** `DEMO_MODE=1` plus a locally configured operator passcode (never committed). Operator authorization is enforced server-side through secure sessions; editing a cookie or submitting a forged user/role ID must never grant operator privileges. |
| D4 | Independent reviewer | **APPROVED.** A human teammate (designated later) checks critical acceptance tests before final demonstration approval. Does not block initial M01 development. **Revised by CR-003 (2026-11-19):** for this fictional, local-only classroom prototype, independent human review is recommended but not mandatory for M02 acceptance (see `docs/master/09_DECISION_LOG.md`). **CR-004:** the same applies to M03 acceptance only; not extended to later milestones. |
| D5 | Fixture v1 | **APPROVED.** Seven fictional personas from `docs/master/03_PERSONAS_JOURNEYS.md` §3.1 and the activity whitelist in §3 below. The activity list is provisional and may be refined before the marketplace milestone. |

**Additional confirmed constraints:**
- Block unintended **external** network communication; legitimate requests to the local demo API are allowed.
- Real payments, verification, notifications and visits stay disabled.
- PR-001..049 preserved unchanged; PR-037 and PR-047 remain deferred.

## 3. Activity whitelist (fixture v1, provisional) — PR-003

- **Allowed:** 聊天陪伴, 麻将/棋牌, 公园散步 (public, gentle), 智能手机教学, 读报读书.
- **Held for review:** 陪同买菜/跑腿 (bounded errand).
- **Rejected/held keywords:** 喂药/打针, 洗澡/如厕/穿衣, 抱起/搀扶上下床, 过夜看护, 代管银行卡/现金.

## 4. Consent and authorization

- **CONFIRMED (PR-002, PR-012, PR-013, PR-029, PR-030, PR-034):** four separate records — family-manager authorization, prior visit consent (tied to final terms), arrival consent, photo publication consent. None substitutes for another; the family manager cannot self-approve.
- **PROPOSED — not yet approved:** the specific simulated mechanism:
  - Accountless recipient: consent/authorization records created only from a labeled "受助老人确认（模拟）" view opened by the demo operator; server rejects records whose actor is the manager or companion.
  - Recipient with an account: records own prior and arrival consent as explicit separate actions.
  - Any terms change invalidates prior consent. Every consent screen shows "模拟确认 · 非真实核验".

## 5. M01 proposal (PROPOSED — requires separate authorization)

**Scope:** sandbox shell only — D00/OPS screens, persistent 演示环境 · 虚构数据 banner, synthetic personas, persistence, operator role switch, guarded atomic reset. PRs 038–044, 040–041.

**Acceptance criteria:**
1. Edited fictional record survives reload and server restart.
2. Reset restores all tables to fixture v1 (checksum match), writes one audit event; a failed reset changes nothing (P-17, AT-24).
3. Non-operator session calling switch/reset gets 403, including forged role/user IDs and tampered cookies (P-15, P-16).
4. Operator routes refused when `DEMO_MODE` is unset.
5. Tests fail on any outbound non-localhost HTTP/DNS call; no credentials in the repo (P-18, AT-22).
6. Demo banner on every screen at 375px and 1280px (Playwright screenshot check).
7. Reset requires explicit confirmation; a double-click causes exactly one reset.
8. Manual: owner click-through in a phone-sized browser and on the projector laptop.

**Rollback:** tagged commit plus fixture v1 snapshot.

## 6. Running locally on Windows (applies once M01 exists)

Development happens in a cloud Claude Code session that pushes to GitHub. To run the demo on your laptop:

1. Install Git for Windows and Node.js LTS (version to be pinned in M01).
2. `git clone https://github.com/apophilsdepute/gongxiang-ernv.git` (first time), or `git pull` afterwards.
3. `git checkout <approved branch or main>`.
4. `npm ci` (installs the exact locked dependencies).
5. Set `DEMO_MODE=1` and the local operator passcode in a local, uncommitted config file (instructions will ship with M01).
6. `npm run dev`, then open `http://localhost:<port>` in a browser. Use browser device emulation or a narrow window for the phone view.

Phone over LAN: off by default; enabling it requires explicit owner approval.

## 7. Still open (not blocking M01)

- Final consent mechanism approval (§4).
- Illustrative mock clock, cancellation and dispute values (O-05/06).
- Adoption of the static SVG schematic map (G6).
- Reviewer name (D4) — optional since CR-003 (2026-11-19).
- Future WeChat runtime/SDK details (O-11, future channel only).
