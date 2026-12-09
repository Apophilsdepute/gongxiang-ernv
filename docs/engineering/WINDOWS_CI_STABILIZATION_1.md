# Windows CI stabilization experiment 1 (AUTH-WINDOWS-CI-STABILIZATION-1)

2026-12-06 (Beijing time). **A controlled diagnostic experiment, not a fix.** The recurring Windows timing failures justify the experiment. They do **not** establish a root cause. **N51 stays a distinct, unresolved concurrency finding.**

## 1. Authorization and limits

- **Allowed tracked changes:**
  - `.github/workflows/ci.yml`, **windows-unit job only**:
    - the worker limit;
    - a non-sensitive runner-resource diagnostic step;
  - this documentation.
- **Prohibited:**
  - application, schema, fixture and test changes;
  - timeout increases or other timeout changes;
  - assertion changes, test exclusions, automatic test retries;
  - dependency updates; Linux or Windows smoke workflow changes;
  - disabling intentional concurrency inside tests;
  - logging credentials, environment secrets or private data.
- **One consolidated diagnostic checkpoint, then normal push CI.**
  - If any job fails, the evidence is preserved and work stops.
  - There is no automatic retry with another worker count, and no rerun or manual dispatch.
  - No further reruns of the four failed workflows are authorized.
- **What a pass can and cannot show:** one successful run does not show that the intermittent failures are permanently resolved.

## 2. The four Windows failures (all preserved; none waived)

All four are on documentation-only commits. Application code is identical to the accepted `f3c80e0`.

| # | Run / attempt (job) | Commit | Failing test | Result |
|---|---|---|---|---|
| 1 | `47618932775` attempt 1 | `b8edd1f` | `m08-concurrency.test.ts:58` N51, "reciprocal requests between the same pair…" | `expected 'thrown' to be 'incoming_request_pending'` (6 221 ms). **Unresolved concurrency finding**: not a timeout, not fixed, not diagnosed |
| 2 | `47620891166` attempt 1 (`145991482319`) | `25c1317` | `m08-migration.test.ts:232`, "an incoherent fixture-v7 database is refused before any backup" | timed out at its explicit 20 000 ms budget (ran 24 426 ms) |
| 3 | `47620891166` attempt 2 (`145998500141`) | `25c1317` | `m07-notifications.test.ts`, "after revocation the manager's notices for that booking disappear…" | timed out in 30 000 ms (37 002 ms) |
| 4 | `47625624188` attempt 1 (`146006323493`) | `7d34e97` | `m07-incidents.test.ts:167`, "awaiting_review: an urgent safety_concern incident that blocks; disputed: likewise; closed: post-settlement and inert" | timed out in 30 000 ms (40 431 ms) |

- **Every failing run:** Windows unit 2511/2512, and Linux passed.
- **Failure 3:** Linux was not re-executed.
- **Failure 4:** Windows smoke was skipped (push), as expected.

### 2.1 Timing evidence from the four Windows logs (default worker count; 30 s default budget)

Per-test timings for the four tests that have failed (× = failed in that run):

| Test | `47618932775` | `47620891166` a1 | `47620891166` a2 | `47625624188` |
|---|---|---|---|---|
| N51 (`m08-concurrency`) | **× 6 221 ms** | 800 ms | 656 ms | 776 ms |
| `m08-migration:232` | 4 764 ms | **× 24 426 ms** | 3 428 ms | 4 629 ms |
| `m07-notifications` revocation | 3 156 ms | 3 966 ms | **× 37 002 ms** | 3 905 ms |
| `m07-incidents:167` | 3 301 ms | 3 673 ms | 3 330 ms | **× 40 431 ms** |
| **Suite duration** | 629.33 s | 758.45 s | 643.80 s | 801.81 s |

File durations:

| File | `47618932775` | `47620891166` a1 | `47620891166` a2 | `47625624188` |
|---|---|---|---|---|
| `m08-migration` | 37.1 s | 73.8 s | 37.1 s | 65.1 s |
| `m07-incidents` | 21.5 s | 61.6 s | 18.8 s | 63.3 s |
| `m08-concurrency` | 16.5 s | 8.3 s | 6.8 s | 7.6 s |
| `m07-notifications` | 15.4 s | 18.3 s | 50.6 s | 17.8 s |

