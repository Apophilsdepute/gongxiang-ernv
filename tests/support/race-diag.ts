// Concurrency-test diagnostics (test support only; AUTH-RW-B2-FINAL-CORRECTIONS-AND-CONCURRENCY-DIAGNOSTICS §D and
// AUTH-RW-B2-FINAL-EVIDENCE §B). Shared by the M08 and M05 race workers. It never changes an outcome: a worker calls
// it only after an operation has already thrown, and only to describe that exception.
import { readFileSync } from 'node:fs';

// ---- Diagnostics ----------------------------------------------------------------------
// Which transaction statement threw is read from the top stack frame in src/store/db.ts, matched against the lines of
// that file that execute BEGIN IMMEDIATE, COMMIT or ROLLBACK (located when the worker starts, never hard-coded).
// Node's type stripping preserves line numbers. "acquisition" means the write lock was not obtained (BEGIN
// IMMEDIATE); "commit" means the transaction ran but could not be committed. Anything else is reported as such.
type Stage = 'begin' | 'commit' | 'rollback' | 'other' | 'unknown';
function stageLines(): Map<number, Stage> {
  const m = new Map<number, Stage>();
  try {
    readFileSync(new URL('../../src/store/db.ts', import.meta.url), 'utf8')
      .split('\n')
      .forEach((line, i) => {
        if (!line.includes('db.exec(')) return;
        if (line.includes("'BEGIN IMMEDIATE'")) m.set(i + 1, 'begin');
        else if (line.includes("'COMMIT'")) m.set(i + 1, 'commit'); // includes `result.ok ? 'COMMIT' : 'ROLLBACK'`
        else if (line.includes("'ROLLBACK'")) m.set(i + 1, 'rollback');
      });
  } catch {
    /* diagnostics must never change the outcome */
  }
  return m;
}
export function diagnose(e: unknown, elapsedMs: number) {
  const err = e as { name?: string; message?: string; code?: unknown; errcode?: unknown; errstr?: unknown; stack?: string };
  const frames = (err.stack ?? '').split('\n').slice(1).map((f) => f.trim());
  const app = frames.find((f) => /[\\/]src[\\/]/.test(f)) ?? null;
  const dbFrame = frames.find((f) => /[\\/]src[\\/]store[\\/]db\.ts:\d+/.test(f)) ?? null;
  let stage: Stage = 'unknown';
  if (dbFrame) {
    const line = Number(/db\.ts:(\d+)/.exec(dbFrame)![1]);
    stage = stageLines().get(line) ?? 'other';
  } else if (app) stage = 'other';
  const errcode = typeof err.errcode === 'number' ? err.errcode : null;
  return {
    type: err.name ?? typeof e,
    code: typeof err.code === 'string' ? err.code : null,
    errcode, // as reported by node:sqlite (an extended code when SQLite gives one)
    primary: errcode === null ? null : errcode & 0xff,
    errstr: typeof err.errstr === 'string' ? err.errstr : null,
    stage,
    phase: stage === 'begin' ? 'acquisition' : stage === 'commit' ? 'commit' : 'other',
    frame: app,
    dbFrame,
    elapsedMs: Math.round(elapsedMs),
  };
}
