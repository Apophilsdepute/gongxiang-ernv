// Test-only worker for M07 Batch 1 concurrency tests (N93; AUTH-M07-B1). Same protocol as the
// accepted M06 booking-race-worker.ts (which is NOT modified): opens its OWN connection to a scratch
// database, waits on a shared barrier so all workers start together, runs one M06 write path under
// the fixture-v7 guards and reports the result.
import { parentPort, workerData } from 'node:worker_threads';
import { openStore } from '../../src/store/db.ts';
import { applyManagerRevocationInTx, cancelBooking, payBooking, recordConsentOps, recordConsentSelf } from '../../src/store/bookings.ts';

type Job = {
  dataDir: string;
  barrier: SharedArrayBuffer;
  op: 'pay' | 'selfConsent' | 'opsConsent' | 'cancel' | 'revoke';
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
    case 'cancel':
      result = cancelBooking(store, { ...p, bookingId: job.target });
      break;
    case 'revoke':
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
