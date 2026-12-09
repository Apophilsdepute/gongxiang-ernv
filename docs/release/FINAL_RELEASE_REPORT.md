# Final classroom release report — 青助助 / Qingzhuzhu (AUTH-CLASSROOM-RELEASE, 2026-12-09, Beijing time)

A fictional classroom prototype. It runs on one operator-controlled laptop, on loopback only, with fictional data and simulated transactions. This is not a public release, not production readiness and not a security certification.

**Status: prepared, NOT yet accepted.** Hosted CI on `6d6157b` failed (§2). AUTH-CLASSROOM-RELEASE-FINAL-PUSH (2026-12-09) accepted the guide correction and authorized a second push; its CI result, the corrected release commit and the rebuilt package are in §8. Final release acceptance needs successful hosted verification (§2, not yet achieved) and the owner's physical-device checks (`OWNER_CHECKLIST.md`). **None of the physical checks has been performed or is claimed.**

## 1. Release commit

| | |
|---|---|
| Release commit (`<RELEASE_SHA>`) | `6d6157bb9b7b3831e5483a6f24902cc63a99f927` |
| Short SHA (`<SHORT_SHA>`) | `6d6157b` |
| Branch | `claude/nice-wright-j9l9zl` (pushed; `main` unchanged) |
| Push | the single authorized final push, `87f449a..6d6157b` |
| Commits in the push | `a4060f0`, `6b10eed`, `d342edc`, `c24230d`, `d79c27a` (VI-5, accepted under ACC-VI-5) and `6d6157b` (the release records) |
| Previous accepted commit | `87f449a` (ACC-VI-4R); not the preferred rollback: it contains the publishing-dialog defect |

**Checks made before the push:**
- **Ancestry:** `origin/claude/nice-wright-j9l9zl` was `87f449a`, an ancestor of the release commit; a fast-forward push.
- **Working tree:** clean.
- **Asset integrity:** the asset tests (`vi1-assets`, `vi3-assets`, `vi3d-fix1-assets`) and `vi5-plural` passed 22/22. No PSD, studio HTML, handoff archive or design reference is in the change.
- **Changed files since `87f449a`, outside `docs/`:**
  - client: `App.tsx`, `PublishSheet.tsx`, `i18n.ts`, `MediaAuth.tsx`, `NotificationCenter.tsx`, `styles.css`;
  - `src/presentation/dataset.ts` (S7 conversation, built through the ordinary API);
  - two new test files;
  - `CLAUDE.md`, `START_HERE.md`.
  - No server, store, domain, schema, fixture, migration, dependency or CI change.

## 2. Hosted CI (normal, once; no rerun or dispatch)

**Run `48336386260`** (push, head `6d6157b`, attempt 1): **FAILURE.** The hosted verification required for final release acceptance has therefore **not** been achieved.

| Job | Result | Expected |
|---|---|---|
| linux | audit 0; Vitest **2667/2668**; **Playwright not run** (the Vitest step failed first) | Vitest 2668; Playwright 954 passed, 20 skipped |
| windows-unit | Vitest **2664/2668**, suite 1045.15 s | Vitest 2668 |
| windows-e2e-smoke | skipped on push (by configuration) | — |

**1. A genuine defect, in this release's own documentation (both operating systems).**
- The accepted `repo-hygiene.test.ts` forbids a passcode variable followed by any value in a tracked file.
- The new `CLASSROOM_RELEASE.md` §3 showed that variable followed by an angle-bracket placeholder.
- **Corrected** locally, following the earlier runbooks: the passcode is now read with `Read-Host`.
- Verified locally: the hygiene test passes 5/5, and full Vitest passes 2668/2668.
- The application is not affected. **Not pushed:** the single authorized push is used.

**2. Three Windows timeouts.** These are the sixteenth hosted Windows failure, in the L-B2-2 class. Each is an accepted, unchanged test, and no functional assertion failed:

