// Test-only worker for M06 concurrency tests: opens its OWN connection to a scratch database,
// waits on a shared barrier so all workers start together, runs one booking (or M05/M02)
// operation and reports the result. Runs under Node's built-in TypeScript type stripping.
import { parentPort, workerData } from 'node:worker_threads';
import { openStore } from '../../src/store/db.ts';
import {
  applyManagerRevocationInTx,
  cancelBooking,
  createBooking,
  payBooking,
  recordConsentOps,
  recordConsentSelf,
} from '../../src/store/bookings.ts';
import { counterProposal } from '../../src/store/proposals.ts';

type Job = {
  dataDir: string;
  barrier: SharedArrayBuffer;
  op: 'pay' | 'selfConsent' | 'opsConsent' | 'create' | 'counter' | 'revoke' | 'cancel';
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
const now = new Date(job.nowMs);
let result: unknown;
try {
  const p = { actorId: job.actorId, input: job.input, now };
  switch (job.op) {
    case 'pay':
      result = payBooking(store, { ...p, bookingId: job.target });
      break;
    case 'selfConsent':
      result = recordConsentSelf(store, { ...p, bookingId: job.target });
      break;
    case 'opsConsent':
      result = recordConsentOps(store, { session: { operator: true, actingPersonaId: null }, config: { demoMode: true }, input: job.input, now });
      break;
    case 'create':
      result = createBooking(store, { ...p, proposalId: job.target });
      break;
    case 'counter':
      result = counterProposal(store, { ...p, proposalId: job.target });
      break;
    case 'cancel':
      result = cancelBooking(store, { ...p, bookingId: job.target });
      break;
    case 'revoke':
      // The M02 revoke route's write sequence, in one transaction (F3).
      store.transaction(() => {
        applyManagerRevocationInTx(store, { managerId: job.actorId, recipientId: job.target, now });
        store.setManagerAuthStatus('ma-li-1', 'revoked', now.toISOString());
      });
      result = { ok: true };
      break;
  }
} catch (e) {
  result = { ok: false, error: 'thrown', message: (e as Error).message };
} finally {
  store.close();
}
parentPort!.postMessage(result);
