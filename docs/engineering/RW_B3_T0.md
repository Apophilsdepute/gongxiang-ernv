# RW-B3 T0 — EXT-003 presentation dataset (AUTH-RW-B3, 2026-12-06, Beijing time)

Recorded **before implementation**, as AUTH-RW-B3 §E requires. Basis: OD-RW-22 and `REWARDS_PLAN.md` §11 (EXT-003), S1-b (`RW_B1_T0.md` §5.4), CR-013 boundaries. Fictional classroom prototype only.

## 1. Scope

**In scope:** one operator-run **scenario builder** that fills a **separate presentation database** through the application's own HTTP API, plus clear labelling of that database while it is served.

- The builder starts the real application in-process on the presentation database. It sends every action as an ordinary API request, with one session per persona obtained through the OPS login and persona switch, and with the ordinary generation and viewer binding on rewards writes.
- Time moves only through the OPS demo clock (`/api/ops/clock`, forward only).
- Rewards are **earned** by the ordinary `/api/rewards/sync` reconciliation of real settlements, posts and comments. They are spent only through `/api/rewards/shop`.
- `serve` runs the ordinary server on the presentation database, in a presentation mode that only adds labels.

**Not in scope (unchanged):**

- fixture-v11 and its regression contents; the schema; migrations; the reset;
- every consent, authorization, booking, payment, moderation and rewards rule;
- checkout redemption; functional referral registration; real money;
- the artist's mascot art; comprehensive visual integration; deployment.

**Explicitly forbidden** (§E):

- direct database writes;
- fabricated journal grants or balance changes;
- constraint or guard bypasses (the builder holds no database handle at all for writes);
- simulated functions presented as real.

## 2. File allowlist

| File | Change |
|---|---|
| `src/presentation/dataset.ts` (new) | The scenario builder, over a request function: personas, scenarios, the summary |
| `src/presentation/cli.ts` (new) | CLI: `build` and `serve`, presentation directory only |
| `src/server/config.ts` | Optional `presentation` flag; `presentationConfig()` (directory `<root>/data-presentation`, a different default port) |
| `src/server/app.ts` | One public read-only route, `GET /api/demo-info` → `{ presentation_dataset: boolean }` |
| `src/client/screens/OPS.tsx`, `src/client/screens/D00.tsx` | The presentation-dataset banner (only when the flag is true) |
| `src/client/screens/Rewards.tsx` | The S1-b journey panel, labelled 演示 / demonstration (only when the flag is true) |
| `src/client/demoInfo.ts` (new) | One cached read of `/api/demo-info` |
| `src/client/i18n.ts`, `src/client/styles.css` | Strings (zh, en) and a scoped style |
| `package.json` | Two npm scripts (`presentation:build`, `presentation:serve`); no dependency |
| `.gitignore` | `data-presentation/` |
| `tests/integration/rw-b3-presentation.test.ts` (new) | Dataset tests (§5) |
| `tests/e2e/rw-b3.spec.ts` (new) | Label rendering, zh and en, 375 and 1280 |
| Governance documents and `docs/engineering/RW_B3_REPORT.md` | Records |

No accepted test is edited. If an accepted test needs a change, stop and report.

## 3. Scenarios (EXT-003)

**Personas:** only the seeded fictional personas. The population **cannot** be widened without account creation (EXT-002, not authorized), so the dataset enriches **activity**, not membership. This is a recorded limitation, not a decision to fabricate accounts.

**Timeline:** two Beijing weeks. W1 is the first Monday after the build day, and the weeks are Monday-based (as the rewards week rule is). The calendar dates therefore depend on the build day; the content and the rewards outcomes do not.