**Pattern (observation, not a diagnosis):**
- Each timeout is a test that normally takes about 3–5 s, running roughly 7–12 times longer in one run. No test fails twice.
- The slowest suites (758 s and 802 s) are also the runs with the longest `m08-migration` and `m07-incidents` files.
- This fits competition for the runner's CPU or disk between test files that run at the same time. It does not prove it.
- N51 failed with a wrong outcome, not a timeout, so it is not explained by this pattern.
- The earlier runs did not record the runner's CPU count or the effective worker count. The Vitest default (below) would give 3 workers on a 4-CPU runner; that value is **inferred, not recorded**.

## 3. Pre-change verification

### 3.1 Worker control in the pinned Vitest

- **Version:** `vitest` 5.1.0 (exact pin in `package.json` and `package-lock.json`); the default pool is `forks`.
- **`vitest --help`** lists `--maxWorkers <workers>`: "Maximum number or percentage of workers to run tests in".
- **Run-mode default** (`getDefaultMaxWorkers`): `max(availableParallelism() − 1, 1)`. An explicit number is used as given.
- **What it limits:** how many test **files** run at once. Inside a file, tests still run sequentially; nothing about any single test changes.
- `vitest.config.ts` sets no pool or worker options, so the CLI flag is the only worker setting.

### 3.2 Intentional concurrency inside tests is unaffected

Every concurrency suite creates its racers **inside the test**:
- they are `node:worker_threads` `Worker`s;
- each opens its own SQLite connection;
- they are released together from a `SharedArrayBuffer` / `Atomics` barrier.

The suites are `m08-concurrency` (N51–N53, N55), `bookings-concurrency`, `bookings-http-concurrency` (FC-B2-1), `proposals-concurrency`, `m07-concurrency`, `m07-b2-concurrency`, `m07-moderator-concurrency`, `m08-booking-concurrency`, `m09-race` and `m10-b2-race`.

These worker threads are spawned by the test itself, inside its Vitest fork. They are not Vitest workers, so `--maxWorkers` neither limits nor serializes them. The number of racers, the barrier, `BEGIN IMMEDIATE` and every assertion are unchanged. No file outside `ci.yml` changes.

### 3.3 Local check (Linux container; not Windows evidence)

Run on a disposable worktree of `7d34e97`: 4 logical CPUs (`availableParallelism` 4, Vitest default 3), 16 GiB.

| Command | Result | Duration |
|---|---|---|
| `npm test -- --testTimeout=30000` (Vitest default, 3 workers here) | 2512/2512, 139 files | 105.71 s |
| `npm test -- --testTimeout=30000 --maxWorkers=2` | 2512/2512, 139 files | 143.57 s |

Fewer workers means fewer files at once, so the total wall-clock time is expected to **rise** on Windows too (here about 1.36×). That is the accepted cost of the experiment. Per-test budgets are unchanged and apply to each test, not to the suite.

The same four tests passed locally in 112–436 ms. A local Linux run says nothing about Windows timing; it only shows that the flag is accepted and that the suite is complete and green with it.

## 4. The change (windows-unit only)

- **Before:** `npm test -- --testTimeout=30000`
- **After:** `npm test -- --testTimeout=30000 --maxWorkers=2`
- **Diagnostic step:** "Runner resources (diagnostic)", before the test step. It prints only:
  - the OS release and architecture;
  - the CPU model and logical CPU count, and `availableParallelism`;
  - the Vitest run-mode default derived from it, and the explicit `effectiveMaxWorkers` (2);
  - total and free memory, and the Node version.
- **Unchanged:**
  - the 30 s default (AUTH-M07-B2-CI-3) and every explicit per-test budget, including the 60 s race budgets and the 20 s budget of `m08-migration:232`;
  - the Linux job; the Windows smoke job; the build step.

## 5. Expected outcome and how the result is recorded

- **Expected:**
  - Linux: typecheck, Vitest 2512/2512, build, audit and Playwright 476/476;
  - Windows unit: typecheck, Vitest 2512/2512 and build;
  - Windows smoke: skipped (push).
