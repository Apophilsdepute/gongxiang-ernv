# AUTH-AUDIENCE-MVP: consolidated implementation report (2026-12-09, Beijing time)

**Scope.** A separate multiplayer audience instance (体验青助助). Each visitor gets their own server-generated, temporary **fictional** account in one shared world with the seeded characters.

**Not changed:** the frozen presenter release `1b98db6`, `C:\qzz-classroom` and the presenter dataset.

**Status:**
- Implemented and verified **locally** on `claude/funny-mendel-seigo3` (from exactly `1b98db6`).
- Committed locally.
- **Not pushed, not deployed, nothing purchased.**
- Hosting needs the owner's decision (§6). The operating procedure is in `AUDIENCE_RUNBOOK.md`.

## 1. What was built

**Server (`src/server`, `src/store/audience.ts`, `src/domain/audience-names.ts`)**

- **Configuration (`audienceConfig`)**
  - Fixed directory `data-audience/` and port 8810.
  - Binds 127.0.0.1 only; refuses to start with `DEMO_MODE=1`.
  - `AUDIENCE_ORIGIN` must be an exact `https://` origin (`http://localhost` only for local testing).
  - `AUDIENCE_EVENT_CODE`, and `AUDIENCE_MAX_ACCOUNTS` (default 300).
  - `loadConfig` and `presentationConfig` are unchanged.
- **Audience mode (in `app.ts`)**
  - No `/api/ops*` and no `/api/mod*` routes are mounted.
  - The session cookie is `Secure; HttpOnly; SameSite=Strict`.
  - The Host check also accepts exactly the public host.
  - Origin must equal the public origin exactly.
  - `/api/session` reports `audience: true`.
- **Access gate (server-enforced)**
  - Every `/api/*` call except health, session, demo-info and `/api/audience/*` needs **this session's own visitor account**: id `p-v-…`, a login account, and **no role grant**.
  - Seeded characters and privileged accounts can never be acted as. The only identity setter on this instance is the join route.
- **Provisioning**
  - `GET /api/audience/candidate?role=` returns a server-generated fictional identity and a single-use token bound to the session. It writes nothing. "Generate another" supersedes the previous token.
  - `POST /api/audience/join {candidate, eventCode}` takes no id and no name from the client. In one `BEGIN IMMEDIATE` transaction, with the cap re-checked inside it, it creates the existing fixture-shaped rows:
    - `personas`, `account_status`, `member_handles`;
    - `mock_verifications` marked `audience-simulated`;
    - **student:** a listed companion profile;
    - **older adult:** a self recipient profile;
    - **family:** an account-less fictional relative and an active `demo_simulation` manager authorization.
  - A repeated submission returns the same account, and concurrent duplicates create exactly one (tested with 8 at once). One account per session.
  - **No schema change.** The database reopens through every integrity and coherence check.
- **Identity**
  - Every surface shows the display name. The companion table's required alias is a fixed internal label (`体验陪伴者`) that is never shown (tested).
  - Generated names never reuse a seeded name or a portrait name, and avoid names in use.
- **Admission**
  - The owner CLI `npm run audience:admission -- open|closed|status` is never reachable over HTTP. A build leaves admission **closed**.
  - Event code, compared in constant time; the QR link carries it in the URL fragment.
  - Global account cap.
  - Global token buckets (joins: burst 150, 3/s; candidates: 600, 20/s). **No per-IP limit**, and forwarded headers are never read.

**World (`src/audience/`)**
- `npm run audience:build` uses its own directory checks (refusing links, foreign files and foreign markers).
- It runs the **unchanged** presentation builder, then adds through the public API:
  - seven fresh published requests from 王阿姨 and 李女士, 1–7 days after the demo time (this fixes the empty-discovery clock issue);
  - one welcome post.
- The characters never reply: nothing runs after the build.

**Client**
- `AudienceWelcome`: the greeting mascot, 体验青助助, the fictional-data notice, three role cards, the generated identity with 换一个 / 换角色 / 加入, and the event-code field only when the link has no code.
- `AudienceCoach`: four cards (社区, 发现, 消息, 我的 with the celebrating mascot), each with 试一试, 下一步 and an always-visible 跳过. Progress is **component state only**; no browser storage.
- A notice strip on every screen. Operator console routes redirect to 社区.
- Presenter rendering is unchanged: every addition is behind `session.audience`, which only the audience server sends.

## 2. What visitors can do (all through existing routes and rules)

| | Student | Older adult | Family |
|---|---|---|---|
| Posts, comments, likes, follows | ✓ | ✓ | ✓ |
| Message requests, accept, chat with other visitors | ✓ | ✓ | ✓ |
| Independent points, coupons, outfits | ✓ | ✓ | ✓ |
| Discovery of requests, apply, negotiate | ✓ | — | — |
| Create requests, browse companions, agree | — | ✓ | ✓ |
| Booking → venue → consent → mock payment → confirmed | ✓ (with an older adult) | ✓ (self-consent) | stops at the relative's consent: the operator's simulated channel is not on this instance (refused by the server; tested) |

Visits, settlement and reviews need the operator's clock and stay in the presenter's demonstration.

Message requests to characters are stored and never answered.

## 3. Verification (local, this container)

