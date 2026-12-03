// M08 Batch 2 test support: a worker thread with its OWN connection to a scratch database. It waits on a
// shared barrier so all workers start together, runs one booking-chat or accepted M02/M06 store operation
// and reports the result (refusal code or captured exception text only). Scratch databases only.
import { parentPort, workerData } from 'node:worker_threads';
import { cancelBooking } from '../../src/store/bookings.ts';
import { openStore } from '../../src/store/db.ts';
import { block, createBookingThread, sendMessage } from '../../src/store/messaging.ts';
import { revokeAuthorityInTx } from '../../src/store/visits.ts';

type Job = {
  dataDir: string;
  barrier: SharedArrayBuffer;
  op: 'send' | 'create' | 'revoke' | 'block' | 'cancel';
  actorId: string;
  target: string;
  body?: string;
  key?: string;
  nowMs: number;
};

const job = workerData as Job;
const store = openStore(job.dataDir);
const flag = new Int32Array(job.barrier);
Atomics.add(flag, 1, 1); // ready count
Atomics.wait(flag, 0, 0); // until released
const now = new Date(job.nowMs);
const w = { store, caller: job.actorId, now };
let result: unknown;
try {
  switch (job.op) {
    case 'send': {
      const r = sendMessage(w, job.target, () => ({ ok: true, body: job.body!, clientMsgId: job.key! }), true);
      result = r.ok ? { ok: true, seq: r.message.seq } : r;
      break;
    }
    case 'create':
      result = createBookingThread(w, job.target, () => ({ ok: true }));
      break;
    case 'revoke':
      // Exactly as the accepted M02 route composes it: one transaction, then the authorization row.
      store.transaction(() => {
        const r = revokeAuthorityInTx(store, { authorizationId: job.target, managerId: job.actorId, recipientId: 'r-li', now });
        store.setManagerAuthStatus(job.target, 'revoked', r.at.toISOString());
      });
      result = { ok: true };
      break;
    case 'block':
      result = block(w, job.target);
      break;
    case 'cancel': {
      const v = (store.db.prepare('SELECT version FROM bookings WHERE id = ?').get(job.target) as { version: number }).version;
      const r = cancelBooking(store, { actorId: job.actorId, bookingId: job.target, input: { expectedVersion: v }, now });
      result = r.ok ? { ok: true } : r;
      break;
    }
  }
} catch (e) {
  result = { ok: false, error: 'thrown', message: (e as Error).message };
} finally {
  store.close();
}
parentPort!.postMessage(result);
