// Test-only worker for M05 concurrency tests: opens its OWN connection to a scratch database,
// waits on a shared barrier so all workers start together, runs one negotiation operation and
// reports the result. Runs under Node's built-in TypeScript type stripping.
import { performance } from 'node:perf_hooks';
import { parentPort, workerData } from 'node:worker_threads';
import { diagnose } from './race-diag.ts';
import { openStore } from '../../src/store/db.ts';
import {
  acceptProposal,
  counterProposal,
  createFromOrder,
  withdrawProposal,
} from '../../src/store/proposals.ts';

type Job = {
  dataDir: string;
  barrier: SharedArrayBuffer;
  op: 'create' | 'accept' | 'counter' | 'withdraw';
  actorId: string;
  target: string;
  input: unknown;
  nowMs: number;
};

const job = workerData as Job;
const store = openStore(job.dataDir);
const flag = new Int32Array(job.barrier);
Atomics.add(flag, 1, 1); // ready count
Atomics.wait(flag, 0, 0); // until released
const releasedAt = performance.now(); // diagnostics only: this worker's release from the barrier
const now = new Date(job.nowMs);
let result: unknown;
try {
  const p = { actorId: job.actorId, input: job.input, now };
  result =
    job.op === 'create'
      ? createFromOrder(store, { ...p, ref: job.target })
      : job.op === 'accept'
        ? acceptProposal(store, { ...p, proposalId: job.target })
        : job.op === 'counter'
          ? counterProposal(store, { ...p, proposalId: job.target })
          : withdrawProposal(store, { ...p, proposalId: job.target });
} catch (e) {
  // The existing fields are unchanged; `diag` is additive and diagnostic only (AUTH-RW-B2-FINAL-EVIDENCE §B).
  result = { ok: false, error: 'thrown', message: (e as Error).message, diag: diagnose(e, performance.now() - releasedAt) };
} finally {
  store.close();
}
parentPort!.postMessage(result);
