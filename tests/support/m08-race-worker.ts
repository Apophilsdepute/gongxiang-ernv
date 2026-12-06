// M08 Batch 1 test support: a worker thread with its OWN connection to a scratch database. It waits on a
// shared barrier so all workers start together, runs one messaging store operation and reports the result.
// Runs under Node's built-in TypeScript type stripping. Scratch databases only.
import { performance } from 'node:perf_hooks';
import { parentPort, workerData } from 'node:worker_threads';
import { diagnose } from './race-diag.ts';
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