- **Typecheck and build:** pass.
- **Vitest: 2692/2692.**
  - 2668 accepted tests, unchanged.
  - 24 new tests in `tests/unit/audience.test.ts` and `tests/unit/audience-interactions.test.ts`:
    - configuration isolation (presenter configurations unchanged);
    - 404 for ops and mod routes, even to a joined visitor;
    - 401 before joining;
    - no client-supplied identity or NPC impersonation;
    - foreign Host and Origin refused;
    - Secure cookie;
    - coherent accounts per role that survive a reopen;
    - idempotency and concurrent duplicates;
    - candidate supersession and session binding;
    - admission, event code and cap;
    - **60 visitors joining at once from one address: all admitted**;
    - 400 generated student profiles all valid;
    - two-visitor community, messaging (characters never answer), older-adult booking to confirmed, the family consent boundary, independent rewards.
- **Playwright: see §3.1.** The new `tests/e2e/audience.spec.ts` has 16 tests (zh/en × 375/1280) and starts its own audience server:
  - welcome, regenerate, join, the four tutorial steps, no browser storage, refresh keeps identity;
  - skip; operator console redirect; operator and moderator APIs 404;
  - two visitors in the shared community;
  - event code missing or wrong.
- **One accepted test caught a problem during the regression:** `client-shell.test.ts` forbids even the words for browser storage in client code. A comment of mine contained them; the comment was reworded and the test was not touched.
- **One genuine defect found and fixed:**
  - Random internal aliases sometimes tripped the existing contact-information screening (a digit run, or letters such as "wx").
  - That made a student's profile invalid, so applying failed with `companion_profile_required`. This was intermittent.
  - Fix: a fixed neutral internal label, plus validation of the stored profile inside the creating transaction (roll back on failure), plus a 400-profile test.

### 3.1 Full Playwright regression
**970 passed, 0 failed, 20 skipped by design** (22.6 min, one full run): the accepted 954 passed + 20 intentional skips unchanged, plus the 16 new audience tests. Local Chromium 1243 via `PW_CHROMIUM_PATH` (the same substitution as earlier local runs; not the pinned hosted build).

### 3.2 Load test (`scripts/audience-load.mjs`, `audience/load-test-60x10min.txt`)

**Setup.** 60 visitors from **one IP address**, joining at once, then acting concurrently for **10 minutes**:
- the feed, discovery and companions;
- posts, comments, likes;
- message requests;
- rewards sync;
- 5 elder–student booking journeys.

The server ran on this container, on a freshly built audience world.

| | Result |
|---|---|
| Joins | 60/60 in 0.4 s (join p95 268 ms) |
| Requests | 32 689 |
| **5xx or network errors** | **0** |
| Booking journeys | 5/5 confirmed |
| p95 latency | ≤ 223 ms for every operation; max 1.08 s (the feed late in the run) |
| 429 | 2 925: the app's existing **per-account** posting and messaging limits. The script posts every 0.5–3 s, far faster than people. |
| 409 | 123: duplicate message requests to the same person (the existing rule) |

**This is not a capacity claim for the VM.** It was measured on this container, not on the chosen server or over a Beijing network. Repeat it against the VM (runbook §5).

### 3.3 Presenter isolation

**In code:**
- The presenter configuration, routes, cookie, guards and rendering are unchanged unless `config.audience` / `session.audience` is set. Tested for the configuration and confirmed by the unchanged accepted suites.
- The audience instance uses its own directory and port, and never opens `data/` or `data-presentation/`.

**On the presenter laptop:** `C:\qzz-classroom` was not accessed.

## 4. Screenshots (`docs/release/audience/`)
- `zh-375-01…08`: welcome, generated identity, the four tutorial cards, 我的, a student's discovery.
- `en-1280-01…07`: the same flow in English, desktop.

## 5. Known limitations
- **L-AUD-1.** Sessions are in memory. A server restart logs every visitor out; they join again with a new account, and old accounts count toward the cap. No second credential was added, as required.
- **L-AUD-2.** Anyone who has the event code can join while admission is open, and the code can be passed on. Mitigation: close admission after the joining moment, and use the cap.
- **L-AUD-3.** The family journey ends before the relative's consent. Visits, settlement and reviews stay with the presenter.
- **L-AUD-4.** Visitor content is published under the existing screening and moderation rules, but there is **no moderator on the audience instance**. Prohibited content is still refused by the automatic screening. To remove anything else, close admission, stop the service and rebuild.
- **L-AUD-5.** The seeded requests are dated relative to the build time, so the build must be run on the day.
- **L-AUD-6.** Beijing reachability, HTTPS behaviour and VM performance are **unverified** (no VM exists).
- **L-AUD-7.** Fictional generated content (names, biographies) is Chinese in both languages, as is all stored fictional content in the app.
- Inherited: every finding and limitation in `CLAUDE.md` stays as recorded. The hosted Windows findings are untouched by this work, and no hosted CI was run (nothing was pushed).

## 6. Hosting recommendation (for owner approval)

**A Hong Kong-region server.**
- Alibaba Cloud Simple Application Server (about CNY 24–34 per month, limited daily stock), or Tencent Cloud Lighthouse HK (a few USD per month).
- Node 24 on loopback, Caddy for automatic HTTPS on a domain, firewall 22/80/443.
- No ICP filing is needed outside the mainland. Prices are indicative and must be confirmed in the console.

**Before buying, verify from Beijing** on mobile data and on the campus Wi-Fi. Use a trial or hourly instance.

**Steps after approval:** runbook §2–§4 (setup, day-of procedure, shutdown and secure deletion).

**Needs owner decisions:**
1. Provider and purchase.
2. A domain or subdomain.
3. Pushing the branch, or copying an offline archive, so the server can get the code.
4. The Beijing connectivity check.