- **What is recorded:** the run's results, the runner resources, the effective worker count, the total suite duration and the four tests' timings. They are reported to the owner against §2.1.
- **What a pass would support:** at most a narrowly scoped classroom CI policy change, which is a separate owner decision. It would not establish a root cause, would not resolve N51, and would not show the intermittent failures permanently resolved.
- **Binding throughout:** FC-B2-1, N51, L-M8-16, B1-L10, L-B2-2, CR-012, CR-013's classroom-only boundary and all inherited limitations.

## 6. Result and disposition (ACC-WINDOWS-CI-STABILIZATION-1: experiment CLOSED, UNSUCCESSFUL)

**Owner disposition (2026-12-06, Beijing time):**
- The experiment is recorded as **unsuccessful**.
- The two-worker configuration has not shown sufficient effectiveness. Its failure neither establishes nor excludes any particular root cause.
- N51 stays a distinct, unresolved concurrency finding. FC-B2-1 and every inherited limitation stay open.

### 6.1 Evidence (preserved exactly)

- **Checkpoint:** `f13c403` (`f13c403b08145c42c728e7191f98a72cbba6ddfe`).
- **Run:** push CI `47628107150`, attempt 1.

| Job | Result |
|---|---|
| Linux (`146014133016`) | **Passed**: typecheck; Vitest **2512/2512** (109.71 s); build; audit 0 vulnerabilities; Playwright **476/476** |
| Windows unit (`146014133156`) | **Failed**: typecheck passed; Vitest **2511/2512** (760.29 s); **build not executed** (skipped after the failed test step) |
| Windows smoke | Skipped (push), as expected |

**The failure:**
- `tests/integration/m07-revocation.test.ts:133`, "the eight required composed-revocation cases (AUTH-M07-B2 §9) › 7: revoking generation B leaves a historical generation-A booking untouched (generation-specific binding)".
- "Test timed out in 20000ms" at the test's **explicit 20 s budget**. The reported duration was **25 651 ms**.
- This is a timeout, not an assertion failure.
- In the same file, case 6 passed in 17 019 ms. The file took 56 202 ms (18.8–30.7 s in the four earlier runs).

**Runner resources (diagnostic step):**
- `win32 10.0.26100`, x64, Windows Server 2025 (image `windows-2025-vs2026`);
- AMD EPYC 9V74, **4 logical CPUs** (`availableParallelism` 4; Vitest run-mode default 3);
- **effective workers: 2** (explicit);
- 16 379 MiB total and 13 476 MiB free memory; Node v24.22.3.

### 6.2 Complete timing comparison (Windows; ms unless marked; × = failed)

| | `47618932775` | `47620891166` a1 | `47620891166` a2 | `47625624188` | `47628107150` (2 workers) |
|---|---|---|---|---|---|
| Suite | 629.33 s | 758.45 s | 643.80 s | 801.81 s | 760.29 s |
| N51 (`m08-concurrency`) | × 6 221 | 800 | 656 | 776 | 672 |
| `m08-migration:232` | 4 764 | × 24 426 | 3 428 | 4 629 | 2 542 |
| `m07-notifications` revocation | 3 156 | 3 966 | × 37 002 | 3 905 | 3 052 |
| `m07-incidents:167` | 3 301 | 3 673 | 3 330 | × 40 431 | 2 163 |
| `m07-revocation` case 7 | 2 355 | 2 929 | 2 623 | 3 107 | × 25 651 |
| `m07-revocation` file | 19.3 s | 30.7 s | 18.8 s | 24.2 s | 56.2 s |

### 6.3 The historical Windows failures (all preserved; none waived)

