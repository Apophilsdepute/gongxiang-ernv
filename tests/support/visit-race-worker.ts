// Test-only worker for M07 Batch 2 concurrency tests (AUTH-M07-B2; §D.5 races, N58). Same protocol as
// the accepted booking-race-worker.ts and m07-race-worker.ts (which are NOT modified): opens its OWN
// connection to a scratch database, waits on a shared barrier so all workers start together, runs ONE
// store entry point and reports its result. Scratch databases only.
import { parentPort, workerData } from 'node:worker_threads';
import { openStore } from '../../src/store/db.ts';
import { checkInVisit, confirmVisit, disputeVisit, fileIncident, revokeAuthorityInTx, stopVisit, sweepVisits } from '../../src/store/visits.ts';

type Job = {
  dataDir: string;
  barrier: SharedArrayBuffer;
  op: 'confirm' | 'dispute' | 'sweep' | 'stop' | 'checkIn' | 'incident' | 'revoke';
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
  const p = { actorId: job.actorId, bookingId: job.target, input: job.input, now };
  switch (job.op) {
    case 'confirm':
      result = confirmVisit(store, p);
      break;
    case 'dispute':
      result = disputeVisit(store, p);
      break;
    case 'stop':
      result = stopVisit(store, p);
      break;
    case 'checkIn':
      result = checkInVisit(store, p);
      break;
    case 'incident':
      result = fileIncident(store, p);
      break;
    case 'sweep': {
      const r = sweepVisits(store, { input: { bookingId: job.target }, now });
      result = r.ok ? { ok: true, outcome: r.results[0]?.outcome, reason: r.results[0]?.reason } : r;
      break;
    }
    case 'revoke':
      store.transaction(() => {
        const r = revokeAuthorityInTx(store, { authorizationId: 'ma-li-1', managerId: job.actorId, recipientId: 'r-li', now });
        store.setManagerAuthStatus('ma-li-1', 'revoked', r.at.toISOString());
      });
      result = { ok: true };
      break;
    default:
      throw new Error(`unknown race op: ${String(job.op)}`); // an explicit failure, never a silent undefined result
  }
} catch (e) {
  result = { ok: false, error: 'thrown', message: (e as Error).message };
} finally {
  store.close();
}
parentPort!.postMessage(result);
