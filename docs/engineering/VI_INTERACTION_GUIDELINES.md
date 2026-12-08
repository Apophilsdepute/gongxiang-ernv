# Visual integration: approved micro-interaction patterns and engineering guardrails (VI-MICRO-1)

**Status:** approved by the owner on 2026-12-08 (Beijing time) as supplementary guidelines for the visual integration batches after VI-1. **Accepted as ACC-VI-MICRO-1 at documentation commit `dca327d`**, with section D as nonbinding planning guidance.
- They are visual interaction improvements, not new functional features.
- This record authorizes no implementation by itself. Each pattern is introduced only within its relevant, separately authorized VI batch (VI-2 to VI-5).
- **VI-1 is not reopened** to add these effects. The VI-1 implementation `afc1bcd` is accepted (ACC-VI-1).

## A. Approved patterns (discretionary)

The patterns are optional. They are not to be applied to every screen.

1. **Asynchronous action feedback**
   - The sequence: button → loading spinner → success checkmark → normal state.
   - For suitable save, publish, update and reward actions.
   - The button keeps stable dimensions throughout.
2. **Slide to confirm**
   - Reserved for selected consequential actions.
   - It always keeps an accessible keyboard alternative and an ordinary confirmation alternative.
   - It never replaces an existing required consent, typed confirmation, authorization or safety mechanism (for example the typed `重置` reset confirmation).
3. **Invalid-code feedback:** a brief shake, only on an actual incorrect-code response from the server. Clear, localized error text is kept.
4. **Heart feedback**
   - A short pop animation for likes and favourites.
   - Optional subtle haptic feedback on supported devices. No repeated or excessive vibration.
5. **Copy feedback**
   - After a successful clipboard write, a checkmark and the localized "Copied" / "已复制" show for about one second, then the control returns to its original state.
   - A clipboard failure is reported honestly, never shown as success.
6. **Disabled-action explanations**
   - Wherever useful, say why an action is unavailable.
   - Prefer visible explanatory text or an accessible information control; never rely only on hover.
   - The reason comes from authoritative eligibility information from the server, not invented client-side rules.

## B. Engineering contracts (binding for every pattern)

Every asynchronous control faithfully represents the actual application state:

- no fabricated success feedback;
- no duplicate submissions caused by an animation;
- no weakening of the existing idempotency protections;
- no automatic retry of consequential requests;
- no change to the session-generation or expected-viewer protections;
- no stale success state after a persona switch, a reset or navigation (the identity-generation rules of M08 and later apply);
- pending, successful and failed states are cleared appropriately;
- the existing server error semantics are preserved;
- a disabled-action explanation never exposes private eligibility, moderation or enforcement information.

**Reduced motion:** under `prefers-reduced-motion: reduce`, nonessential movement is suppressed (the shake, pop, slide motion and spinner rotation), while equivalent textual and visual feedback stays. The VI-1 reduced-motion block already sets transition and animation durations to 0; a pattern must still convey its state without motion.

**Accessibility:** every control stays usable by keyboard, screen reader and ordinary touch. State changes are announced as text (for example through a live region), not only shown.

**Implementation:**
- No animation library without the owner's approval. Use existing browser APIs, CSS and the current Preact architecture.
- If an interaction needs a change outside the approved visual allowlist of its batch, STOP and request explicit authorization.

**Tests:** add focused tests for the asynchronous visual states where relevant:
- rejected requests;
- duplicate clicks;
- identity changes (persona switch, reset) during a pending action;
- reduced motion.

## C. Existing agreements remain binding

Visual integration does not authorize changes to:
- the backend, database, schema, migrations or the regression fixture;
- the consent, authorization, privacy and safety mechanisms;
- booking, visit, payment and settlement semantics;
- the rewards earning, spending and eligibility rules;
- moderation and enforcement;
- accepted functional tests;
- CI configuration, dependencies, execution budgets, workers or isolation settings.

**Also preserved:**
- All eleven historical hosted Windows failures and the separate unresolved concurrency findings (FC-B2-1, N51, L-M8-16, L-B2-2, the M05 exception) stay on record. No passing visual regression run may be presented as resolving them.
- No automatic hosted reruns, unauthorized pushes, merges or deployment.
- The artist's original artwork and all previously approved brand assets are preserved unmodified.
- Every batch acceptance gate and every asset-publication requirement stays binding, including the attribution and publication permission for the icon derivatives.

## D. Proposed placement (a planning note, not authorization)

| Pattern | Likely batch | Candidate screens |
|---|---|---|
| Asynchronous action feedback | VI-2 | bio save, post publish, profile and settings updates, rewards purchase |
| Slide to confirm | VI-2 (selected only) | only where the owner chooses; never the reset typed confirmation |
| Invalid-code feedback | VI-2 | the OPS passcode (referral registration is presentation-only, so not here) |
| Heart feedback | VI-2 / VI-3 | community likes, favourites |
| Copy feedback | VI-2 | the referral code (rewards) |
| Disabled-action explanations | VI-2 | the disabled rewards purchases, booking and request actions with server reasons |

The owner decides the exact placement within each batch's T0.