| Test | Time | Budget |
|---|---|---|
| RW-B3 part-way rebuild | 103 954 ms | 60 s |
| `migration.test.ts` MIG-10 | 68 761 ms | 30 s |
| M07 `m07-api.test.ts` N33 | 62 850 ms | 30 s |

- The runner was slow: the suite took 1045 s, against 725 s on the last green run.
- VI-5 changed no server, store, domain, migration or test-support file. Locally, the RW-B3 test takes about 1.1 s both with and without the VI-5 dataset change.
- Recorded in `WINDOWS_CI_STABILIZATION_1.md` §6.3 item 16. The cause is not established. This is not claimed to be resolved, and it is not waived.

**Consequence.** Hosted CI has not been run on a commit that contains the documentation correction. **A second push of that correction, and its one hosted CI run, need owner authorization.**

Preserved:
- the earlier hosted Linux publishing-dialog failure `48317812901` (946/948), corrected in `d342edc`;
- the local regression evidence on the final application code: typecheck, build and audit 0; Vitest 2668/2668; Playwright 954 passed, 0 failed, 20 skipped; presentation dataset 20/20 (`docs/engineering/VI_5_REPORT.md` §4).
- The application code is unchanged since that local run. Only documentation changed afterwards.

## 3. Installation

Full steps, with exact Windows PowerShell commands: **`docs/release/CLASSROOM_RELEASE.md`.** Replace `<RELEASE_SHA>` and `<SHORT_SHA>` there with the values in §1.

- **Prerequisites:** Node.js 24 (≥24.15 <25), Chrome, about 500 MB free.
- **A. From GitHub:** clone into the new folder `C:\qzz-classroom`, then `git checkout --detach 6d6157bb9b7b3831e5483a6f24902cc63a99f927`, `npm ci`, `npm run build`.
- **B. From the offline package** (no internet needed): see §4.
- **Both paths:**
  - create `.env.local` with `DEMO_MODE=1` and a new operator passcode (never committed). Use the corrected §3 of the guide in this report's commit; the copy at `6d6157b` and in the package works too, but it prints a placeholder line that the hygiene test rejects;
  - `npm run presentation:build`, then `npm run presentation:serve`;
  - open `http://127.0.0.1:8803` in Chrome; stop with Ctrl+C.
- **Reset and rebuild:** stop, then `npm run presentation:build` (it resets first), then serve again (§5 of the guide).
- **Recovery and rollback:** prefer reinstalling the final verified offline package into a new folder (§7 of the guide). `87f449a` contains the known publishing-dialog defect (`48317812901`, corrected in `d342edc`) and is a last resort only. No schema changed, so no migration is involved.

## 4. Offline recovery package

| | |
|---|---|
| File | `qzz-classroom-6d6157b.zip` (7.7 MB; delivered with this report, not committed) |
| SHA-256 | `b5cb05d5e9e6c8049c8e216891f5d350a8912cdf20a72b336dac0beea8576a7c` |
| Contents | source at `6d6157b` (`git archive`); the built client `dist/`; production `node_modules` only (`hono`, `@hono/node-server`, `preact`; pure JavaScript, no native binaries); `RELEASE.txt` |
| Excluded | data folders; the engineering screenshot folders (in the repository); the walkthrough media (delivered separately) |

Files sit at the zip root, so `Expand-Archive … -DestinationPath C:\qzz-classroom` gives `C:\qzz-classroom\RELEASE.txt`, as the guide expects.

**Verified here (Linux container, Node 22.23.5):**
- extracted into an empty folder;
- created `.env.local`;
- ran `npm run presentation:build` with no `npm ci` and no build: it succeeded;
- ran `npm run presentation:serve`: `/` answered 200, `/api/demo-info` answered `{"presentation_dataset":true}`, a bundled script answered 200, and the server listened on `127.0.0.1` only;
- stopped the server: it was no longer reachable.

