// M08 Batch 1 test support: a worker thread with its OWN connection to a scratch database. It waits on a
// shared barrier so all workers start together, runs one messaging store operation and reports the result.
// Runs under Node's built-in TypeScript type stripping. Scratch databases only.
import { readFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { parentPort, workerData } from 'node:worker_threads';
import { openStore } from '../../src/store/db.ts';
import { resetToFixture } from '../../src/store/reset.ts';
import { block, createRequest, sendMessage, transition } from '../../src/store/messaging.ts';

type Job = {
  dataDir: string;
  barrier: SharedArrayBuffer;
  op: 'request' | 'accept' | 'decline' | 'send' | 'block' | 'reset';
  actorId: string;
  target: string;
  body?: string;
  key?: string;
  expectedVersion?: number;
  nowMs: number;
};

const job = workerData as Job;
const store = openStore(job.dataDir);
const flag = new Int32Array(job.barrier);
Atomics.add(flag, 1, 1); // ready count
Atomics.wait(flag, 0, 0); // until released
const releasedAt = performance.now(); // L-M8-16 diagnostics only: this worker's release from the barrier
const w = { store, caller: job.actorId, callerActive: true, now: new Date(job.nowMs) };
let result: unknown;
try {
  switch (job.op) {
    case 'request':
      result = createRequest(w, { to: job.target, body: job.body!, clientMsgId: job.key!, refusalLocked: false, creationAllowed: true });
      break;
    case 'accept':
    case 'decline':
      result = transition(w, job.target, job.op, () => ({ ok: true, expectedVersion: job.expectedVersion! }));
      break;
    case 'send':
      result = sendMessage(w, job.target, () => ({ ok: true, body: job.body!, clientMsgId: job.key! }), true);
      break;
    case 'block':
      result = block(w, job.target);
      break;
    case 'reset':
      result = { ok: true, ...resetToFixture(store, { actor: 'operator' }) };
      break;
  }
} catch (e) {
  // The existing fields are unchanged; `diag` is additive and diagnostic only (AUTH-RW-B2-FINAL-CORRECTIONS-AND-
  // CONCURRENCY-DIAGNOSTICS §D). It changes no assertion, timing, retry or database setting.
  result = { ok: false, error: 'thrown', message: (e as Error).message, diag: diagnose(e, performance.now() - releasedAt) };
} finally {
  store.close();
}
parentPort!.postMessage(result);

// ---- L-M8-16 diagnostics (test support only) ----------------------------------------------------------------------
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
