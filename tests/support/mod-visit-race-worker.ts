// Test-only worker for the M07 Batch 3 moderator races (AUTH-M07-B3 §7). Same protocol as the accepted
// visit-race-worker.ts (which is NOT modified): opens its OWN connection to a scratch database, signals
// readiness, waits on the shared barrier, runs ONE store entry point and reports its result. An unknown
// op is an explicit failure. Scratch databases only.
import { parentPort, workerData } from 'node:worker_threads';
import { openStore } from '../../src/store/db.ts';
import { fileIncident, moderatorIncidentAction, moderatorResolveVisit } from '../../src/store/visits.ts';

type Job = {
  dataDir: string;
  barrier: SharedArrayBuffer;
  op: 'resolve' | 'incident' | 'triage';
  actorId: string;
  target: string;
  input: unknown;
  nowMs: number;
};

const job = workerData as Job;
const store = openStore(job.dataDir);
const flag = new Int32Array(job.barrier);
Atomics.add(flag, 1, 1);
Atomics.wait(flag, 0, 0);
const now = new Date(job.nowMs);
let result: unknown;
try {
  switch (job.op) {
    case 'resolve':
      result = moderatorResolveVisit(store, { actorId: job.actorId, bookingId: job.target, input: job.input, now });
      break;
    case 'incident':
      result = fileIncident(store, { actorId: job.actorId, bookingId: job.target, input: job.input, now });
      break;
    case 'triage':
      result = moderatorIncidentAction(store, { actorId: job.actorId, incidentId: job.target, action: 'triage', input: job.input, now });
      break;
    default:
      throw new Error(`unknown race op: ${String(job.op)}`); // never a silent undefined result
  }
} catch (e) {
  result = { ok: false, error: 'thrown', message: (e as Error).message };
} finally {
  store.close();
}
parentPort!.postMessage(result);
