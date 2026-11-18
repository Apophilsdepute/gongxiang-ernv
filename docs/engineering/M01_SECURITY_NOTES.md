# M01 security notes (final review, 2026-11-18)

## 1. Host-header allowlist (fixed in M01)

**Problem:** the server checked the request's Origin but not its Host. A malicious website could use **DNS rebinding**: its own domain name briefly resolves to `127.0.0.1`, so the browser sends requests from that site to the demo server. Those requests carry the attacker's host name (for example `Host: attacker.example:8787`) and a matching Origin, so they passed the Origin check.
- **Impact before the fix:** guest-level reads only. Operator actions still needed the passcode.
- **Lockout abuse:** the page could send 5 wrong passcodes and lock the real operator out for 15 minutes.

**Fix:** `allowedHostsOnly()` in `src/server/guards.ts` is the first check on **every** request (API and static files). It accepts only:
- **host name** `127.0.0.1` or `localhost`, case-insensitive, port always required, and
- **port:** the port the server is actually listening on, the configured port, or `5173`.

Port `5173` is the Vite dev server. Its proxy keeps the browser's Host (`changeOrigin: false`), so the existing Origin/CSRF check still compares the browser's real origin.

Anything else gets **421** `{"error":"host_not_allowed"}` before sessions, login or the lockout counter run. Rejected examples: `attacker.example:8787`, `localhost` with no port, `localhost:9999`, `127.0.0.1.evil.example:8787`, `0.0.0.0:8787`, `192.168.1.5:8787`, `[::1]:8787`.

**Tests:** `tests/integration/host.test.ts`
- allowed and rejected hosts
- raw HTTP rebinding attempts against a real server: API, static files, login with a matching Origin
- rebinding attempts no longer count toward the login lockout
- dev-proxy login still works while cross-origin is still 403

Also checked by hand with the real Vite proxy (200 same-origin, 403 cross-origin) and with curl against the real server (421 for a rebinding Host).

## 2. Dev-dependency advisory: picomatch ReDoS (not fixed; recorded)

| Item | Value |
|---|---|
| Advisory | [GHSA-fc5q-39xc-vjpf](https://github.com/advisories/GHSA-fc5q-39xc-vjpf) (npm advisory 1247710): "picomatch vulnerable to ReDoS through single-branch repeated extglobs" |
| Severity | High, CVSS 7.5, CWE-1333 (inefficient regular expression) |
| Affected range | `picomatch <= 4.0.7`, i.e. every published version; no patched release exists yet |
| Installed | `picomatch@4.0.7` and `picomatch@2.3.2` |
| Dependency chains | `vite@8.3.8 → picomatch@4.0.7`; `vite@8.3.8 → tinyglobby@0.2.17 → (fdir@6.5.0 →) picomatch@4.0.7`; `vitest@5.1.0 → picomatch@4.0.7`; `@preact/preset-vite@2.10.6 → @rollup/pluginutils@5.5.1 → picomatch@4.0.7`; `@preact/preset-vite@2.10.6 → @prefresh/vite@2.4.12 → @rollup/pluginutils@4.2.1 → picomatch@2.3.2` |
| All are | `devDependencies` (build and test tools) |
| In the running app? | **No.** `npm ls picomatch --omit=dev` is empty; the built client in `dist/client` contains no picomatch code; the server imports only Hono and `@hono/node-server`. |
| npm's suggested fix | `npm audit fix --force` would install `vitest@3.1.4`, a breaking **downgrade**. Not applied (needs owner approval and would not remove picomatch from Vite anyway). |

**Risk assessment: low for this project.**
- ReDoS needs an attacker to supply a crafted glob pattern. Here the patterns come only from the project's own config files (Vite, Vitest), written by the team.
- These tools run only on developer machines and in CI, never on the classroom server.
- Worst case: a stuck build or test process, not data exposure.

**CI:** CI audits production dependencies only (`npm audit --omit=dev --audit-level=high`): 0 vulnerabilities.

**Recheck when:** picomatch publishes a fixed version, or Vite / `@preact/preset-vite` update their dependency. Upgrading then is a separate change for owner approval.