**Not verified:** `Expand-Archive` and the package on Windows with Node 24. These are the owner's checklist §1 and §9.

## 5. Presentation walkthrough

- **Script:** `docs/engineering/VI_5_REPORT.md` §10 (about 10 minutes, 1280 px; Chinese, then English).
- **Backup screenshots:** `docs/release/walkthrough/zh/` and `walkthrough/en/`, 18 each. They cover:
  - the demo entry and 小陈's 我的;
  - the community, and the photo posts on 小陈's profile;
  - the messaging split pane;
  - rewards and the wardrobe;
  - the full booking and consent journey: 再次预约 → acceptance → 发起预约 → meeting place → arrival consent and simulated payment → arrival → check-in and check-out → 确认完成;
  - 李女士's family view, the moderator queue and the language switch.
- **Backup recordings:** `docs/release/walkthrough-zh.mp4` and `walkthrough-en.mp4`, 72 s each. These are screenshot slideshows (4 s per screen), not live screen recordings.
- All screens come from the real application running on the presentation dataset; nothing is mocked.

## 6. Outstanding limitations

- **Physical checks not performed:**
  - starting the application on the owner's laptop, Chrome, persona switching, booking and consent, messaging, rewards and wardrobe;
  - **mascot playback** (VI5-3-1…6: no one has yet watched the motion play);
  - projector readability, reset and recovery;
  - phones, tablets, screen readers and virtual keyboards.
  - All are in `OWNER_CHECKLIST.md` and `docs/engineering/VI_5_DEVICE_CHECKLIST.md`.
- **Cross-browser:** only Chromium, locally and in CI.
- **Loopback only:** one laptop; a phone cannot connect (by design and scope).
- **Historical hosted Windows failures:** fifteen runs, accepted as documented limitations for the controlled classroom demonstration only (ACC-VI-5). Every unresolved finding stays open: FC-B2-1, N51, L-M8-16, L-B2-2 and the M05 exception. This is not a concurrency-resolution claim, a general CI waiver or a public-release approval.
- **Recorded under the design freeze, not changed:**
  - the wardrobe's temporary placeholder note (`rw.wear.placeholderNote`); the six wardrobe artworks are still outstanding;
  - the frozen fixture copy (checksum-bound);
  - unused i18n keys that still name milestones (not rendered).
- **Content:** the photographs are AI-generated and labelled; OD-M9-42 stays open.
- **Governance:** CR-012 is open. Independent human review has not been performed; it is required before any real public operation. Every inherited limitation and agreement in `CLAUDE.md` still binds.

## 7. Next

1. Owner decision on the documentation-correction push (§2), and its one hosted CI run.
2. The owner runs `OWNER_CHECKLIST.md` (sections 1–9) on the classroom laptop and projector.
3. Final release acceptance, a separate owner decision.

Not authorized: a merge or any change to `main`; public hosting, real payments or real users; new features, fixture migrations, refactoring or design batches; reruns or dispatches.

## 8. Second push (AUTH-CLASSROOM-RELEASE-FINAL-PUSH, 2026-12-09)

- **Owner decision:**
  - the release-guide correction is accepted;
  - the original CI failure stays on record, including the hygiene failure and all three Windows timeouts;
  - the sixteenth hosted Windows failure is recorded without claiming its cause is resolved;
  - one normal hosted CI run; no change to accepted tests, timeout budgets, worker counts or database settings;
  - another historical timing failure is recorded and reported, with no rerun cycle.
- **Added to this push:**
  - the rollback guidance: prefer the offline package; `87f449a` is a last resort;
  - a PowerShell note: use `npm.cmd` if scripts are disabled;
  - checklist step 1.0 (the Node 24 version);
  - the walkthrough media inside the offline package.
- **Hosted CI, the corrected release commit and the package SHA-256:** recorded in the delivered copy of this report, after the run completes.
