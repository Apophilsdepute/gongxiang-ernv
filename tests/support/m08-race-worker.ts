// M08 Batch 1 test support: a worker thread with its OWN connection to a scratch database. It waits on a
// shared barrier so all workers start together, runs one messaging store operation and reports the result.
// Runs under Node's built-in TypeScript type stripping. Scratch databases only.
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
  result = { ok: false, error: 'thrown', message: (e as Error).message };
} finally {
  store.close();
}
parentPort!.postMessage(result);