1. `47618932775` (`b8edd1f`): N51, a wrong outcome (`'thrown'`), an unresolved concurrency finding.
2. `47620891166` attempt 1 (`25c1317`): `m08-migration:232`, a timeout at its explicit 20 s budget.
3. `47620891166` attempt 2 (`25c1317`): the `m07-notifications` revocation test, a timeout at 30 s.
4. `47625624188` (`7d34e97`): `m07-incidents:167`, a timeout at 30 s.
5. `47628107150` (`f13c403`, `--maxWorkers=2`): `m07-revocation:133` case 7, a timeout at its explicit 20 s budget.
6. `47644313637` (`a452e3e`, documentation checkpoint; job `146065608313`; recorded under AUTH-RW-B2 §C): `m08-concurrency.test.ts:121:176` "eight parallel sends…", an **assertion failure, not a timeout**. Workers 0, 2, 3, 4, 5 and 6 returned `{error: 'thrown', message: 'database is locked'}`; Windows 2590/2591, suite 639.00 s; Linux passed. Recorded under **L-M8-16**, distinct from N51 and FC-B2-1. Not rerun. Under §6.5 item 5 it needs investigation, not a timing exception: the bounded read-only investigation is `RW_B2_REPORT.md` §2. **Open**; a disposition is required before any final merge or deployment.
7. `47667800998` (`20ff0ac`, the RW-B2 implementation; job `146139676136`): the **same** test, `m08-concurrency.test.ts:121:176` "eight parallel sends…", an **assertion failure, not a timeout**. Workers 0, 1, 2, 3, 6 and 7 returned `{error: 'thrown', message: 'database is locked'}`; workers 4 and 5 succeeded. Windows 2610/2611, suite 638.79 s, file 18 571 ms; Linux passed; smoke skipped (push). Recorded under **L-M8-16**, distinct from N51 and FC-B2-1. Not rerun; no manual dispatch. **Open**, with the sixth (`RW_B2_REPORT.md` §2).
   - *Diagnostics:* `tests/support/m08-race-worker.ts` now reports the SQLite error code, stage (acquisition or commit), frame and elapsed time on any throw (`RW_B2_REPORT.md` §3.3). Test support only; no policy or budget change.
