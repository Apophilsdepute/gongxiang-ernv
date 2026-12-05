// M10 Batch 2 test support (AUTH-M10-B2, new): a worker thread with its OWN connection to a scratch database,
// released from a shared barrier to run one M10 store operation. Scratch databases only.
import { parentPort, workerData } from 'node:worker_threads';
import { openStore } from '../../src/store/db.ts';
import { offerNext } from '../../src/store/repeat.ts';
import { fileIncident } from '../../src/store/visits.ts';
import { fileAppeal } from '../../src/store/appeals.ts';

type Job = { dataDir: string; barrier: SharedArrayBuffer; op: string; actorId: string; args: Record<string, unknown>; nowMs: number };
const job = workerData as Job;
const store = openStore(job.dataDir);
const flag = new Int32Array(job.barrier);
Atomics.add(flag, 1, 1);
Atomics.wait(flag, 0, 0);
const now = new Date(job.nowMs);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const a = job.args as any;
let result: unknown;
try {
  switch (job.op) {
    case 'offer':
      result = offerNext(store, { viewerId: job.actorId, planId: a.planId, body: a.body, now });
      break;
    case 'incident':
      result = fileIncident(store, { actorId: job.actorId, bookingId: a.bookingId, input: a.input, now });
      break;
    case 'appeal':
      result = fileAppeal(store, { appellantId: job.actorId, body: a.body, now });
      break;
  }
} catch (e) {
  result = { ok: false, error: 'thrown', message: (e as Error).message };
} finally {
  store.close();
}
parentPort!.postMessage(JSON.parse(JSON.stringify(result ?? null)));