| # | Scenario | Flow (all accepted API operations) | Shows |
|---|---|---|---|
| S1 | Ten completed visits with 晨光同学 (小陈), on weekdays at 15:00 for 90 minutes. They alternate between 王阿姨 (for herself, public park, Haidian) and 李女士 (manager, for the accountless 李奶奶, at home, Xicheng) | profile proposal → companion accept → booking → venue → consent (her own, or the OPS simulated recipient consent for 李奶奶) → mock payment → clock to A → arrive → arrival decision (her own, or the OPS simulated arrival consent) → check-in → check-out → requester confirm → clock to E | M06/M07 history; both requester paths; final payout settlements |
| S2 | Community activity on visit days: posts and comments by several personas, within the rate limits and daily caps | `/api/community/posts`, `/posts/:id/comments`, likes | The feed; community earning |
| S3 | Reconciliation | `/api/rewards/sync` per persona | Earned points and growth: `first_settled`, `settled`, milestones (5 and 10), community and weekly grants; levels |
| S4 | Spending | `/api/rewards/shop` (coupons for the requesters; a cosmetic for 小陈), `/equip`, `/settings` (a goal; 小周 hides the badge) | The coupon wallet and its suggestion; the wardrobe; the goal; badge hiding |
| S5 | The S1-b referral journey | **No data.** A static panel in presentation mode only, labelled 演示 / demonstration | The two-stage journey, explicitly not a function |

**Not included:**

- an expired coupon (that would need about 91 demo days of clock advance);
- M10 reviews and favourites;
- new accounts (EXT-002).

## 4. Isolation, repeatability and reset

- **Directory:** the builder and `serve` use only `<project>/data-presentation`. They never open or create `<project>/data`, the regression or e2e databases, or any path given on the command line.
  - `build` refuses a non-empty directory that lacks the builder's marker file `PRESENTATION_DATASET.json`.
- **Rebuild:** first the **legitimate OPS reset** (`/api/ops/reset-intent`, then `/api/ops/reset`), which returns to the fixture and removes the dataset; then the scenarios.
- **Reset while serving:** the ordinary reset returns the presentation database to fixture-v11. It is the same reset as in the regression database.
- **Repeatability:** the outcomes are a function of the scenario script alone. Two builds give an identical summary (counts, balances, growth, levels and items per persona), apart from calendar dates and opaque ids.
- **Server:** loopback only, as always. `serve` uses a separate default port (8803) and its own `OPERATOR_PASSCODE` from the environment.

## 5. Requirement → test map

| Requirement | Test |
|---|---|
| Separate from the regression fixture | Build into a temporary root: `<root>/data` is never created; the e2e and regression code paths are unchanged |
| Legitimate flows only | The builder module has no database import (a static check); every step is an HTTP request whose status is asserted |
| Rewards earned, not seeded | Every journal row is `earn` from a real source row, or a `shop_*` spend from a purchase; balance = the journal sum; growth = the sum of the earns |
| Safeguards preserved | After the build, `verifyIntegrity` passes; one disallowed step is refused (a second purchase beyond the balance answers `insufficient_points`) |
| Coherent states | Ten settlements with outcome `payout`; each booking closed `completed`; coupons `available` with individual expiry |
| Reproducible | Two builds into two roots give identical summaries |
| Reset | After an OPS reset the database checksum equals a fresh fixture-v11 |
| Migration unaffected | The build uses an ordinary fixture-v11 open; the accepted migration tests are unchanged and run in the full suite |
| Refuses a foreign directory | `build` on a non-empty directory without the marker throws, and nothing changes |
| Labels: functional vs simulated | `/api/demo-info` is false on the ordinary server; in presentation mode the OPS and D00 banner and the S1-b panel render (zh, en; 375, 1280); none of them render otherwise |
| No mascot change | No file under the mascot asset paths is in the diff |

## 6. Open items for the owner (recorded, not decided here)

- **OD-RW-B3-1:** whether the presentation should also show M10 reviews and favourites (not built).
- **OD-RW-B3-2:** whether an expired coupon is wanted on presentation day (it needs about 91 demo days).
- EXT-002 (a wider population) stays unauthorized.