8. `47672528493` (`788f6c7`, the consolidated RW-B2 checkpoint; job `146154714036`): **a different test**, `proposals-concurrency.test.ts:148:59` "ten parallel creates by the same companion produce exactly one proposal" (6 664 ms; file 21 626 ms). It is an **assertion failure, not a timeout**: `results.every((r) => r.message === undefined)` was false, so at least one worker threw. **The thrown message is not in the log.** This test's assertion prints no detail, and its worker (`tests/support/race-worker.ts`, not the instrumented M08 worker) records only `message`. Windows 2614/2615, suite 727.84 s; Linux passed; smoke skipped (push). The instrumented `m08-concurrency` file passed in this run (8 684 ms), so no new `diag` output exists. Recorded under the Windows concurrency limitations (L-M8-16 / B1-L10 class). The cause is unconfirmed; no link to N51 or FC-B2-1 is established. Not rerun; no manual dispatch.
9. `47674624042` (the single authorized manual dispatch on `788f6c7`, AUTH-RW-B2-FINAL-EVIDENCE; job `146161431954`): the **ninth hosted Windows failure, containing two failed tests**. Windows **2613/2615** (145/146 files), suite 615.38 s. Both are in the accepted `bookings-http-concurrency.test.ts` (FC-B2-1): concurrent Path A booking creation returned `[201, 500]` instead of `[201, 409]`; concurrent Path B payment with the same key, run 1, returned HTTP 500 `server_error` instead of 200. **Renewed evidence under FC-B2-1; not a timeout; the underlying exceptions are unknown.** No proven connection to L-M8-16 or to the eighth (M05) failure is claimed. The failed tests neither show that duplicate charges or corrupted data occurred nor prove their absence. Linux passed (Vitest 2615, Playwright 508, audit 0); Windows smoke passed 46/46. Not rerun.
10. `47682222928` (push on `232fd4f`; RW-B3 tested code `8017baa`; job `146185678056`): the **tenth hosted Windows failure, containing two failed tests**. Windows **2624/2626** (145/147 files), suite 804.77 s. **Both are timeouts; neither reported a functional assertion failure.** (a) The accepted `m08-migration.test.ts:213` ("a leftover, empty but differently shaped M08 table aborts the upgrade unchanged"): 21 870 ms against its explicit 20 s budget (L-B2-2). (b) The new RW-B3 test `rw-b3-presentation.test.ts:156` ("a build that fails part-way leaves a building marker…"): 63 948 ms against its 60 s budget; it held a partial and a full dataset build, and single builds took 22–28 s on that runner. Linux passed (Vitest 2626, Playwright 516); smoke skipped on push. Not rerun; no budget, worker or database-policy change. Disposition of (b) under AUTH-RW-B3 final corrections: the test's design was corrected (the injected refusal moved to the first proposal, so it holds one full build like its siblings); its 60 s budget is unchanged. `bookings-http-concurrency` printed stderr in this run but passed.
11. `47694504147` (push on `7889dd1`; RW-B3 accepted code `7c05659`; job `146224300861`): the **eleventh hosted Windows failure**. Windows **2634/2635** (146/147 files), suite 705.86 s. The sole failure is the accepted `m08-migration.test.ts:232` ("an incoherent fixture-v7 database is refused before any backup"): a **timeout**, 20 811 ms against its unchanged 20 000 ms budget (L-B2-2 class); no functional assertion failure. All 20 RW-B3 tests passed. Linux passed (Vitest 2635, Playwright 516); smoke skipped on push. Not rerun; no budget, worker or database-policy change. Disposition (ACC-RW-B3, 2026-12-07): a narrowly scoped timing exception for continued fictional classroom development, based on the owner's physical Windows evidence; not a general CI waiver. *Record reconstructed from the owner's evidence; see `RW_B3_REPORT.md` §8.*
12. `48016335870` (push on `234e731`, the consolidated VI-1 push; job `147306177322`): the **twelfth hosted Windows failure**. Windows **2641/2642** (147/148 files), suite 750.98 s. The sole failure is the accepted M05 `proposals-concurrency.test.ts:150` ("ten parallel creates by the same companion produce exactly one proposal"), the same test as the eighth failure: an **assertion failure, not a timeout**. The RW-B2 worker instrumentation captured the exceptions for the first time: **9 of 10 workers** threw `database is locked` (`ERR_SQLITE_ERROR`, errcode 5) at stage `begin`, phase acquisition (`src/store/db.ts:746`), 2914–3056 ms after the barrier release; worker 7 did not throw. Linux passed (audit 0; Vitest 2642/2642; Playwright 540/540); smoke skipped on push. No application code changed since the accepted RW-B3 code apart from the VI-1 client styling, assets and documentation. Not rerun; no budget, worker, busy-timeout or database-policy change. This is evidence, not a confirmed diagnosis.
13. `48075738115` (push on `536966d`, the consolidated VI-2B push; job `147510111981`): the **thirteenth hosted Windows failure**. Windows **2641/2642** (147/148 files), suite 893.97 s. The sole failure is the accepted RW-B3 `rw-b3-presentation.test.ts:125` ("rebuilds in place through the OPS reset first, with the same outcome"): a **timeout**, 64 351 ms against its unchanged 60 000 ms budget; no functional assertion failure. On the same runner a single full presentation build took 31–34 s (the other RW-B3 tests, all passed); on Linux this test took 1 095 ms. L-B2-2 class; the same file as the second timeout of the tenth failure (a different test). Linux passed (audit 0; Vitest 2642/2642, 143.67 s; Playwright 688/688, 15.9 min); smoke skipped on push. No server, store, domain or test change since the accepted RW-B3 code apart from the VI client work and its new tests. Not rerun; no budget, worker, busy-timeout or database-policy change. Evidence only; the cause is not established.
14. `48159033740` (push on `5e3efc6`, the consolidated ACC-VI-2E push; job `147806224805`): the **fourteenth hosted Windows failure**. Windows **2640/2642** (146/148 files), suite 659.15 s; the build step was skipped. Two failures, **both timeouts against unchanged explicit 20 000 ms budgets; no functional assertion failed**: the accepted `m08-migration.test.ts:162` ("fault at afterCreateTables: live database identical, verified backup kept, the next start upgrades", 27 312 ms) and the accepted RW-B1 `rw-watermark.test.ts:121` ("reset: the seeds are reinserted first … VACUUM INTO and reopen preserve it", 24 510 ms). L-B2-2 class; the M08 migration file also timed out in the tenth and eleventh failures (different tests). Neither file nor any server, store, domain or test support file changed since VI-1 (client work only). Linux Vitest passed 2642/2642 (142.87 s); Linux Playwright failed separately (two English mobile overflow failures caused by the VI-2E header badge; `VI_2E_REPORT.md` §10, not a Windows finding); smoke skipped on push. Not rerun; no budget, worker, busy-timeout or database-policy change. Evidence only; the cause is not established.
15. `48259157413` (push on `de36743`, the consolidated ACC-VI-3 push; job `148148310452`): the **fifteenth hosted Windows failure**. Windows **2658/2659** (150/151 files), suite 683.34 s. One failure, **a deterministic functional assertion, not a timeout and not a concurrency finding**: the VI-3A `tests/unit/vi3-assets.test.ts:73` (added at `7e1ea38`, accepted with VI-3A) compares `path.relative()` output with forward-slash paths and receives `src\client\index.html` on Windows. It is a defect in the test's path handling, introduced by VI-3A and missed because VI-3A's local runs were Linux-only; the application is not affected. Linux passed: audit 0, Vitest 2659/2659 (101.36 s), Playwright **922/922** (19.6 min); smoke skipped on push. Not rerun or fixed; a one-line correction (normalize separators before comparing) needs owner authorization because the test is accepted (`VI_4_T0.md` §9). **Update (2026-12-09):** the owner classified it as a deterministic test-portability defect, distinct from the earlier timing and concurrency findings, and authorized the one-line correction (AUTH-VI-3-PORTABILITY-FIX-1). It is applied locally in `cf4583b`, with focused verification only; it is **not yet verified on hosted Windows** and is not pushed. Every other failure in this list stays as recorded (`VI_4_T0.md` §10.2).
16. `48336386260` (push on `6d6157b`, the single final consolidated push authorized by ACC-VI-5; job `148418498966`): the **sixteenth hosted Windows failure**. Windows **2664/2668** (149/153 files), suite **1045.15 s** (725.09 s on the last green run, `48280300338`). Four failures:
    - **(a)–(c) are timeouts against unchanged budgets, with no functional assertion failing:**
      - (a) the accepted RW-B3 `rw-b3-presentation.test.ts` part-way rebuild test: 103 954 ms against 60 s (the whole file took 236 s; locally the test takes about 1.1 s, both with and without the VI-5 dataset change S7);
      - (b) the accepted `migration.test.ts` MIG-10: 68 761 ms against 30 s;
      - (c) the accepted M07 `m07-api.test.ts` N33: 62 850 ms against 30 s.
      - L-B2-2 class. VI-5 changed no server, store, domain, migration or test-support file; S7 adds seven ordinary API calls to the dataset build and no measurable time.
    - **(d) a genuine defect, not a timing finding:** the accepted `repo-hygiene.test.ts` ("no non-empty OPERATOR_PASSCODE value in any tracked file") rejected the new `docs/release/CLASSROOM_RELEASE.md`, which showed the passcode variable followed by an angle-bracket placeholder. The same failure is on Linux.
    - Linux: audit 0; Vitest **2667/2668** (the same hygiene failure only; 116.56 s); **Playwright did not run** (the Vitest step failed first). Smoke skipped on push.
    - Not rerun or dispatched. (d) is corrected locally (the passcode is read with `Read-Host`, as in the earlier runbooks), and full Vitest passes 2668/2668 locally. It is **not pushed**: the single authorized push is used. Evidence only; the cause of (a)–(c) is not established.

### 6.4 Workflow restoration

- The Windows unit command is restored to `npm test -- --testTimeout=30000`, with the Vitest default worker count.
- The non-sensitive runner-resource step is retained. It now reports the effective worker count as the Vitest run-mode default (`availableParallelism − 1`).
- No other workflow, timeout, assertion, exclusion, retry or dependency change. No further standalone CI experiment.
- The restoration and this disposition are a **local commit**, pushed with the next authorized RW-B1 push and not run through a standalone documentation-only CI cycle (AUTH-RW-B1 §B).

### 6.5 Hosted Windows failure procedure under AUTH-RW-B1 (binding)

1. Preserve the exact failure and stop at the verification gate. Do not rerun automatically.
2. Classify the failure as one of:
   - an execution timeout;
   - an assertion failure;
   - an unexpected exception;
   - a database error;
   - a security failure.
3. **Timeout only:**
   - prepare a reproducible owner-run Windows procedure in a new isolated sandbox at the exact implementation SHA;
   - it runs typecheck, the complete Vitest suite with the same execution budgets, and build, and specifically reproduces the affected test;
   - the full result and environment are recorded.
4. **Never represent local Windows evidence as a hosted CI pass.** Substituting acceptance evidence needs a separate explicit owner decision.
5. **Any other failure class** (assertion, exception, functional regression) requires investigation, not a timing exception.
